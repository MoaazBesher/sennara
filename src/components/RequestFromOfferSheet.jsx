import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { listMyCases } from '../lib/cases'
import { toArabicError } from '../lib/errors'
import { openRequestFromOffer } from '../lib/requests'
import Button from './Button'
import FormError from './FormError'
import Spinner from './Spinner'

export default function RequestFromOfferSheet({
  open,
  offer,
  initialCaseId = '',
  onClose,
}) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { t } = useLang()
  const dialogRef = useRef(null)
  const previousFocusRef = useRef(null)
  const messageId = useId()

  const [step, setStep] = useState(1)
  const [openCases, setOpenCases] = useState([])
  const [loadingCases, setLoadingCases] = useState(false)
  const [selectedCaseId, setSelectedCaseId] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setStep(1)
    setMessage('')
    setError('')
    setSelectedCaseId(initialCaseId || '')

    let cancelled = false
    async function loadCases() {
      if (!user?.uid) return
      setLoadingCases(true)
      try {
        const all = await listMyCases(user.uid)
        const onlyOpen = all.filter((c) => c.status === 'open')
        if (!cancelled) {
          setOpenCases(onlyOpen)
          if (initialCaseId && onlyOpen.some((c) => c.id === initialCaseId)) {
            setSelectedCaseId(initialCaseId)
          } else if (onlyOpen.length > 0) {
            setSelectedCaseId(onlyOpen[0].id)
          } else {
            setSelectedCaseId('')
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(toArabicError(err))
        }
      } finally {
        if (!cancelled) {
          setLoadingCases(false)
        }
      }
    }

    loadCases()
    return () => {
      cancelled = true
    }
  }, [open, user?.uid, initialCaseId])

  useEffect(() => {
    if (!open) return
    previousFocusRef.current = document.activeElement

    const dialogEl = dialogRef.current
    if (dialogEl) {
      const focusables = dialogEl.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
      if (focusables.length > 0) {
        focusables[0].focus()
      }
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (!sending) {
          onClose()
        }
        return
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        )
        if (focusables.length === 0) return

        const first = focusables[0]
        const last = focusables[focusables.length - 1]

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (
        previousFocusRef.current &&
        typeof previousFocusRef.current.focus === 'function'
      ) {
        previousFocusRef.current.focus()
      }
    }
  }, [open, sending, onClose, step, loadingCases, openCases.length])

  if (!open || !offer) {
    return null
  }

  const student = offer.student || {}
  const selectedCase = openCases.find((c) => c.id === selectedCaseId) || null

  async function handleSubmit(e) {
    e.preventDefault()
    if (!selectedCase || sending) return
    setError('')
    setSending(true)
    try {
      await openRequestFromOffer({
        caseItem: selectedCase,
        student: {
          ...student,
          uid: offer.studentId,
          faculty: offer.faculty || student.faculty,
          university: offer.university || student.university,
          year: offer.year ?? student.year,
        },
        message,
      })
      onClose()
      navigate(`/cases/${selectedCase.id}`, {
        state: { toast: t('offerSheet.toastSent') },
      })
    } catch (err) {
      setError(toArabicError(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !sending) {
          onClose()
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="request-from-offer-title"
        className="w-full max-w-md rounded-2xl border border-hairline bg-surface p-6 text-start"
      >
        <h2
          id="request-from-offer-title"
          className="text-lg leading-[1.5] font-semibold text-ink-text"
        >
          {t('offerSheet.title', { name: student.name || t('offerSheet.defaultStudent') })}
        </h2>

        {loadingCases ? (
          <div className="flex items-center justify-center py-8">
            <Spinner size="md" />
          </div>
        ) : openCases.length === 0 ? (
          <div className="mt-4 flex flex-col gap-4">
            <p className="text-sm leading-[1.7] text-ink-text">
              {t('offerSheet.noOpenCases')}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="primary"
                onClick={() => {
                  onClose()
                  navigate('/cases/new')
                }}
                className="w-full sm:w-auto"
              >
                {t('offerSheet.postCase')}
              </Button>
              <Button
                variant="secondary"
                onClick={onClose}
                className="w-full sm:w-auto"
              >
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : step === 1 ? (
          <div className="mt-4 flex flex-col gap-4">
            <p className="text-sm leading-[1.7] font-semibold text-ink-text">
              {t('offerSheet.chooseCase')}
            </p>

            <div className="flex max-h-60 flex-col gap-2 overflow-y-auto">
              {openCases.map((c) => {
                const selected = c.id === selectedCaseId
                const typeLabel = t(`caseType.${c.caseType}`)
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCaseId(c.id)}
                    aria-pressed={selected}
                    className={`flex flex-col gap-0.5 rounded-xl border p-3 text-start transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                      selected
                        ? 'border-ink bg-card-hover'
                        : 'border-hairline bg-surface hover:bg-card-hover'
                    }`}
                  >
                    <span className="text-sm font-semibold text-ink-text">
                      {c.title}
                    </span>
                    <span className="text-xs leading-[1.6] font-medium text-ink-muted">
                      {typeLabel} · {t(`city.${c.city}`)}
                    </span>
                  </button>
                )
              })}
            </div>

            <FormError message={error} />

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="primary"
                disabled={!selectedCase}
                onClick={() => {
                  setError('')
                  setStep(2)
                }}
                className="w-full sm:w-auto"
              >
                {t('offerSheet.next')}
              </Button>
              <Button
                variant="secondary"
                onClick={onClose}
                className="w-full sm:w-auto"
              >
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={messageId}
                className="text-sm leading-[1.7] font-semibold text-ink-text"
              >
                {t('offerSheet.messageLabel')}
              </label>
              <textarea
                id={messageId}
                maxLength={300}
                disabled={sending}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('offerSheet.messagePlaceholder')}
                className="min-h-[120px] w-full resize-none rounded-xl border border-hairline bg-surface px-3 py-3 text-base leading-[1.7] text-ink-text text-start placeholder:text-ink-subtle transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-hairline-strong focus:ring-2 focus:ring-focus/20 focus:outline-none disabled:bg-skeleton disabled:text-ink-muted"
              />
              <p className="text-xs leading-[1.6] font-medium text-ink-muted text-end">
                {message.length}/300
              </p>
            </div>

            <FormError message={error} />

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                type="submit"
                variant="primary"
                loading={sending}
                className="w-full sm:w-auto"
              >
                {t('offerSheet.send')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={sending}
                onClick={() => {
                  setError('')
                  setStep(1)
                }}
                className="w-full sm:w-auto"
              >
                {t('common.back')}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
