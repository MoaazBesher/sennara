import { useEffect, useRef } from 'react'
import { NavLink } from 'react-router-dom'
import { useLang } from '../i18n'

export default function TopTabs({ items }) {
  const { t } = useLang()
  const navRef = useRef(null)

  useEffect(() => {
    const activeEl = navRef.current?.querySelector('[aria-current="page"]')
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [])

  return (
    <div className="hidden md:block">
      <nav
        ref={navRef}
        aria-label={t('nav.ariaMain')}
        className="mx-auto flex w-full max-w-[1120px] items-stretch gap-1 overflow-x-auto px-6"
      >
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex h-12 shrink-0 items-center gap-2 border-b-2 px-4 text-[15px] transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${
                  isActive
                    ? 'border-ink-text font-bold text-ink-text'
                    : 'border-transparent font-medium text-ink-muted hover:bg-hover-overlay hover:text-ink-text'
                }`
              }
            >
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
