import { useEffect, useState } from 'react'
import { Inbox } from 'lucide-react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import CaseCardSkeleton from '../components/CaseCardSkeleton'
import FormError from '../components/FormError'
import { useAuth } from '../context/AuthContext'
import { toArabicError } from '../lib/errors'
import { timeAgo } from '../lib/format'
import { getCaseById, listStudentRequests } from '../lib/requests'

const REQUEST_STATUS_BADGES = {
  pending: { label: 'قيد المراجعة', className: 'bg-sunken text-muted' },
  accepted: { label: 'مقبول', className: 'bg-success-bg text-success' },
  rejected: { label: 'مرفوض', className: 'bg-danger-bg text-danger' },
  withdrawn: { label: 'ملغي', className: 'bg-sunken text-muted' },
}

const BATCH_SIZE = 20

export default function MyRequests() {
  const { user } = useAuth()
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
      <div className="flex flex-col gap-4 text-start">
        <h1 className="text-2xl leading-[1.4] font-bold text-ink">
          طلباتي
        </h1>

        <FormError message={error} />

        {loading ? (
          <div className="flex flex-col gap-4">
            <CaseCardSkeleton />
            <CaseCardSkeleton />
            <CaseCardSkeleton />
          </div>
        ) : requests.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <Inbox size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-ink">
              لسه مبعتش طلبات.
            </p>
            <Link
              to="/cases"
              className="mt-2 inline-flex h-11 min-h-11 items-center justify-center rounded-xl border border-line bg-surface px-4 text-[15px] font-semibold text-ink hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
            >
              شوف الحالات
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {visibleRequests.map((req) => {
              const caseData = casesMap[req.caseId]
              const badge =
                REQUEST_STATUS_BADGES[req.status] ||
                REQUEST_STATUS_BADGES.pending

              return (
                <Link
                  key={req.id}
                  to={`/cases/${req.caseId}`}
                  className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
                >
                  <article className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow duration-150 ease-out motion-reduce:transition-none md:hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)]">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-2 text-lg leading-[1.5] font-semibold text-ink">
                        {caseData?.title || 'حالة'}
                      </h2>
                      <span
                        className={`inline-flex h-6 shrink-0 items-center rounded-full px-3 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <p className="text-xs leading-[1.6] font-medium text-muted">
                      {caseData
                        ? `${caseData.city} · ${caseData.area} · `
                        : ''}
                      {timeAgo(req.createdAt)}
                    </p>
                  </article>
                </Link>
              )
            })}

            {hasMore && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="secondary"
                  loading={loadingMore}
                  onClick={handleLoadMore}
                >
                  تحميل المزيد
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  )
}
