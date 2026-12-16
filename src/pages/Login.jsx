import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import FormError from '../components/FormError'
import Logo from '../components/Logo'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { toArabicError } from '../lib/errors'

export default function Login() {
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const { t } = useLang()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitError('')

    const errors = {}
    if (!email.trim()) {
      errors.email = t('login.errorEmail')
    }
    if (!password) {
      errors.password = t('login.errorPassword')
    }

    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      await signIn(email.trim(), password)
      navigate('/dashboard', { replace: true })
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
            {t('login.title')}
          </h1>

          <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-4">
            <TextField
              label={t('login.email')}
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
              label={t('login.password')}
              type="password"
              dir="ltr"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
              disabled={submitting}
            />

            <FormError message={submitError} />

            <Button type="submit" loading={submitting} className="w-full">
              {t('login.submit')}
            </Button>
          </form>

          <p className="mt-4 text-sm leading-[1.7] text-muted text-start">
            {t('login.noAccount')}{' '}
            <Link
              to="/register"
              className="font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
            >
              {t('login.createAccount')}
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
