import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Avatar from '../components/Avatar'
import Button from '../components/Button'
import CaseAnalysisCard from '../components/CaseAnalysisCard'
import CaseInterviewPanel from '../components/CaseInterviewPanel'
import FormError from '../components/FormError'
import PhotoPicker from '../components/PhotoPicker'
import SelectField from '../components/SelectField'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { ANALYSIS_ENABLED } from '../lib/ai'
import { saveCaseAnalysis } from '../lib/analysis'
import {
  clearCaseDraft,
  loadCaseDraft,
  saveCaseDraft,
} from '../lib/caseDraft'
import { createCase } from '../lib/cases'
import { CASE_TYPES, CITIES } from '../lib/constants'
import { toArabicError } from '../lib/errors'
import { mapsUrl, roundPoint } from '../lib/geo'

export default function NewCase() {
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const { t, lang } = useLang()
  const descId = useId()
  const descMessageId = `${descId}-message`

  const [initialDraft] = useState(() => loadCaseDraft(user?.uid))
  const [caseType, setCaseType] = useState(initialDraft?.caseType || '')
  const [title, setTitle] = useState(initialDraft?.title || '')
  const [description, setDescription] = useState(
    initialDraft?.description || ''
  )
  const [interview, setInterview] = useState(
    Array.isArray(initialDraft?.interview) ? initialDraft.interview : []
  )
  const [photos, setPhotos] = useState([])
  const [analysisResult, setAnalysisResult] = useState(
    initialDraft?.analysis || null
  )
  const [compressingPhotos, setCompressingPhotos] = useState(false)
  const [city, setCity] = useState(initialDraft?.city || profile?.city || '')
  const [area, setArea] = useState(initialDraft?.area || '')
  const [geo, setGeo] = useState(null)
  const [locating, setLocating] = useState(false)
  const [revealContact, setRevealContact] = useState(false)

  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const draftLoadedRef = useRef(Boolean(user?.uid))

  useEffect(() => {
    if (!city && profile?.city) {
      setCity(profile.city)
    }
  }, [profile?.city, city])

  useEffect(() => {
    if (!user?.uid) return
    if (!draftLoadedRef.current) {
      draftLoadedRef.current = true
      const loaded = loadCaseDraft(user.uid)
      if (loaded) {
        setCaseType(loaded.caseType)
        setTitle(loaded.title)
        setDescription(loaded.description)
        setInterview(loaded.interview)
        setAnalysisResult(loaded.analysis)
        if (loaded.city) setCity(loaded.city)
        setArea(loaded.area)
      }
      return
    }
    const timer = setTimeout(() => {
      saveCaseDraft(user.uid, {
        title,
        description,
        caseType,
        city,
        area,
        interview,
        analysis: analysisResult,
      })
    }, 300)
    return () => clearTimeout(timer)
  }, [
    user?.uid,
    title,
    description,
    caseType,
    city,
    area,
    interview,
    analysisResult,
  ])

  function validate() {
    const errors = {}
    const trimmedTitle = title.trim()
    const trimmedDesc = description.trim()
    const trimmedArea = area.trim()

    if (!caseType) {
      errors.caseType = t('newCase.errorCaseType')
    }
    if (trimmedTitle.length < 8 || trimmedTitle.length > 80) {
      errors.title = t('newCase.errorTitle')
    }
    if (trimmedDesc.length < 20 || trimmedDesc.length > 1200) {
      errors.description = t('newCase.errorDescription')
    }
    if (!city) {
      errors.city = t('newCase.errorCity')
    }
    if (trimmedArea.length < 2 || trimmedArea.length > 40) {
      errors.area = t('newCase.errorArea')
    }

    return errors
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitError('')

    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }

    const totalPhotoChars = photos.reduce(
      (sum, p) => sum + (typeof p?.data === 'string' ? p.data.length : 0),
      0
    )
    if (totalPhotoChars > 400000) {
      setSubmitError(t('newCase.errorPhotoBudget'))
      return
    }

    setSubmitting(true)
    try {
      const newCaseId = await createCase({
        patientId: user.uid,
        caseType,
        title: title.trim(),
        description: description.trim(),
        photos,
        city,
        area: area.trim(),
        geo,
        revealContact,
        patientName: profile?.name || '',
        patientPhone: profile?.phone || '',
      })
      clearCaseDraft(user.uid)
      if (ANALYSIS_ENABLED && analysisResult) {
        try {
          await saveCaseAnalysis(newCaseId, analysisResult)
        } catch (analysisErr) {
          if (import.meta.env.DEV) {
            console.error('Failed to save case analysis:', analysisErr)
          }
        }
      }
      navigate('/dashboard', { replace: true })
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to publish case:', err)
      }
      setSubmitError(toArabicError(err))
    } finally {
      setSubmitting(false)
    }
  }

  function handleLocate() {
    if (locating || !navigator.geolocation) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const rounded = roundPoint({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        })
        if (rounded) {
          setGeo(rounded)
        }
        setLocating(false)
      },
      () => {
        setLocating(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    )
  }

  const geoMapHref = geo ? mapsUrl(geo) : null

  return (
    <AppShell>
      <header className="sticky top-[53px] md:top-0 z-20 flex h-[53px] items-center border-b border-hairline bg-canvas/95 px-4 backdrop-blur-sm">
        <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text">
          {t('newCase.title')}
        </h1>
      </header>

      <div className="flex items-center gap-3 border-b border-hairline px-4 py-4">
        <Avatar
          src={profile?.avatar}
          name={profile?.name || ''}
          size={40}
        />
        <p className="text-[20px] leading-7 font-normal text-ink-muted text-start">
          {t('newCase.descriptionPlaceholder')}
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col">
        <div className="flex flex-col gap-2 border-b border-hairline px-4 py-4 text-start">
          <span className="text-[15px] leading-5 font-bold text-ink-text">
            {t('newCase.caseType')}
          </span>
          <div className="flex flex-wrap gap-2">
            {CASE_TYPES.map((item) => {
              const selected = caseType === item.value
              return (
                <button
                  key={item.value}
                  type="button"
                  disabled={submitting}
                  aria-pressed={selected}
                  onClick={() => setCaseType(item.value)}
                  className={`min-h-11 cursor-pointer rounded-pill border px-3 text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-50 ${
                    selected
                      ? 'border-ink bg-ink text-canvas'
                      : 'border-hairline bg-surface text-ink-text hover:bg-hover-overlay'
                  }`}
                >
                  {t(`caseType.${item.value}`)}
                </button>
              )
            })}
          </div>
          {fieldErrors.caseType && (
            <p role="alert" className="text-xs leading-[1.6] font-medium text-danger">
              {fieldErrors.caseType}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1 border-b border-hairline px-4 py-4">
          <TextField
            label={t('newCase.caseTitle')}
            type="text"
            maxLength={80}
            placeholder={t('newCase.titlePlaceholder')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={fieldErrors.title}
            disabled={submitting}
          />
          <p className="text-xs leading-[1.6] font-medium text-ink-muted text-end">
            {title.length}/80
          </p>
        </div>

        <div className="flex flex-col gap-3 border-b border-hairline px-4 py-4">
          <div className="flex flex-col gap-1">
            <label
              htmlFor={descId}
              className="text-[15px] leading-5 font-bold text-ink-text text-start"
            >
              {t('newCase.description')}
            </label>
            <textarea
              id={descId}
              maxLength={1200}
              disabled={submitting}
              placeholder={t('newCase.descriptionPlaceholder')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={Boolean(fieldErrors.description) || undefined}
              aria-describedby={fieldErrors.description ? descMessageId : undefined}
              className={`min-h-[140px] w-full resize-none rounded-xl border bg-surface px-3 py-3 text-[15px] ${
                lang === 'ar' ? 'leading-6' : 'leading-5'
              } text-ink-text text-start placeholder:text-ink-subtle transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-hairline-strong focus:ring-2 focus:ring-focus/20 focus:outline-none disabled:bg-skeleton disabled:text-ink-muted disabled:cursor-not-allowed ${
                fieldErrors.description ? 'border-danger' : 'border-hairline'
              }`}
            />
            <div className="flex items-start justify-between gap-2">
              {fieldErrors.description ? (
                <p
                  id={descMessageId}
                  role="alert"
                  className="text-xs leading-[1.6] font-medium text-danger text-start"
                >
                  {fieldErrors.description}
                </p>
              ) : (
                <span />
              )}
              <p className="shrink-0 text-xs leading-[1.6] font-medium text-ink-muted">
                {description.length}/1200
              </p>
            </div>
          </div>

          {ANALYSIS_ENABLED && (
            <CaseInterviewPanel
              caseType={caseType}
              city={city}
              area={area}
              interview={interview}
              onInterviewChange={setInterview}
              onApplyDescription={setDescription}
            />
          )}
        </div>

        <div className="flex flex-col gap-4 border-b border-hairline px-4 py-4">
          <PhotoPicker
            photos={photos}
            onChange={(next) => {
              setPhotos(next)
              if (next.length === 0) setAnalysisResult(null)
            }}
            onCompressingChange={setCompressingPhotos}
            disabled={submitting}
          />

          {ANALYSIS_ENABLED && photos.length > 0 && (
            <CaseAnalysisCard
              photo={photos[0].data}
              description={description}
              caseType={caseType}
              initialAnalysis={analysisResult}
              onResult={setAnalysisResult}
            />
          )}
        </div>

        <div className="flex flex-col gap-4 border-b border-hairline px-4 py-4">
          <SelectField
            label={t('newCase.city')}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            error={fieldErrors.city}
            disabled={submitting}
          >
            <option value="">{t('newCase.chooseCity')}</option>
            {CITIES.map((item) => (
              <option key={item.value} value={item.value}>
                {t(`city.${item.value}`)}
              </option>
            ))}
          </SelectField>

          <TextField
            label={t('newCase.area')}
            type="text"
            maxLength={40}
            placeholder={t('newCase.areaPlaceholder')}
            helper={t('newCase.areaHelper')}
            value={area}
            onChange={(e) => setArea(e.target.value)}
            error={fieldErrors.area}
            disabled={submitting}
          />

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              loading={locating}
              disabled={submitting}
              onClick={handleLocate}
            >
              {t('newCase.useLocation')}
            </Button>
            {geo && (
              <div className="flex flex-wrap items-center gap-2 text-xs leading-[1.6] font-medium text-ink-muted">
                <span>{t('newCase.locationSaved')}</span>
                {geoMapHref && (
                  <a
                    href={geoMapHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
                  >
                    {t('newCase.viewOnMap')}
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1 border-b border-hairline px-4 py-4 text-start">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[15px] font-bold text-ink-text">
              {t('newCase.revealToggle')}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={revealContact}
              aria-label={t('newCase.revealToggle')}
              disabled={submitting}
              onClick={() => setRevealContact((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-pill transition-colors duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-50 ${
                revealContact ? 'bg-ink' : 'bg-hairline'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-5 w-5 rounded-full bg-canvas transition-transform duration-150 ease-out motion-reduce:transition-none ${
                  revealContact ? 'ltr:translate-x-5 rtl:-translate-x-5' : 'ltr:translate-x-0.5 rtl:-translate-x-0.5'
                }`}
              />
            </button>
          </div>
          <p className="text-xs leading-[1.6] font-medium text-ink-muted">
            {t('newCase.revealNoteOff')}
          </p>
          {revealContact && (
            <p className="text-xs leading-[1.6] font-medium text-ink-text">
              {t('newCase.revealNoteOn')}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 px-4 py-4">
          <FormError message={submitError} />

          <div className="flex justify-end">
            <Button
              type="submit"
              loading={submitting}
              disabled={compressingPhotos}
              className="w-full md:w-auto"
            >
              {t('newCase.submit')}
            </Button>
          </div>
        </div>
      </form>
    </AppShell>
  )
}
