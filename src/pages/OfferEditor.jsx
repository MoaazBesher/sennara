import { useEffect, useId, useState } from 'react'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import ConfirmSheet from '../components/ConfirmSheet'
import FormError from '../components/FormError'
import SelectField from '../components/SelectField'
import ServiceAreasEditor from '../components/ServiceAreasEditor'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { CASE_TYPES, CITIES } from '../lib/constants'
import { toArabicError } from '../lib/errors'
import {
  deleteOffer,
  getMyOffer,
  saveOffer,
  setOfferActive,
} from '../lib/offers'

const VALID_CASE_TYPES = new Set(CASE_TYPES.map((t) => t.value))
const VALID_CITIES = new Set(CITIES.map((c) => c.value))

export default function OfferEditor() {
  const { user, profile, studentProfile } = useAuth()
  const { t } = useLang()
  const noteId = useId()
  const noteMessageId = `${noteId}-message`

  const [existingOffer, setExistingOffer] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [headline, setHeadline] = useState('')
  const [caseTypes, setCaseTypes] = useState([])
  const [serviceAreas, setServiceAreas] = useState([])
  const [city, setCity] = useState('')
  const [note, setNote] = useState('')

  const [fieldErrors, setFieldErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!user?.uid) {
        setLoading(false)
        return
      }
      setLoading(true)
      setLoadError('')
      try {
        const offer = await getMyOffer(user.uid)
        if (cancelled) return

        if (offer) {
          setExistingOffer(offer)
          setHeadline(offer.headline || '')
          setCaseTypes(Array.isArray(offer.caseTypes) ? offer.caseTypes : [])
          setServiceAreas(
            Array.isArray(offer.serviceAreas) ? offer.serviceAreas : []
          )
          setCity(offer.city || '')
          setNote(offer.note || '')
        } else {
          setExistingOffer(null)
          setHeadline('')
          setCaseTypes(
            Array.isArray(studentProfile?.requiredCaseTypes)
              ? studentProfile.requiredCaseTypes.filter((v) =>
                  VALID_CASE_TYPES.has(v)
                )
              : []
          )
          setServiceAreas(
            Array.isArray(studentProfile?.serviceAreas)
              ? studentProfile.serviceAreas
              : []
          )
          setCity(VALID_CITIES.has(profile?.city) ? profile.city : '')
          setNote('')
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(toArabicError(err))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [user?.uid, profile?.city, studentProfile])

  function toggleCaseType(value) {
    setStatusMessage('')
    setCaseTypes((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    )
  }

  function validate() {
    const errors = {}
    const trimmedHeadline = headline.trim()
    const trimmedNote = note.trim()

    if (trimmedHeadline.length < 8 || trimmedHeadline.length > 60) {
      errors.headline = t('offerEditor.errorHeadline')
    }

    const validTypes = caseTypes.filter((v) => VALID_CASE_TYPES.has(v))
    if (validTypes.length < 1) {
      errors.caseTypes = t('offerEditor.errorCaseTypes')
    }

    if (serviceAreas.length < 1 || serviceAreas.length > 10) {
      errors.serviceAreas = t('register.errorAreas')
    }

    if (!VALID_CITIES.has(city)) {
      errors.city = t('offerEditor.errorCity')
    }

    if (trimmedNote.length > 300) {
      errors.note = t('offerEditor.errorNote')
    }

    return errors
  }

  async function handleSave(e) {
    e.preventDefault()
    if (!user?.uid || saving || toggling || deleting) return
    setSaveError('')
    setStatusMessage('')

    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSaving(true)
    try {
      const saved = await saveOffer(
        user.uid,
        {
          faculty: studentProfile?.faculty || existingOffer?.faculty || '',
          year: Number(studentProfile?.year || existingOffer?.year || 1),
          university:
            studentProfile?.university || existingOffer?.university || '',
          serviceAreas,
          caseTypes: caseTypes.filter((v) => VALID_CASE_TYPES.has(v)),
          headline: headline.trim(),
          note: note.trim(),
          active: existingOffer ? existingOffer.active : true,
          city,
          geo:
            existingOffer?.geo ??
            studentProfile?.geo ??
            profile?.geo ??
            null,
        },
        existingOffer
      )
      setExistingOffer(saved)
      setStatusMessage(t('offerEditor.savedMsg'))
    } catch (err) {
      setSaveError(toArabicError(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleActive() {
    if (!user?.uid || !existingOffer || toggling || saving || deleting) return
    setSaveError('')
    setStatusMessage('')
    setToggling(true)
    const nextActive = !existingOffer.active
    try {
      await setOfferActive(user.uid, nextActive)
      setExistingOffer((prev) =>
        prev ? { ...prev, active: nextActive } : prev
      )
      setStatusMessage(nextActive ? t('offerEditor.activatedMsg') : t('offerEditor.pausedMsg'))
    } catch (err) {
      setSaveError(toArabicError(err))
    } finally {
      setToggling(false)
    }
  }

  async function handleConfirmDelete() {
    if (!user?.uid || !existingOffer || deleting) return
    setDeleteError('')
    setDeleting(true)
    try {
      const res = await deleteOffer(user.uid)
      if (res.deleted) {
        setExistingOffer(null)
        setConfirmDelete(false)
        setStatusMessage(t('offerEditor.deletedMsg'))
      } else {
        setExistingOffer((prev) =>
          prev ? { ...prev, active: false } : prev
        )
        setConfirmDelete(false)
        setStatusMessage(t('offerEditor.deactivatedFallbackMsg'))
      }
    } catch (err) {
      setDeleteError(toArabicError(err))
    } finally {
      setDeleting(false)
    }
  }

  const isEditing = Boolean(existingOffer)
  const isInactive = isEditing && existingOffer.active === false

  return (
    <AppShell>
      <div className="flex flex-col">
        <header className="sticky top-[53px] md:top-0 z-20 flex h-[53px] items-center justify-between gap-2 border-b border-hairline bg-canvas/95 px-4 backdrop-blur-sm">
          <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text">
            {isEditing ? t('offerEditor.titleEdit') : t('offerEditor.titleCreate')}
          </h1>
          {isInactive && (
            <span className="inline-flex h-6 shrink-0 items-center rounded-pill bg-skeleton px-3 text-xs font-semibold text-ink-muted">
              {t('offerEditor.pausedBadge')}
            </span>
          )}
        </header>

        {isInactive && (
          <p className="border-b border-hairline px-4 py-3 text-[15px] leading-6 text-ink-muted text-start">
            {t('offerEditor.pausedNote')}
          </p>
        )}

        <FormError message={loadError} />

        {loading ? (
          <div className="flex flex-col gap-4 border-b border-hairline px-4 py-4">
            <div className="h-11 w-full rounded-xl bg-skeleton animate-pulse" />
            <div className="h-20 w-full rounded-xl bg-skeleton animate-pulse" />
            <div className="h-24 w-full rounded-xl bg-skeleton animate-pulse" />
            <div className="h-11 w-full rounded-xl bg-skeleton animate-pulse" />
            <div className="h-28 w-full rounded-xl bg-skeleton animate-pulse" />
          </div>
        ) : (
          <section className="border-b border-hairline px-4 py-4">
            <form onSubmit={handleSave} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1">
                <TextField
                  label={t('offerEditor.headlineLabel')}
                  type="text"
                  maxLength={60}
                  placeholder={t('offerEditor.headlinePlaceholder')}
                  value={headline}
                  onChange={(e) => {
                    setHeadline(e.target.value)
                    setStatusMessage('')
                  }}
                  error={fieldErrors.headline}
                  disabled={saving || toggling}
                />
                <p className="text-xs leading-[1.6] font-medium text-ink-muted text-end">
                  {headline.length}/60
                </p>
              </div>

              <div className="flex flex-col gap-2 text-start">
                <span className="text-sm leading-[1.7] font-semibold text-ink-text">
                  {t('offerEditor.caseTypesLabel')}
                </span>
                <div className="flex flex-wrap gap-2">
                  {CASE_TYPES.map((type) => {
                    const selected = caseTypes.includes(type.value)
                    return (
                      <button
                        key={type.value}
                        type="button"
                        disabled={saving || toggling}
                        aria-pressed={selected}
                        onClick={() => toggleCaseType(type.value)}
                        className={`min-h-11 cursor-pointer rounded-pill border px-3 text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-50 ${
                          selected
                            ? 'border-ink bg-ink text-canvas'
                            : 'border-hairline bg-surface text-ink-text hover:bg-hover-overlay'
                        }`}
                      >
                        {t(`caseType.${type.value}`)}
                      </button>
                    )
                  })}
                </div>
                {fieldErrors.caseTypes && (
                  <p
                    role="alert"
                    className="text-xs leading-[1.6] font-medium text-danger text-start"
                  >
                    {fieldErrors.caseTypes}
                  </p>
                )}
              </div>

              <ServiceAreasEditor
                value={serviceAreas}
                onChange={(next) => {
                  setServiceAreas(next)
                  setStatusMessage('')
                }}
                disabled={saving || toggling}
                error={fieldErrors.serviceAreas}
              />

              <SelectField
                label={t('register.city')}
                value={city}
                onChange={(e) => {
                  setCity(e.target.value)
                  setStatusMessage('')
                }}
                error={fieldErrors.city}
                disabled={saving || toggling}
              >
                <option value="">{t('register.chooseCity')}</option>
                {CITIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {t(`city.${item.value}`)}
                  </option>
                ))}
              </SelectField>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor={noteId}
                  className="text-sm leading-[1.7] font-semibold text-ink-text text-start"
                >
                  {t('offerEditor.noteLabel')}
                </label>
                <textarea
                  id={noteId}
                  maxLength={300}
                  disabled={saving || toggling}
                  placeholder={t('offerEditor.notePlaceholder')}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value)
                    setStatusMessage('')
                  }}
                  aria-invalid={Boolean(fieldErrors.note) || undefined}
                  aria-describedby={fieldErrors.note ? noteMessageId : undefined}
                  className={`min-h-[120px] w-full resize-none rounded-xl border bg-surface px-3 py-3 text-base leading-[1.7] text-ink-text text-start placeholder:text-ink-subtle transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-hairline-strong focus:ring-2 focus:ring-focus/20 focus:outline-none disabled:bg-skeleton disabled:text-ink-muted disabled:cursor-not-allowed ${
                    fieldErrors.note ? 'border-danger' : 'border-hairline'
                  }`}
                />
                <div className="flex items-start justify-between gap-2">
                  {fieldErrors.note ? (
                    <p
                      id={noteMessageId}
                      role="alert"
                      className="text-xs leading-[1.6] font-medium text-danger text-start"
                    >
                      {fieldErrors.note}
                    </p>
                  ) : (
                    <span />
                  )}
                  <p className="shrink-0 text-xs leading-[1.6] font-medium text-ink-muted">
                    {note.length}/300
                  </p>
                </div>
              </div>

              <FormError message={saveError} />

              {statusMessage && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-sm font-semibold text-success text-start"
                >
                  {statusMessage}
                </p>
              )}

              {isEditing ? (
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={saving}
                    disabled={toggling || deleting}
                  >
                    {t('offerEditor.saveBtn')}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    loading={toggling}
                    disabled={saving || deleting}
                    onClick={handleToggleActive}
                  >
                    {existingOffer.active
                      ? t('offerEditor.pauseBtn')
                      : t('offerEditor.activateBtn')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={saving || toggling || deleting}
                    onClick={() => {
                      setDeleteError('')
                      setConfirmDelete(true)
                    }}
                    className="text-danger hover:bg-danger-soft"
                  >
                    {t('offerEditor.deleteBtn')}
                  </Button>
                </div>
              ) : (
                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={saving}
                    className="w-full md:w-auto"
                  >
                    {t('offerEditor.publishBtn')}
                  </Button>
                </div>
              )}
            </form>
          </section>
        )}
      </div>

      <ConfirmSheet
        open={confirmDelete}
        title={t('offerEditor.confirmDeleteTitle')}
        message={t('offerEditor.confirmDeleteMsg')}
        confirmLabel={t('offerEditor.deleteBtn')}
        confirmVariant="danger"
        loading={deleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) {
            setConfirmDelete(false)
            setDeleteError('')
          }
        }}
      />
    </AppShell>
  )
}
