import { Link } from 'react-router-dom'
import { useLang } from '../i18n'
import { timeAgo } from '../lib/format'

export default function ChatListItem({ chat, currentUid, caseTitle, isUnread }) {
  const { lang, t } = useLang()
  const otherId =
    Array.isArray(chat.participants) &&
    chat.participants.find((pid) => pid !== currentUid)
  const otherName =
    (otherId && chat.participantNames?.[otherId]) || t('chats.defaultOther')
  const hasPreview = Boolean(chat.lastMessage)

  return (
    <Link
      to={`/chats/${chat.id}`}
      className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
    >
      <article className="flex items-start justify-between gap-2 border-b border-hairline px-4 py-3 text-start transition-colors duration-150 ease-out motion-reduce:transition-none hover:bg-hover-overlay">
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="truncate text-[15px] font-bold text-ink-text">
              {otherName}
            </h2>
            <span className="shrink-0 text-[13px] font-medium text-ink-muted">
              {timeAgo(chat.lastMessageAt, lang)}
            </span>
          </div>

          {caseTitle && (
            <p className="truncate text-[13px] font-medium text-ink-muted">
              {caseTitle}
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <p
              className={`line-clamp-1 text-[15px] ${
                lang === 'ar' ? 'leading-6' : 'leading-5'
              } ${
                hasPreview ? 'text-ink-text' : 'text-ink-muted'
              }`}
            >
              {hasPreview ? chat.lastMessage : t('chats.startChat')}
            </p>

            {isUnread && (
              <span
                aria-label={t('chats.unreadLabel')}
                className="h-2 w-2 shrink-0 rounded-full bg-ink"
              />
            )}
          </div>
        </div>
      </article>
    </Link>
  )
}
