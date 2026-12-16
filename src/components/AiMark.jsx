import { Sparkles } from 'lucide-react'

export default function AiMark({ size = 16 }) {
  const boxClass = size <= 12 ? 'h-4 w-4' : 'h-6 w-6'
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700 ${boxClass}`}
    >
      <Sparkles size={size} strokeWidth={1.75} />
    </span>
  )
}
