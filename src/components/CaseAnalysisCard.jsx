import { useEffect, useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import {
  AI_LABELS,
  ANALYSIS_ENABLED,
  aiEnabled,
  aiStatus,
  analyzeCaseWithAI,
  isTaskUnsupported,
  subscribeAiStatus,
} from '../lib/ai'
import { CASE_TYPES } from '../lib/constants'
import AiBadge from './AiBadge'
import AiButton from './AiButton'
import AiMark from './AiMark'
import AiProgress from './AiProgress'
import Button from './Button'

const CASE_TYPE_LABELS = new Map(CASE_TYPES.map((t) => [t.value, t.label]))
const SLOW_DELAY_MS = 4000

export default function CaseAnalysisCard({
  caseId = '',
  photo,
  description = '',
  caseType = '',
  initialAnalysis = null,
  onResult,
}) {
  const [result, setResult] = useState(initialAnalysis)
  const [running, setRunning] = useState(false)
  const [slow, setSlow] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [hiddenUnsupported, setHiddenUnsupported] = useState(false)
  const [aiAvail, setAiAvail] = useState(() => aiStatus())
  const slowTimerRef = useRef(null)

  useEffect(() => {
    setResult(initialAnalysis)
  }, [initialAnalysis])

  useEffect(() => {
    return subscribeAiStatus(setAiAvail)
  }, [])

  useEffect(() => {
    return () => {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current)
    }
  }, [])

  if (
    !ANALYSIS_ENABLED ||
    !photo ||
    !aiEnabled() ||
    hiddenUnsupported ||
    isTaskUnsupported('analyze-case')
  ) {
    return null
  }

  async function handleAnalyze() {
    if (running || !aiAvail.available || !photo) return
    setRunning(true)
    setSlow(false)
    setErrorMessage('')

    if (slowTimerRef.current) clearTimeout(slowTimerRef.current)
    slowTimerRef.current = setTimeout(() => {
      setSlow(true)
    }, SLOW_DELAY_MS)

    try {
      const res = await analyzeCaseWithAI({
        caseId,
        photo,
        description,
        caseType,
      })

      if (isTaskUnsupported('analyze-case')) {
        setHiddenUnsupported(true)
        return
      }

      if (!res?.result) {
        setErrorMessage(
          res?.errorType === 'quota'
            ? AI_LABELS.fallback.quota
            : 'مش قادرين نحلّل الصورة دلوقتي.'
        )
        return
      }

      setResult(res.result)
      await onResult?.(res.result)
    } finally {
      if (slowTimerRef.current) {
        clearTimeout(slowTimerRef.current)
        slowTimerRef.current = null
      }
      setSlow(false)
      setRunning(false)
    }
  }

  function handleClear() {
    setResult(null)
    setErrorMessage('')
    onResult?.(null)
  }

  const isClear = result?.quality === 'clear'
  const isUnclear = result?.quality === 'unclear'
  const hasResult = isClear || isUnclear
  const issues = Array.isArray(result?.issues) ? result.issues : []
  const specialtyLabel = result?.caseType
    ? CASE_TYPE_LABELS.get(result.caseType) || result.caseType
    : ''

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-hairline bg-surface p-4 text-start">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <AiMark size={16} />
          <h2 className="text-base font-bold text-ink-text">تحليل الصورة</h2>
          {hasResult && <AiBadge />}
        </div>

        {hasResult && (
          <Button
            variant="ghost"
            disabled={running}
            onClick={handleClear}
            className="h-9 min-h-9 px-2 text-sm text-ink-text"
          >
            امسح التحليل
          </Button>
        )}
      </div>

      <AiProgress running={running} />

      {running && (
        <p
          role="status"
          aria-live="polite"
          className="text-xs leading-[1.6] font-medium text-ink-muted"
        >
          {slow
            ? `${AI_LABELS.analysisStatus} ${AI_LABELS.slowClause}`
            : AI_LABELS.analysisStatus}
        </p>
      )}

      {errorMessage && (
        <p
          role="status"
          className="text-xs leading-[1.6] font-medium text-ink-muted"
        >
          {errorMessage}
        </p>
      )}

      {isClear && (
        <div className="flex flex-col gap-3">
          {specialtyLabel && (
            <span className="inline-flex h-6 w-fit items-center rounded-pill border border-hairline px-3 text-xs font-semibold text-ink-text">
              التخصص المقترح: {specialtyLabel}
            </span>
          )}

          {result.confidence === 'low' && (
            <p className="text-xs leading-[1.6] font-medium text-ink-muted">
              الصورة مش مثالية، والتحليل ده تقديري.
            </p>
          )}

          <p className="line-clamp-3 text-base leading-[1.7] text-ink-text">
            {result.summary}
          </p>

          {result.note && (
            <div className="rounded-xl bg-skeleton p-3 text-sm leading-[1.7] text-ink-text">
              {result.note}
            </div>
          )}

          <p className="text-xs leading-[1.6] font-semibold text-ink-text">
            اقتراح آلي، مش تشخيص. القرار للطبيب.
          </p>
        </div>
      )}

      {isUnclear && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning"
            >
              <Camera size={16} strokeWidth={1.75} />
            </span>
            <h3 className="text-sm font-semibold text-ink-text">
              الصورة مش واضحة كفاية
            </h3>
          </div>

          {issues.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {issues.map((issue) => (
                <span
                  key={issue}
                  className="rounded-pill border border-hairline px-3 py-0.5 text-xs text-ink-text"
                >
                  {issue}
                </span>
              ))}
            </div>
          )}

          <p className="text-xs leading-[1.6] font-medium text-ink-muted">
            قرّب الكاميرا شوية، وصور في نور طبيعي. صورة أوضح معناها تحليل أدق.
          </p>

          <div>
            <AiButton
              label="حلّل الصورة تاني"
              running={running}
              disabled={!aiAvail.available}
              onClick={handleAnalyze}
            />
          </div>
        </div>
      )}

      {!hasResult && (
        <div className="flex flex-col gap-2">
          <div>
            <AiButton
              label={AI_LABELS.analysisButton}
              running={running}
              disabled={!aiAvail.available}
              onClick={handleAnalyze}
            />
          </div>
          <p className="text-xs leading-[1.6] font-medium text-ink-muted">
            الصورة والوصف بيتبعتوا لخدمة تحليل خارجية لما تدوس الزرار.
          </p>
        </div>
      )}
    </section>
  )
}
