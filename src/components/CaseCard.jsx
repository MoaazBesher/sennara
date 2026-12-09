import { Link, useNavigate } from 'react-router-dom'
import { CASE_TYPES } from '../lib/constants'
import { timeAgo } from '../lib/format'
import CasePhotos from './CasePhotos'

const STATUS_BADGES = {
  open: { label: 'مفتوحة', className: 'bg-success-bg text-success' },
  matched: { label: 'تم التطابق', className: 'bg-brand-100 text-brand-800' },
  in_treatment: { label: 'تحت العلاج', className: 'bg-warning-bg text-warning' },
  closed: { label: 'مغلقة', className: 'bg-sunken text-muted' },
}

export default function CaseCard({
  caseItem,
  variant = 'feed',
  isRequested = false,
  requestStatus = '',
}) {
  const navigate = useNavigate()
  const statusInfo = STATUS_BADGES[caseItem.status] || STATUS_BADGES.open
  const caseTypeInfo = CASE_TYPES.find((t) => t.value === caseItem.caseType)
  const caseTypeLabel = caseTypeInfo ? caseTypeInfo.label : caseItem.caseType
  const metaText = `${caseItem.city} · ${caseItem.area} · ${timeAgo(caseItem.createdAt)}`

  const isRejected = requestStatus === 'rejected'
  const isBlocked = isRequested || isRejected

  function handleActionClick(e) {
    e.preventDefault()
    e.stopPropagation()
    if (!isBlocked) {
      navigate(`/cases/${caseItem.id}`)
    }
  }

  return (
    // Use an overlay Link instead of wrapping the inner button in <a> to keep HTML valid and click targets unambiguous.
    <div className="relative rounded-2xl">
      <article className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow duration-150 ease-out motion-reduce:transition-none md:hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)]">
        <div className="flex items-start justify-between gap-2">
          {variant === 'feed' ? (
            <div className="flex min-w-0 items-center gap-2">
              <div
                aria-hidden="true"
                className="h-10 w-10 shrink-0 rounded-full bg-sunken"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink text-start">
                  حالة مجهولة
                </p>
                <p className="truncate text-xs leading-[1.6] font-medium text-muted text-start">
                  {metaText}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs leading-[1.6] font-medium text-muted text-start">
              {metaText}
            </p>
          )}

          <span
            className={`inline-flex h-6 shrink-0 items-center rounded-full px-3 text-xs font-semibold ${statusInfo.className}`}
          >
            {statusInfo.label}
          </span>
        </div>

        <h3 className="line-clamp-2 text-lg leading-[1.5] font-semibold text-ink text-start">
          {caseItem.title}
        </h3>

        <p className="line-clamp-3 text-sm leading-[1.7] text-muted text-start">
          {caseItem.description}
        </p>

        <CasePhotos
          photos={caseItem.photos}
          title={caseItem.title}
          variant="card"
        />

        <div className="flex items-center justify-between gap-2 pt-2">
          <span className="inline-flex h-6 items-center rounded-full bg-brand-50 px-3 text-xs font-semibold text-brand-800">
            {caseTypeLabel}
          </span>

          {variant === 'feed' && (
            <button
              type="button"
              disabled={isBlocked}
              onClick={handleActionClick}
              className={`relative z-10 inline-flex h-9 items-center justify-center rounded-xl px-3 text-sm font-semibold transition-[background-color,opacity] duration-150 ease-out disabled:cursor-not-allowed ${
                isRejected
                  ? 'bg-sunken text-muted'
                  : 'bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900 disabled:opacity-50'
              }`}
            >
              {isRejected ? 'اترفض' : isRequested ? 'تم الطلب' : 'اطلب الحالة'}
            </button>
          )}
        </div>
      </article>

      <Link
        to={`/cases/${caseItem.id}`}
        aria-label={caseItem.title}
        className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
      />
    </div>
  )
}
