import { useEffect, useRef } from 'react'
import { useLang } from '../i18n'
import Button from './Button'
import FormError from './FormError'

export default function ConfirmSheet({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  confirmVariant = 'primary',
  loading = false,
  error = '',
  onConfirm,
  onCancel,
}) {
  const { t } = useLang()
  const resolvedCancelLabel = cancelLabel ?? t('common.cancel')
  const dialogRef = useRef(null)
  const previousFocusRef = useRef(null)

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
        if (!loading) {
          onCancel()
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
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus()
      }
    }
  }, [open, loading, onCancel])

  if (!open) {
    return null
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onCancel()
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-sheet-title"
        className="w-full max-w-md rounded-2xl border border-hairline bg-surface p-6 text-start"
      >
        <h2
          id="confirm-sheet-title"
          className="text-lg leading-[1.5] font-semibold text-ink-text"
        >
          {title}
        </h2>

        {message && (
          <p className="mt-2 text-sm leading-[1.7] text-ink-text">
            {message}
          </p>
        )}

        {error && (
          <div className="mt-4">
            <FormError message={error} />
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button
            variant={confirmVariant}
            loading={loading}
            onClick={onConfirm}
            className="w-full sm:w-auto"
          >
            {confirmLabel}
          </Button>
          <Button
            variant="secondary"
            disabled={loading}
            onClick={onCancel}
            className="w-full sm:w-auto"
          >
            {resolvedCancelLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
