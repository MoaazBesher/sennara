import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { Link } from 'react-router-dom'
import { db } from '../lib/firebase'
import { timeAgo } from '../lib/format'
import Avatar from './Avatar'
import Button from './Button'

const REQUEST_STATUS_BADGES = {
  pending: { label: 'قيد المراجعة', className: 'bg-skeleton text-ink-muted' },
  accepted: { label: 'مقبول', className: 'bg-success-soft text-success' },
  rejected: { label: 'مرفوض', className: 'bg-danger-soft text-danger' },
  withdrawn: { label: 'ملغي', className: 'bg-skeleton text-ink-muted' },
}

export default function RequestRow({
  request,
  canAccept = false,
  readOnly = false,
  onAccept,
  onReject,
}) {
  const [studentAvatar, setStudentAvatar] = useState(null)
  const statusInfo =
    REQUEST_STATUS_BADGES[request.status] || REQUEST_STATUS_BADGES.pending

  useEffect(() => {
    let cancelled = false

    async function loadAvatar() {
      if (!request?.studentId) return
      try {
        const snap = await getDoc(doc(db, 'studentProfiles', request.studentId))
        if (!cancelled && snap.exists()) {
          setStudentAvatar(snap.data()?.avatar || null)
        }
      } catch {
        // Fall back to initial letter silently
      }
    }

    loadAvatar()
    return () => {
      cancelled = true
    }
  }, [request?.studentId])

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-hairline bg-surface p-4 text-start">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar src={studentAvatar} name={request.studentName} size={40} />
          <div className="min-w-0">
            <Link
              to={`/u/${request.studentId}`}
              className="text-base font-semibold text-ink-text hover:text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {request.studentName}
            </Link>
            <p className="text-xs leading-[1.6] font-medium text-ink-muted">
              {request.studentFaculty} · سنة {request.studentYear} ·{' '}
              {timeAgo(request.createdAt)}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex h-6 shrink-0 items-center rounded-pill px-3 text-xs font-semibold ${statusInfo.className}`}
        >
          {statusInfo.label}
        </span>
      </div>

      {request.message && (
        <p className="text-sm leading-[1.7] text-ink-text">
          {request.message}
        </p>
      )}

      {!readOnly && request.status === 'pending' && (
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {canAccept && (
            <Button variant="primary" onClick={() => onAccept(request)}>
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
