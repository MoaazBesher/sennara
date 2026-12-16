import { useEffect, useId, useState } from 'react'
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import AvatarPicker from '../components/AvatarPicker'
import Button from '../components/Button'
import FormError from '../components/FormError'
import SelectField from '../components/SelectField'
import ServiceAreasEditor from '../components/ServiceAreasEditor'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { CITIES } from '../lib/constants'
import { toArabicError } from '../lib/errors'
import { db } from '../lib/firebase'
import { roundPoint } from '../lib/geo'
import { getTheme, setTheme, subscribeTheme } from '../lib/theme'

const PHONE_REGEX = /^\+[1-9][0-9]{7,14}$/

const STUDY_YEARS = ['1', '2', '3', '4', '5', '6']

export default function Account() {
  const navigate = useNavigate()
  const { user, profile, studentProfile, role, signOut, saveProfile, refreshProfile } = useAuth()
  const { lang, setLang, t } = useLang()
  const bioId = useId()
  const bioMessageId = `${bioId}-message`

  const initialName = profile?.name || ''
  const initialPhone = profile?.phone || ''
  const initialCity = profile?.city || ''
  const initialArea = profile?.area || ''
  const initialBio =
    role === 'student'
      ? studentProfile?.bio ?? profile?.bio ?? ''
      : profile?.bio ?? ''
  const initialAvatar =
    role === 'student'
      ? studentProfile?.avatar ?? null
      : profile?.avatar ?? null
  const initialUniversity = studentProfile?.university ?? ''
  const initialFaculty = studentProfile?.faculty ?? ''
  const initialYear = studentProfile?.year ? String(studentProfile.year) : ''
  const initialAreas = Array.isArray(studentProfile?.serviceAreas)
    ? studentProfile.serviceAreas
    : []

  const [name, setName] = useState(initialName)
  const [phone, setPhone] = useState(initialPhone)
  const [city, setCity] = useState(initialCity)
  const [area, setArea] = useState(initialArea)
  const [bio, setBio] = useState(initialBio)
  const [avatar, setAvatar] = useState(initialAvatar)
  const [university, setUniversity] = useState(initialUniversity)
  const [faculty, setFaculty] = useState(initialFaculty)
  const [year, setYear] = useState(initialYear)
  const [areas, setAreas] = useState(initialAreas)

  const [compressingAvatar, setCompressingAvatar] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [locating, setLocating] = useState(false)
  const [geoSaved, setGeoSaved] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [themeChoice, setThemeChoice] = useState(() => getTheme())

  useEffect(() => {
    return subscribeTheme((nextTheme) => {
      setThemeChoice(nextTheme)
    })
  }, [])

  useEffect(() => {
    setName(initialName)
    setPhone(initialPhone)
    setCity(initialCity)
    setArea(initialArea)
    setBio(initialBio)
    setAvatar(initialAvatar)
    setUniversity(initialUniversity)
    setFaculty(initialFaculty)
    setYear(initialYear)
    setAreas(initialAreas)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, studentProfile])

  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => setSaved(false), 4000)
    return () => clearTimeout(timer)
  }, [saved])

  const isDirty =
    name !== initialName ||
    phone !== initialPhone ||
    city !== initialCity ||
    bio !== initialBio ||
    avatar !== initialAvatar ||
    (role === 'patient' && area !== initialArea) ||
    (role === 'student' &&
      (university !== initialUniversity ||
        faculty !== initialFaculty ||
        year !== initialYear ||
        JSON.stringify(areas) !== JSON.stringify(initialAreas)))

  function validate() {
    const errors = {}
    const trimmedName = name.trim()
    const trimmedPhone = phone.trim()
    const trimmedBio = bio.trim()
    const trimmedArea = area.trim()

    if (trimmedName.length < 2 || trimmedName.length > 60) {
      errors.name = t('register.errorName')
    }

    if (!PHONE_REGEX.test(trimmedPhone)) {
      errors.phone = t('register.errorPhone')
    }

    if (!city) {
      errors.city = t('register.errorCity')
    }

    if (trimmedBio.length > 160) {
      errors.bio = t('account.errorBio')
    }

    if (role === 'patient' && trimmedArea.length > 40) {
      errors.area = t('account.errorArea')
    }

    if (role === 'student') {
      const trimmedUni = university.trim()
      const trimmedFaculty = faculty.trim()

      if (!trimmedUni || trimmedUni.length > 80) {
        errors.university = t('register.errorUniversity')
      }
      if (!trimmedFaculty || trimmedFaculty.length > 80) {
        errors.faculty = t('register.errorFaculty')
      }
      if (!year || Number(year) < 1 || Number(year) > 6) {
        errors.year = t('register.errorYear')
      }
      if (areas.length < 1 || areas.length > 10) {
        errors.serviceAreas = t('register.errorAreas')
      }
    }

    return errors
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaveError('')
    setSaved(false)

    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }

    setSaving(true)
    try {
      await saveProfile({
        name: name.trim(),
        phone: phone.trim(),
        city,
        area: area.trim(),
        bio: bio.trim(),
        avatar: avatar || null,
        university: university.trim(),
        faculty: faculty.trim(),
        year: Number(year),
        serviceAreas: areas,
      })
      setSaved(true)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to save profile:', err)
      }
      setSaveError(toArabicError(err))
    } finally {
      setSaving(false)
    }
  }

  function handleLocate() {
    if (locating || !user?.uid || !navigator.geolocation) return
    setLocating(true)
    setGeoSaved(false)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const rounded = roundPoint({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        })
        if (!rounded) {
          setLocating(false)
          return
        }
        try {
          const targetCollection = role === 'student' ? 'studentProfiles' : 'users'
          await updateDoc(doc(db, targetCollection, user.uid), {
            geo: rounded,
            updatedAt: serverTimestamp(),
          })
          await refreshProfile()
          setGeoSaved(true)
        } catch {
          // Silent on failure, city table remains the fallback
        } finally {
          setLocating(false)
        }
      },
      () => {
        setLocating(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    )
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
      <div className="flex flex-col text-start">
        <header className="sticky top-[53px] md:top-0 z-20 flex h-[53px] items-center justify-between gap-2 border-b border-hairline bg-canvas/95 px-4 backdrop-blur-sm">
          <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text">
            {t('account.title')}
          </h1>
          <span className="inline-flex h-6 shrink-0 items-center rounded-pill border border-hairline dark:border-hairline-strong px-3 text-xs font-semibold text-ink-text">
            {role === 'student' ? t('common.roleStudent') : t('common.rolePatient')}
          </span>
        </header>

        <section className="border-b border-hairline px-4 py-4">
          <form onSubmit={handleSave} noValidate className="flex flex-col gap-4">
            <AvatarPicker
              value={avatar}
              name={name}
              disabled={saving}
              onCompressingChange={setCompressingAvatar}
              onChange={(nextAvatar) => {
                setAvatar(nextAvatar)
                setSaved(false)
              }}
            />

            <TextField
              label={t('register.fullName')}
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setSaved(false)
              }}
              error={fieldErrors.name}
              disabled={saving}
            />

            <TextField
              label={t('register.phone')}
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                setSaved(false)
              }}
              error={fieldErrors.phone}
              disabled={saving}
            />

            <SelectField
              label={t('register.city')}
              value={city}
              onChange={(e) => {
                setCity(e.target.value)
                setSaved(false)
              }}
              error={fieldErrors.city}
              disabled={saving}
            >
              <option value="">{t('register.chooseCity')}</option>
              {CITIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {t(`city.${item.value}`)}
                </option>
              ))}
            </SelectField>

            {role === 'patient' && (
              <TextField
                label={t('newCase.area')}
                type="text"
                maxLength={40}
                placeholder={t('newCase.areaPlaceholder')}
                helper={t('newCase.areaHelper')}
                value={area}
                onChange={(e) => {
                  setArea(e.target.value)
                  setSaved(false)
                }}
                error={fieldErrors.area}
                disabled={saving}
              />
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                loading={locating}
                disabled={saving}
                onClick={handleLocate}
              >
                {t('newCase.useLocation')}
              </Button>
              {geoSaved && (
                <span className="text-xs leading-[1.6] font-medium text-ink-muted">
                  {t('newCase.locationSaved')}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor={bioId}
                className="text-sm leading-[1.7] font-semibold text-ink-text text-start"
              >
                {t('account.bio')}
              </label>
              <textarea
                id={bioId}
                disabled={saving}
                placeholder={t('account.bioPlaceholder')}
                value={bio}
                onChange={(e) => {
                  setBio(e.target.value)
                  setSaved(false)
                }}
                aria-invalid={Boolean(fieldErrors.bio) || undefined}
                aria-describedby={fieldErrors.bio ? bioMessageId : undefined}
                className={`min-h-[120px] w-full resize-none rounded-xl border bg-surface px-3 py-3 text-base leading-[1.7] text-ink-text text-start placeholder:text-ink-subtle transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-hairline-strong focus:ring-2 focus:ring-focus/20 focus:outline-none disabled:bg-skeleton disabled:text-ink-muted disabled:cursor-not-allowed ${
                  fieldErrors.bio ? 'border-danger' : 'border-hairline'
                }`}
              />
              <div className="flex items-start justify-between gap-2">
                {fieldErrors.bio ? (
                  <p
                    id={bioMessageId}
                    role="alert"
                    className="text-xs leading-[1.6] font-medium text-danger text-start"
                  >
                    {fieldErrors.bio}
                  </p>
                ) : (
                  <span />
                )}
                <p className="shrink-0 text-xs leading-[1.6] font-medium text-ink-muted">
                  {bio.length}/160
                </p>
              </div>
            </div>

            {role === 'student' && (
              <>
                <TextField
                  label={t('register.university')}
                  type="text"
                  value={university}
                  onChange={(e) => {
                    setUniversity(e.target.value)
                    setSaved(false)
                  }}
                  error={fieldErrors.university}
                  disabled={saving}
                />

                <TextField
                  label={t('register.faculty')}
                  type="text"
                  value={faculty}
                  onChange={(e) => {
                    setFaculty(e.target.value)
                    setSaved(false)
                  }}
                  error={fieldErrors.faculty}
                  disabled={saving}
                />

                <SelectField
                  label={t('register.studyYear')}
                  value={year}
                  onChange={(e) => {
                    setYear(e.target.value)
                    setSaved(false)
                  }}
                  error={fieldErrors.year}
                  disabled={saving}
                >
                  <option value="">{t('register.chooseStudyYear')}</option>
                  {STUDY_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {t(`common.studyYear.${y}`)}
                    </option>
                  ))}
                </SelectField>

                <ServiceAreasEditor
                  value={areas}
                  onChange={(next) => {
                    setAreas(next)
                    setSaved(false)
                  }}
                  disabled={saving}
                  error={fieldErrors.serviceAreas}
                />
              </>
            )}

            <FormError message={saveError} />

            {saved && (
              <p
                role="status"
                aria-live="polite"
                className="text-sm font-semibold text-success"
              >
                {t('common.saved')}
              </p>
            )}

            <div>
              <Button
                type="submit"
                loading={saving}
                disabled={!isDirty || compressingAvatar}
                className="w-full md:w-auto"
              >
                {t('common.save')}
              </Button>
            </div>
          </form>
        </section>

        <section className="flex flex-col gap-3 border-b border-hairline px-4 py-4">
          <h2 className="text-[20px] leading-6 font-bold text-ink-text">{t('account.appearance')}</h2>
          <div
            role="radiogroup"
            aria-label={t('account.appearance')}
            className="inline-flex w-full rounded-pill border border-hairline bg-skeleton p-1 sm:w-auto"
          >
            {[
              { value: 'light', label: t('account.themeLight') },
              { value: 'dark', label: t('account.themeDark') },
              { value: 'system', label: t('account.themeSystem') },
            ].map((opt) => {
              const active = themeChoice === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTheme(opt.value)}
                  className={`flex-1 cursor-pointer rounded-pill px-4 h-9 text-sm font-semibold transition-[background-color,color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 sm:flex-none ${
                    active
                      ? 'bg-surface text-ink-text'
                      : 'text-ink-muted hover:text-ink-text'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </section>

        <section className="flex flex-col gap-3 border-b border-hairline px-4 py-4">
          <h2 className="text-[20px] leading-6 font-bold text-ink-text">{t('account.language')}</h2>
          <div
            role="radiogroup"
            aria-label={t('account.language')}
            className="inline-flex w-full rounded-pill border border-hairline bg-skeleton p-1 sm:w-auto"
          >
            {[
              { value: 'ar', label: t('account.langAr') },
              { value: 'en', label: t('account.langEn') },
            ].map((opt) => {
              const active = lang === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setLang(opt.value)}
                  className={`flex-1 cursor-pointer rounded-pill px-4 h-9 text-sm font-semibold transition-[background-color,color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 sm:flex-none ${
                    active
                      ? 'bg-surface text-ink-text'
                      : 'text-ink-muted hover:text-ink-text'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </section>

        <div className="px-4 py-4">
          <Button
            variant="secondary"
            loading={signingOut}
            onClick={handleSignOut}
          >
            {t('account.signOut')}
          </Button>
        </div>
      </div>
    </AppShell>
  )
}
