import { useCallback, useEffect, useId, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { doc, getDoc } from 'firebase/firestore'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import CaseAnalysisCard from '../components/CaseAnalysisCard'
import CasePhotos from '../components/CasePhotos'
import CaseStatusActions from '../components/CaseStatusActions'
import ConfirmSheet from '../components/ConfirmSheet'
import ContactPanel from '../components/ContactPanel'
import FormError from '../components/FormError'
import OfferCard from '../components/OfferCard'
import RequestFromOfferSheet from '../components/RequestFromOfferSheet'
import RequestRow from '../components/RequestRow'
import ReviewForm from '../components/ReviewForm'
import StarRating from '../components/StarRating'
import SuggestedStudents from '../components/SuggestedStudents'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { ANALYSIS_ENABLED } from '../lib/ai'
import { getCaseAnalysis, saveCaseAnalysis } from '../lib/analysis'
import { setCaseContactVisibility } from '../lib/cases'
import { ensureChatExists, updateCaseStatus } from '../lib/chat'
import { toArabicError } from '../lib/errors'
import { db } from '../lib/firebase'
import { timeAgo } from '../lib/format'
import { casePoint, mapsUrl, osmEmbedUrl } from '../lib/geo'
import { listOffersForCase } from '../lib/offers'
import {
  acceptCaseRequest,
  getCachedCaseById,
  getCaseById,
  getCasePrivate,
  getStudentRequestForCase,
  listPatientCaseRequests,
  rejectCaseRequest,
  sendCaseRequest,
} from '../lib/requests'
import { getReviewForCase, resolveReviewByline } from '../lib/reviews'

const LOAD_DEADLINE_MS = 8000

function withTimeout(promise, ms, step) {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error('timeout')
        err.code = 'deadline-exceeded'
        err.step = step
        reject(err)
      }, ms)
    }),
  ]).finally(() => clearTimeout(timer))
}

const STATUS_BADGES = {
  open: { labelKey: 'status.open', className: 'border border-hairline dark:border-hairline-strong text-ink-text' },
  matched: { labelKey: 'status.matched', className: 'bg-skeleton text-ink-text' },
  in_treatment: { labelKey: 'status.in_treatment', className: 'bg-skeleton text-ink-text font-bold' },
  closed: { labelKey: 'status.closed', className: 'text-ink-muted' },
}

