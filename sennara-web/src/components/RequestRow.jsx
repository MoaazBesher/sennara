import { timeAgo } from '../lib/format'
import Button from './Button'

const REQUEST_STATUS_BADGES = {
  pending: { label: 'قيد المراجعة', className: 'bg-sunken text-muted' },
  accepted: { label: 'مقبول', className: 'bg-success-bg text-success' },
  rejected: { label: 'مرفوض', className: 'bg-danger-bg text-danger' },
  withdrawn: { label: 'ملغي', className: 'bg-sunken text-muted' },
}

export default function RequestRow({
  request,
  canAccept = false,
  readOnly = false,
  onAccept,
  onReject,
}) {
  const statusInfo =
    REQUEST_STATUS_BADGES[request.status] || REQUEST_STATUS_BADGES.pending

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-base font-semibold text-ink">{request.studentName}</p>
          <p className="text-xs leading-[1.6] font-medium text-muted">
            {request.studentFaculty} · سنة {request.studentYear} · {timeAgo(request.createdAt)}
          </p>
        </div>

        <span
          className={`inline-flex h-6 shrink-0 items-center rounded-full px-3 text-xs font-semibold ${statusInfo.className}`}
        >
          {statusInfo.label}
        </span>
      </div>

      {request.message && (
        <p className="text-sm leading-[1.7] text-body">
          {request.message}
        </p>
      )}

      {!readOnly && request.status === 'pending' && (
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {canAccept && (
            <Button
              variant="primary"
              onClick={() => onAccept(request)}
            >
              قبول
            </Button>
          )}
          <Button
            variant="secondary"
            className="text-danger"
            onClick={() => onReject(request)}
          >
            رفض
          </Button>
        </div>
      )}
    </div>
  )
}
