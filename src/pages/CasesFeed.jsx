import { useEffect, useMemo, useRef, useState } from 'react'
import { MapPin, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import CaseCard from '../components/CaseCard'
import CaseCardSkeleton from '../components/CaseCardSkeleton'
import FormError from '../components/FormError'
import SelectField from '../components/SelectField'
import Spinner from '../components/Spinner'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
import { aiEnabled, isTaskUnsupported, rankWithAI } from '../lib/ai'
import { listOpenCases } from '../lib/cases'
import { CASE_TYPES, CITIES } from '../lib/constants'
import { toArabicError } from '../lib/errors'
import { caseInAreas } from '../lib/format'
import { MIN_MATCH_SCORE, rankCases, scoreCase } from '../lib/match'
import { listStudentRequests } from '../lib/requests'

const LOCAL_TOP_COUNT = 3
const AI_TOP_COUNT = 5
const AI_CANDIDATE_LIMIT = 8

export default function CasesFeed() {
  const { user, profile, studentProfile } = useAuth()
  const studentData = studentProfile || profile
  const serviceAreas = studentData?.serviceAreas
  const hasAreas = Array.isArray(serviceAreas) && serviceAreas.length > 0

  const [cases, setCases] = useState([])
  const [requestStatusByCase, setRequestStatusByCase] = useState({})
  const [cursor, setCursor] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  const [activeTab, setActiveTab] = useState('matched')
  const [selectedType, setSelectedType] = useState('')
  const [selectedCity, setSelectedCity] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const [aiLoading, setAiLoading] = useState(false)
  const [aiResult, setAiResult] = useState(null)
  const [aiFallback, setAiFallback] = useState(false)

  const nowRef = useRef(Date.now())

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
      nowRef.current = Date.now()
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
  }

  const isFiltered = Boolean(selectedType || selectedCity || debouncedSearch)

  // Filters, search, and the area filter all run on the loaded set on the client:
  // Firestore has no full-text search, and this keeps every filter consistent with
  // what the student can actually see.
  const baseFiltered = useMemo(() => {
    return cases.filter((item) => {
      if (selectedType && item.caseType !== selectedType) {
        return false
      }
      if (selectedCity && item.city !== selectedCity) {
        return false
      }
      if (debouncedSearch) {
        const titleMatch = String(item.title || '')
          .toLowerCase()
          .includes(debouncedSearch)
        const descMatch = String(item.description || '')
          .toLowerCase()
          .includes(debouncedSearch)
        if (!titleMatch && !descMatch) {
          return false
        }
      }
      return true
    })
  }, [cases, selectedType, selectedCity, debouncedSearch])

  // Ranking applies to the page that is loaded, not to the whole collection.
  const rankedAreaCases = useMemo(() => {
    if (!hasAreas) return []
    const areaMatched = baseFiltered.filter((item) =>
      caseInAreas(item, serviceAreas)
    )
    return rankCases(areaMatched, studentData, nowRef.current)
  }, [baseFiltered, hasAreas, serviceAreas, studentData])

  const { topCases, restCases } = useMemo(() => {
    if (aiResult) {
      const byId = new Map(rankedAreaCases.map((c) => [String(c.id), c]))
      const ordered = aiResult.order.map((id) => byId.get(id)).filter(Boolean)
      const remaining = rankedAreaCases.filter(
        (c) => !aiResult.order.includes(String(c.id))
      )
      const combined = [...ordered, ...remaining]
      return {
        topCases: combined.slice(0, AI_TOP_COUNT),
        restCases: combined.slice(AI_TOP_COUNT),
      }
    }

    const eligibleTop = rankedAreaCases
      .filter(
        (c) =>
          scoreCase(c, studentData, nowRef.current).score >= MIN_MATCH_SCORE
      )
      .slice(0, LOCAL_TOP_COUNT)
    const topIds = new Set(eligibleTop.map((c) => c.id))
    return {
      topCases: eligibleTop,
      restCases: rankedAreaCases.filter((c) => !topIds.has(c.id)),
    }
  }, [rankedAreaCases, studentData, aiResult])

  async function handleAiSort() {
    if (aiLoading || rankedAreaCases.length === 0) return
    setAiLoading(true)
    setAiFallback(false)
    const res = await rankWithAI({
      task: 'rank-cases',
      caseItem: studentData,
      students: rankedAreaCases.slice(0, AI_CANDIDATE_LIMIT),
    })
    setAiLoading(false)
    if (!res) {
      setAiFallback(true)
      return
    }
    setAiResult(res)
  }

  function renderCase(item, reason = '') {
    const reqStatus = requestStatusByCase[item.id] || ''
    return (
      <div key={item.id}>
        <CaseCard
          caseItem={item}
          variant="feed"
          isRequested={reqStatus === 'pending' || reqStatus === 'accepted'}
          requestStatus={reqStatus}
        />
        {reason && (
          <p className="mt-1 line-clamp-1 text-xs leading-[1.6] font-medium text-muted">
            {reason}
          </p>
        )}
      </div>
    )
  }

  const showAiButton =
    activeTab === 'matched' &&
    hasAreas &&
    !loading &&
    rankedAreaCases.length > 0 &&
    aiEnabled() &&
    !isTaskUnsupported('rank-cases')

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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="عرض الحالات"
            className="inline-flex w-full rounded-xl bg-sunken p-1 sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'matched'}
              onClick={() => setActiveTab('matched')}
              className={`flex-1 cursor-pointer rounded-lg px-4 h-9 text-sm font-semibold transition-[background-color,color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 sm:flex-none ${
                activeTab === 'matched'
                  ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              مناسب ليك
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => setActiveTab('all')}
              className={`flex-1 cursor-pointer rounded-lg px-4 h-9 text-sm font-semibold transition-[background-color,color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 sm:flex-none ${
                activeTab === 'all'
                  ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              الكل
            </button>
          </div>

          {showAiButton && (
            <button
              type="button"
              disabled={aiLoading}
              aria-busy={aiLoading || undefined}
              onClick={handleAiSort}
              className="inline-flex h-9 min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
            >
              {aiLoading && <Spinner size={16} />}
              <span>رتّب بالذكاء الاصطناعي</span>
            </button>
          )}
        </div>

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
        ) : activeTab === 'matched' && !hasAreas ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <MapPin size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-ink">
              محددتش مناطق خدمتك لسه
            </p>
            <p className="text-sm leading-[1.7] text-muted">
              ضف مناطق خدمتك عشان نرتبلك الحالات القريبة منك.
            </p>
            <Link
              to="/account"
              className="mt-2 inline-flex h-11 min-h-11 items-center justify-center rounded-xl border border-line bg-surface px-4 text-[15px] font-semibold text-ink hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
            >
              عدّل المناطق
            </Link>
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
        ) : activeTab === 'all' ? (
          baseFiltered.length === 0 ? (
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
              {baseFiltered.map((item) => renderCase(item))}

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
          )
        ) : rankedAreaCases.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <Search size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-ink">
              مفيش حالات بالمواصفات دي. جرّب تشيل فلتر.
            </p>
            {isFiltered && (
              <Button variant="secondary" onClick={clearFilters} className="mt-2">
                مسح الفلاتر
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col">
            {topCases.length > 0 && (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h2 className="text-[13px] font-semibold text-brand-800 text-start">
                    مناسب ليك
                  </h2>
                  {aiResult && (
                    <span className="inline-flex h-6 items-center rounded-full bg-brand-50 px-3 text-xs font-semibold text-brand-800">
                      اقتراح ذكاء اصطناعي
                    </span>
                  )}
                </div>

                {aiFallback && (
                  <p
                    role="status"
                    className="mb-2 text-xs leading-[1.6] font-medium text-muted"
                  >
                    الاقتراح الذكي مش متاح دلوقتي، دي الترتيب العادي
                  </p>
                )}

                <div className="flex flex-col gap-4">
                  {topCases.map((item) =>
                    renderCase(
                      item,
                      aiResult?.reasons?.[String(item.id)] || ''
                    )
                  )}
                </div>
              </>
            )}

            {restCases.length > 0 && (
              <>
                <h2 className="mt-6 mb-2 border-t border-line pt-4 text-[13px] font-semibold text-muted text-start">
                  باقي الحالات
                </h2>
                <div className="flex flex-col gap-4">
                  {restCases.map((item) => renderCase(item))}
                </div>
              </>
            )}

            {hasMore && (
              <div className="flex justify-center pt-4">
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
