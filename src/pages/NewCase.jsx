import { useEffect, useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import FormError from '../components/FormError'
import PhotoPicker from '../components/PhotoPicker'
import SelectField from '../components/SelectField'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
import { createCase } from '../lib/cases'
import { CASE_TYPES, CITIES } from '../lib/constants'
import { toArabicError } from '../lib/errors'

export default function NewCase() {
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const descId = useId()
  const descMessageId = `${descId}-message`

  const [caseType, setCaseType] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [photos, setPhotos] = useState([])
  const [compressingPhotos, setCompressingPhotos] = useState(false)
  const [city, setCity] = useState(profile?.city || '')
  const [area, setArea] = useState('')
  const [revealContact, setRevealContact] = useState(false)

  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!city && profile?.city) {
      setCity(profile.city)
    }
  }, [profile?.city, city])

  function validate() {
    const errors = {}
    const trimmedTitle = title.trim()
    const trimmedDesc = description.trim()
    const trimmedArea = area.trim()

    if (!caseType) {
      errors.caseType = 'اختر نوع الحالة'
    }
    if (trimmedTitle.length < 8 || trimmedTitle.length > 80) {
      errors.title = 'العنوان لازم يكون من 8 إلى 80 حرف'
    }
    if (trimmedDesc.length < 20 || trimmedDesc.length > 1200) {
      errors.description = 'الوصف لازم يكون من 20 إلى 1200 حرف'
    }
    if (!city) {
      errors.city = 'اختر المدينة'
    }
    if (trimmedArea.length < 2 || trimmedArea.length > 40) {
      errors.area = 'المنطقة لازم تكون من 2 إلى 40 حرف'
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
      setSubmitError('الصور كبيرة على الحالة. شيل صورة وجرّب تاني.')
      return
    }

    setSubmitting(true)
    try {
      await createCase({
        patientId: user.uid,
        caseType,
        title: title.trim(),
        description: description.trim(),
        photos,
        city,
        area: area.trim(),
        revealContact,
        patientName: profile?.name || '',
        patientPhone: profile?.phone || '',
      })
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

  return (
    <AppShell>
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <h1 className="text-2xl leading-[1.4] font-bold text-ink text-start">
          حالة جديدة
        </h1>

        <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-4">
          <div className="flex flex-col gap-2 text-start">
            <span className="text-sm leading-[1.7] font-semibold text-ink">
              نوع الحالة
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
                    className={`min-h-11 cursor-pointer rounded-full border px-3 text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:opacity-50 ${
                      selected
                        ? 'border-brand-700 bg-brand-50 text-brand-800'
                        : 'border-line bg-surface text-body hover:bg-sunken'
                    }`}
                  >
                    {item.label}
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

          <div className="flex flex-col gap-1">
            <TextField
              label="عنوان الحالة"
              type="text"
              maxLength={80}
              placeholder="مثال: حالة تقويم لطفل 12 سنة"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              error={fieldErrors.title}
              disabled={submitting}
            />
            <p className="text-xs leading-[1.6] font-medium text-muted text-end">
              {title.length}/80
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor={descId}
              className="text-sm leading-[1.7] font-semibold text-ink text-start"
            >
              وصف الحالة
            </label>
            <textarea
              id={descId}
              maxLength={1200}
              disabled={submitting}
              placeholder="اشرح الأعراض، العمر، والمواعيد المناسبة للكشف"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={Boolean(fieldErrors.description) || undefined}
              aria-describedby={fieldErrors.description ? descMessageId : undefined}
              className={`min-h-[160px] w-full resize-none rounded-xl border bg-surface px-3 py-3 text-base leading-[1.7] text-ink text-start placeholder:text-faint transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-sunken disabled:text-faint disabled:cursor-not-allowed ${
                fieldErrors.description ? 'border-danger' : 'border-line'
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
              <p className="shrink-0 text-xs leading-[1.6] font-medium text-muted">
                {description.length}/1200
              </p>
            </div>
          </div>

          <PhotoPicker
            photos={photos}
            onChange={setPhotos}
            onCompressingChange={setCompressingPhotos}
            disabled={submitting}
          />

          <SelectField
            label="المدينة"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            error={fieldErrors.city}
            disabled={submitting}
          >
            <option value="">اختر المدينة</option>
            {CITIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </SelectField>

          <TextField
            label="المنطقة أو الحي"
            type="text"
            maxLength={40}
            placeholder="مثال: المشاية"
            helper="اكتب أقرب حاجة للعنوان، زي اسم الحي أو الشارع."
            value={area}
            onChange={(e) => setArea(e.target.value)}
            error={fieldErrors.area}
            disabled={submitting}
          />

          <div className="flex flex-col gap-1 rounded-xl border border-line bg-canvas p-4 text-start">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-semibold text-ink">
                إظهار اسمي للطلاب
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={revealContact}
                aria-label="إظهار اسمي للطلاب"
                disabled={submitting}
                onClick={() => setRevealContact((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:opacity-50 ${
                  revealContact ? 'bg-brand-700' : 'bg-line'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-5 w-5 rounded-full bg-surface transition-transform duration-150 ease-out motion-reduce:transition-none ${
                    revealContact ? '-translate-x-5' : '-translate-x-0.5'
                  }`}
                />
              </button>
            </div>
            <p className="text-xs leading-[1.6] font-medium text-muted">
              اسمك ورقمك مش بيظهروا غير لو سمحت بيهم.
            </p>
            {revealContact && (
              <p className="text-xs leading-[1.6] font-medium text-brand-800">
                هيظهر اسمك ورقمك للطالب اللي طلبه واتقبل.
              </p>
            )}
          </div>

          <FormError message={submitError} />

          <Button
            type="submit"
            loading={submitting}
            disabled={compressingPhotos}
            className="w-full md:w-auto"
          >
            انشر الحالة
          </Button>
        </form>
      </div>
    </AppShell>
  )
}
