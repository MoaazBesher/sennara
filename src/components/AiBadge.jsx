import { useLang } from '../i18n'
import AiMark from './AiMark'

export default function AiBadge({ label }) {
  const { t } = useLang()
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-pill border border-hairline dark:border-hairline-strong bg-transparent ps-1 pe-3 text-xs font-semibold text-ink-text">
      <AiMark size={12} />
      <span>{label ?? t('ai.badge')}</span>
    </span>
  )
}
