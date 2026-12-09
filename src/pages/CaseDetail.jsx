import { useCallback, useEffect, useId, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { doc, getDoc } from 'firebase/firestore'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import CasePhotos from '../components/CasePhotos'
import CaseStatusActions from '../components/CaseStatusActions'
import ConfirmSheet from '../components/ConfirmSheet'
import ContactPanel from '../components/ContactPanel'
import FormError from '../components/FormError'
import RequestRow from '../components/RequestRow'
import ReviewForm from '../components/ReviewForm'
import StarRating from '../components/StarRating'
import SuggestedStudents from '../components/SuggestedStudents'
import { useAuth } from '../context/AuthContext'
import { ensureChatExists, updateCaseStatus } from '../lib/chat'
import { CASE_TYPES } from '../lib/constants'
import { toArabicError } from '../lib/errors'
import { db } from '../lib/firebase'
import { timeAgo } from '../lib/format'
import {
  acceptCaseRequest,
  getCaseById,
  getCasePrivate,
  getStudentRequestForCase,
  listPatientCaseRequests,
  rejectCaseRequest,
  sendCaseRequest,
} from '../lib/requests'
import { getReviewForCase } from '../lib/reviews'

const STATUS_BADGES = {
  open: { label: 'مفتوحة', className: 'bg-success-bg text-success' },
  matched: { label: 'تم التطابق', className: 'bg-brand-100 text-brand-800' },
  in_treatment: { label: 'تحت العلاج', className: 'bg-warning-bg text-warning' },
  closed: { label: 'مغلقة', className: 'bg-sunken text-muted' },
}

export default function CaseDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, profile, role } = useAuth()
  const noteId = useId()

  const [caseItem, setCaseItem] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [openingChat, setOpeningChat] = useState(false)
  const [chatError, setChatError] = useState('')

  // Student state
  const [studentRequest, setStudentRequest] = useState(null)
  const [casePrivate, setCasePrivate] = useState(null)
  const [showRequestForm, setShowRequestForm] = useState(false)
  const [note, setNote] = useState('')
  const [sendingRequest, setSendingRequest] = useState(false)
  const [requestError, setRequestError] = useState('')

  // Patient state
  const [requests, setRequests] = useState([])
  const [existingReview, setExistingReview] = useState(null)
  const [justSubmittedReview, setJustSubmittedReview] = useState(false)
  const [acceptedStudentAvatar, setAcceptedStudentAvatar] = useState(null)
  const [confirmState, setConfirmState] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [actionError, setActionError] = useState('')

  const backPath = role === 'student' ? '/cases' : '/dashboard'

  const loadDetail = useCallback(async () => {
    if (!id || !user?.uid || !role) return
    setLoading(true)
    setLoadError('')
    setNotFound(false)

    try {
      const found = await getCaseById(id)
      if (!found) {
        setNotFound(true)
        setCaseItem(null)
        return
      }
      setCaseItem(found)

      if (role === 'student') {
        const req = await getStudentRequestForCase(id, user.uid)
        setStudentRequest(req)

        if (
          found.contactRevealed === true &&
          (user.uid === found.patientId || user.uid === found.acceptedStudentId)
        ) {
          try {
            const priv = await getCasePrivate(id)
            setCasePrivate(priv)
          } catch (privErr) {
            if (import.meta.env.DEV) {
              console.error('Failed to load casePrivate:', privErr)
            }
            setCasePrivate(null)
          }
        } else {
          setCasePrivate(null)
        }
      } else if (role === 'patient' && found.patientId === user.uid) {
        const list = await listPatientCaseRequests(user.uid, id)
        setRequests(list)

        if (found.acceptedStudentId) {
          try {
            const studentSnap = await getDoc(
              doc(db, 'studentProfiles', found.acceptedStudentId)
            )
            if (studentSnap.exists()) {
              setAcceptedStudentAvatar(studentSnap.data()?.avatar || null)
            }
          } catch {
            // Fall back to initial letter
          }
        }

        if (found.status === 'closed' && found.acceptedStudentId) {
          try {
            const rev = await getReviewForCase(id, user.uid)
            setExistingReview(rev)
          } catch (revErr) {
            if (import.meta.env.DEV) {
              console.error('Failed to load review:', revErr)
            }
          }
        } else {
          setExistingReview(null)
        }
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to load case detail:', err)
      }
      setLoadError(toArabicError(err))
    } finally {
      setLoading(false)
    }
  }, [id, user?.uid, role])

  useEffect(() => {
    loadDetail()
  }, [loadDetail])

  async function handleSendRequest(e) {
    e.preventDefault()
    if (!caseItem || !user?.uid) return
    setRequestError('')
    setSendingRequest(true)

    try {
      await sendCaseRequest({
        caseItem,
        studentId: user.uid,
        message: note,
      })
      setStudentRequest({
        id: `${caseItem.id}_${user.uid}`,
        caseId: caseItem.id,
        studentId: user.uid,
        status: 'pending',
        message: note.trim(),
      })
      setCaseItem((prev) =>
        prev
          ? { ...prev, requestCount: Number(prev.requestCount || 0) + 1 }
          : prev
      )
      setShowRequestForm(false)
      setNote('')
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to send case request:', err)
      }
      setRequestError(toArabicError(err))
    } finally {
      setSendingRequest(false)
    }
  }

  async function handleConfirmAction() {
    if (!confirmState || !caseItem || !user?.uid) return
    setActionError('')
    setActionLoading(true)

    try {
      if (confirmState.type === 'accept') {
        const target = confirmState.request

        await acceptCaseRequest({
          caseId: caseItem.id,
          requestId: target.id,
          studentId: target.studentId,
          patientName: profile?.name || '',
          patientPhone: profile?.phone || '',
        })

        setCaseItem((prev) =>
          prev
            ? {
                ...prev,
                status: 'matched',
                acceptedStudentId: target.studentId,
                contactRevealed: true,
              }
            : prev
        )
        setRequests((prev) =>
          prev.map((r) => {
            if (r.id === target.id) return { ...r, status: 'accepted' }
            if (r.status === 'pending') return { ...r, status: 'rejected' }
            return r
          })
        )
        setConfirmState(null)
      } else if (confirmState.type === 'reject') {
        const target = confirmState.request
        await rejectCaseRequest(target.id)
        setRequests((prev) =>
          prev.map((r) => (r.id === target.id ? { ...r, status: 'rejected' } : r))
        )
        setConfirmState(null)
      } else if (confirmState.type === 'start_treatment') {
        await updateCaseStatus(caseItem.id, 'in_treatment')
        setCaseItem((prev) => (prev ? { ...prev, status: 'in_treatment' } : prev))
        setConfirmState(null)
      } else if (confirmState.type === 'close_case') {
        await updateCaseStatus(caseItem.id, 'closed')
        setCaseItem((prev) => (prev ? { ...prev, status: 'closed' } : prev))
        setConfirmState(null)
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to process action:', err)
      }
      setActionError(toArabicError(err))
    } finally {
      setActionLoading(false)
    }
  }

  async function handleOpenChat() {
    if (!caseItem || !user?.uid) return
    setChatError('')
    setOpeningChat(true)
    try {
      const chatDoc = await ensureChatExists(caseItem, user.uid, profile)
      navigate(`/chats/${chatDoc.id}`)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to open chat:', err)
      }
      setChatError(toArabicError(err))
    } finally {
      setOpeningChat(false)
    }
  }

  const caseTypeInfo = CASE_TYPES.find((t) => t.value === caseItem?.caseType)
  const caseTypeLabel = caseTypeInfo ? caseTypeInfo.label : caseItem?.caseType
  const statusInfo = STATUS_BADGES[caseItem?.status] || STATUS_BADGES.open
  const isOwner = role === 'patient' && caseItem?.patientId === user?.uid
  const isAcceptedStudent =
    role === 'student' && caseItem?.acceptedStudentId === user?.uid
  const canOpenChat =
    Boolean(caseItem) &&
    ['matched', 'in_treatment', 'closed'].includes(caseItem.status) &&
    (isOwner || isAcceptedStudent)
  const acceptedRequest = requests.find(
    (r) =>
      r.studentId === caseItem?.acceptedStudentId || r.status === 'accepted'
  )

  return (
    <AppShell>
      <div className="flex flex-col gap-4 text-start">
        <div>
          <Link
            to={backPath}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-[15px] font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
          >
            <ChevronLeft
              size={20}
              strokeWidth={1.75}
              aria-hidden="true"
              className="rtl:rotate-180"
            />
            <span>رجوع</span>
          </Link>
        </div>

        {loading ? (
          <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 md:p-6">
            <div className="flex items-center justify-between">
              <div className="h-6 w-20 rounded-full bg-sunken animate-pulse" />
              <div className="h-6 w-20 rounded-full bg-sunken animate-pulse" />
            </div>
            <div className="h-8 w-3/4 rounded-xl bg-sunken animate-pulse" />
            <div className="h-4 w-48 rounded-xl bg-sunken animate-pulse" />
            <div className="h-24 w-full rounded-xl bg-sunken animate-pulse" />
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-start gap-4 rounded-2xl border border-line bg-surface p-4 md:p-6">
            <FormError message={loadError} />
            <Button variant="secondary" onClick={loadDetail}>
              إعادة المحاولة
            </Button>
          </div>
        ) : notFound ? (
          <div className="rounded-2xl border border-line bg-surface p-6 text-center">
            <p className="text-base font-semibold text-ink">
              الحالة دي مش موجودة.
            </p>
          </div>
        ) : caseItem ? (
          <>
            <article className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex h-6 items-center rounded-full bg-brand-50 px-3 text-xs font-semibold text-brand-800">
                  {caseTypeLabel}
                </span>
                <span
                  className={`inline-flex h-6 items-center rounded-full px-3 text-xs font-semibold ${statusInfo.className}`}
                >
                  {statusInfo.label}
                </span>
              </div>

              <h1 className="text-2xl leading-[1.4] font-bold text-ink">
                {caseItem.title}
              </h1>

              <p className="text-xs leading-[1.6] font-medium text-muted">
                {caseItem.city} · {caseItem.area} · {timeAgo(caseItem.createdAt)}
              </p>

              <CasePhotos
                photos={caseItem.photos}
                title={caseItem.title}
                variant="detail"
              />

              <p className="text-base leading-[1.75] text-body whitespace-pre-line">
                {caseItem.description}
              </p>

              <div className="flex items-start gap-2 border-t border-line pt-4">
                <div
                  aria-hidden="true"
                  className="h-10 w-10 shrink-0 rounded-full bg-sunken"
                />
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-ink">
                    حالة مجهولة
                  </span>
                  <span className="text-xs leading-[1.6] font-medium text-muted">
                    الاسم ورقم التواصل مش بيظهروا غير لما المريض يسمح.
                  </span>
                </div>
              </div>
              {canOpenChat && (
                <div className="flex flex-col gap-2 border-t border-line pt-4">
                  <FormError message={chatError} />
                  <div>
                    <Button
                      variant="primary"
                      loading={openingChat}
                      onClick={handleOpenChat}
                      className="w-full sm:w-auto"
                    >
                      افتح المحادثة
                    </Button>
                  </div>
                </div>
              )}
            </article>

            {isOwner && (
              <CaseStatusActions
                status={caseItem.status}
                disabled={actionLoading}
                onStartTreatment={() => {
                  setActionError('')
                  setConfirmState({ type: 'start_treatment' })
                }}
                onCloseCase={() => {
                  setActionError('')
                  setConfirmState({ type: 'close_case' })
                }}
              />
            )}

            {isOwner &&
              caseItem.status === 'closed' &&
              caseItem.acceptedStudentId && (
                existingReview ? (
                  <section className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
                    {justSubmittedReview && (
                      <p className="text-sm font-semibold text-success">
                        شكرًا، تقييمك اتسجل.
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {existingReview.patientLabel}
                      </span>
                      <span className="text-xs leading-[1.6] font-medium text-muted">
                        {timeAgo(existingReview.createdAt)}
                      </span>
                    </div>
                    <StarRating value={existingReview.rating} readOnly />
                    {existingReview.comment && (
                      <p className="text-sm leading-[1.7] text-body">
                        {existingReview.comment}
                      </p>
                    )}
                  </section>
                ) : (
                  <ReviewForm
                    caseId={caseItem.id}
                    patientId={user.uid}
                    patientName={profile?.name || ''}
                    studentId={caseItem.acceptedStudentId}
                    studentName={acceptedRequest?.studentName || 'الطالب'}
                    studentAvatar={acceptedStudentAvatar}
                    onSuccess={(rev) => {
                      setExistingReview(rev)
                      setJustSubmittedReview(true)
                    }}
                  />
                )
              )}

            {role === 'student' && (
              <>
                {studentRequest?.status === 'accepted' ? (
                  <ContactPanel casePrivate={casePrivate} />
                ) : studentRequest?.status === 'pending' ? (
                  <section className="flex flex-col items-start gap-4 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
                    <p className="text-sm leading-[1.7] text-muted">
                      طلبك وصل للمريض. هنبلغك أول ما يرد.
                    </p>
                    <Button variant="primary" disabled>
                      تم الطلب
                    </Button>
                  </section>
                ) : studentRequest?.status === 'rejected' ? (
                  <section className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
                    <p className="text-sm leading-[1.7] text-muted">
                      المريض اختار طالب تاني.
                    </p>
                  </section>
                ) : caseItem.status === 'open' ? (
                  <section className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
                    {!showRequestForm ? (
                      <Button
                        variant="primary"
                        onClick={() => setShowRequestForm(true)}
                      >
                        اطلب الحالة
                      </Button>
                    ) : (
                      <form
                        onSubmit={handleSendRequest}
                        className="flex flex-col gap-4"
                      >
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor={noteId}
                            className="text-sm leading-[1.7] font-semibold text-ink"
                          >
                            رسالة للمريض (اختياري)
                          </label>
                          <textarea
                            id={noteId}
                            maxLength={300}
                            disabled={sendingRequest}
                            placeholder="اكتب نبذة قصيرة أو مواعيدك المناسبة"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            className="min-h-[120px] w-full resize-none rounded-xl border border-line bg-surface px-3 py-3 text-base leading-[1.7] text-ink text-start placeholder:text-faint transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-sunken disabled:text-faint"
                          />
                          <p className="text-xs leading-[1.6] font-medium text-muted text-end">
                            {note.length}/300
                          </p>
                        </div>

                        <FormError message={requestError} />

                        <div className="flex flex-wrap items-center gap-2">
                          <Button type="submit" loading={sendingRequest}>
                            ابعت الطلب
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={sendingRequest}
                            onClick={() => {
                              setShowRequestForm(false)
                              setRequestError('')
                            }}
                          >
                            إلغاء
                          </Button>
                        </div>
                      </form>
                    )}
                  </section>
                ) : (
                  <section className="rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
                    <p className="text-sm leading-[1.7] text-muted">
                      الحالة دي مش متاحة للطلبات دلوقتي.
                    </p>
                  </section>
                )}
              </>
            )}

            {isOwner && (
              <section className="flex flex-col gap-4">
                {['matched', 'in_treatment', 'closed'].includes(caseItem.status) &&
                  acceptedRequest && (
                    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
                      <span
                        className={`inline-flex h-6 w-fit items-center rounded-full px-3 text-xs font-semibold ${statusInfo.className}`}
                      >
                        {statusInfo.label}
                      </span>
                      <p className="text-base font-semibold text-ink">
                        {acceptedRequest.studentName}
                      </p>
                      <p className="text-xs leading-[1.6] font-medium text-muted">
                        {acceptedRequest.studentFaculty} · سنة{' '}
                        {acceptedRequest.studentYear}
                      </p>
                    </div>
                  )}

                <h2 className="text-xl leading-[1.45] font-bold text-ink">
                  الطلبات ({caseItem.requestCount ?? requests.length})
                </h2>

                {requests.length > Number(caseItem.requestCount ?? 0) && (
                  <p className="text-xs leading-[1.6] font-medium text-muted">
                    عدد الطلبات الفعلي ({requests.length}) أكبر من العداد الظاهر.
                  </p>
                )}

                {requests.length === 0 ? (
                  <div className="rounded-2xl border border-line bg-surface p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
                    <p className="text-base font-semibold text-ink">
                      لسه مفيش طلبات على الحالة دي.
                    </p>
                    <p className="mt-1 text-xs leading-[1.6] font-medium text-muted">
                      {caseTypeLabel} · {caseItem.city}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {requests.map((req) => (
                      <RequestRow
                        key={req.id}
                        request={req}
                        canAccept={caseItem.status === 'open'}
                        onAccept={(r) => {
                          setActionError('')
                          setConfirmState({ type: 'accept', request: r })
                        }}
                        onReject={(r) => {
                          setActionError('')
                          setConfirmState({ type: 'reject', request: r })
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {isOwner && caseItem.status === 'open' && (
              <SuggestedStudents caseItem={caseItem} />
            )}
          </>
        ) : null}
      </div>

      <ConfirmSheet
        open={Boolean(confirmState)}
        title={
          confirmState?.type === 'accept'
            ? `هتقبل ${confirmState.request.studentName}؟`
            : confirmState?.type === 'reject'
              ? `هترفض طلب ${confirmState.request.studentName}؟`
              : confirmState?.type === 'start_treatment'
                ? 'هتبدأ العلاج؟'
                : confirmState?.type === 'close_case'
                  ? 'هتقفل الحالة؟'
                  : ''
        }
        message={
          confirmState?.type === 'accept'
            ? 'اسمك ورقمك هيظهروا له، والحالة هتبقى "تم التطابق".'
            : confirmState?.type === 'reject'
              ? 'الحالة هتفضل مفتوحة للطلاب التانيين.'
              : confirmState?.type === 'start_treatment'
                ? 'الحالة هتبقى "تحت العلاج".'
                : confirmState?.type === 'close_case'
                  ? 'مش هتقدر ترجعها مفتوحة تاني.'
                  : ''
        }
        confirmLabel={
          confirmState?.type === 'accept'
            ? 'قبول الطالب'
            : confirmState?.type === 'reject'
              ? 'رفض الطلب'
              : confirmState?.type === 'start_treatment'
                ? 'ابدأ العلاج'
                : 'اقفل الحالة'
        }
        confirmVariant={
          confirmState?.type === 'reject' || confirmState?.type === 'close_case'
            ? 'danger'
            : 'primary'
        }
        loading={actionLoading}
        error={actionError}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!actionLoading) {
            setConfirmState(null)
            setActionError('')
          }
        }}
      />
    </AppShell>
  )
}
