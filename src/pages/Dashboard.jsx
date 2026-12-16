import { useEffect, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import CaseCard from '../components/CaseCard'
import CaseCardSkeleton from '../components/CaseCardSkeleton'
import FormError from '../components/FormError'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { listMyCases } from '../lib/cases'
import { toArabicError } from '../lib/errors'
import { listPatientReviews } from '../lib/reviews'

export default function Dashboard() {
  const { user } = useAuth()
  const { t } = useLang()
  const [cases, setCases] = useState([])
  const [reviewedCaseIds, setReviewedCaseIds] = useState(() => new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function fetchCases() {
      if (!user?.uid) return
      setLoading(true)
      setError('')
      try {
        const [items, reviews] = await Promise.all([
          listMyCases(user.uid),
          listPatientReviews(user.uid),
        ])
        if (!cancelled) {
          setCases(items)
          setReviewedCaseIds(new Set(reviews.map((r) => r.caseId)))
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load patient cases:', err)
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

    fetchCases()
    return () => {
      cancelled = true
    }
  }, [user?.uid])

  return (
    <AppShell>
      <div className="flex flex-col">
        <div className="sticky top-[53px] z-20 flex h-[53px] items-center justify-between gap-4 border-b border-hairline bg-canvas px-4 md:top-0">
          <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text text-start">
            {t('dashboard.title')}
          </h1>
          <Link
            to="/cases/new"
            className="inline-flex h-9 min-h-9 items-center justify-center rounded-pill bg-ink px-4 text-[15px] font-bold text-canvas transition-[background-color] duration-150 ease-out hover:bg-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            {t('dashboard.newCase')}
          </Link>
        </div>

        <FormError message={error} />

        {loading ? (
          <div className="flex flex-col">
            <CaseCardSkeleton />
            <CaseCardSkeleton />
            <CaseCardSkeleton />
          </div>
        ) : cases.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-skeleton text-ink-text">
              <ClipboardList size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-ink-text">
              {t('dashboard.empty')}
            </p>
            <Link
              to="/cases/new"
              className="mt-2 inline-flex h-11 min-h-11 items-center justify-center rounded-pill border border-hairline bg-transparent px-4 text-[15px] font-semibold text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {t('dashboard.newCase')}
            </Link>
          </div>
        ) : (
          <div className="flex flex-col">
            {cases.map((item) => {
              const needsReview =
                item.status === 'closed' &&
                Boolean(item.acceptedStudentId) &&
                !reviewedCaseIds.has(item.id)

              return (
                <div key={item.id} className="flex flex-col">
                  <CaseCard caseItem={item} variant="owner" />
                  {needsReview && (
                    <div className="flex justify-end border-b border-hairline px-4 py-2">
                      <Link
                        to={`/cases/${item.id}`}
                        className="inline-flex h-9 min-h-9 items-center justify-center rounded-pill border border-hairline bg-transparent px-4 text-[15px] font-semibold text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
                      >
                        {t('dashboard.rateStudent')}
                      </Link>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </AppShell>
  )
}
