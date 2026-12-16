import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore'
import { db } from './firebase'

function toMillis(ts) {
  if (!ts) return 0
  if (typeof ts.toMillis === 'function') return ts.toMillis()
  if (typeof ts.toDate === 'function') return ts.toDate().getTime()
  return new Date(ts).getTime() || 0
}

export function buildReviewByline({ patientName, caseId, revealed }) {
  if (revealed) {
    const first = String(patientName || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)[0]
    if (first) {
      return first.slice(0, 40)
    }
  }
  const suffix = String(caseId || '')
    .trim()
    .slice(-3)
    .toUpperCase()
  return suffix ? `مريض ${suffix}` : 'مريض'
}

export function resolveReviewByline(review, caseItem = null) {
  const caseId = caseItem?.id || review?.caseId || review?.id || ''
  if (caseItem) {
    if (caseItem.contactRevealed === true) {
      const candidate = String(review?.patientLabel || '').trim()
      if (candidate && !/^مريض(\s|$)/.test(candidate) && !candidate.includes('.')) {
        return candidate.split(/\s+/)[0].slice(0, 40)
      }
    }
    return buildReviewByline({
      patientName: '',
      caseId,
      revealed: false,
    })
  }

  const stored = String(review?.patientLabel || '').trim()
  if (/^مريض [A-Z0-9]{3}$/.test(stored)) {
    return stored
  }
  if (
    stored &&
    stored !== 'مريض' &&
    !stored.includes(' ') &&
    !stored.includes('.')
  ) {
    return stored
  }
  return buildReviewByline({
    patientName: '',
    caseId,
    revealed: false,
  })
}

export function maskPatientName(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'مريض'
  return parts[0].slice(0, 40)
}

export async function listPatientReviews(patientId) {
  const q = query(
    collection(db, 'reviews'),
    where('patientId', '==', patientId)
  )
  const snap = await getDocs(q)
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  return items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
}

export async function listStudentReviews(studentId) {
  const q = query(
    collection(db, 'reviews'),
    where('studentId', '==', studentId)
  )
  const snap = await getDocs(q)
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  return items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
}

export async function getReviewForCase(caseId, patientId) {
  const items = await listPatientReviews(patientId)
  return items.find((r) => r.caseId === caseId || r.id === caseId) || null
}

export async function submitCaseReview({
  caseId,
  patientId,
  patientName,
  studentId,
  rating,
  comment = '',
}) {
  const reviewRef = doc(db, 'reviews', caseId)
  const profileRef = doc(db, 'studentProfiles', studentId)
  const caseRef = doc(db, 'cases', caseId)
  const numericRating = Number(rating)
  const trimmedComment = String(comment || '').trim().slice(0, 400)

  return runTransaction(db, async (tx) => {
    let existingReview = null
    try {
      const reviewSnap = await tx.get(reviewRef)
      if (reviewSnap.exists()) {
        existingReview = { id: reviewSnap.id, ...reviewSnap.data() }
      }
    } catch (err) {
      if (err?.code !== 'permission-denied') {
        throw err
      }
    }

    if (existingReview) {
      return { alreadySubmitted: true, review: existingReview }
    }

    const profileSnap = await tx.get(profileRef)
    const caseSnap = await tx.get(caseRef)

    if (!caseSnap.exists()) {
      throw new Error('الحالة مش موجودة.')
    }
    const caseData = caseSnap.data()
    if (
      caseData.status !== 'closed' ||
      caseData.patientId !== patientId ||
      caseData.acceptedStudentId !== studentId
    ) {
      throw new Error('مش مسموح تقييم الحالة دي.')
    }

    if (!profileSnap.exists()) {
      throw new Error('ملف الطالب مش موجود.')
    }
    const profileData = profileSnap.data()
    const currentCount = Number(profileData.ratingCount || 0)
    const currentAvg = Number(profileData.ratingAvg || 0)
    const currentSum =
      typeof profileData.ratingSum === 'number'
        ? profileData.ratingSum
        : Math.round(currentAvg * currentCount)

    const nextCount = currentCount + 1
    const nextSum = currentSum + numericRating
    const nextAvg = Math.round((nextSum / nextCount) * 100) / 100

    const patientLabel = buildReviewByline({
      patientName,
      caseId,
      revealed: caseData.contactRevealed === true,
    })

    const reviewDoc = {
      caseId,
      patientId,
      patientLabel,
      studentId,
      rating: numericRating,
      comment: trimmedComment,
      createdAt: serverTimestamp(),
    }

    tx.set(reviewRef, reviewDoc)
    tx.update(profileRef, {
      ratingAvg: nextAvg,
      ratingCount: nextCount,
      ratingSum: nextSum,
      updatedAt: serverTimestamp(),
    })

    return {
      alreadySubmitted: false,
      review: {
        id: caseId,
        ...reviewDoc,
        createdAt: new Date(),
      },
    }
  })
}
