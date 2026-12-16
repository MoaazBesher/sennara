import { AI_LABELS } from '../lib/ai'
import AiMark from './AiMark'

export default function AiBadge({ label = AI_LABELS.badge }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-pill border border-hairline bg-transparent ps-1 pe-3 text-xs font-semibold text-ink-text">
      <AiMark size={12} />
      <span>{label}</span>
    </span>
  )
}
