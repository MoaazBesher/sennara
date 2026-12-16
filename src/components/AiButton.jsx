import { Sparkles } from 'lucide-react'
import { AI_LABELS } from '../lib/ai'

export default function AiButton({
  label,
  running = false,
  disabled = false,
  title,
  onClick,
}) {
  return (
    <button
      type="button"
      disabled={disabled || running}
      aria-busy={running || undefined}
      title={title}
      onClick={onClick}
      className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-[15px] font-semibold transition-[background-color,border-color] duration-150 ease-out motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${
        running
          ? 'border-brand-500 bg-brand-100 text-brand-800'
          : 'border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100'
      }`}
    >
      <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
      <span className="inline-grid items-center">
        <span className={`col-start-1 row-start-1 ${running ? 'opacity-0' : ''}`}>
          {label}
        </span>
        <span
          aria-hidden={!running}
          className={`col-start-1 row-start-1 text-center ${
            running ? '' : 'opacity-0'
          }`}
        >
          {AI_LABELS.running}
        </span>
      </span>
    </button>
  )
}
