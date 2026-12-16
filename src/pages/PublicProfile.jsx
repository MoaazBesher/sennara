import { useEffect, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { doc, getDoc } from 'firebase/firestore'
import { Link, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Avatar from '../components/Avatar'
import FormError from '../components/FormError'
import ReviewList from '../components/ReviewList'
import StarRating from '../components/StarRating'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { toArabicError } from '../lib/errors'
import { db } from '../lib/firebase'
import { listPatientReviews, listStudentReviews } from '../lib/reviews'

const REVIEWS_PAGE_SIZE = 20

export default function PublicProfile() {
  const { studentId } = useParams()
  const { user, role } = useAuth()
  const { t } = useLang()

  const [student, setStudent] = useState(null)
  const [reviews, setReviews] = useState([])
  const [visibleCount, setVisibleCount] = useState(REVIEWS_PAGE_SIZE)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const backPath = role === 'student' ? '/cases' : '/dashboard'

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!studentId) {
        setNotFound(true)
        setLoading(false)
        return
      }

      setLoading(true)
      setError('')
      setNotFound(false)

      try {
        const snap = await getDoc(doc(db, 'studentProfiles', studentId))
        if (cancelled) return

        if (!snap.exists()) {
          setNotFound(true)
          setStudent(null)
          setReviews([])
          return
        }

        setStudent(snap.data())

        if (role === 'student' && user?.uid === studentId) {
          const allReviews = await listStudentReviews(studentId)
          if (!cancelled) {
            setReviews(allReviews)
          }
        } else if (role === 'patient' && user?.uid) {
          const myReviews = await listPatientReviews(user.uid)
          if (!cancelled) {
            setReviews(myReviews.filter((r) => r.studentId === studentId))
          }
        } else if (!cancelled) {
          setReviews([])
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load student public profile:', err)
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
  }, [studentId, role, user?.uid])

  const visibleReviews = reviews.slice(0, visibleCount)
  const hasMoreReviews = visibleCount < reviews.length

  return (
    <AppShell>
      <div className="flex flex-col text-start">
        <header className="sticky top-[53px] md:top-0 z-20 flex h-[53px] items-center gap-1 border-b border-hairline bg-canvas/95 px-2 backdrop-blur-sm">
          <Link
            to={backPath}
            aria-label={t('common.back')}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-pill text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <ChevronLeft
              size={20}
              strokeWidth={1.75}
              aria-hidden="true"
              className="rtl:rotate-180"
            />
          </Link>
          <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text">
            {student ? student.name : t('common.back')}
          </h1>
        </header>

        {loading ? (
          <div className="flex flex-col gap-4 border-b border-hairline px-4 py-4">
            <div className="flex items-center gap-4">
              <div className="h-24 w-24 shrink-0 rounded-full bg-skeleton animate-pulse" />
              <div className="flex flex-col gap-2">
                <div className="h-7 w-40 rounded-xl bg-skeleton animate-pulse" />
                <div className="h-4 w-56 rounded-xl bg-skeleton animate-pulse" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-20 rounded-xl bg-skeleton animate-pulse" />
              <div className="h-20 rounded-xl bg-skeleton animate-pulse" />
            </div>
          </div>
        ) : error ? (
          <div className="px-4 py-4">
            <FormError message={error} />
          </div>
        ) : notFound || !student ? (
          <div className="flex flex-col items-start gap-4 border-b border-hairline px-4 py-6">
            <p className="text-[15px] font-semibold text-ink-text">
              {t('publicProfile.notFound')}
            </p>
            <Link
              to={backPath}
              className="inline-flex h-11 min-h-11 items-center justify-center rounded-pill border border-hairline bg-transparent px-4 text-[15px] font-semibold text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {t('common.back')}
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-5 border-b border-hairline px-4 py-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <Avatar
                  src={student.avatar}
                  name={student.name}
                  size={96}
                />
                <div className="flex flex-col gap-1">
                  <h2 className="text-[20px] leading-6 font-bold text-ink-text">
                    {student.name}
                  </h2>
                  <p className="text-[15px] leading-5 text-ink-muted">
                    {student.faculty} · {student.university} · {t('common.year', { year: student.year })}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1 rounded-xl bg-skeleton p-4">
                  <span className="text-xs leading-[1.6] font-medium text-ink-muted">
                    {t('publicProfile.reviewedCases')}
                  </span>
                  <span className="text-xl leading-[1.45] font-bold text-ink-text">
                    {Number(student.ratingCount ?? 0)}
                  </span>
                </div>

                <div className="flex flex-col gap-1 rounded-xl bg-skeleton p-4">
                  <span className="text-xs leading-[1.6] font-medium text-ink-muted">
                    {t('publicProfile.rating')}
                  </span>
                  {Number(student.ratingCount ?? 0) > 0 ? (
                    <StarRating
                      value={Number(student.ratingAvg ?? 0)}
                      count={Number(student.ratingCount ?? 0)}
                      readOnly
                    />
                  ) : (
                    <span className="text-base leading-[1.6] font-bold text-ink-text">
                      {t('publicProfile.noRating')}
                    </span>
                  )}
                </div>
              </div>

              {Array.isArray(student.serviceAreas) &&
                student.serviceAreas.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-sm leading-[1.7] font-semibold text-ink-text">
                      {t('areas.label')}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {student.serviceAreas.map((area) => (
                        <span
                          key={area}
                          className="inline-flex h-7 items-center rounded-pill border border-hairline dark:border-hairline-strong px-3 text-xs font-semibold text-ink-text"
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

              {student.bio && (
                <p className="text-[15px] leading-6 text-ink-text whitespace-pre-line">
                  {student.bio}
                </p>
              )}
            </div>

            {visibleReviews.length > 0 && (
              <section className="flex flex-col gap-2 border-b border-hairline px-4 py-4">
                <h2 className="text-[20px] leading-6 font-bold text-ink-text">
                  {t('publicProfile.reviewsHeading')}
                </h2>
                <ReviewList
                  reviews={visibleReviews}
                  hasMore={hasMoreReviews}
                  onLoadMore={() =>
                    setVisibleCount((prev) => prev + REVIEWS_PAGE_SIZE)
                  }
                />
              </section>
            )}
          </>
        )}
      </div>
    </AppShell>
  )
}
