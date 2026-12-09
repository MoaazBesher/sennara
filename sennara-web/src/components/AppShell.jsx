import { ClipboardList, Inbox, LayoutGrid, LogOut, MessageSquare, PlusCircle, User } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import BottomNav from './BottomNav'
import Logo from './Logo'
import NavRail from './NavRail'

const PATIENT_NAV = [
  { to: '/dashboard', label: 'حالاتي', icon: ClipboardList },
  { to: '/cases/new', label: 'حالة جديدة', icon: PlusCircle },
  { to: '/chats', label: 'محادثاتي', icon: MessageSquare },
  { to: '/account', label: 'حسابي', icon: User },
]

const STUDENT_NAV = [
  { to: '/cases', label: 'الحالات', icon: LayoutGrid },
  { to: '/requests', label: 'طلباتي', icon: Inbox },
  { to: '/chats', label: 'محادثاتي', icon: MessageSquare },
  { to: '/account', label: 'حسابي', icon: User },
]

export default function AppShell({ children }) {
  const navigate = useNavigate()
  const { profile, role, signOut } = useAuth()

  const navItems = role === 'student' ? STUDENT_NAV : PATIENT_NAV
  const homePath = role === 'student' ? '/cases' : '/dashboard'
  const displayName = profile?.name || ''
  const initial = displayName ? displayName.trim().charAt(0) : ''
  const roleLabel = role === 'student' ? 'طالب' : 'مريض'

  async function handleSignOut() {
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex h-14 w-full max-w-[1120px] items-center justify-between px-4 md:h-16 md:px-6">
          <Link
            to={homePath}
            className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
          >
            <Logo />
          </Link>

          <div className="flex items-center gap-2">
            <span className="max-w-[120px] truncate text-sm font-semibold text-ink md:max-w-none">
              {displayName}
            </span>

            {role && (
              <span className="hidden h-6 items-center rounded-full bg-brand-50 px-3 text-xs font-semibold text-brand-800 sm:inline-flex">
                {roleLabel}
              </span>
            )}

            <div
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800"
            >
              {initial}
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              aria-label="تسجيل الخروج"
              className="flex h-11 w-11 min-h-11 cursor-pointer items-center justify-center rounded-full text-muted transition-[background-color,color] duration-150 ease-out motion-reduce:transition-none hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
            >
              <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1120px] px-4 py-4 pb-24 md:flex md:items-start md:gap-6 md:px-6 md:py-6 md:pb-6">
        <NavRail items={navItems} />
        <main className="mx-auto w-full min-w-0 max-w-[680px]">{children}</main>
      </div>

      <BottomNav items={navItems} />
    </div>
  )
}
