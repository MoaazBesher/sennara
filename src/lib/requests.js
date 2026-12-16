import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { auth, db } from './firebase'

function toMillis(ts) {
  if (!ts) return 0
  if (typeof ts.toMillis === 'function') return ts.toMillis()
  if (typeof ts.toDate === 'function') return ts.toDate().getTime()
  return new Date(ts).getTime() || 0
}

export async function getCachedCaseById(caseId) {
  try {
    const snap = await getDocFromCache(doc(db, 'cases', caseId))
    return snap.exists() ? { id: snap.id, ...snap.data() } : null
  } catch {
    return null
  }
}

export async function getCaseById(caseId) {
  const snap = await getDoc(doc(db, 'cases', caseId))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

export async function getCasePrivate(caseId) {
  try {
    const snap = await getDoc(doc(db, 'casePrivate', caseId))
    return snap.exists() ? snap.data() : null
  } catch (err) {
    if (err?.code === 'permission-denied') {
      return null
    }
    throw err
  }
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
    throw new Error('student-profile-missing')
  }
  const studentProfile = studentSnap.data()

  const requestId = `${caseItem.id}_${studentId}`
  const requestRef = doc(db, 'caseRequests', requestId)
  const caseRef = doc(db, 'cases', caseItem.id)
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

  // Bump requestCount in a transaction reading the fresh case doc so concurrent
  // requests do not fail the exact +1 rule on a stale in-memory counter.
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(caseRef)
      if (!snap.exists()) return
      tx.update(caseRef, {
        requestCount: (snap.data().requestCount ?? 0) + 1,
        updatedAt: serverTimestamp(),
      })
    })
  } catch (err) {
    if (import.meta.env.DEV) {
      console.error('Failed to increment requestCount:', err)
    }
  }
}

// Patient-initiated request from a student's offer. Atomically creates the
// request document and increments cases.requestCount by 1 in one transaction.
export async function openRequestFromOffer({
  caseItem,
  student,
  message = '',
}) {
  const studentId = student?.uid || student?.id || student?.studentId
  if (!caseItem?.id || !caseItem?.patientId || !studentId) {
    throw new Error('case-missing')
  }

  const requestId = `${caseItem.id}_${studentId}`
  const requestRef = doc(db, 'caseRequests', requestId)
  const caseRef = doc(db, 'cases', caseItem.id)
  const trimmedMessage = String(message || '').trim().slice(0, 300)

  const payload = {
    caseId: caseItem.id,
    patientId: caseItem.patientId,
    studentId,
    studentName: student.name || '',
    studentFaculty: student.university
      ? `${student.faculty} - ${student.university}`
      : student.faculty || '',
    studentYear: Number(student.year || 1),
    message: trimmedMessage,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }

  await runTransaction(db, async (tx) => {
    const existing = await tx.get(requestRef)
    if (existing.exists()) {
      throw new Error('already-exists')
    }
    const caseSnap = await tx.get(caseRef)
    if (!caseSnap.exists()) {
      throw new Error('case-missing')
    }
    tx.set(requestRef, payload)
    tx.update(caseRef, {
      requestCount: (caseSnap.data().requestCount ?? 0) + 1,
      updatedAt: serverTimestamp(),
    })
  })

  return requestId
}

// casePrivate is never read here on purpose. A missing document is not an empty
// read under the published rule: the get is denied because `resource` is null,
// which used to kill this transaction for every case posted with the reveal
// toggle off. set() with the full document is a create when the document is
// absent and an update when it exists, and the same payload satisfies both rules.
export async function acceptCaseRequest({
  caseId,
  requestId,
  studentId,
  patientName,
  patientPhone,
}) {
  const uid = auth.currentUser.uid
  const caseRef = doc(db, 'cases', caseId)
  const targetRequestRef = doc(db, 'caseRequests', requestId)
  const privateRef = doc(db, 'casePrivate', caseId)

  let resolvedName = patientName
  let resolvedPhone = patientPhone
  if (!resolvedName || !resolvedPhone) {
    const userSnap = await getDoc(doc(db, 'users', uid))
    if (userSnap.exists()) {
      const userData = userSnap.data()
      resolvedName = resolvedName || userData.name || ''
      resolvedPhone = resolvedPhone || userData.phone || ''
    }
  }

  // Read outside the transaction: a query is not allowed inside one, and the ids
  // of the sibling requests do not need to be atomic with the rest.
  // The rules require patientId on any caseRequests query, so filter on that alone
  // and narrow to this case and to pending in memory. One equality filter needs no
  // composite index; adding status here would ask for one.
  const siblingsSnap = await getDocs(
    query(collection(db, 'caseRequests'), where('patientId', '==', uid))
  )
  const siblings = siblingsSnap.docs.filter(
    (d) =>
      d.data().caseId === caseId &&
      d.data().status === 'pending' &&
      d.id !== requestId
  )

  await runTransaction(db, async (tx) => {
    const caseSnap = await tx.get(caseRef)
    if (!caseSnap.exists()) throw new Error('case-missing')
    const caseDoc = caseSnap.data()
    if (caseDoc.patientId !== uid) throw new Error('not-owner')
    if (caseDoc.status !== 'open') throw new Error('case-not-open')

    const targetSnap = await tx.get(targetRequestRef)
    if (!targetSnap.exists()) throw new Error('request-missing')
    if (targetSnap.data().status !== 'pending') {
      throw new Error('request-not-pending')
    }

    tx.update(targetRequestRef, {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    })
    siblings.forEach((d) => {
      tx.update(d.ref, { status: 'rejected', updatedAt: serverTimestamp() })
    })
    tx.update(caseRef, {
      status: 'matched',
      acceptedStudentId: studentId,
      contactRevealed: true,
      updatedAt: serverTimestamp(),
    })
    tx.set(privateRef, {
      patientId: uid,
      name: resolvedName,
      phone: resolvedPhone,
      revealed: true,
      revealedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  })
}

export async function rejectCaseRequest(requestId) {
  await updateDoc(doc(db, 'caseRequests', requestId), {
    status: 'rejected',
    updatedAt: serverTimestamp(),
  })
}
