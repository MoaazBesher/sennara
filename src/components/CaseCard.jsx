import { Link, useNavigate } from 'react-router-dom'
import { useLang } from '../i18n'
import { timeAgo } from '../lib/format'
import CasePhotos from './CasePhotos'

const STATUS_BADGES = {
  open: { labelKey: 'status.open', className: 'border border-hairline dark:border-hairline-strong text-ink-text' },
  matched: { labelKey: 'status.matched', className: 'bg-skeleton text-ink-text' },
  in_treatment: { labelKey: 'status.in_treatment', className: 'bg-skeleton text-ink-text font-bold' },
  closed: { labelKey: 'status.closed', className: 'text-ink-muted' },
}

export default function CaseCard({
  caseItem,
  variant = 'feed',
  isRequested = false,
  requestStatus = '',
}) {
  const navigate = useNavigate()
  const { lang, t } = useLang()
  const statusInfo = STATUS_BADGES[caseItem.status] || STATUS_BADGES.open
  const caseTypeLabel = t(`caseType.${caseItem.caseType}`)
  const metaText = `${t(`city.${caseItem.city}`)} · ${caseItem.area} · ${timeAgo(caseItem.createdAt, lang)}`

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
      <article className="flex flex-col gap-2 rounded-2xl border border-hairline bg-surface p-4 text-start transition-colors duration-150 ease-out motion-reduce:transition-none md:hover:bg-card-hover">
        <div className="flex items-start justify-between gap-2">
          {variant === 'feed' ? (
            <div className="flex min-w-0 items-center gap-2">
              <div
                aria-hidden="true"
                className="h-10 w-10 shrink-0 rounded-full bg-skeleton"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-text text-start">
                  {t('caseCard.anonymous')}
                </p>
                <p className="truncate text-xs leading-[1.6] font-medium text-ink-muted text-start">
                  {metaText}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs leading-[1.6] font-medium text-ink-muted text-start">
              {metaText}
            </p>
          )}

          <span
            className={`inline-flex h-6 shrink-0 items-center rounded-pill px-3 text-xs font-semibold ${statusInfo.className}`}
          >
            {t(statusInfo.labelKey)}
          </span>
        </div>

        <h3 className="line-clamp-2 text-lg leading-[1.5] font-semibold text-ink-text text-start">
          {caseItem.title}
        </h3>

        <p className="line-clamp-3 text-sm leading-[1.7] text-ink-muted text-start">
          {caseItem.description}
        </p>

        <CasePhotos
          photos={caseItem.photos}
          title={caseItem.title}
          variant="card"
        />

        <div className="flex items-center justify-between gap-2 pt-2">
          <span className="inline-flex h-6 items-center rounded-pill border border-hairline dark:border-hairline-strong px-3 text-xs font-semibold text-ink-text">
            {caseTypeLabel}
          </span>

          {variant === 'feed' && (
            <button
              type="button"
              disabled={isBlocked}
              onClick={handleActionClick}
              className={`relative z-10 inline-flex h-9 items-center justify-center rounded-pill px-3 text-sm font-semibold transition-[background-color,opacity] duration-150 ease-out disabled:cursor-not-allowed ${
                isRejected
                  ? 'bg-skeleton text-ink-muted'
                  : 'bg-ink text-canvas hover:bg-cta-hover disabled:opacity-50'
              }`}
            >
              {isRejected
                ? t('caseCard.rejected')
                : isRequested
                  ? t('caseCard.requested')
                  : t('caseCard.request')}
            </button>
          )}
        </div>
      </article>

      <Link
        to={`/cases/${caseItem.id}`}
        aria-label={caseItem.title}
        className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
      />
    </div>
  )
}
