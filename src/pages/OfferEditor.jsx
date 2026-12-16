import { useEffect, useId, useState } from 'react'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import ConfirmSheet from '../components/ConfirmSheet'
import FormError from '../components/FormError'
import SelectField from '../components/SelectField'
import ServiceAreasEditor from '../components/ServiceAreasEditor'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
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
      errors.headline = 'العنوان لازم يكون من 8 إلى 60 حرف'
    }

    const validTypes = caseTypes.filter((v) => VALID_CASE_TYPES.has(v))
    if (validTypes.length < 1) {
      errors.caseTypes = 'اختر نوع حالة واحد على الأقل'
    }

    if (serviceAreas.length < 1 || serviceAreas.length > 10) {
      errors.serviceAreas = 'اختر من 1 إلى 10 مناطق خدمة'
    }

    if (!VALID_CITIES.has(city)) {
      errors.city = 'اختر المدينة من القائمة'
    }

    if (trimmedNote.length > 300) {
      errors.note = 'الملاحظة لازم تكون 300 حرف بالكتير'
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
      setStatusMessage('تم حفظ العرض')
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
      setStatusMessage(nextActive ? 'تم تفعيل العرض' : 'تم إيقاف العرض')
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
        setStatusMessage('تم مسح العرض')
      } else {
        setExistingOffer((prev) =>
          prev ? { ...prev, active: false } : prev
        )
        setConfirmDelete(false)
        setStatusMessage(
          'تعذر مسح العرض، فتم إيقافه وإخفاؤه عن المرضى بدلًا من مسحه.'
        )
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
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1 text-start">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl leading-[1.35] font-bold text-ink">
              {isEditing ? 'عرضك' : 'انشر عرضك للطلبة'}
            </h1>
            {isInactive && (
              <span className="inline-flex h-6 items-center rounded-full bg-sunken px-3 text-xs font-semibold text-muted">
                موقوف
              </span>
            )}
          </div>
          {isInactive && (
            <p className="text-sm leading-[1.7] text-muted">
              عرضك مش ظاهر للطلبة دلوقتي.
            </p>
          )}
        </div>

        <FormError message={loadError} />

        {loading ? (
          <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
            <div className="h-11 w-full rounded-xl bg-sunken animate-pulse" />
            <div className="h-20 w-full rounded-xl bg-sunken animate-pulse" />
            <div className="h-24 w-full rounded-xl bg-sunken animate-pulse" />
            <div className="h-11 w-full rounded-xl bg-sunken animate-pulse" />
            <div className="h-28 w-full rounded-xl bg-sunken animate-pulse" />
          </div>
        ) : (
          <section className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
            <form onSubmit={handleSave} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1">
                <TextField
                  label="عنوان العرض"
                  type="text"
                  maxLength={60}
                  placeholder="مثال: متاح لحالات الحشو وعلاج العصب"
                  value={headline}
                  onChange={(e) => {
                    setHeadline(e.target.value)
                    setStatusMessage('')
                  }}
                  error={fieldErrors.headline}
                  disabled={saving || toggling}
                />
                <p className="text-xs leading-[1.6] font-medium text-muted text-end">
                  {headline.length}/60
                </p>
              </div>

              <div className="flex flex-col gap-2 text-start">
                <span className="text-sm leading-[1.7] font-semibold text-ink">
                  أنواع الحالات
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
                        className={`min-h-11 cursor-pointer rounded-full border px-3 text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:opacity-50 ${
                          selected
                            ? 'border-brand-700 bg-brand-50 text-brand-800'
                            : 'border-line bg-surface text-body hover:bg-sunken'
                        }`}
                      >
                        {type.label}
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
                label="المدينة"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value)
                  setStatusMessage('')
                }}
                error={fieldErrors.city}
                disabled={saving || toggling}
              >
                <option value="">اختر المدينة</option>
                {CITIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </SelectField>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor={noteId}
                  className="text-sm leading-[1.7] font-semibold text-ink text-start"
                >
                  ملاحظة إضافية (اختياري)
                </label>
                <textarea
                  id={noteId}
                  maxLength={300}
                  disabled={saving || toggling}
                  placeholder="مواعيدك المناسبة أو أي تفاصيل تحب توضحها"
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value)
                    setStatusMessage('')
                  }}
                  aria-invalid={Boolean(fieldErrors.note) || undefined}
                  aria-describedby={fieldErrors.note ? noteMessageId : undefined}
                  className={`min-h-[120px] w-full resize-none rounded-xl border bg-surface px-3 py-3 text-base leading-[1.7] text-ink text-start placeholder:text-faint transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-sunken disabled:text-faint disabled:cursor-not-allowed ${
                    fieldErrors.note ? 'border-danger' : 'border-line'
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
                  <p className="shrink-0 text-xs leading-[1.6] font-medium text-muted">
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
                    احفظ التعديلات
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    loading={toggling}
                    disabled={saving || deleting}
                    onClick={handleToggleActive}
                  >
                    {existingOffer.active ? 'إيقاف العرض' : 'تفعيل العرض'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={saving || toggling || deleting}
                    onClick={() => {
                      setDeleteError('')
                      setConfirmDelete(true)
                    }}
                    className="text-danger hover:bg-danger-bg"
                  >
                    امسح العرض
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
                    انشر عرضي
                  </Button>
                </div>
              )}
            </form>
          </section>
        )}
      </div>

      <ConfirmSheet
        open={confirmDelete}
        title="هتمسح العرض؟"
        message="هيتم مسح عنوان العرض، أنواع الحالات، مناطق الخدمة، والمدينة المختارة ومش هيظهر للمرضى تاني."
        confirmLabel="امسح العرض"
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
