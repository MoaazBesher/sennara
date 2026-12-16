import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from './firebase'
import { roundPoint } from './geo'

const PAGE_SIZE = 12
const MAX_TOTAL_PHOTO_CHARS = 400000

export async function createCase({
  patientId,
  caseType,
  title,
  description,
  photos = [],
  city,
  area,
  geo = null,
  revealContact,
  patientName,
  patientPhone,
}) {
  const totalPhotoChars = photos.reduce(
    (sum, p) => sum + (typeof p?.data === 'string' ? p.data.length : 0),
    0
  )
  if (totalPhotoChars > MAX_TOTAL_PHOTO_CHARS) {
    throw new Error('photo-budget-exceeded')
  }

  const formattedPhotos = photos.slice(0, 2).map((p) => ({
    data: p.data,
    width: p.width,
    height: p.height,
    uploadedBy: patientId,
    uploadedAt: Timestamp.now(),
  }))

  const caseRef = doc(collection(db, 'cases'))
  const roundedGeo = roundPoint(geo)

  const caseDoc = {
    patientId,
    caseType,
    title,
    description,
    photos: formattedPhotos,
    city,
    area,
    status: 'open',
    acceptedStudentId: null,
    contactRevealed: false,
    requestCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
  if (roundedGeo) {
    caseDoc.geo = roundedGeo
  }

  await setDoc(caseRef, caseDoc)

  if (revealContact) {
    const batch = writeBatch(db)
    batch.update(caseRef, {
      contactRevealed: true,
      updatedAt: serverTimestamp(),
    })
    batch.set(doc(db, 'casePrivate', caseRef.id), {
      patientId,
      name: patientName,
      phone: patientPhone,
      revealed: true,
      revealedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    await batch.commit()
  }

  return caseRef.id
}

export async function setCaseContactVisibility({
  caseId,
  patientId,
  reveal,
  patientName,
  patientPhone,
}) {
  const nextReveal = Boolean(reveal)
  const batch = writeBatch(db)
  batch.update(doc(db, 'cases', caseId), {
    contactRevealed: nextReveal,
    updatedAt: serverTimestamp(),
  })
  batch.set(doc(db, 'casePrivate', caseId), {
    patientId,
    name: patientName,
    phone: patientPhone,
    revealed: nextReveal,
    revealedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  await batch.commit()
}

export async function listMyCases(patientId) {
  const q = query(
    collection(db, 'cases'),
    where('patientId', '==', patientId),
    orderBy('createdAt', 'desc'),
    limit(PAGE_SIZE)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export async function listOpenCases(cursor = null) {
  const constraints = [
    where('status', '==', 'open'),
    orderBy('createdAt', 'desc'),
  ]
  if (cursor) {
    constraints.push(startAfter(cursor))
  }
  constraints.push(limit(PAGE_SIZE))

  const q = query(collection(db, 'cases'), ...constraints)
  const snap = await getDocs(q)
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null
  return {
    items,
    lastDoc,
    hasMore: snap.docs.length === PAGE_SIZE,
  }
}
