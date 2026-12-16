import { useEffect, useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import ChatListItem from '../components/ChatListItem'
import FormError from '../components/FormError'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { listMyChats } from '../lib/chat'
import { toArabicError } from '../lib/errors'
import { getCaseById } from '../lib/requests'

function toMillis(ts) {
  if (!ts) return 0
  if (typeof ts.toMillis === 'function') return ts.toMillis()
  if (typeof ts.toDate === 'function') return ts.toDate().getTime()
  return new Date(ts).getTime() || 0
}

function isChatUnread(chat, currentUid) {
  if (!chat.lastMessage || chat.lastSenderId === currentUid) {
    return false
  }
  const msgTime = toMillis(chat.lastMessageAt)
  if (!msgTime) return false
  const seenIso = localStorage.getItem(`sennara:seen:${chat.id}`)
  if (!seenIso) return true
  const seenMs = Date.parse(seenIso)
  return Number.isNaN(seenMs) ? true : msgTime > seenMs
}

export default function Chats() {
  const { user, role } = useAuth()
  const { t } = useLang()
  const [chats, setChats] = useState([])
  const [caseTitles, setCaseTitles] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!user?.uid) return
      setLoading(true)
      setError('')

      try {
        const list = await listMyChats(user.uid)
        const entries = await Promise.all(
          list.map(async (chat) => {
            try {
              const c = await getCaseById(chat.caseId)
              return [chat.caseId, c?.title || '']
            } catch {
              return [chat.caseId, '']
            }
          })
        )

        if (!cancelled) {
          setChats(list)
          setCaseTitles(Object.fromEntries(entries))
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load chats:', err)
        }
        if (!cancelled) {
          setError(toArabicError(err))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [user?.uid])

  const emptyPath = role === 'student' ? '/cases' : '/dashboard'
  const emptyCta = role === 'student' ? t('chats.emptyStudentCta') : t('chats.emptyPatientCta')

  return (
    <AppShell>
      <div className="flex flex-col text-start">
        <header className="sticky top-[53px] md:top-0 z-20 flex h-[53px] items-center border-b border-hairline bg-canvas/95 px-4 backdrop-blur-sm">
          <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text">
            {t('chats.title')}
          </h1>
        </header>

        <FormError message={error} />

        {loading ? (
          <div className="flex flex-col">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                aria-hidden="true"
                className="flex flex-col gap-2 border-b border-hairline px-4 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="h-5 w-28 rounded-xl bg-skeleton animate-pulse" />
                  <div className="h-3 w-16 rounded-xl bg-skeleton animate-pulse" />
                </div>
                <div className="h-3 w-40 rounded-xl bg-skeleton animate-pulse" />
                <div className="h-4 w-3/4 rounded-xl bg-skeleton animate-pulse" />
              </div>
            ))}
          </div>
        ) : chats.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-skeleton text-ink-text">
              <MessageSquare size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-[15px] font-semibold text-ink-text">
              {t('chats.empty')}
            </p>
            <Link
              to={emptyPath}
              className="mt-2 inline-flex h-11 min-h-11 items-center justify-center rounded-pill border border-hairline bg-transparent px-4 text-[15px] font-semibold text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {emptyCta}
            </Link>
          </div>
        ) : (
          <div className="flex flex-col">
            {chats.map((chat) => (
              <ChatListItem
                key={chat.id}
                chat={chat}
                currentUid={user.uid}
                caseTitle={caseTitles[chat.caseId] || ''}
                isUnread={isChatUnread(chat, user.uid)}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}
