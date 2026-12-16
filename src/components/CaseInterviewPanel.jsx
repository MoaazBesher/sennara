import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n'
import {
  ANALYSIS_ENABLED,
  aiEnabled,
  aiStatus,
  caseInterviewWithAI,
  isTaskUnsupported,
  subscribeAiStatus,
} from '../lib/ai'
import AiBadge from './AiBadge'
import AiButton from './AiButton'
import AiMark from './AiMark'
import Button from './Button'
import TextField from './TextField'

const THINKING_DELAY_MS = 1500
const MAX_QUESTIONS = 4

export default function CaseInterviewPanel({
  caseType = '',
  city = '',
  area = '',
  interview = [],
  onInterviewChange,
  onApplyDescription,
}) {
  const { t } = useLang()
  const [answer, setAnswer] = useState('')
  const [draft, setDraft] = useState('')
  const [active, setActive] = useState(false)
  const [running, setRunning] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [hiddenUnsupported, setHiddenUnsupported] = useState(false)
  const [aiAvail, setAiAvail] = useState(() => aiStatus())
  const thinkingTimerRef = useRef(null)

  useEffect(() => {
    return subscribeAiStatus(setAiAvail)
  }, [])

  useEffect(() => {
    return () => {
      if (thinkingTimerRef.current) clearTimeout(thinkingTimerRef.current)
    }
  }, [])

  if (
    !ANALYSIS_ENABLED ||
    !aiEnabled() ||
    hiddenUnsupported ||
    isTaskUnsupported('case-interview')
  ) {
    return null
  }

  const transcript = Array.isArray(interview) ? interview : []
  const userAnswers = transcript.filter((m) => m.role === 'user')
  const modelQuestions = transcript.filter((m) => m.role === 'model')
  const currentQuestion =
    modelQuestions.length > userAnswers.length
      ? modelQuestions[modelQuestions.length - 1].text
      : ''
  const questionNumber = Math.min(MAX_QUESTIONS, modelQuestions.length || 1)
  const isConversationOpen =
    !draft && (active || Boolean(currentQuestion))

  async function runStep(nextMessages, isFinal) {
    if (running || !caseType || !aiAvail.available) return
    setRunning(true)
    setThinking(false)
    setErrorMessage('')

    if (thinkingTimerRef.current) clearTimeout(thinkingTimerRef.current)
    thinkingTimerRef.current = setTimeout(() => {
      setThinking(true)
    }, THINKING_DELAY_MS)

    try {
      const res = await caseInterviewWithAI({
        caseType,
        city,
        area,
        messages: nextMessages,
        final: isFinal,
      })

      if (isTaskUnsupported('case-interview')) {
        setHiddenUnsupported(true)
        return
      }

      if (res.errorType) {
        setErrorMessage(
          res.errorType === 'quota'
            ? t('ai.interviewQuota')
            : res.errorType === 'timeout'
              ? t('ai.fallbackTimeout')
              : t('ai.interviewError')
        )
        return
      }

      if (res.done === false) {
        const updated = [...nextMessages, { role: 'model', text: res.question }]
        onInterviewChange?.(updated)
        setActive(true)
      } else if (res.done === true) {
        onInterviewChange?.(nextMessages)
        setDraft(res.description)
        setActive(false)
      }
    } finally {
      if (thinkingTimerRef.current) {
        clearTimeout(thinkingTimerRef.current)
        thinkingTimerRef.current = null
      }
      setThinking(false)
      setRunning(false)
    }
  }

  function handleStart() {
    if (!caseType || running || !aiAvail.available) return
    if (currentQuestion) {
      setActive(true)
      return
    }
    const baseMessages = transcript.slice(0, 8)
    const isFinal = baseMessages.filter((m) => m.role === 'user').length >= MAX_QUESTIONS
    runStep(baseMessages, isFinal)
  }

  function handleNext() {
    const trimmed = answer.trim()
    if (!trimmed || running || !caseType || !aiAvail.available) return
    const nextMessages = [...transcript, { role: 'user', text: trimmed }].slice(0, 8)
    const answeredCount = nextMessages.filter((m) => m.role === 'user').length
    const isFinal = answeredCount >= MAX_QUESTIONS
    setAnswer('')
    runStep(nextMessages, isFinal)
  }

  function handleUseDraft() {
    if (!draft) return
    onApplyDescription?.(draft)
    setDraft('')
    setActive(false)
    setErrorMessage('')
  }

  function handleContinueMyself() {
    setDraft('')
    setAnswer('')
    setActive(false)
    setErrorMessage('')
    onInterviewChange?.([])
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-hairline bg-surface p-4 text-start">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AiMark size={16} />
          <h2 className="text-sm font-bold text-ink-text">{t('ai.interviewTitle')}</h2>
        </div>

        {isConversationOpen && currentQuestion && (
          <span className="text-xs leading-[1.6] font-medium text-ink-muted">
            {t('ai.interviewCounter', { n: questionNumber, max: MAX_QUESTIONS })}
          </span>
        )}
      </div>

      {draft ? (
        <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-canvas p-4">
          <div>
            <AiBadge label={t('ai.interviewDraftBadge')} />
          </div>

          <p className="text-base leading-[1.7] text-ink-text">{draft}</p>

          <div className="flex flex-col gap-1">
            <p className="text-xs leading-[1.6] font-medium text-ink-muted">
              {t('ai.interviewDraftReview')}
            </p>
            <p className="text-xs leading-[1.6] font-semibold text-ink-text">
              {t('ai.disclaimer')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="primary" onClick={handleUseDraft}>
              {t('ai.interviewUseDraft')}
            </Button>
            <Button variant="ghost" onClick={handleContinueMyself}>
              {t('ai.interviewContinueSelf')}
            </Button>
          </div>
        </div>
      ) : isConversationOpen ? (
        <div className="flex flex-col gap-3">
          {userAnswers.length > 0 && (
            <div className="flex flex-col gap-2">
              {userAnswers.map((item, idx) => (
                <div
                  key={`${idx}-${item.text.slice(0, 16)}`}
                  className="rounded-xl bg-skeleton px-3 py-2 text-sm text-ink-text"
                >
                  {item.text}
                </div>
              ))}
            </div>
          )}

          {currentQuestion && (
            <p className="text-base leading-[1.7] font-semibold text-ink-text">
              {currentQuestion}
            </p>
          )}

          <TextField
            label={t('ai.interviewAnswerLabel')}
            value={answer}
            disabled={running}
            placeholder={t('ai.interviewAnswerPlaceholder')}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleNext()
              }
            }}
          />

          {userAnswers.length === 0 && (
            <p className="text-xs leading-[1.6] font-medium text-ink-muted">
              {t('ai.interviewConsent')}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <AiButton
              label={t('ai.interviewNext')}
              running={thinking}
              disabled={running || !answer.trim() || !caseType || !aiAvail.available}
              onClick={handleNext}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm leading-[1.7] text-ink-text">
            {t('ai.interviewIdle')}
          </p>
          <p className="text-xs leading-[1.6] font-medium text-ink-muted">
            {t('ai.interviewConsent')}
          </p>
          {!caseType && (
            <p className="text-xs leading-[1.6] font-medium text-ink-muted">
              {t('ai.interviewPickType')}
            </p>
          )}
          <div className="pt-1">
            <AiButton
              label={t('ai.interviewStart')}
              running={thinking}
              disabled={running || !caseType || !aiAvail.available}
              onClick={handleStart}
            />
          </div>
        </div>
      )}

      {errorMessage && (
        <p
          role="status"
          className="text-xs leading-[1.6] font-medium text-ink-muted"
        >
          {errorMessage}
        </p>
      )}
    </section>
  )
}
