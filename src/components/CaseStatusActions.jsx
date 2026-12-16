import { useLang } from '../i18n'
import Button from './Button'

const STATUS_BADGES = {
  matched: { labelKey: 'status.matched', className: 'bg-skeleton text-ink-text' },
  in_treatment: { labelKey: 'status.in_treatment', className: 'bg-skeleton text-ink-text font-bold' },
}

export default function CaseStatusActions({
  status,
  onStartTreatment,
  onCloseCase,
  disabled = false,
}) {
  const { t } = useLang()
  if (status !== 'matched' && status !== 'in_treatment') {
    return null
  }

  const statusInfo = STATUS_BADGES[status]

  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-hairline bg-surface p-4 text-start md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg leading-[1.5] font-semibold text-ink-text">
          {t('caseStatus.heading')}
        </h2>
        <span
          className={`inline-flex h-6 items-center rounded-pill px-3 text-xs font-semibold ${statusInfo.className}`}
        >
          {t(statusInfo.labelKey)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {status === 'matched' && (
          <Button
            variant="primary"
            disabled={disabled}
            onClick={onStartTreatment}
          >
            {t('caseStatus.startTreatment')}
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={disabled}
          className="text-danger"
          onClick={onCloseCase}
        >
          {t('caseStatus.closeCase')}
        </Button>
      </div>
    </section>
  )
}
