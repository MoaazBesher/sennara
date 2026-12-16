import Button from './Button'

const STATUS_BADGES = {
  matched: { label: 'تم التطابق', className: 'bg-brand-100 text-brand-800' },
  in_treatment: { label: 'تحت العلاج', className: 'bg-warning-bg text-warning' },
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
    <section className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg leading-[1.5] font-semibold text-ink">
          الحالة
        </h2>
        <span
          className={`inline-flex h-6 items-center rounded-full px-3 text-xs font-semibold ${statusInfo.className}`}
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
