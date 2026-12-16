import Button from './Button'

const STATUS_BADGES = {
  matched: { label: 'تم التطابق', className: 'border border-hairline text-ink-text' },
  in_treatment: { label: 'تحت العلاج', className: 'bg-warning-soft text-warning' },
}

export default function CaseStatusActions({
  status,
  onStartTreatment,
  onCloseCase,
  disabled = false,
}) {
  if (status !== 'matched' && status !== 'in_treatment') {
    return null
  }

  const statusInfo = STATUS_BADGES[status]

  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-hairline bg-surface p-4 text-start md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg leading-[1.5] font-semibold text-ink-text">
          الحالة
        </h2>
        <span
          className={`inline-flex h-6 items-center rounded-pill px-3 text-xs font-semibold ${statusInfo.className}`}
        >
          {statusInfo.label}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {status === 'matched' && (
          <Button
            variant="primary"
            disabled={disabled}
            onClick={onStartTreatment}
          >
            ابدأ العلاج
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={disabled}
          className="text-danger"
          onClick={onCloseCase}
        >
          اقفل الحالة
        </Button>
      </div>
    </section>
  )
}
