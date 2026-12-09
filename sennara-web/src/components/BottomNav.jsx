import { NavLink } from 'react-router-dom'

export default function BottomNav({ items }) {
  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="flex items-center justify-around">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex h-16 flex-1 flex-col items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${
                  isActive
                    ? 'font-semibold text-brand-700'
                    : 'font-medium text-muted'
                }`
              }
            >
              <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
              <span className="text-[11px] leading-[1.2]">{item.label}</span>
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}
