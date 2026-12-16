import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from './firebase.js'

const PANEL_LIMIT = 12

// serviceAreas is an array of strings the student typed. Firestore matches them
// exactly, so we query the case city and the case area separately and merge.
// No orderBy here on purpose: an array-contains plus an orderBy needs a composite
// index, and the panel sorts in memory instead.
export async function listStudentsForPlace(city, area) {
  const places = [
    ...new Set([city, area].map((p) => String(p || '').trim()).filter(Boolean)),
  ]
  const byId = new Map()
  const snaps = await Promise.all(
    places.map((place) =>
      getDocs(
        query(
          collection(db, 'studentProfiles'),
          where('serviceAreas', 'array-contains', place),
          limit(PANEL_LIMIT)
        )
      )
    )
  )
  snaps.forEach((snap) =>
    snap.docs.forEach((d) => byId.set(d.id, { id: d.id, ...d.data() }))
  )

  // If few or no exact-place students exist, load a bounded page of profiles so
  // distance-based matching can still suggest the nearest student.
  if (byId.size < PANEL_LIMIT) {
    const fallbackSnap = await getDocs(
      query(collection(db, 'studentProfiles'), limit(PANEL_LIMIT))
    )
    fallbackSnap.docs.forEach((d) => {
      if (!byId.has(d.id)) {
        byId.set(d.id, { id: d.id, ...d.data() })
      }
    })
  }

  return [...byId.values()]
}

// Called from AuthContext at most once an hour. Silent: it must never show a
// toast, never block a render, and never be the reason a screen fails.
export async function pingLastActive(uid) {
  try {
    await updateDoc(doc(db, 'studentProfiles', uid), {
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    if (import.meta.env.DEV) console.error('lastActiveAt', error)
  }
}
