import { Link } from 'react-router-dom'
import { timeAgo } from '../lib/format'

export default function ChatListItem({ chat, currentUid, caseTitle, isUnread }) {
  const otherId =
    Array.isArray(chat.participants) &&
    chat.participants.find((pid) => pid !== currentUid)
  const otherName =
    (otherId && chat.participantNames?.[otherId]) || 'مستخدم'
  const hasPreview = Boolean(chat.lastMessage)

  return (
    <Link
      to={`/chats/${chat.id}`}
      className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
    >
      <article className="flex items-start justify-between gap-2 rounded-2xl border border-line bg-surface p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow duration-150 ease-out motion-reduce:transition-none md:hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)]">
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="truncate text-base font-semibold text-ink">
              {otherName}
            </h2>
            <span className="shrink-0 text-xs leading-[1.6] font-medium text-muted">
              {timeAgo(chat.lastMessageAt)}
            </span>
          </div>

          {caseTitle && (
            <p className="truncate text-xs leading-[1.6] font-medium text-brand-800">
              {caseTitle}
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <p
              className={`line-clamp-1 text-sm leading-[1.7] ${
                hasPreview ? 'text-body' : 'text-muted'
              }`}
            >
              {hasPreview ? chat.lastMessage : 'ابدأ المحادثة'}
            </p>

            {isUnread && (
              <span
                aria-label="رسائل غير مقروءة"
                className="h-2 w-2 shrink-0 rounded-full bg-brand-700"
              />
            )}
          </div>
        </div>
      </article>
    </Link>
  )
}
