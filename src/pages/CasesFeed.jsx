import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import CaseCard from '../components/CaseCard'
import CaseCardSkeleton from '../components/CaseCardSkeleton'
import FormError from '../components/FormError'
import SelectField from '../components/SelectField'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
import { listOpenCases } from '../lib/cases'
import { CASE_TYPES, CITIES } from '../lib/constants'
import { toArabicError } from '../lib/errors'
import { caseInAreas } from '../lib/format'
import { listStudentRequests } from '../lib/requests'

export default function CasesFeed() {
  const { user, profile } = useAuth()
  const serviceAreas = profile?.serviceAreas
  const hasAreas = Array.isArray(serviceAreas) && serviceAreas.length > 0

  const [cases, setCases] = useState([])
  const [requestStatusByCase, setRequestStatusByCase] = useState({})
  const [cursor, setCursor] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  const [showAll, setShowAll] = useState(false)
  const [selectedType, setSelectedType] = useState('')
  const [selectedCity, setSelectedCity] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase())
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let cancelled = false

    async function loadInitial() {
      setLoading(true)
      setError('')
      try {
        const [res, myReqs] = await Promise.all([
          listOpenCases(null),
          user?.uid ? listStudentRequests(user.uid) : Promise.resolve([]),
        ])
        if (!cancelled) {
          setCases(res.items)
          setCursor(res.lastDoc)
          setHasMore(res.hasMore)
          // Track active (pending/accepted) and rejected requests separately so rejected cases show اترفض instead of تم الطلب.
          const statusMap = {}
          for (const r of myReqs) {
            if (
              r.status === 'pending' ||
              r.status === 'accepted' ||
              r.status === 'rejected'
            ) {
              statusMap[r.caseId] = r.status
            }
          }
          setRequestStatusByCase(statusMap)
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load open cases:', err)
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

    loadInitial()
    return () => {
      cancelled = true
    }
  }, [user?.uid])

  async function handleLoadMore() {
    if (!cursor || loadingMore) return
    setLoadingMore(true)
    setError('')
    try {
      const res = await listOpenCases(cursor)
      setCases((prev) => [...prev, ...res.items])
      setCursor(res.lastDoc)
      setHasMore(res.hasMore)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to load more cases:', err)
      }
      setError(toArabicError(err))
    } finally {
      setLoadingMore(false)
    }
  }

  function clearFilters() {
    setSelectedType('')
    setSelectedCity('')
    setSearchInput('')
    setDebouncedSearch('')
    setShowAll(false)
  }

  const isFiltered = Boolean(
    selectedType || selectedCity || debouncedSearch || (hasAreas && showAll)
  )

  // Filters, search, and the area filter all run on the loaded set on the client:
  // Firestore has no full-text search, and this keeps every filter consistent with
  // what the student can actually see.
  const filteredCases = useMemo(() => {
    return cases.filter((item) => {
      if (hasAreas && !showAll && !caseInAreas(item, serviceAreas)) {
        return false
      }
      if (selectedType && item.caseType !== selectedType) {
        return false
      }
      if (selectedCity && item.city !== selectedCity) {
        return false
      }
      if (debouncedSearch) {
        const titleMatch = String(item.title || '').toLowerCase().includes(debouncedSearch)
        const descMatch = String(item.description || '').toLowerCase().includes(debouncedSearch)
        if (!titleMatch && !descMatch) {
          return false
        }
      }
      return true
    })
  }, [cases, hasAreas, showAll, serviceAreas, selectedType, selectedCity, debouncedSearch])

  return (
    <AppShell>
      <div className="flex flex-col gap-4 text-start">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl leading-[1.4] font-bold text-ink">
            الحالات المتاحة
          </h1>
          <p className="text-sm leading-[1.7] text-muted">
            حالات مريض محتاجة طالب. الاسم مخفي لحد ما المريض يختار.
          </p>
        </div>

        {!hasAreas ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-body">
            <span>محددتش مناطق خدمتك لسه، فبتشوف كل الحالات.</span>
            <Link
              to="/account"
              className="shrink-0 font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              تعديل
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-body">
              <div className="flex flex-wrap items-center gap-2">
                <span>بتشوف حالات في: {serviceAreas.join('، ')}</span>
                <Link
                  to="/account"
                  className="font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                >
                  تعديل
                </Link>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-ink">
                  عرض كل الحالات
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showAll}
                  aria-label="عرض كل الحالات"
                  onClick={() => setShowAll((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${
                    showAll ? 'bg-brand-700' : 'bg-line'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-5 w-5 rounded-full bg-surface transition-transform duration-150 ease-out motion-reduce:transition-none ${
                      showAll ? '-translate-x-5' : '-translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>

            {showAll && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-body">
                <span>بتشوف كل الحالات المتاحة في كل المناطق.</span>
                <Link
                  to="/account"
                  className="shrink-0 font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                >
                  تعديل
                </Link>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={selectedType === ''}
            onClick={() => setSelectedType('')}
            className={`min-h-11 cursor-pointer rounded-full border px-3 text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${
              selectedType === ''
                ? 'border-brand-700 bg-brand-50 text-brand-800'
                : 'border-line bg-surface text-body hover:bg-sunken'
            }`}
          >
            كل الأنواع
          </button>
          {CASE_TYPES.map((item) => {
            const active = selectedType === item.value
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedType(item.value)}
                className={`min-h-11 cursor-pointer rounded-full border px-3 text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${
                  active
                    ? 'border-brand-700 bg-brand-50 text-brand-800'
                    : 'border-line bg-surface text-body hover:bg-sunken'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <SelectField
            label="المدينة"
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
          >
            <option value="">كل المدن</option>
            {CITIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </SelectField>

          <TextField
            label="بحث"
            type="search"
            placeholder="ابحث في العنوان أو الوصف"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        {isFiltered && (
          <div className="flex justify-start">
            <Button variant="ghost" onClick={clearFilters}>
              مسح الفلاتر
            </Button>
          </div>
        )}

        <FormError message={error} />

        {loading ? (
          <div className="flex flex-col gap-4">
            <CaseCardSkeleton />
            <CaseCardSkeleton />
            <CaseCardSkeleton />
          </div>
        ) : cases.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <Search size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-ink">
              لسه مفيش حالات متاحة. ارجع بعد شوية.
            </p>
          </div>
        ) : filteredCases.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <Search size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-ink">
              مفيش حالات بالمواصفات دي. جرّب تشيل فلتر.
            </p>
            <Button variant="secondary" onClick={clearFilters} className="mt-2">
              مسح الفلاتر
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filteredCases.map((item) => {
              const reqStatus = requestStatusByCase[item.id] || ''
              return (
                <CaseCard
                  key={item.id}
                  caseItem={item}
                  variant="feed"
                  isRequested={
                    reqStatus === 'pending' || reqStatus === 'accepted'
                  }
                  requestStatus={reqStatus}
                />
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
