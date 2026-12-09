import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from './firebase'

function toMillis(ts) {
  if (!ts) return 0
  if (typeof ts.toMillis === 'function') return ts.toMillis()
  if (typeof ts.toDate === 'function') return ts.toDate().getTime()
  return new Date(ts).getTime() || 0
}

export async function getCaseById(caseId) {
  const snap = await getDoc(doc(db, 'cases', caseId))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

export async function getCasePrivate(caseId) {
  const snap = await getDoc(doc(db, 'casePrivate', caseId))
  return snap.exists() ? snap.data() : null
}

export async function getStudentRequestForCase(caseId, studentId) {
  const q = query(
    collection(db, 'caseRequests'),
    where('studentId', '==', studentId)
  )
  const snap = await getDocs(q)
  const match = snap.docs.find((d) => d.data().caseId === caseId)
  return match ? { id: match.id, ...match.data() } : null
}

export async function listStudentRequests(studentId) {
  const q = query(
    collection(db, 'caseRequests'),
    where('studentId', '==', studentId)
  )
  const snap = await getDocs(q)
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  return items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
}

export async function listPatientCaseRequests(patientId, caseId) {
  const q = query(
    collection(db, 'caseRequests'),
    where('patientId', '==', patientId)
  )
  const snap = await getDocs(q)
  const items = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((item) => item.caseId === caseId)
  return items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
}

export async function sendCaseRequest({
  caseItem,
  studentId,
  message = '',
}) {
  const studentSnap = await getDoc(doc(db, 'studentProfiles', studentId))
  if (!studentSnap.exists()) {
    throw new Error('ملف الطالب مش موجود.')
  }
  const studentProfile = studentSnap.data()

  const requestId = `${caseItem.id}_${studentId}`
  const requestRef = doc(db, 'caseRequests', requestId)
  const trimmedMessage = String(message || '').trim().slice(0, 300)

  await setDoc(requestRef, {
    caseId: caseItem.id,
    patientId: caseItem.patientId,
    studentId,
    studentName: studentProfile.name,
    studentFaculty: `${studentProfile.faculty} - ${studentProfile.university}`,
    studentYear: studentProfile.year,
    message: trimmedMessage,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  // Increment the cosmetic request counter separately after the request exists.
  try {
    const currentCount = Number(caseItem.requestCount || 0)
    await updateDoc(doc(db, 'cases', caseItem.id), {
      requestCount: currentCount + 1,
      updatedAt: serverTimestamp(),
    })
  } catch (err) {
    if (import.meta.env.DEV) {
      console.error('Failed to increment requestCount:', err)
    }
  }
}

export async function acceptCaseRequest({
  caseId,
  studentId,
  patientId,
  patientName,
  patientPhone,
  otherPendingRequestIds = [],
}) {
  const caseRef = doc(db, 'cases', caseId)
  const targetReqRef = doc(db, 'caseRequests', `${caseId}_${studentId}`)
  const privateRef = doc(db, 'casePrivate', caseId)
  const otherRefs = otherPendingRequestIds
    .filter((id) => id !== `${caseId}_${studentId}`)
    .map((id) => doc(db, 'caseRequests', id))

  await runTransaction(db, async (tx) => {
    const caseSnap = await tx.get(caseRef)
    const targetReqSnap = await tx.get(targetReqRef)
    const privateSnap = await tx.get(privateRef)
    const otherSnaps = await Promise.all(otherRefs.map((ref) => tx.get(ref)))

    if (!caseSnap.exists() || caseSnap.data().patientId !== patientId) {
      throw new Error('مش مسموح لك تعدل الحالة دي.')
    }
    if (caseSnap.data().status !== 'open') {
      throw new Error('الحالة دي مش مفتوحة دلوقتي.')
    }
    if (!targetReqSnap.exists() || targetReqSnap.data().status !== 'pending') {
      throw new Error('الطلب ده مش قيد المراجعة.')
    }

    tx.update(targetReqRef, {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    })

    for (const otherSnap of otherSnaps) {
      if (otherSnap.exists() && otherSnap.data().status === 'pending') {
        tx.update(otherSnap.ref, {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        })
      }
    }

    tx.update(caseRef, {
      status: 'matched',
      acceptedStudentId: studentId,
      contactRevealed: true,
      updatedAt: serverTimestamp(),
    })

    if (!privateSnap.exists()) {
      tx.set(privateRef, {
        patientId,
        name: patientName,
        phone: patientPhone,
        revealed: true,
        revealedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    } else {
      tx.update(privateRef, {
        revealed: true,
        revealedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    }
  })
}

export async function rejectCaseRequest(requestId) {
  await updateDoc(doc(db, 'caseRequests', requestId), {
    status: 'rejected',
    updatedAt: serverTimestamp(),
  })
}
