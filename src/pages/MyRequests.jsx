import { useEffect, useState } from 'react'
import { Inbox } from 'lucide-react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import CaseCardSkeleton from '../components/CaseCardSkeleton'
import FormError from '../components/FormError'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { toArabicError } from '../lib/errors'
import { timeAgo } from '../lib/format'
import { getCaseById, listStudentRequests } from '../lib/requests'

const REQUEST_STATUS_BADGES = {
  pending: { labelKey: 'requestStatus.pending', className: 'bg-skeleton text-ink-muted' },
  accepted: { labelKey: 'requestStatus.accepted', className: 'border border-hairline dark:border-hairline-strong text-ink-text' },
  rejected: { labelKey: 'requestStatus.rejected', className: 'text-ink-muted' },
  withdrawn: { labelKey: 'requestStatus.withdrawn', className: 'text-ink-muted' },
}

const BATCH_SIZE = 20

export default function MyRequests() {
  const { user } = useAuth()
  const { lang, t } = useLang()
  const [requests, setRequests] = useState([])
  const [casesMap, setCasesMap] = useState({})
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!user?.uid) return
      setLoading(true)
      setError('')
      try {
        const list = await listStudentRequests(user.uid)
        const firstSlice = list.slice(0, BATCH_SIZE)
        const fetchedEntries = await Promise.all(
          firstSlice.map(async (req) => {
            try {
              const c = await getCaseById(req.caseId)
              return [req.caseId, c]
            } catch {
              return [req.caseId, null]
            }
          })
        )

        if (!cancelled) {
          setRequests(list)
          setCasesMap(Object.fromEntries(fetchedEntries))
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load student requests:', err)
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

  async function handleLoadMore() {
    const nextCount = visibleCount + BATCH_SIZE
    const nextSlice = requests.slice(visibleCount, nextCount)
    const missingIds = nextSlice
      .map((r) => r.caseId)
      .filter((cid) => !(cid in casesMap))

    if (missingIds.length > 0) {
      setLoadingMore(true)
      try {
        const entries = await Promise.all(
          missingIds.map(async (cid) => {
            try {
              const c = await getCaseById(cid)
              return [cid, c]
            } catch {
              return [cid, null]
            }
          })
        )
        setCasesMap((prev) => ({ ...prev, ...Object.fromEntries(entries) }))
      } finally {
        setLoadingMore(false)
      }
    }
    setVisibleCount(nextCount)
  }

  const visibleRequests = requests.slice(0, visibleCount)
  const hasMore = visibleCount < requests.length

  return (
    <AppShell>
      <div className="flex flex-col text-start">
        <header className="sticky top-[53px] md:top-0 z-20 flex h-[53px] items-center border-b border-hairline bg-canvas/95 px-4 backdrop-blur-sm">
          <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text">
            {t('myRequests.title')}
          </h1>
        </header>

        <FormError message={error} />

        {loading ? (
          <div className="flex flex-col">
            <CaseCardSkeleton />
            <CaseCardSkeleton />
            <CaseCardSkeleton />
          </div>
        ) : requests.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-skeleton text-ink-text">
              <Inbox size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-[15px] font-semibold text-ink-text">
              {t('myRequests.empty')}
            </p>
            <Link
              to="/cases"
              className="mt-2 inline-flex h-11 min-h-11 items-center justify-center rounded-pill border border-hairline bg-transparent px-4 text-[15px] font-semibold text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {t('myRequests.browseCases')}
            </Link>
          </div>
        ) : (
          <div className="flex flex-col">
            {visibleRequests.map((req) => {
              const caseData = casesMap[req.caseId]
              const badge =
                REQUEST_STATUS_BADGES[req.status] ||
                REQUEST_STATUS_BADGES.pending

              return (
                <Link
                  key={req.id}
                  to={`/cases/${req.caseId}`}
                  className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
                >
                  <article className="flex flex-col gap-2 border-b border-hairline px-4 py-3 text-start transition-colors duration-150 ease-out motion-reduce:transition-none hover:bg-hover-overlay">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-2 text-[17px] leading-5 font-bold text-ink-text">
                        {caseData?.title || t('myRequests.fallbackTitle')}
                      </h2>
                      <span
                        className={`inline-flex h-6 shrink-0 items-center rounded-pill px-3 text-xs font-semibold ${badge.className}`}
                      >
                        {t(badge.labelKey)}
                      </span>
                    </div>

                    <p className="text-[13px] font-medium text-ink-muted">
                      {caseData
                        ? `${t(`city.${caseData.city}`)} · ${caseData.area} · `
                        : ''}
                      {timeAgo(req.createdAt, lang)}
                    </p>
                  </article>
                </Link>
              )
            })}

            {hasMore && (
              <div className="flex justify-center px-4 py-4">
                <Button
                  variant="secondary"
                  loading={loadingMore}
                  onClick={handleLoadMore}
                >
                  {t('common.loadMore')}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  )
}