export default function CaseDetail() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, profile, role } = useAuth()
  const { lang, t } = useLang()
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
  const [caseOffers, setCaseOffers] = useState([])
  const [loadingCaseOffers, setLoadingCaseOffers] = useState(false)
  const [selectedOffer, setSelectedOffer] = useState(null)
  const [caseAnalysis, setCaseAnalysis] = useState(null)
  const [toast, setToast] = useState('')

  const backPath = role === 'student' ? '/cases' : '/dashboard'

  const loadDetail = useCallback(async () => {
    if (!id || !user?.uid || !role) {
      setLoadError(t('caseDetail.loadError'))
      setLoading(false)
      return
    }

    const startedAt = performance.now()
    let slowStep = 'getCaseById'
    let slowMs = 0
    const trackStep = async (stepName, promise) => {
      const stepStart = performance.now()
      const res = await withTimeout(promise, LOAD_DEADLINE_MS, stepName)
      const stepMs = performance.now() - stepStart
      if (stepMs > slowMs) {
        slowMs = stepMs
        slowStep = stepName
      }
      return res
    }

    setLoadError('')
    setNotFound(false)

    let usedCache = false
    const cached = await getCachedCaseById(id)
    if (cached) {
      setCaseItem(cached)
      setLoading(false)
      usedCache = true
    } else {
      setLoading(true)
    }

    try {
      const found = await trackStep('getCaseById', getCaseById(id))
      if (!found) {
        setNotFound(true)
        setCaseItem(null)
        return
      }
      setCaseItem(found)

      if (role === 'student') {
        const req = await trackStep(
          'getStudentRequestForCase',
          getStudentRequestForCase(id, user.uid)
        )
        setStudentRequest(req)

        if (
          found.contactRevealed === true &&
          (user.uid === found.patientId || user.uid === found.acceptedStudentId)
        ) {
          try {
            const priv = await trackStep('getCasePrivate', getCasePrivate(id))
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
        const list = await trackStep(
          'listPatientCaseRequests',
          listPatientCaseRequests(user.uid, id)
        )
        setRequests(list)

        if (ANALYSIS_ENABLED && found.photos?.length > 0) {
          try {
            const storedAnalysis = await getCaseAnalysis(id)
            setCaseAnalysis(storedAnalysis)
          } catch {
            setCaseAnalysis(null)
          }
        } else {
          setCaseAnalysis(null)
        }

        if (found.acceptedStudentId) {
          try {
            const studentSnap = await trackStep(
              'getAcceptedStudent',
              getDoc(doc(db, 'studentProfiles', found.acceptedStudentId))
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
            const rev = await trackStep(
              'getReviewForCase',
              getReviewForCase(id, user.uid)
            )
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
      if (err?.code === 'deadline-exceeded') {
        slowStep = err.step || slowStep
        if (!usedCache) {
          setLoadError(t('caseDetail.timeoutError'))
        }
      } else if (!usedCache) {
        setLoadError(toArabicError(err))
      }
    } finally {
      if (import.meta.env.DEV) {
        console.info('[case] load', {
          id,
          ms: Math.round(performance.now() - startedAt),
          slowStep,
        })
      }
      setLoading(false)
    }
  }, [id, user?.uid, role, t])

  useEffect(() => {
    loadDetail()
  }, [loadDetail])

  useEffect(() => {
    const incomingToast = location.state?.toast
    if (!incomingToast) return
    setToast(incomingToast)
    loadDetail()
    const timer = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(timer)
  }, [location.state, loadDetail])

  useEffect(() => {
    let cancelled = false
    async function loadOffers() {
      if (role !== 'patient' || !caseItem || caseItem.patientId !== user?.uid || caseItem.status !== 'open') {
        setCaseOffers([])
        setLoadingCaseOffers(false)
        return
      }
      setLoadingCaseOffers(true)
      try {
        const list = await listOffersForCase(caseItem)
        if (!cancelled) setCaseOffers(list)
      } catch {
        if (!cancelled) setCaseOffers([])
      } finally {
        if (!cancelled) setLoadingCaseOffers(false)
      }
    }
    loadOffers()
    return () => {
      cancelled = true
    }
  }, [role, caseItem, user?.uid])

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
      } else if (
        confirmState.type === 'reveal_contact' ||
        confirmState.type === 'hide_contact'
      ) {
        const nextReveal = confirmState.type === 'reveal_contact'
        await setCaseContactVisibility({
          caseId: caseItem.id,
          patientId: user.uid,
          reveal: nextReveal,
          patientName: profile?.name || '',
          patientPhone: profile?.phone || '',
        })
        setCaseItem((prev) =>
          prev ? { ...prev, contactRevealed: nextReveal } : prev
        )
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

  const caseTypeLabel = caseItem?.caseType ? t(`caseType.${caseItem.caseType}`) : ''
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
  const mapPoint = caseItem ? casePoint(caseItem) : null
  const mapHref = mapPoint ? mapsUrl(mapPoint) : null
  const mapEmbedSrc = mapPoint ? osmEmbedUrl(mapPoint) : null

  return (
    <AppShell>
      <div className="flex flex-col text-start">
        <header className="sticky top-[53px] md:top-0 z-20 flex h-[53px] items-center justify-between gap-2 border-b border-hairline bg-canvas/95 px-2 backdrop-blur-sm">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              to={backPath}
              aria-label={t('common.back')}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-pill text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              <ChevronLeft
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
                className="rtl:rotate-180"
              />
            </Link>
            <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text">
              {caseItem ? caseItem.title : t('common.back')}
            </h1>
          </div>
          {caseItem && (
            <span
              className={`inline-flex h-6 shrink-0 items-center rounded-pill px-3 text-xs font-semibold ${statusInfo.className}`}
            >
              {t(statusInfo.labelKey)}
            </span>
          )}
        </header>

        {loading ? (
          <div className="flex flex-col gap-4 border-b border-hairline px-4 py-4">
            <div className="flex items-center justify-between">
              <div className="h-6 w-20 rounded-pill bg-skeleton animate-pulse" />
              <div className="h-6 w-20 rounded-pill bg-skeleton animate-pulse" />
            </div>
            <div className="h-8 w-3/4 rounded-xl bg-skeleton animate-pulse" />
            <div className="h-4 w-48 rounded-xl bg-skeleton animate-pulse" />
            <div className="h-24 w-full rounded-xl bg-skeleton animate-pulse" />
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-start gap-4 border-b border-hairline px-4 py-4">
            <FormError message={loadError} />
            <Button variant="secondary" onClick={loadDetail}>
              {t('common.tryAgain')}
            </Button>
          </div>
        ) : notFound ? (
          <div className="border-b border-hairline px-4 py-8 text-center">
            <p className="text-[15px] font-semibold text-ink-text">
              {t('caseDetail.notFound')}
            </p>
          </div>
        ) : caseItem ? (
          <>
            <article className="flex flex-col gap-3 border-b border-hairline px-4 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-6 items-center rounded-pill border border-hairline dark:border-hairline-strong px-3 text-xs font-semibold text-ink-text">
                  {caseTypeLabel}
                </span>
                <span className="text-[13px] font-medium text-ink-muted">
                  {t(`city.${caseItem.city}`)} · {caseItem.area} · {timeAgo(caseItem.createdAt, lang)}
                </span>
              </div>

              <h2 className="text-[20px] leading-6 font-bold text-ink-text">
                {caseItem.title}
              </h2>

              <p
                className={`text-[15px] ${
                  lang === 'ar' ? 'leading-6' : 'leading-5'
                } text-ink-text whitespace-pre-line`}
              >
                {caseItem.description}
              </p>

              <CasePhotos
                photos={caseItem.photos}
                title={caseItem.title}
                variant="detail"
              />

              {mapPoint && (
                <div className="flex flex-col gap-2">
                  {mapHref && (
                    <div>
                      <a
                        href={mapHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center text-[15px] font-semibold text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
                      >
                        {t('caseDetail.viewOnMap')}
                      </a>
                    </div>
                  )}
                  {mapEmbedSrc && (
                    // Static OpenStreetMap export iframe: no tile library, stylesheet, or JS bundle needed for one preview.
                    <iframe
                      src={mapEmbedSrc}
                      title={t('caseDetail.mapTitle')}
                      loading="lazy"
                      className="w-full aspect-[2/1] rounded-xl border border-hairline grayscale contrast-105"
                    />
                  )}
                </div>
              )}

              {isOwner ? (
                <div className="flex flex-col gap-3 border-t border-hairline-subtle pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-6 items-center rounded-pill px-3 text-xs font-semibold ${
                        caseItem.contactRevealed
                          ? 'border border-hairline dark:border-hairline-strong text-ink-text'
                          : 'bg-skeleton text-ink-muted'
                      }`}
                    >
                      {caseItem.contactRevealed
                        ? t('caseDetail.contactRevealed')
                        : t('caseDetail.contactHidden')}
                    </span>
                  </div>
                  <p className="text-[15px] leading-5 text-ink-text">
                    {caseItem.contactRevealed
                      ? t('caseDetail.contactRevealedDesc')
                      : t('caseDetail.contactHiddenDesc')}
                  </p>
                  <div>
                    <Button
                      variant="secondary"
                      disabled={actionLoading}
                      onClick={() => {
                        setActionError('')
                        setConfirmState({
                          type: caseItem.contactRevealed
                            ? 'hide_contact'
                            : 'reveal_contact',
                        })
                      }}
                    >
                      {caseItem.contactRevealed
                        ? t('caseDetail.hideContact')
                        : t('caseDetail.revealContact')}
                    </Button>
                  </div>
                </div>
              ) : isAcceptedStudent &&
                caseItem.contactRevealed === true &&
                casePrivate?.revealed === true ? (
                <div className="border-t border-hairline-subtle pt-3">
                  <ContactPanel casePrivate={casePrivate} />
                </div>
              ) : (
                <div className="flex items-start gap-2 border-t border-hairline-subtle pt-3">
                  <div
                    aria-hidden="true"
                    className="h-10 w-10 shrink-0 rounded-full bg-skeleton"
                  />
                  <div className="flex flex-col">
                    <span className="text-[15px] font-bold text-ink-text">
                      {t('caseCard.anonymous')}
                    </span>
                    <span className="text-[13px] font-medium text-ink-muted">
                      {t('caseDetail.anonNote')}
                    </span>
                  </div>
                </div>
              )}
              {canOpenChat && (
                <div className="flex flex-col gap-2 border-t border-hairline-subtle pt-3">
                  <FormError message={chatError} />
                  <div>
                    <Button
                      variant="primary"
                      loading={openingChat}
                      onClick={handleOpenChat}
                      className="w-full sm:w-auto"
                    >
                      {t('caseDetail.openChat')}
                    </Button>
                  </div>
                </div>
              )}
            </article>

            {ANALYSIS_ENABLED && isOwner && caseItem.photos?.length > 0 && (
              <div className="border-b border-hairline px-4 py-4">
                <CaseAnalysisCard
                  caseId={caseItem.id}
                  photo={caseItem.photos[0].data}
                  description={caseItem.description}
                  caseType={caseItem.caseType}
                  initialAnalysis={caseAnalysis}
                  onResult={async (res) => {
                    setCaseAnalysis(res)
                    if (res) {
                      try {
                        await saveCaseAnalysis(caseItem.id, res)
                      } catch (err) {
                        if (import.meta.env.DEV) {
                          console.error('Failed to save case analysis:', err)
                        }
                      }
                    }
                  }}
                />
              </div>
            )}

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
                  <section className="flex flex-col gap-2 border-b border-hairline px-4 py-4 text-start">
                    {justSubmittedReview && (
                      <p className="text-sm font-semibold text-success">
                        {t('caseDetail.reviewSaved')}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-bold text-ink-text">
                        {resolveReviewByline(existingReview, caseItem)}
                      </span>
                      <span className="text-[13px] font-medium text-ink-muted">
                        {timeAgo(existingReview.createdAt, lang)}
                      </span>
                    </div>
                    <StarRating value={existingReview.rating} readOnly />
                    {existingReview.comment && (
                      <p className="text-[15px] leading-6 text-ink-text">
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
                    studentName={acceptedRequest?.studentName || t('offerSheet.defaultStudent')}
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
                  !(caseItem.contactRevealed === true && casePrivate?.revealed === true) ? (
                    <section className="border-b border-hairline px-4 py-4">
                      <p className="text-[15px] leading-6 text-ink-muted">
                        {t('caseDetail.acceptedHiddenContact')}
                      </p>
                    </section>
                  ) : null
                ) : studentRequest?.status === 'pending' ? (
                  <section className="flex flex-col items-start gap-4 border-b border-hairline px-4 py-4">
                    <p className="text-[15px] leading-6 text-ink-muted">
                      {t('caseDetail.requestSent')}
                    </p>
                    <Button variant="primary" disabled>
                      {t('caseDetail.requestedBtn')}
                    </Button>
                  </section>
                ) : studentRequest?.status === 'rejected' ? (
                  <section className="border-b border-hairline px-4 py-4">
                    <p className="text-[15px] leading-6 text-ink-muted">
                      {t('caseDetail.requestRejected')}
                    </p>
                  </section>
                ) : caseItem.status === 'open' ? (
                  <section className="border-b border-hairline px-4 py-4">
                    {!showRequestForm ? (
                      <Button
                        variant="primary"
                        onClick={() => setShowRequestForm(true)}
                      >
                        {t('caseDetail.requestBtn')}
                      </Button>
                    ) : (
                      <form
                        onSubmit={handleSendRequest}
                        className="flex flex-col gap-4"
                      >
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor={noteId}
                            className="text-[15px] leading-5 font-bold text-ink-text"
                          >
                            {t('caseDetail.noteToPatient')}
                          </label>
                          <textarea
                            id={noteId}
                            maxLength={300}
                            disabled={sendingRequest}
                            placeholder={t('caseDetail.notePlaceholder')}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            className="min-h-[120px] w-full resize-none rounded-xl border border-hairline bg-surface px-3 py-3 text-[15px] leading-6 text-ink-text text-start placeholder:text-ink-subtle transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-hairline-strong focus:ring-2 focus:ring-focus/20 focus:outline-none disabled:bg-skeleton disabled:text-ink-muted"
                          />
                          <p className="text-xs leading-[1.6] font-medium text-ink-muted text-end">
                            {note.length}/300
                          </p>
                        </div>

                        <FormError message={requestError} />

                        <div className="flex flex-wrap items-center gap-2">
                          <Button type="submit" loading={sendingRequest}>
                            {t('caseDetail.sendRequest')}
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
                            {t('common.cancel')}
                          </Button>
                        </div>
                      </form>
                    )}
                  </section>
                ) : (
                  <section className="border-b border-hairline px-4 py-4">
                    <p className="text-[15px] leading-6 text-ink-muted">
                      {t('caseDetail.notOpenForRequests')}
                    </p>
                  </section>
                )}
              </>
            )}

            {isOwner && (
              <section className="flex flex-col gap-3 border-b border-hairline px-4 py-4">
                {['matched', 'in_treatment', 'closed'].includes(caseItem.status) &&
                  acceptedRequest && (
                    <div className="flex flex-col gap-1 border-b border-hairline-subtle pb-3">
                      <span
                        className={`inline-flex h-6 w-fit items-center rounded-pill px-3 text-xs font-semibold ${statusInfo.className}`}
                      >
                        {t(statusInfo.labelKey)}
                      </span>
                      <p className="text-[15px] font-bold text-ink-text">
                        {acceptedRequest.studentName}
                      </p>
                      <p className="text-[13px] font-medium text-ink-muted">
                        {acceptedRequest.studentFaculty} ·{' '}
                        {t('common.year', { year: acceptedRequest.studentYear })}
                      </p>
                    </div>
                  )}

                <h2 className="text-[20px] leading-6 font-bold text-ink-text">
                  {t('caseDetail.requestsHeading', {
                    count: caseItem.requestCount ?? requests.length,
                  })}
                </h2>

                {requests.length > Number(caseItem.requestCount ?? 0) && (
                  <p className="text-xs leading-[1.6] font-medium text-ink-muted">
                    {t('caseDetail.counterMismatch', { actual: requests.length })}
                  </p>
                )}

                {requests.length === 0 ? (
                  <div className="py-2 text-start">
                    <p className="text-[15px] font-semibold text-ink-text">
                      {t('caseDetail.noRequests')}
                    </p>
                    <p className="mt-1 text-[13px] font-medium text-ink-muted">
                      {caseTypeLabel} · {t(`city.${caseItem.city}`)}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col">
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

            {isOwner && (
              <section className="flex flex-col gap-3 border-b border-hairline px-4 py-4 text-start">
                {caseItem.status === 'open' ? (
                  <>
                    <h2 className="text-[20px] leading-6 font-bold text-ink-text">
                      {t('caseDetail.availableStudents')}
                    </h2>
                    {loadingCaseOffers ? (
                      <div className="flex flex-col">
                        <div className="h-24 w-full border-b border-hairline-subtle py-3 bg-skeleton animate-pulse rounded-xl" />
                        <div className="mt-2 h-24 w-full border-b border-hairline-subtle py-3 bg-skeleton animate-pulse rounded-xl" />
                      </div>
                    ) : caseOffers.length === 0 ? (
                      <p className="text-[15px] leading-6 text-ink-muted">
                        {t('caseDetail.noAvailableOffers')}
                      </p>
                    ) : (
                      <div className="flex flex-col">
                        {caseOffers.map((row) => (
                          <OfferCard
                            key={row.offer.id}
                            offer={row.offer}
                            distanceKm={row.distanceKm}
                            compact
                            onRequest={(offer) => setSelectedOffer(offer)}
                          />
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[15px] leading-6 text-ink-muted">
                    {t('caseDetail.postCaseForOffers')}
                  </p>
                )}
              </section>
            )}
          </>
        ) : null}
      </div>

      <ConfirmSheet
        open={Boolean(confirmState)}
        title={
          confirmState?.type === 'accept'
            ? t('caseDetail.confirmAcceptTitle', { name: confirmState.request.studentName })
            : confirmState?.type === 'reject'
              ? t('caseDetail.confirmRejectTitle', { name: confirmState.request.studentName })
              : confirmState?.type === 'start_treatment'
                ? t('caseDetail.confirmStartTitle')
                : confirmState?.type === 'close_case'
                  ? t('caseDetail.confirmCloseTitle')
                  : confirmState?.type === 'reveal_contact'
                    ? t('caseDetail.confirmRevealTitle')
                    : confirmState?.type === 'hide_contact'
                      ? t('caseDetail.confirmHideTitle')
                      : ''
        }
        message={
          confirmState?.type === 'accept'
            ? t('caseDetail.confirmAcceptMsg')
            : confirmState?.type === 'reject'
              ? t('caseDetail.confirmRejectMsg')
              : confirmState?.type === 'start_treatment'
                ? t('caseDetail.confirmStartMsg')
                : confirmState?.type === 'close_case'
                  ? t('caseDetail.confirmCloseMsg')
                  : confirmState?.type === 'reveal_contact'
                    ? t('caseDetail.confirmRevealMsg')
                    : confirmState?.type === 'hide_contact'
                      ? t('caseDetail.confirmHideMsg')
                      : ''
        }
        confirmLabel={
          confirmState?.type === 'accept'
            ? t('caseDetail.confirmAcceptBtn')
            : confirmState?.type === 'reject'
              ? t('caseDetail.confirmRejectBtn')
              : confirmState?.type === 'start_treatment'
                ? t('caseDetail.confirmStartBtn')
                : confirmState?.type === 'close_case'
                  ? t('caseDetail.confirmCloseBtn')
                  : confirmState?.type === 'reveal_contact'
                    ? t('caseDetail.confirmRevealBtn')
                    : t('caseDetail.confirmHideBtn')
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
      <RequestFromOfferSheet
        open={Boolean(selectedOffer)}
        offer={selectedOffer}
        initialCaseId={caseItem?.id || ''}
        onClose={() => setSelectedOffer(null)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 bottom-20 z-50 mx-auto max-w-md rounded-2xl border border-hairline border-s-4 border-s-success bg-ink px-4 py-3 text-center text-sm font-semibold text-canvas md:bottom-6"
        >
          {toast}
        </div>
      )}
    </AppShell>
  )
}
