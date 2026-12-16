import { Inbox, MessageSquare, SendHorizontal } from 'lucide-react'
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
  const metaText = `${t(`city.${caseItem.city}`)} · ${caseItem.area} · ${timeAgo(caseItem.createdAt, lang)} · ${caseTypeLabel}`

  const isRejected = requestStatus === 'rejected'
  const isBlocked = isRequested || isRejected
  const hasChat =
    caseItem.status === 'matched' || caseItem.status === 'in_treatment'

  function handleActionClick(e) {
    e.preventDefault()
    e.stopPropagation()
    if (!isBlocked) {
      navigate(`/cases/${caseItem.id}`)
    }
  }

  function handleChatClick(e) {
    e.preventDefault()
    e.stopPropagation()
    navigate(`/chats/chat_${caseItem.id}`)
  }

  return (
    // Use an overlay Link instead of wrapping inner buttons in <a> to keep HTML valid and click targets unambiguous.
    <div className="relative border-b border-hairline">
      <article className="flex flex-col gap-2 px-4 py-3 text-start transition-colors duration-150 ease-out motion-reduce:transition-none md:hover:bg-card-hover">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <div
              aria-hidden="true"
              className="h-10 w-10 shrink-0 rounded-full bg-skeleton"
            />
            <div className="min-w-0">
              <p className="text-[15px] leading-5 font-bold text-ink-text text-start">
                {t('caseCard.anonymous')}
              </p>
              <p className="truncate text-[15px] leading-5 text-ink-muted text-start">
                {metaText}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex h-6 shrink-0 items-center rounded-pill px-3 text-xs font-semibold ${statusInfo.className}`}
          >
            {t(statusInfo.labelKey)}
          </span>
        </div>

        <h3 className="line-clamp-2 text-[17px] leading-6 font-bold text-ink-text text-start">
          {caseItem.title}
        </h3>

        <p
          className={`line-clamp-3 text-[15px] text-ink-text text-start ${
            lang === 'en' ? 'leading-5' : 'leading-6'
          }`}
        >
          {caseItem.description}
        </p>

        <CasePhotos photos={caseItem.photos} title={caseItem.title} />

        <div className="flex items-center justify-between gap-2 pt-1">
          {variant === 'feed' && (
            <button
              type="button"
              disabled={isBlocked}
              onClick={handleActionClick}
              className={`relative z-10 inline-flex items-center gap-1.5 rounded-pill px-2 py-1 text-[13px] font-medium transition-colors duration-150 ease-out disabled:cursor-not-allowed ${
                isBlocked
                  ? 'text-ink-subtle'
                  : 'cursor-pointer text-ink-muted hover:bg-hover-overlay hover:text-ink-text'
              }`}
            >
              <SendHorizontal size={18} strokeWidth={1.75} aria-hidden="true" className="rtl:rotate-180" />
              <span>
                {isRejected
                  ? t('caseCard.rejected')
                  : isRequested
                    ? t('caseCard.requested')
                    : t('caseCard.request')}
              </span>
            </button>
          )}

          <span className="inline-flex items-center gap-1.5 px-2 py-1 text-[13px] text-ink-muted">
            <Inbox size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>{Number(caseItem.requestCount ?? 0)}</span>
          </span>

          {hasChat && (
            <button
              type="button"
              onClick={handleChatClick}
              className="relative z-10 inline-flex cursor-pointer items-center gap-1.5 rounded-pill px-2 py-1 text-[13px] font-medium text-ink-muted transition-colors duration-150 ease-out hover:bg-hover-overlay hover:text-ink-text"
            >
              <MessageSquare size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{t('caseDetail.openChat')}</span>
            </button>
          )}
        </div>
      </article>

      <Link
        to={`/cases/${caseItem.id}`}
        aria-label={caseItem.title}
        className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset"
      />
    </div>
  )
}
