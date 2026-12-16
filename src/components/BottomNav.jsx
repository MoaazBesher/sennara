import { NavLink } from 'react-router-dom'
import { useLang } from '../i18n'

export default function BottomNav({ items }) {
  const { t } = useLang()
  return (
    <nav
      aria-label={t('nav.ariaMain')}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="flex items-center justify-around">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex h-16 flex-1 flex-col items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${
                  isActive
                    ? 'font-bold text-ink-text'
                    : 'font-medium text-ink-muted'
                }`
              }
            >
              <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
              <span className="text-xs leading-[1.2]">{item.label}</span>
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}
