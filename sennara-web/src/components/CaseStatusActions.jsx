import Button from './Button'

export default function CaseStatusActions({
  status,
  onStartTreatment,
  onCloseCase,
  disabled = false,
}) {
  if (status !== 'matched' && status !== 'in_treatment') {
    return null
  }

  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
      <h2 className="text-lg leading-[1.5] font-semibold text-ink">
        حالة الحالة
      </h2>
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
