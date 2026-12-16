import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import AiBadge from '../components/AiBadge'
import AiButton from '../components/AiButton'
import AiProgress from '../components/AiProgress'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import CaseCard from '../components/CaseCard'
import CaseCardSkeleton from '../components/CaseCardSkeleton'
import FormError from '../components/FormError'
import SelectField from '../components/SelectField'
import TextField from '../components/TextField'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import {
  aiEnabled,
  aiFallbackMessage,
  aiStatus,
  applyAiOrder,
  isTaskUnsupported,
  rankWithAI,
  subscribeAiStatus,
} from '../lib/ai'
import { listOpenCases } from '../lib/cases'
import { CASE_TYPES, CITIES } from '../lib/constants'
import { toArabicError } from '../lib/errors'
import { formatDistance } from '../lib/geo'
import {
  MIN_MATCH_SCORE,
  hasNearby,
  nearestRow,
  rankWithMatch,
  scoreCase,
} from '../lib/match'
import { listStudentRequests } from '../lib/requests'

const LOCAL_TOP_COUNT = 3
const AI_TOP_COUNT = 5
const AI_CANDIDATE_LIMIT = 8
const SLOW_DELAY_MS = 4000

function dedupeCasesById(list) {
  const seen = new Set()
  const unique = []
  for (const item of list) {
    const id = String(item?.id || '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    unique.push(item)
  }
  return unique
}

export default function CasesFeed() {
  const { user, profile, studentProfile, role } = useAuth()
  const { lang, t } = useLang()
  const studentData = studentProfile || profile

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
  const [aiSlow, setAiSlow] = useState(false)
  const [aiResultByTab, setAiResultByTab] = useState({ matched: null, all: null })
  const [aiFallbackByTab, setAiFallbackByTab] = useState({ matched: '', all: '' })
  const [aiAvail, setAiAvail] = useState(() => aiStatus())
  const slowTimerRef = useRef(null)

  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    return subscribeAiStatus(setAiAvail)
  }, [])

  useEffect(() => {
    return () => {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current)
    }
  }, [])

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
      setNow(Date.now())
      try {
        const [res, myReqs] = await Promise.all([
          listOpenCases(null),
          user?.uid ? listStudentRequests(user.uid) : Promise.resolve([]),
        ])
        if (!cancelled) {
          setCases(dedupeCasesById(res.items))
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
      setCases((prev) => dedupeCasesById([...prev, ...res.items]))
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

  // Filters and search run on the loaded set on the client:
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

  // Ranking only sees the page that is loaded, not the whole collection.
  const rankedRows = useMemo(
    () => rankWithMatch(baseFiltered, studentData, now, profile?.city),
    [baseFiltered, studentData, now, profile?.city]
  )

  const nearby = useMemo(() => hasNearby(rankedRows), [rankedRows])
  const nearest = useMemo(() => nearestRow(rankedRows), [rankedRows])

  const matchedAiResult = aiResultByTab.matched
  const allAiResult = aiResultByTab.all

  const { topRows, restRows } = useMemo(() => {
    if (rankedRows.length === 0) {
      return { topRows: [], restRows: [] }
    }
    if (!nearby) {
      return { topRows: nearest ? [nearest] : [], restRows: [] }
    }
    if (matchedAiResult) {
      const combined = applyAiOrder(rankedRows, matchedAiResult.order)
      return {
        topRows: combined.slice(0, AI_TOP_COUNT),
        restRows: combined.slice(AI_TOP_COUNT),
      }
    }

    const eligibleTop = rankedRows
      .filter((r) => r.match.score >= MIN_MATCH_SCORE)
      .slice(0, LOCAL_TOP_COUNT)
    const topIds = new Set(eligibleTop.map((r) => String(r.caseItem.id)))
    return {
      topRows: eligibleTop,
      restRows: rankedRows.filter((r) => !topIds.has(String(r.caseItem.id))),
    }
  }, [rankedRows, nearby, nearest, matchedAiResult])

  const displayedAllCases = useMemo(() => {
    if (!allAiResult) return baseFiltered
    return applyAiOrder(baseFiltered, allAiResult.order)
  }, [baseFiltered, allAiResult])

  const activeListCount =
    activeTab === 'all' ? baseFiltered.length : rankedRows.length

  async function handleAiSort() {
    const tab = activeTab
    if (aiLoading || activeListCount === 0 || !aiAvail.available) return
    setAiLoading(true)
    setAiSlow(false)
    setAiFallbackByTab((prev) => ({ ...prev, [tab]: '' }))

    if (slowTimerRef.current) clearTimeout(slowTimerRef.current)
    slowTimerRef.current = setTimeout(() => {
      setAiSlow(true)
    }, SLOW_DELAY_MS)

    try {
      const candidates =
        tab === 'all'
          ? baseFiltered.slice(0, AI_CANDIDATE_LIMIT).map((item) => ({
              ...item,
              distanceKm:
                scoreCase(item, studentData, now, profile?.city).distanceKm ?? 0,
            }))
          : rankedRows.slice(0, AI_CANDIDATE_LIMIT).map(({ caseItem, match }) => ({
              ...caseItem,
              distanceKm: match.distanceKm ?? 0,
            }))

      const res = await rankWithAI({
        task: 'rank-cases',
        caseItem: studentData || { serviceAreas: [], requiredCaseTypes: [] },
        students: candidates,
      })

      if (!res?.order) {
        setAiFallbackByTab((prev) => ({
          ...prev,
          [tab]: aiFallbackMessage(res?.errorType),
        }))
        return
      }
      setAiResultByTab((prev) => ({ ...prev, [tab]: res }))
    } finally {
      if (slowTimerRef.current) {
        clearTimeout(slowTimerRef.current)
        slowTimerRef.current = null
      }
      setAiSlow(false)
      setAiLoading(false)
    }
  }

  function handleRevertAi(tab) {
    setAiResultByTab((prev) => ({ ...prev, [tab]: null }))
    setAiFallbackByTab((prev) => ({ ...prev, [tab]: '' }))
  }

  function renderCase(item, reason = '', isAiReason = false) {
    const reqStatus = requestStatusByCase[item.id] || ''
    return (
      <div key={item.id}>
        <CaseCard
          caseItem={item}
          variant="feed"
          isRequested={reqStatus === 'pending' || reqStatus === 'accepted'}
          requestStatus={reqStatus}
        />
        {reason &&
          (isAiReason ? (
            <p className="border-b border-hairline-subtle px-4 py-1.5 inline-flex w-full items-center gap-1 line-clamp-1 text-[13px] font-medium text-ink-text">
              <Sparkles
                size={12}
                strokeWidth={1.75}
                aria-hidden="true"
                className="shrink-0 text-ink-text"
              />
              <span className="truncate">{reason}</span>
            </p>
          ) : (
            <p className="border-b border-hairline-subtle px-4 py-1.5 line-clamp-1 text-[13px] font-medium text-ink-muted">
              {reason}
            </p>
          ))}
      </div>
    )
  }

  function distanceReason(match) {
    const dist = formatDistance(match?.distanceKm, lang)
    return dist ? t('feed.distanceAway', { dist }) : ''
  }

  const showAiButton = aiEnabled() && !isTaskUnsupported('rank-cases')
  const aiButtonDisabled = loading || activeListCount === 0 || aiLoading || !aiAvail.available
  const activeFallback = aiFallbackByTab[activeTab]

  const nearestDist = formatDistance(nearest?.match?.distanceKm, lang)
  const nearestLine = nearest
    ? nearestDist
      ? t('feed.nearestFallbackWithDist', { title: nearest.caseItem.title, dist: nearestDist })
      : t('feed.nearestFallback', { title: nearest.caseItem.title })
    : ''

  return (
    <AppShell>
      <div className="flex flex-col text-start">
        <div className="sticky top-[53px] z-20 border-b border-hairline bg-canvas md:top-0">
          <div className="flex h-[53px] items-center justify-between gap-2 px-4">
            <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text">
              {t('feed.title')}
            </h1>

            {showAiButton && (
              <AiButton
                label={t('ai.feedButton')}
                running={aiLoading}
                disabled={aiButtonDisabled}
                title={activeListCount === 0 ? t('feed.aiDisabledTitle') : undefined}
                onClick={handleAiSort}
              />
            )}
          </div>

          <div
            role="tablist"
            aria-label={t('feed.tabsLabel')}
            className="flex border-t border-hairline-subtle"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'matched'}
              onClick={() => setActiveTab('matched')}
              className={`relative flex h-12 flex-1 cursor-pointer items-center justify-center text-[15px] transition-colors duration-150 ease-out hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset ${
                activeTab === 'matched'
                  ? 'font-bold text-ink-text'
                  : 'font-medium text-ink-muted'
              }`}
            >
              <span>{t('feed.tabMatched')}</span>
              {activeTab === 'matched' && (
                <span aria-hidden="true" className="absolute bottom-0 h-[2px] w-16 rounded-full bg-ink-text" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => setActiveTab('all')}
              className={`relative flex h-12 flex-1 cursor-pointer items-center justify-center text-[15px] transition-colors duration-150 ease-out hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset ${
                activeTab === 'all'
                  ? 'font-bold text-ink-text'
                  : 'font-medium text-ink-muted'
              }`}
            >
              <span>{t('feed.tabAll')}</span>
              {activeTab === 'all' && (
                <span aria-hidden="true" className="absolute bottom-0 h-[2px] w-16 rounded-full bg-ink-text" />
              )}
            </button>
          </div>
        </div>

        <AiProgress running={aiLoading} />

        <div className="flex flex-col gap-3 border-b border-hairline px-4 py-3">
          <p className="text-[13px] leading-5 text-ink-muted">
            {t('feed.subtitle')}
          </p>

          {aiLoading && (
            <p
              role="status"
              aria-live="polite"
              className="text-xs leading-[1.6] font-medium text-ink-muted"
            >
              {aiSlow
                ? `${t('ai.feedStatus')} ${t('ai.slowClause')}`
                : t('ai.feedStatus')}
            </p>
          )}

          {!loading && activeListCount === 0 && (
            <p className="text-xs leading-[1.6] font-medium text-ink-muted">
              {t('feed.noSuggestions')}
            </p>
          )}

          {activeFallback && (
            <p
              role="status"
              className="text-xs leading-[1.6] font-medium text-ink-muted"
            >
              {activeFallback}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={selectedType === ''}
              onClick={() => setSelectedType('')}
              className={`min-h-11 cursor-pointer rounded-pill border px-3 text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${
                selectedType === ''
                  ? 'border-ink bg-ink text-canvas'
                  : 'border-hairline bg-surface text-ink-text hover:bg-hover-overlay'
              }`}
            >
              {t('feed.allTypes')}
            </button>
            {CASE_TYPES.map((item) => {
              const active = selectedType === item.value
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedType(item.value)}
                  className={`min-h-11 cursor-pointer rounded-pill border px-3 text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${
                    active
                      ? 'border-ink bg-ink text-canvas'
                      : 'border-hairline bg-surface text-ink-text hover:bg-hover-overlay'
                  }`}
                >
                  {t(`caseType.${item.value}`)}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <SelectField
              label={t('feed.cityLabel')}
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
            >
              <option value="">{t('feed.allCities')}</option>
              {CITIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {t(`city.${item.value}`)}
                </option>
              ))}
            </SelectField>

            <TextField
              label={t('feed.searchLabel')}
              type="search"
              placeholder={t('feed.searchPlaceholder')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          {isFiltered && (
            <div className="flex justify-start">
              <Button variant="ghost" onClick={clearFilters}>
                {t('feed.clearFilters')}
              </Button>
            </div>
          )}

          <FormError message={error} />
        </div>

        {loading ? (
          <div className="flex flex-col">
            <CaseCardSkeleton />
            <CaseCardSkeleton />
            <CaseCardSkeleton />
          </div>
        ) : cases.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-skeleton text-ink-text">
              <Search size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-ink-text">
              {activeTab === 'matched'
                ? t('feed.emptyMatched')
                : t('feed.emptyAll')}
            </p>
            {activeTab === 'matched' && role === 'patient' && (
              <Link
                to="/cases/new"
                className="mt-2 inline-flex h-11 min-h-11 items-center justify-center rounded-pill border border-hairline bg-transparent px-4 text-[15px] font-semibold text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
              >
                {t('feed.postCase')}
              </Link>
            )}
          </div>
        ) : activeTab === 'all' ? (
          displayedAllCases.length === 0 ? (
            <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-skeleton text-ink-text">
                <Search size={24} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <p className="text-base font-semibold text-ink-text">
                {t('feed.noFilterMatches')}
              </p>
              <Button variant="secondary" onClick={clearFilters} className="mt-2">
                {t('feed.clearFilters')}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col">
              {allAiResult && (
                <div className="flex flex-wrap items-center gap-2 border-b border-hairline px-4 py-2">
                  <h2 className="text-[13px] font-semibold text-ink-text text-start">
                    {t('feed.aiOrdered')}
                  </h2>
                  <AiBadge />
                  <Button
                    variant="ghost"
                    onClick={() => handleRevertAi('all')}
                    className="h-9 min-h-9 px-2 text-sm text-ink-text"
                  >
                    {t('ai.revert')}
                  </Button>
                </div>
              )}

              <div
                className={`flex flex-col ${aiLoading ? 'opacity-60' : ''} ${
                  allAiResult ? 'ai-rise' : ''
                }`}
              >
                {displayedAllCases.map((item) => {
                  const aiReason = allAiResult?.reasons?.[String(item.id)] || ''
                  return renderCase(item, aiReason, Boolean(aiReason))
                })}
              </div>

              {allAiResult && (
                <p className="border-b border-hairline px-4 py-2 text-xs leading-[1.6] font-medium text-ink-muted">
                  {t('ai.honesty')}
                </p>
              )}

              {hasMore && (
                <div className="flex justify-center py-4">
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
          )
        ) : rankedRows.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-skeleton text-ink-text">
              <Search size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-ink-text">
              {t('feed.noFilterMatches')}
            </p>
            {isFiltered && (
              <Button variant="secondary" onClick={clearFilters} className="mt-2">
                {t('feed.clearFilters')}
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col">
            {!nearby && nearestLine && (
              <p className="border-b border-hairline px-4 py-2 text-xs leading-[1.6] font-medium text-ink-muted">
                {nearestLine}
              </p>
            )}

            {topRows.length > 0 && (
              <>
                <div className="flex flex-wrap items-center gap-2 border-b border-hairline px-4 py-2">
                  <h2 className="text-[13px] font-semibold text-ink-text text-start">
                    {matchedAiResult ? t('feed.aiOrdered') : t('feed.nearestToYou')}
                  </h2>
                  {matchedAiResult && <AiBadge />}
                  {matchedAiResult && (
                    <Button
                      variant="ghost"
                      onClick={() => handleRevertAi('matched')}
                      className="h-9 min-h-9 px-2 text-sm text-ink-text"
                    >
                      {t('ai.revert')}
                    </Button>
                  )}
                </div>

                <div
                  className={`flex flex-col ${aiLoading ? 'opacity-60' : ''} ${
                    matchedAiResult ? 'ai-rise' : ''
                  }`}
                >
                  {topRows.map(({ caseItem, match }) => {
                    const aiReason =
                      matchedAiResult?.reasons?.[String(caseItem.id)] || ''
                    return renderCase(
                      caseItem,
                      aiReason || distanceReason(match),
                      Boolean(aiReason)
                    )
                  })}
                </div>

                {matchedAiResult && (
                  <p className="border-b border-hairline px-4 py-2 text-xs leading-[1.6] font-medium text-ink-muted">
                    {t('ai.honesty')}
                  </p>
                )}
              </>
            )}

            {restRows.length > 0 && (
              <>
                <h2 className="border-b border-hairline px-4 py-2 text-[13px] font-semibold text-ink-muted text-start">
                  {t('feed.restCases')}
                </h2>
                <div className={`flex flex-col ${aiLoading ? 'opacity-60' : ''}`}>
                  {restRows.map(({ caseItem, match }) =>
                    renderCase(caseItem, distanceReason(match), false)
                  )}
                </div>
              </>
            )}

            {hasMore && (
              <div className="flex justify-center py-4">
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
