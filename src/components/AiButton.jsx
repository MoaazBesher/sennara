import { Sparkles } from 'lucide-react'
import { useLang } from '../i18n'

export default function AiButton({
  label,
  running = false,
  disabled = false,
  title,
  onClick,
}) {
  const { t } = useLang()
  return (
    <button
      type="button"
      disabled={disabled || running}
      aria-busy={running || undefined}
      title={title}
      onClick={onClick}
      className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-pill border px-3 text-[15px] font-semibold transition-[background-color,border-color] duration-150 ease-out motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${
        running
          ? 'border-ink bg-ink text-canvas'
          : 'border-hairline bg-transparent text-ink-text hover:bg-hover-overlay'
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
          {t('ai.running')}
        </span>
      </span>
    </button>
  )
}
