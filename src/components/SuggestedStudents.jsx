import { useEffect, useMemo, useRef, useState } from 'react'
import { Sparkles, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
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
import { formatDistance } from '../lib/geo'
import { hasNearby, matchReasons, nearestRow, rankStudents } from '../lib/match'
import { listStudentsForPlace } from '../lib/students'
import AiBadge from './AiBadge'
import AiButton from './AiButton'
import AiProgress from './AiProgress'
import Avatar from './Avatar'
import Button from './Button'
import StarRating from './StarRating'

const DISPLAY_LIMIT = 5
const AI_CANDIDATE_LIMIT = 8
const SLOW_DELAY_MS = 4000

export default function SuggestedStudents({ caseItem }) {
  const { lang, t } = useLang()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiSlow, setAiSlow] = useState(false)
  const [aiResult, setAiResult] = useState(null)
  const [aiFallback, setAiFallback] = useState('')
  const [aiAvail, setAiAvail] = useState(() => aiStatus())
  const slowTimerRef = useRef(null)

  useEffect(() => {
    return subscribeAiStatus(setAiAvail)
  }, [])

  useEffect(() => {
    return () => {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!caseItem?.city) {
        setRows([])
        setLoading(false)
        return
      }
      setLoading(true)
      setAiResult(null)
      setAiFallback('')
      try {
        const list = await listStudentsForPlace(caseItem.city, caseItem.area)
        if (!cancelled) {
          setRows(rankStudents(list, caseItem))
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load suggested students:', err)
        }
        if (!cancelled) {
          setRows([])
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
  }, [caseItem])

  const nearby = useMemo(() => hasNearby(rows), [rows])
  const nearest = useMemo(() => nearestRow(rows), [rows])

  const displayedRows = useMemo(() => {
    if (rows.length === 0) return []
    if (!nearby) {
      return nearest ? [nearest] : []
    }
    if (!aiResult) {
      return rows.slice(0, DISPLAY_LIMIT)
    }
    return applyAiOrder(rows, aiResult.order).slice(0, DISPLAY_LIMIT)
  }, [rows, nearby, nearest, aiResult])

  async function handleAiSuggest() {
    if (aiLoading || rows.length === 0 || !aiAvail.available) return
    setAiLoading(true)
    setAiSlow(false)
    setAiFallback('')

    if (slowTimerRef.current) clearTimeout(slowTimerRef.current)
    slowTimerRef.current = setTimeout(() => {
      setAiSlow(true)
    }, SLOW_DELAY_MS)

    try {
      const candidates = rows
        .slice(0, AI_CANDIDATE_LIMIT)
        .map(({ student, match }) => ({
          ...student,
          distanceKm: match.distanceKm ?? 0,
        }))
      const res = await rankWithAI({
        task: 'rank',
        caseItem,
        students: candidates,
      })
      if (!res?.order) {
        setAiFallback(aiFallbackMessage(res?.errorType))
        return
      }
      setAiResult(res)
    } finally {
      if (slowTimerRef.current) {
        clearTimeout(slowTimerRef.current)
        slowTimerRef.current = null
      }
      setAiSlow(false)
      setAiLoading(false)
    }
  }

  function handleRevertAi() {
    setAiResult(null)
    setAiFallback('')
  }

  const showAiButton = aiEnabled() && !isTaskUnsupported('rank')
  const aiButtonDisabled = loading || rows.length === 0 || aiLoading || !aiAvail.available

  const nearestDist = formatDistance(nearest?.match?.distanceKm, lang)
  const nearestLine = nearest
    ? nearestDist
      ? t('suggested.nearestWithDist', { name: nearest.student.name, dist: nearestDist })
      : t('suggested.nearest', { name: nearest.student.name })
    : ''

  return (
    <section className="flex flex-col gap-2 border-b border-hairline px-4 py-4 text-start">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[20px] leading-6 font-bold text-ink-text">
            {t('suggested.title')}
          </h2>
          {aiResult && <AiBadge />}
          {aiResult && (
            <Button
              variant="ghost"
              onClick={handleRevertAi}
              className="h-9 min-h-9 px-2 text-sm text-ink-text"
            >
              {t('ai.revert')}
            </Button>
          )}
        </div>

        {showAiButton && (
          <AiButton
            label={t('ai.panelButton')}
            running={aiLoading}
            disabled={aiButtonDisabled}
            title={rows.length === 0 ? t('suggested.emptyTitle') : undefined}
            onClick={handleAiSuggest}
          />
        )}
      </div>

      <AiProgress running={aiLoading} />

      {aiLoading ? (
        <p
          role="status"
          aria-live="polite"
          className="text-xs leading-[1.6] font-medium text-ink-muted"
        >
          {aiSlow
            ? `${t('ai.panelStatus')} ${t('ai.slowClause')}`
            : t('ai.panelStatus')}
        </p>
      ) : !loading && rows.length === 0 ? (
        <p className="text-xs leading-[1.6] font-medium text-ink-muted">
          {t('feed.noSuggestions')}
        </p>
      ) : aiResult ? (
        <p className="text-xs leading-[1.6] font-medium text-ink-muted">
          {t('feed.aiOrdered')}
        </p>
      ) : !loading && !nearby && nearest ? (
        <p className="text-xs leading-[1.6] font-medium text-ink-muted">
          {nearestLine}
        </p>
      ) : (
        <p className="text-xs leading-[1.6] font-medium text-ink-muted">
          {t('feed.nearestToYou')}
        </p>
      )}

      {aiFallback && (
        <p
          role="status"
          className="text-xs leading-[1.6] font-medium text-ink-muted"
        >
          {aiFallback}
        </p>
      )}

      {loading ? (
        <div className="flex flex-col pt-2">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              aria-hidden="true"
              className="flex items-center gap-3 border-b border-hairline-subtle py-3 last:border-b-0"
            >
              <div className="h-10 w-10 shrink-0 rounded-full bg-skeleton animate-pulse" />
              <div className="flex flex-1 flex-col gap-1">
                <div className="h-4 w-28 rounded-xl bg-skeleton animate-pulse" />
                <div className="h-3 w-44 rounded-xl bg-skeleton animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedRows.length === 0 ? (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-skeleton text-ink-text">
            <Users size={24} strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="text-base font-semibold text-ink-text">
            {t('suggested.emptyTitle')}
          </p>
          <p className="text-sm leading-[1.7] text-ink-muted">
            {t('suggested.emptySubtitle')}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2 pt-2">
          <div
            className={`flex flex-col gap-2 ${aiLoading ? 'opacity-60' : ''} ${
              aiResult ? 'ai-rise' : ''
            }`}
          >
            {displayedRows.map(({ student, match }) => {
              const studentId = String(student.uid || student.id)
              const aiReason = aiResult?.reasons?.[studentId]
              const fallbackReasons = matchReasons(caseItem, student, match, lang).join(' · ')

              return (
                <Link
                  key={studentId}
                  to={`/u/${studentId}`}
                  className="flex items-center gap-3 border-b border-hairline-subtle py-3 last:border-b-0 min-h-11 transition-colors duration-150 ease-out hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
                >
                  <Avatar src={student.avatar} name={student.name} size={40} />
                  <div className="min-w-0 flex-1 flex flex-col gap-0.5 text-start">
                    <span className="truncate text-sm font-semibold text-ink-text">
                      {student.name}
                    </span>
                    <span className="truncate text-xs leading-[1.6] font-medium text-ink-muted">
                      {student.faculty} · {t('common.year', { year: student.year })}
                    </span>
                    <div className="flex items-center gap-2">
                      <StarRating
                        value={Number(student.ratingAvg || 0)}
                        count={Number(student.ratingCount || 0)}
                        readOnly
                      />
                    </div>
                    {aiReason ? (
                      <span className="inline-flex items-center gap-1 line-clamp-1 text-xs leading-[1.6] font-medium text-ink-text">
                        <Sparkles
                          size={12}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className="shrink-0 text-ink-text"
                        />
                        <span className="truncate">{aiReason}</span>
                      </span>
                    ) : fallbackReasons ? (
                      <span className="line-clamp-1 text-xs leading-[1.6] font-medium text-ink-muted">
                        {fallbackReasons}
                      </span>
                    ) : null}
                  </div>
                </Link>
              )
            })}
          </div>
          {aiResult && (
            <p className="text-xs leading-[1.6] font-medium text-ink-muted">
              {t('ai.honesty')}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
