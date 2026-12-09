import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import FormError from '../components/FormError'
import Logo from '../components/Logo'
import SelectField from '../components/SelectField'
import ServiceAreasEditor from '../components/ServiceAreasEditor'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
import { CITIES } from '../lib/constants'
import { toArabicError } from '../lib/errors'

const PHONE_REGEX = /^\+[1-9][0-9]{7,14}$/

const STUDY_YEARS = [
  { value: '1', label: 'السنة 1' },
  { value: '2', label: 'السنة 2' },
  { value: '3', label: 'السنة 3' },
  { value: '4', label: 'السنة 4' },
  { value: '5', label: 'السنة 5' },
  { value: '6', label: 'الامتياز (6)' },
]

export default function Register() {
  const location = useLocation()
  const navigate = useNavigate()
  const { signUp } = useAuth()

  const initialRole =
    location.state?.role === 'student' || location.state?.role === 'patient'
      ? location.state.role
      : 'patient'

  const [role, setRole] = useState(initialRole)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [university, setUniversity] = useState('')
  const [faculty, setFaculty] = useState('طب الأسنان')
  const [year, setYear] = useState('')
  const [serviceAreas, setServiceAreas] = useState([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function validate(resolvedAreas) {
    const errors = {}
    const trimmedName = name.trim()
    const trimmedPhone = phone.trim()
    const trimmedEmail = email.trim()

    if (trimmedName.length < 2 || trimmedName.length > 60) {
      errors.name = 'الاسم لازم يكون من 2 إلى 60 حرف'
    }

    if (!PHONE_REGEX.test(trimmedPhone)) {
      errors.phone = 'اكتب رقم الموبايل بالصيغة الدولية مثل +201012345678'
    }

    if (!city) {
      errors.city = 'اختر المدينة'
    }

    if (role === 'student') {
      const trimmedUni = university.trim()
      const trimmedFaculty = faculty.trim()

      if (!trimmedUni || trimmedUni.length > 80) {
        errors.university = 'اكتب اسم الجامعة'
      }
      if (!trimmedFaculty || trimmedFaculty.length > 80) {
        errors.faculty = 'اكتب اسم الكلية'
      }
      if (!year || Number(year) < 1 || Number(year) > 6) {
        errors.year = 'اختر السنة الدراسية'
      }
      if (resolvedAreas.length < 1 || resolvedAreas.length > 10) {
        errors.serviceAreas = 'اختر من 1 إلى 10 مناطق خدمة'
      }
    }

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      errors.email = 'اكتب بريد إلكتروني صحيح'
    }

    if (password.length < 6) {
      errors.password = 'كلمة المرور لازم 6 حروف على الأقل'
    }

    if (confirmPassword !== password) {
      errors.confirmPassword = 'كلمتا المرور مش متطابقتين'
    }

    return errors
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitError('')

    const resolvedAreas =
      serviceAreas.length > 0 ? serviceAreas : city ? [city] : []

    const errors = validate(resolvedAreas)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      await signUp({
        email: email.trim(),
        password,
        name: name.trim(),
        phone: phone.trim(),
        city,
        role,
        university: university.trim(),
        faculty: faculty.trim(),
        year: Number(year),
        serviceAreas: resolvedAreas,
      })
      navigate(role === 'student' ? '/cases' : '/dashboard', { replace: true })
    } catch (err) {
      setSubmitError(toArabicError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 w-full max-w-[560px] items-center px-4 md:h-16 md:px-6">
          <Link
            to="/"
            className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
          >
            <Logo />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[560px] px-4 py-6 md:px-6 md:py-8">
        <div className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
          <h1 className="text-2xl leading-[1.4] font-bold text-ink text-start">
            إنشاء حساب جديد
          </h1>

          <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-4">
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm leading-[1.7] font-semibold text-ink text-start">
                نوع الحساب
              </legend>
              <div
                role="radiogroup"
                aria-label="نوع الحساب"
                className="grid grid-cols-2 gap-2"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={role === 'patient'}
                  disabled={submitting}
                  onClick={() => setRole('patient')}
                  className={`min-h-11 rounded-xl border p-4 text-base font-semibold text-start cursor-pointer transition-[background-color,border-color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:opacity-50 ${
                    role === 'patient'
                      ? 'border-brand-700 bg-brand-50 text-brand-800'
                      : 'border-line bg-surface text-ink hover:bg-sunken'
                  }`}
                >
                  مريض
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={role === 'student'}
                  disabled={submitting}
                  onClick={() => setRole('student')}
                  className={`min-h-11 rounded-xl border p-4 text-base font-semibold text-start cursor-pointer transition-[background-color,border-color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:opacity-50 ${
                    role === 'student'
                      ? 'border-brand-700 bg-brand-50 text-brand-800'
                      : 'border-line bg-surface text-ink hover:bg-sunken'
                  }`}
                >
                  طالب
                </button>
              </div>
            </fieldset>

            <TextField
              label="الاسم الكامل"
              type="text"
              autoComplete="name"
              placeholder="مثال: منى عبد الرحمن"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={fieldErrors.name}
              disabled={submitting}
            />

            <TextField
              label="رقم الموبايل"
              type="tel"
              dir="ltr"
              autoComplete="tel"
              placeholder="+201012345678"
              helper="اكتب الرقم بالصيغة الدولية يبدأ بـ +"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={fieldErrors.phone}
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

            {role === 'student' && (
              <>
                <TextField
                  label="الجامعة"
                  type="text"
                  placeholder="مثال: جامعة المنصورة"
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  error={fieldErrors.university}
                  disabled={submitting}
                />

                <TextField
                  label="الكلية"
                  type="text"
                  placeholder="مثال: طب الأسنان"
                  value={faculty}
                  onChange={(e) => setFaculty(e.target.value)}
                  error={fieldErrors.faculty}
                  disabled={submitting}
                />

                <SelectField
                  label="السنة الدراسية"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  error={fieldErrors.year}
                  disabled={submitting}
                >
                  <option value="">اختر السنة الدراسية</option>
                  {STUDY_YEARS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </SelectField>

                <ServiceAreasEditor
                  value={serviceAreas}
                  onChange={setServiceAreas}
                  disabled={submitting}
                  error={fieldErrors.serviceAreas}
                />
              </>
            )}

            <TextField
              label="البريد الإلكتروني"
              type="email"
              dir="ltr"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
              disabled={submitting}
            />

            <TextField
              label="كلمة المرور"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
              disabled={submitting}
            />

            <TextField
              label="تأكيد كلمة المرور"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={fieldErrors.confirmPassword}
              disabled={submitting}
            />

            <FormError message={submitError} />

            <Button type="submit" loading={submitting} className="w-full">
              إنشاء الحساب
            </Button>
          </form>

          <p className="mt-4 text-sm leading-[1.7] text-muted text-start">
            عندك حساب بالفعل؟{' '}
            <Link
              to="/login"
              className="font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
            >
              تسجيل الدخول
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
