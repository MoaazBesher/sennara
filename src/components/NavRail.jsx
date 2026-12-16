import { LogOut, Moon, Sun } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import Avatar from './Avatar'
import Logo from './Logo'

export default function NavRail({
  items,
  homePath,
  displayName,
  avatarSrc,
  isDark,
  onToggleTheme,
  onSignOut,
  themeAriaLabel,
  signOutAriaLabel,
  navAriaLabel,
}) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 flex-col justify-between px-3 py-4 md:flex">
      <div className="flex flex-col gap-2">
        <div className="px-3 py-2">
          <Link
            to={homePath}
            className="inline-flex rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <Logo />
          </Link>
        </div>

        <nav aria-label={navAriaLabel} className="flex flex-col gap-1">
          {items.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-4 rounded-pill px-3 py-3 text-[20px] leading-6 text-ink-text transition-[background-color] duration-150 ease-out motion-reduce:transition-none hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${
                    isActive ? 'font-bold' : 'font-normal'
                  }`
                }
              >
                <Icon size={26} strokeWidth={1.75} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-pill px-2 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={avatarSrc} name={displayName} size={40} />
          <span className="truncate text-[15px] font-bold text-ink-text">
            {displayName}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onToggleTheme}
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
            onClick={onSignOut}
            aria-label={signOutAriaLabel}
            className="flex h-11 w-11 min-h-11 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-[background-color,color] duration-150 ease-out motion-reduce:transition-none hover:bg-hover-overlay hover:text-ink-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  )
}
