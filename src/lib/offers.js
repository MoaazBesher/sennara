import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from './firebase'
import { normalizePlace } from './format'
import { casePoint, distanceKm, roundPoint, studentPoint } from './geo'

const OFFERS_PAGE_SIZE = 12
const CASE_OFFERS_QUERY_LIMIT = 50
const CASE_OFFERS_DISPLAY_LIMIT = 5

function toMillis(ts) {
  if (!ts) return 0
  if (typeof ts.toMillis === 'function') return ts.toMillis()
  if (typeof ts.toDate === 'function') return ts.toDate().getTime()
  return new Date(ts).getTime() || 0
}

async function hydrateOffersWithProfiles(offerDocs) {
  const uniqueIds = [
    ...new Set(
      offerDocs
        .map((d) => d.data()?.studentId || d.id)
        .filter(Boolean)
    ),
  ]

  const profileEntries = await Promise.all(
    uniqueIds.map(async (studentId) => {
      try {
        const snap = await getDoc(doc(db, 'studentProfiles', studentId))
        return [studentId, snap.exists() ? { id: snap.id, ...snap.data() } : null]
      } catch {
        return [studentId, null]
      }
    })
  )

  const profileMap = new Map(profileEntries)
  const hydrated = []

  for (const offerDoc of offerDocs) {
    const data = offerDoc.data()
    const studentId = data.studentId || offerDoc.id
    const student = profileMap.get(studentId)
    // Drop offers whose student has no studentProfiles document.
    if (!student) continue
    hydrated.push({
      id: offerDoc.id,
      ...data,
      studentId,
      student,
    })
  }

  return hydrated
}

export async function getMyOffer(uid) {
  if (!uid) return null
  const snap = await getDoc(doc(db, 'studentOffers', uid))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

export async function saveOffer(uid, data, existingOffer = null) {
  if (!uid) throw new Error('unauthenticated')
  const ref = doc(db, 'studentOffers', uid)

  let createdAt = existingOffer?.createdAt || null
  if (!createdAt) {
    const snap = await getDoc(ref)
    if (snap.exists()) {
      createdAt = snap.data().createdAt || null
    }
  }

  const payload = {
    studentId: uid,
    faculty: String(data.faculty || '').trim().slice(0, 80),
    year: Number(data.year),
    university: String(data.university || '').trim().slice(0, 80),
    serviceAreas: Array.isArray(data.serviceAreas) ? data.serviceAreas : [],
    caseTypes: Array.isArray(data.caseTypes) ? data.caseTypes : [],
    headline: String(data.headline || '').trim().slice(0, 60),
    note: String(data.note || '').trim().slice(0, 300),
    active: Boolean(data.active),
    city: String(data.city || '').trim(),
    geo: roundPoint(data.geo) ?? null,
    createdAt: createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }

  await setDoc(ref, payload)
  return getMyOffer(uid)
}

export async function setOfferActive(uid, active) {
  if (!uid) throw new Error('unauthenticated')
  const ref = doc(db, 'studentOffers', uid)
  await updateDoc(ref, {
    active: Boolean(active),
    updatedAt: serverTimestamp(),
  })
}

export async function deleteOffer(uid) {
  if (!uid) throw new Error('unauthenticated')
  const ref = doc(db, 'studentOffers', uid)
  try {
    await deleteDoc(ref)
    return { deleted: true, deactivated: false }
  } catch (err) {
    if (err?.code === 'permission-denied') {
      await updateDoc(ref, {
        active: false,
        updatedAt: serverTimestamp(),
      })
      return { deleted: false, deactivated: true }
    }
    throw err
  }
}

export async function listActiveOffers(cursor = null) {
  const constraints = [
    where('active', '==', true),
    orderBy('createdAt', 'desc'),
  ]
  if (cursor) {
    constraints.push(startAfter(cursor))
  }
  constraints.push(limit(OFFERS_PAGE_SIZE))

  const snap = await getDocs(query(collection(db, 'studentOffers'), ...constraints))
  const items = await hydrateOffersWithProfiles(snap.docs)
  const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null

  return {
    items,
    lastDoc,
    hasMore: snap.docs.length === OFFERS_PAGE_SIZE,
  }
}

export function sortOffersByProximityAndRating(offers, referencePoint = null) {
  return [...offers]
    .map((offer) => {
      const offerPoint = studentPoint(offer, offer.city)
      const distKm =
        referencePoint && offerPoint ? distanceKm(referencePoint, offerPoint) : null
      return { offer, distanceKm: distKm }
    })
    .sort((a, b) => {
      const aHasDist = a.distanceKm !== null && a.distanceKm !== undefined
      const bHasDist = b.distanceKm !== null && b.distanceKm !== undefined
      if (aHasDist && bHasDist && a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm
      }
      if (aHasDist !== bHasDist) {
        return aHasDist ? -1 : 1
      }

      const aAvg = Number(a.offer.student?.ratingAvg || 0)
      const bAvg = Number(b.offer.student?.ratingAvg || 0)
      if (bAvg !== aAvg) return bAvg - aAvg

      const aCount = Number(a.offer.student?.ratingCount || 0)
      const bCount = Number(b.offer.student?.ratingCount || 0)
      if (bCount !== aCount) return bCount - aCount

      return toMillis(b.offer.createdAt) - toMillis(a.offer.createdAt)
    })
}

export async function listOffersForCase(caseItem) {
  if (!caseItem?.caseType) return []

  const snap = await getDocs(
    query(
      collection(db, 'studentOffers'),
      where('active', '==', true),
      orderBy('createdAt', 'desc'),
      limit(CASE_OFFERS_QUERY_LIMIT)
    )
  )

  const hydrated = await hydrateOffersWithProfiles(snap.docs)
  const caseCityNorm = normalizePlace(caseItem.city)
  const caseAreaNorm = normalizePlace(caseItem.area)

  // Matching is exact string equality on normalized stored areas because
  // normalizePlace runs in the browser and cannot be pushed into the Firestore
  // query; this does not perform radius matching.
  const matching = hydrated.filter((offer) => {
    const types = Array.isArray(offer.caseTypes) ? offer.caseTypes : []
    if (!types.includes(caseItem.caseType)) return false

    const areas = Array.isArray(offer.serviceAreas)
      ? offer.serviceAreas.map(normalizePlace).filter(Boolean)
      : []
    if (areas.length === 0) return false

    return (
      (caseCityNorm && areas.includes(caseCityNorm)) ||
      (caseAreaNorm && areas.includes(caseAreaNorm))
    )
  })

  const cPoint = casePoint(caseItem)
  return sortOffersByProximityAndRating(matching, cPoint).slice(
    0,
    CASE_OFFERS_DISPLAY_LIMIT
  )
}
