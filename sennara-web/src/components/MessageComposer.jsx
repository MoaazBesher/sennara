import { useRef, useState } from 'react'
import { SendHorizontal } from 'lucide-react'
import Spinner from './Spinner'

export default function MessageComposer({ onSend, sending = false, disabled = false }) {
  const [text, setText] = useState('')
  const textareaRef = useRef(null)

  const trimmed = text.trim()
  const canSend = Boolean(trimmed) && !sending && !disabled

  function adjustHeight(el) {
    if (!el) return
    el.style.height = 'auto'
    const maxHeight = 112 // ~4 lines
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`
  }

  async function submit() {
    if (!canSend) return
    const valueToSend = trimmed
    const ok = await onSend(valueToSend)
    if (ok) {
      setText('')
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto'
      }
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="mb-16 border-t border-line bg-surface p-2 md:mb-0 md:p-4"
    >
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          rows={1}
          maxLength={2000}
          disabled={sending || disabled}
          placeholder="اكتب رسالتك هنا"
          aria-label="اكتب رسالتك هنا"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            adjustHeight(e.target)
          }}
          onKeyDown={handleKeyDown}
          className="min-h-11 max-h-28 w-full resize-none rounded-xl border border-line bg-surface px-3 py-2 text-base leading-[1.6] text-ink text-start placeholder:text-faint transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-sunken disabled:text-faint"
        />

        <button
          type="submit"
          disabled={!canSend}
          aria-label="ابعت"
          className="flex h-11 w-11 min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-brand-700 text-white transition-[background-color,opacity] duration-150 ease-out hover:bg-brand-800 active:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
        >
          {sending ? (
            <Spinner size={20} />
          ) : (
            <SendHorizontal
              size={20}
              strokeWidth={1.75}
              aria-hidden="true"
              className="rtl:rotate-180"
            />
          )}
        </button>
      </div>
    </form>
  )
}
