import { useEffect, useMemo, useState } from 'react'
import { Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { aiEnabled, isTaskUnsupported, rankWithAI } from '../lib/ai'
import { matchReasons, sortStudentsForCase } from '../lib/match'
import { listStudentsForPlace } from '../lib/students'
import Avatar from './Avatar'
import Spinner from './Spinner'
import StarRating from './StarRating'

const DISPLAY_LIMIT = 5
const AI_CANDIDATE_LIMIT = 8

export default function SuggestedStudents({ caseItem }) {
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiResult, setAiResult] = useState(null)
  const [aiFallback, setAiFallback] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!caseItem?.city) {
        setStudents([])
        setLoading(false)
        return
      }
      setLoading(true)
      setAiResult(null)
      setAiFallback(false)
      try {
        const list = await listStudentsForPlace(caseItem.city, caseItem.area)
        if (!cancelled) {
          setStudents(sortStudentsForCase(list))
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load suggested students:', err)
        }
        if (!cancelled) {
          setStudents([])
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
  }, [caseItem?.id, caseItem?.city, caseItem?.area])

  const displayedStudents = useMemo(() => {
    if (!aiResult) {
      return students.slice(0, DISPLAY_LIMIT)
    }
    const byId = new Map(students.map((s) => [String(s.id || s.uid), s]))
    const reordered = aiResult.order
      .map((id) => byId.get(id))
      .filter(Boolean)
    return reordered.slice(0, DISPLAY_LIMIT)
  }, [students, aiResult])

  async function handleAiSuggest() {
    if (aiLoading || students.length === 0) return
    setAiLoading(true)
    setAiFallback(false)
    const res = await rankWithAI({
      task: 'rank',
      caseItem,
      students: students.slice(0, AI_CANDIDATE_LIMIT),
    })
    setAiLoading(false)
    if (!res) {
      setAiFallback(true)
      return
    }
    setAiResult(res)
  }

  const showAiButton =
    !loading &&
    students.length > 0 &&
    aiEnabled() &&
    !isTaskUnsupported('rank')

  return (
    <section className="flex flex-col gap-2 text-start">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl leading-[1.45] font-bold text-ink">
            طلبة مناسبين
          </h2>
          {aiResult && (
            <span className="inline-flex h-6 items-center rounded-full bg-brand-50 px-3 text-xs font-semibold text-brand-800">
              اقتراح ذكاء اصطناعي
            </span>
          )}
        </div>

        {showAiButton && (
          <button
            type="button"
            disabled={aiLoading}
            aria-busy={aiLoading || undefined}
            onClick={handleAiSuggest}
            className="inline-flex h-9 min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
          >
            {aiLoading && <Spinner size={16} />}
            <span>اقترحلي بالذكاء الاصطناعي</span>
          </button>
        )}
      </div>

      <p className="text-xs leading-[1.6] font-medium text-muted">
        الأعلى تقييماً في منطقتك
      </p>

      {aiFallback && (
        <p
          role="status"
          className="text-xs leading-[1.6] font-medium text-muted"
        >
          الاقتراح الذكي مش متاح دلوقتي، دي الترتيب العادي
        </p>
      )}

      {loading ? (
        <div className="flex flex-col gap-2 pt-2">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              aria-hidden="true"
              className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3"
            >
              <div className="h-10 w-10 shrink-0 rounded-full bg-sunken animate-pulse" />
              <div className="flex flex-1 flex-col gap-1">
                <div className="h-4 w-28 rounded-xl bg-sunken animate-pulse" />
                <div className="h-3 w-44 rounded-xl bg-sunken animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedStudents.length === 0 ? (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <Users size={24} strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="text-base font-semibold text-ink">
            مفيش طلبة في المنطقة دي لسه
          </p>
          <p className="text-sm leading-[1.7] text-muted">
            الطلبة اللي بيضيفوا منطقتك هيظهروا هنا.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2 pt-2">
          {displayedStudents.map((student) => {
            const studentId = String(student.uid || student.id)
            const aiReason = aiResult?.reasons?.[studentId]
            const fallbackReasons = matchReasons(caseItem, student).join(' · ')
            const reasonLine = aiReason || fallbackReasons

            return (
              <Link
                key={studentId}
                to={`/u/${studentId}`}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 min-h-11 hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
              >
                <Avatar src={student.avatar} name={student.name} size={40} />
                <div className="min-w-0 flex-1 flex flex-col gap-0.5 text-start">
                  <span className="truncate text-sm font-semibold text-ink">
                    {student.name}
                  </span>
                  <span className="truncate text-xs leading-[1.6] font-medium text-muted">
                    {student.faculty} · سنة {student.year}
                  </span>
                  <div className="flex items-center gap-2">
                    <StarRating
                      value={Number(student.ratingAvg || 0)}
                      count={Number(student.ratingCount || 0)}
                      readOnly
                    />
                  </div>
                  {reasonLine && (
                    <span className="line-clamp-1 text-xs leading-[1.6] font-medium text-muted">
                      {reasonLine}
                    </span>
                  )}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}
