import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft } from 'lucide-react'
import { doc, getDoc } from 'firebase/firestore'
import { Link, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Avatar from '../components/Avatar'
import Button from '../components/Button'
import FormError from '../components/FormError'
import MessageBubble from '../components/MessageBubble'
import MessageComposer from '../components/MessageComposer'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import {
  loadOlderMessages,
  openOrCreateChatById,
  sendMessage,
  subscribeToMessages,
} from '../lib/chat'
import { toArabicError } from '../lib/errors'
import { db } from '../lib/firebase'
import { getCaseById } from '../lib/requests'

const STATUS_BADGES = {
  open: { labelKey: 'status.open', className: 'border border-hairline dark:border-hairline-strong text-ink-text' },
  matched: { labelKey: 'status.matched', className: 'bg-skeleton text-ink-text' },
  in_treatment: { labelKey: 'status.in_treatment', className: 'bg-skeleton text-ink-text font-bold' },
  closed: { labelKey: 'status.closed', className: 'text-ink-muted' },
}

function getDayKey(ts) {
  if (!ts) return 'today'
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts)
  if (Number.isNaN(date.getTime())) return 'today'
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

function formatDayLabel(ts, t) {
  if (!ts) return t('chatRoom.today')
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts)
  if (Number.isNaN(date.getTime())) return t('chatRoom.today')

  const now = new Date()
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`
  const targetKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

  if (targetKey === todayKey) return t('chatRoom.today')
  if (targetKey === yesterdayKey) return t('chatRoom.yesterday')
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`
}

