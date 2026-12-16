import { useEffect, useState } from 'react'
import { ClipboardList, Inbox, LayoutGrid, LogOut, Megaphone, MessageSquare, Moon, PlusCircle, Sun, User, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { getTheme, resolveIsDark, setTheme, subscribeTheme } from '../lib/theme'
import Avatar from './Avatar'
import BottomNav from './BottomNav'
import Logo from './Logo'
import NavRail from './NavRail'

const PATIENT_NAV = [
  { to: '/dashboard', labelKey: 'nav.patient.dashboard', icon: ClipboardList },
  { to: '/offers', labelKey: 'nav.patient.offers', icon: Users },
  { to: '/cases/new', labelKey: 'nav.patient.newCase', icon: PlusCircle },
  { to: '/chats', labelKey: 'nav.patient.chats', icon: MessageSquare },
  { to: '/account', labelKey: 'nav.patient.account', icon: User },
]

const STUDENT_NAV = [
  { to: '/cases', labelKey: 'nav.student.cases', icon: LayoutGrid },
  { to: '/offer', labelKey: 'nav.student.offer', icon: Megaphone },
  { to: '/requests', labelKey: 'nav.student.requests', icon: Inbox },
  { to: '/chats', labelKey: 'nav.student.chats', icon: MessageSquare },
  { to: '/account', labelKey: 'nav.student.account', icon: User },
]

export default function AppShell({ children }) {
  const navigate = useNavigate()
  const { profile, studentProfile, role, signOut } = useAuth()
  const { t } = useLang()
  const [isDark, setIsDark] = useState(() => resolveIsDark(getTheme()))

  useEffect(() => {
    return subscribeTheme((_, dark) => {
      setIsDark(dark)
    })
  }, [])

  function handleToggleTheme() {
    setTheme(isDark ? 'light' : 'dark')
  }

  const rawNavItems = role === 'student' ? STUDENT_NAV : PATIENT_NAV
  const navItems = rawNavItems.map((item) => ({
    ...item,
    label: t(item.labelKey),
  }))
  const homePath = role === 'student' ? '/cases' : '/dashboard'
  const displayName = profile?.name || ''
  const avatarSrc = role === 'student' ? studentProfile?.avatar : profile?.avatar
  const themeAriaLabel = isDark ? t('shell.themeToLight') : t('shell.themeToDark')
  const signOutAriaLabel = t('shell.signOut')

  async function handleSignOut() {
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-30 border-b border-hairline bg-canvas md:hidden">
        <div className="flex h-[53px] items-center justify-between px-4">
          <Link
            to={homePath}
            className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <Logo />
          </Link>

          <div className="flex items-center gap-1">
            <Avatar src={avatarSrc} name={displayName} size={32} />

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={themeAriaLabel}
              className="flex h-11 w-11 min-h-11 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-[background-color,color] duration-150 ease-out motion-reduce:transition-none hover:bg-hover-overlay hover:text-ink-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {isDark ? (
                <Sun size={20} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon size={20} strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              aria-label={signOutAriaLabel}
              className="flex h-11 w-11 min-h-11 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-[background-color,color] duration-150 ease-out motion-reduce:transition-none hover:bg-hover-overlay hover:text-ink-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex min-h-dvh w-full max-w-[860px] justify-center">
        <NavRail
          items={navItems}
          homePath={homePath}
          displayName={displayName}
          avatarSrc={avatarSrc}
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onSignOut={handleSignOut}
          themeAriaLabel={themeAriaLabel}
          signOutAriaLabel={signOutAriaLabel}
          navAriaLabel={t('nav.ariaMain')}
        />

        <main className="min-h-dvh w-full min-w-0 max-w-[600px] border-s border-e border-hairline pb-20 md:pb-6">
          {children}
        </main>
      </div>

      <BottomNav items={navItems} />
    </div>
  )
}
