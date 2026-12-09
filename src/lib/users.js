import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from './firebase'

export async function getStudentProfile(uid) {
  const snap = await getDoc(doc(db, 'studentProfiles', uid))
  return snap.exists() ? snap.data() : null
}

export async function updateStudentServiceAreas(uid, serviceAreas) {
  const ref = doc(db, 'studentProfiles', uid)
  const snap = await getDoc(ref)
  if (!snap.exists()) {
    throw new Error('Student profile not found')
  }
  const current = snap.data()
  await updateDoc(ref, {
    ...current,
    serviceAreas,
    updatedAt: serverTimestamp(),
  })
}