export default function ChatRoom() {
  const { chatId } = useParams()
  const { user, profile } = useAuth()
  const { t } = useLang()

  const [chat, setChat] = useState(null)
  const [caseItem, setCaseItem] = useState(null)
  const [otherAvatar, setOtherAvatar] = useState(null)
  const [unavailable, setUnavailable] = useState(false)
  const [loading, setLoading] = useState(true)

  const [liveMessages, setLiveMessages] = useState([])
  const [olderMessages, setOlderMessages] = useState([])
  const [oldestDoc, setOldestDoc] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)

  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [showNewMsgBtn, setShowNewMsgBtn] = useState(false)

  const listRef = useRef(null)
  const isNearBottomRef = useRef(true)
  const initialScrollDoneRef = useRef(false)
  const profileRef = useRef(profile)
  profileRef.current = profile

  useEffect(() => {
    let cancelled = false
    let unsubscribe = null

    async function init() {
      if (!chatId || !user?.uid) return
      setLoading(true)
      setUnavailable(false)
      initialScrollDoneRef.current = false

      try {
        const chatDoc = await openOrCreateChatById(
          chatId,
          user.uid,
          profileRef.current
        )
        if (cancelled) return
        setChat(chatDoc)
        localStorage.setItem(`sennara:seen:${chatId}`, new Date().toISOString())

        // On the patient's side, load the accepted student's avatar from studentProfiles.
        // On the student's side, never attempt to read the patient's private users doc.
        if (user.uid === chatDoc.patientId && chatDoc.studentId) {
          try {
            const studentSnap = await getDoc(
              doc(db, 'studentProfiles', chatDoc.studentId)
            )
            if (!cancelled && studentSnap.exists()) {
              setOtherAvatar(studentSnap.data()?.avatar || null)
            }
          } catch {
            // Fall back to initial letter
          }
        } else {
          setOtherAvatar(null)
        }

        try {
          const c = await getCaseById(chatDoc.caseId)
          if (!cancelled) setCaseItem(c)
        } catch (caseErr) {
          if (import.meta.env.DEV) {
            console.error('Failed to load chat case:', caseErr)
          }
        }

        unsubscribe = subscribeToMessages(
          chatId,
          ({ items, oldestDoc: nextOldest, hasMore: more }) => {
            if (cancelled) return
            setLiveMessages(items)
            setOldestDoc((prev) => prev || nextOldest)
            setHasMore(more)
            localStorage.setItem(
              `sennara:seen:${chatId}`,
              new Date().toISOString()
            )
            setLoading(false)
          },
          (subErr) => {
            if (import.meta.env.DEV) {
              console.error('Failed to subscribe to messages:', subErr)
            }
            if (!cancelled) {
              setUnavailable(true)
              setLoading(false)
            }
          }
        )
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to open chat:', err)
        }
        if (!cancelled) {
          setUnavailable(true)
          setLoading(false)
        }
      }
    }

    init()
    return () => {
      cancelled = true
      if (unsubscribe) {
        unsubscribe()
      }
    }
    // Depend only on chatId and user?.uid so profile updates in another tab do not tear down the listener.
  }, [chatId, user?.uid])

  const allMessages = useMemo(() => {
    const seenIds = new Set()
    const merged = []
    for (const msg of [...olderMessages, ...liveMessages]) {
      if (!seenIds.has(msg.id)) {
        seenIds.add(msg.id)
        merged.push(msg)
      }
    }
    return merged
  }, [olderMessages, liveMessages])

  useEffect(() => {
    const el = listRef.current
    if (!el || allMessages.length === 0) return

    if (!initialScrollDoneRef.current) {
      el.scrollTop = el.scrollHeight
      initialScrollDoneRef.current = true
      setShowNewMsgBtn(false)
      return
    }

    if (isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight
      setShowNewMsgBtn(false)
    } else {
      setShowNewMsgBtn(true)
    }
  }, [allMessages.length])

  function handleScroll() {
    const el = listRef.current
    if (!el) return
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight
    const nearBottom = distance < 120
    isNearBottomRef.current = nearBottom
    if (nearBottom) {
      setShowNewMsgBtn(false)
    }
  }

  function scrollToBottom() {
    const el = listRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
    isNearBottomRef.current = true
    setShowNewMsgBtn(false)
  }

  async function handleLoadOlder() {
    if (!oldestDoc || loadingOlder) return
    setLoadingOlder(true)
    const el = listRef.current
    const prevScrollHeight = el ? el.scrollHeight : 0

    try {
      const res = await loadOlderMessages(chatId, oldestDoc)
      setOlderMessages((prev) => [...res.items, ...prev])
      setOldestDoc(res.oldestDoc)
      setHasMore(res.hasMore)

      requestAnimationFrame(() => {
        if (el) {
          el.scrollTop = el.scrollHeight - prevScrollHeight
        }
      })
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to load older messages:', err)
      }
    } finally {
      setLoadingOlder(false)
    }
  }

  async function handleSend(text) {
    if (!user?.uid || !chatId) return false
    setSendError('')
    setSending(true)
    try {
      await sendMessage(chatId, user.uid, text)
      isNearBottomRef.current = true
      return true
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to send message:', err)
      }
      setSendError(toArabicError(err))
      return false
    } finally {
      setSending(false)
    }
  }

  const otherId =
    chat &&
    Array.isArray(chat.participants) &&
    chat.participants.find((pid) => pid !== user?.uid)
  const otherName = (otherId && chat?.participantNames?.[otherId]) || t('chats.defaultOther')
  const statusInfo = STATUS_BADGES[caseItem?.status] || STATUS_BADGES.matched

  if (unavailable) {
    return (
      <AppShell>
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-hairline bg-surface p-6 text-start">
          <p className="text-base font-semibold text-ink-text">
            {t('chatRoom.unavailable')}
          </p>
          <Link
            to="/chats"
            className="inline-flex h-11 min-h-11 items-center justify-center rounded-pill border border-hairline bg-transparent px-4 text-[15px] font-semibold text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            {t('common.back')}
          </Link>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className="flex h-[calc(100dvh-7.5rem)] flex-col overflow-hidden rounded-2xl border border-hairline bg-surface md:h-[calc(100dvh-8rem)]">
        <div className="flex flex-col gap-1 border-b border-hairline bg-surface px-4 py-3 text-start">
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/chats"
              className="inline-flex min-h-11 items-center gap-1 rounded-pill px-2 text-sm font-semibold text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <ChevronLeft
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
                className="rtl:rotate-180"
              />
              <span>{t('common.back')}</span>
            </Link>
          </div>

          {loading ? (
            <div className="flex flex-col gap-1">
              <div className="h-6 w-32 rounded-xl bg-skeleton animate-pulse" />
              <div className="h-4 w-48 rounded-xl bg-skeleton animate-pulse" />
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <Avatar src={otherAvatar} name={otherName} size={56} />
              <div className="min-w-0 flex flex-col gap-1">
                {user?.uid === chat?.patientId && otherId ? (
                  <Link
                    to={`/u/${otherId}`}
                    className="text-xl leading-[1.45] font-bold text-ink-text hover:text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {otherName}
                  </Link>
                ) : (
                  <h2 className="text-xl leading-[1.45] font-bold text-ink-text">
                    {otherName}
                  </h2>
                )}
                {caseItem && (
                  <Link
                    to={`/cases/${caseItem.id}`}
                    className="inline-flex flex-wrap items-center gap-2 text-xs leading-[1.6] font-medium text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <span className="truncate">{caseItem.title}</span>
                    <span
                      className={`inline-flex h-6 items-center rounded-pill px-3 text-xs font-semibold ${statusInfo.className}`}
                    >
                      {t(statusInfo.labelKey)}
                    </span>
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="relative flex flex-1 flex-col overflow-hidden bg-canvas">
          <div
            ref={listRef}
            onScroll={handleScroll}
            className="flex flex-1 flex-col gap-2 overflow-y-auto p-4"
          >
            {hasMore && (
              <div className="flex justify-center pb-2">
                <Button
                  variant="secondary"
                  loading={loadingOlder}
                  onClick={handleLoadOlder}
                >
                  {t('chatRoom.olderMessages')}
                </Button>
              </div>
            )}

            {loading ? (
              <div className="flex flex-col gap-2">
                <div className="h-12 w-2/3 rounded-2xl bg-skeleton animate-pulse ms-auto" />
                <div className="h-12 w-1/2 rounded-2xl bg-skeleton animate-pulse me-auto" />
                <div className="h-12 w-3/5 rounded-2xl bg-skeleton animate-pulse ms-auto" />
              </div>
            ) : allMessages.length === 0 ? (
              <div className="my-auto text-center">
                <p className="text-sm leading-[1.7] text-ink-muted">
                  {t('chatRoom.emptyMessages')}
                </p>
              </div>
            ) : (
              allMessages.map((msg, index) => {
                const prevMsg = index > 0 ? allMessages[index - 1] : null
                const showDay =
                  !prevMsg ||
                  getDayKey(prevMsg.createdAt) !== getDayKey(msg.createdAt)

                return (
                  <div key={msg.id} className="flex flex-col gap-2">
                    {showDay && (
                      <div className="my-2 flex justify-center">
                        <span className="rounded-pill bg-skeleton px-3 py-1 text-xs leading-[1.6] font-medium text-ink-muted">
                          {formatDayLabel(msg.createdAt, t)}
                        </span>
                      </div>
                    )}
                    <MessageBubble
                      message={msg}
                      isMine={msg.senderId === user?.uid}
                    />
                  </div>
                )
              })
            )}
          </div>

          {showNewMsgBtn && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
              <button
                type="button"
                onClick={scrollToBottom}
                className="pointer-events-auto inline-flex h-9 items-center gap-1 rounded-pill border border-hairline bg-ink px-3 text-xs font-semibold text-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{t('chatRoom.newMessages')}</span>
              </button>
            </div>
          )}
        </div>

        {sendError && (
          <div className="px-4 pt-2">
            <FormError message={sendError} />
          </div>
        )}

        <MessageComposer
          onSend={handleSend}
          sending={sending}
          disabled={loading}
        />
      </div>
    </AppShell>
  )
}
