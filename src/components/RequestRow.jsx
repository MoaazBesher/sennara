import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { Link } from 'react-router-dom'
import { useLang } from '../i18n'
import { db } from '../lib/firebase'
import { timeAgo } from '../lib/format'
import Avatar from './Avatar'
import Button from './Button'

const REQUEST_STATUS_BADGES = {
  pending: { labelKey: 'requestStatus.pending', className: 'bg-skeleton text-ink-muted' },
  accepted: { labelKey: 'requestStatus.accepted', className: 'border border-hairline dark:border-hairline-strong text-ink-text' },
  rejected: { labelKey: 'requestStatus.rejected', className: 'text-ink-muted' },
  withdrawn: { labelKey: 'requestStatus.withdrawn', className: 'text-ink-muted' },
}

export default function RequestRow({
  request,
  canAccept = false,
  readOnly = false,
  onAccept,
  onReject,
}) {
  const { lang, t } = useLang()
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
    <div className="flex flex-col gap-2 border-b border-hairline-subtle py-3 text-start last:border-b-0">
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
              {request.studentFaculty} · {t('common.year', { year: request.studentYear })} ·{' '}
              {timeAgo(request.createdAt, lang)}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex h-6 shrink-0 items-center rounded-pill px-3 text-xs font-semibold ${statusInfo.className}`}
        >
          {t(statusInfo.labelKey)}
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
              {t('requestRow.accept')}
            </Button>
          )}
          <Button
            variant="secondary"
            className="text-danger"
            onClick={() => onReject(request)}
          >
            {t('requestRow.reject')}
          </Button>
        </div>
      )}
    </div>
  )
}
