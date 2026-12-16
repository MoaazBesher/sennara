import { ClipboardList, Inbox, LayoutGrid, LogOut, Megaphone, MessageSquare, PlusCircle, User, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Avatar from './Avatar'
import BottomNav from './BottomNav'
import Logo from './Logo'
import TopTabs from './TopTabs'

const PATIENT_NAV = [
  { to: '/dashboard', label: 'حالاتي', icon: ClipboardList },
  { to: '/offers', label: 'الطلبة', icon: Users },
  { to: '/cases/new', label: 'حالة جديدة', icon: PlusCircle },
  { to: '/chats', label: 'محادثاتي', icon: MessageSquare },
  { to: '/account', label: 'حسابي', icon: User },
]

const STUDENT_NAV = [
  { to: '/cases', label: 'الحالات', icon: LayoutGrid },
  { to: '/offer', label: 'عرضي', icon: Megaphone },
  { to: '/requests', label: 'طلباتي', icon: Inbox },
  { to: '/chats', label: 'محادثاتي', icon: MessageSquare },
  { to: '/account', label: 'حسابي', icon: User },
]

export default function AppShell({ children }) {
  const navigate = useNavigate()
  const { profile, studentProfile, role, signOut } = useAuth()

  const navItems = role === 'student' ? STUDENT_NAV : PATIENT_NAV
  const homePath = role === 'student' ? '/cases' : '/dashboard'
  const displayName = profile?.name || ''
  const avatarSrc = role === 'student' ? studentProfile?.avatar : profile?.avatar
  const roleLabel = role === 'student' ? 'طالب' : 'مريض'

  async function handleSignOut() {
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-hairline bg-surface">
        <div className="mx-auto flex h-14 w-full max-w-[1120px] items-center justify-between px-4 md:h-16 md:px-6">
          <Link
            to={homePath}
            className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <Logo />
          </Link>

          <div className="flex items-center gap-2">
            <span className="max-w-[120px] truncate text-sm font-semibold text-ink-text md:max-w-none">
              {displayName}
            </span>

            {role && (
              <span className="hidden h-6 items-center rounded-pill border border-hairline px-3 text-xs font-semibold text-ink-text sm:inline-flex">
                {roleLabel}
              </span>
            )}

            <Avatar src={avatarSrc} name={displayName} size={32} />

            <button
              type="button"
              onClick={handleSignOut}
              aria-label="تسجيل الخروج"
              className="flex h-11 w-11 min-h-11 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-[background-color,color] duration-150 ease-out motion-reduce:transition-none hover:bg-hover-overlay hover:text-ink-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        <TopTabs items={navItems} />
      </header>

      <main className="mx-auto w-full max-w-[640px] px-4 py-4 pb-24 md:max-w-[680px] md:px-6 md:py-6 md:pb-6">
        {children}
      </main>

      <BottomNav items={navItems} />
    </div>
  )
}
