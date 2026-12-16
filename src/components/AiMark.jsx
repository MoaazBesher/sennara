import { Sparkles } from 'lucide-react'

export default function AiMark({ size = 16 }) {
  const boxClass = size <= 12 ? 'h-4 w-4' : 'h-6 w-6'
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-skeleton text-ink-text dark:bg-elevated ${boxClass}`}
    >
      <Sparkles size={size} strokeWidth={1.75} />
    </span>
  )
}
