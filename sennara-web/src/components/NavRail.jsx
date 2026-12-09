import { NavLink } from 'react-router-dom'

export default function NavRail({ items }) {
  return (
    <aside className="hidden w-[240px] shrink-0 md:block">
      <nav aria-label="التنقل الرئيسي" className="flex flex-col gap-1">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-[15px] transition-[background-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${
                  isActive
                    ? 'bg-brand-50 font-semibold text-brand-700'
                    : 'font-medium text-body hover:bg-sunken'
                }`
              }
            >
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
      </nav>
    </aside>
  )
}
