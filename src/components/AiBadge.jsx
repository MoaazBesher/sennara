import { AI_LABELS } from '../lib/ai'
import AiMark from './AiMark'

export default function AiBadge({ label = AI_LABELS.badge }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-brand-50 ps-1 pe-3 text-xs font-semibold text-brand-800">
      <AiMark size={12} />
      <span>{label}</span>
    </span>
  )
}
