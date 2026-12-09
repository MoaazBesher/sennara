import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import FormError from '../components/FormError'
import ServiceAreasEditor from '../components/ServiceAreasEditor'
import { useAuth } from '../context/AuthContext'
import { updateStudentServiceAreas } from '../lib/users'

export default function Account() {
  const navigate = useNavigate()
  const { user, profile, role, signOut, refreshProfile } = useAuth()

  const [areas, setAreas] = useState(profile?.serviceAreas || [])
  const [areasError, setAreasError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    if (Array.isArray(profile?.serviceAreas)) {
      setAreas(profile.serviceAreas)
    }
  }, [profile?.serviceAreas])

  async function handleSaveAreas(e) {
    e.preventDefault()
    setAreasError('')
    setSaveError('')
    setSaved(false)

    if (areas.length < 1 || areas.length > 10) {
      setAreasError('اختر من 1 إلى 10 مناطق خدمة')
      return
    }

    setSaving(true)
    try {
      await updateStudentServiceAreas(user.uid, areas)
      await refreshProfile()
      setSaved(true)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to update service areas:', err)
      }
      setSaveError('مش قادرين نحفظ. جرّب تاني.')
    } finally {
      setSaving(false)
    }
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
      navigate('/', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-6 text-start">
        <h1 className="text-2xl leading-[1.4] font-bold text-ink">
          حسابي
        </h1>

        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
          <div className="flex flex-col gap-2 text-sm leading-[1.7]">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <span className="text-muted">الاسم</span>
              <span className="font-semibold text-ink">{profile?.name}</span>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <span className="text-muted">الدور</span>
              <span className="font-semibold text-ink">
                {role === 'student' ? 'طالب' : 'مريض'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <span className="text-muted">المدينة</span>
              <span className="font-semibold text-ink">{profile?.city}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">رقم الموبايل</span>
              <span dir="ltr" className="inline-block font-semibold text-ink">
                {profile?.phone}
              </span>
            </div>
          </div>

          {role === 'patient' && (
            <p className="text-sm leading-[1.7] text-muted">
              تعديل البيانات هييجي في خطوة لاحقة.
            </p>
          )}

          <div>
            <Button
              variant="secondary"
              loading={signingOut}
              onClick={handleSignOut}
            >
              تسجيل الخروج
            </Button>
          </div>
        </section>

        {role === 'student' && (
          <section className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
            <form onSubmit={handleSaveAreas} className="flex flex-col gap-4">
              <ServiceAreasEditor
                value={areas}
                onChange={(next) => {
                  setAreas(next)
                  setSaved(false)
                }}
                disabled={saving}
                error={areasError}
              />

              <FormError message={saveError} />

              {saved && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-sm font-semibold text-success"
                >
                  تم الحفظ
                </p>
              )}

              <div>
                <Button type="submit" loading={saving} className="w-full md:w-auto">
                  احفظ
                </Button>
              </div>
            </form>
          </section>
        )}
      </div>
    </AppShell>
  )
}
