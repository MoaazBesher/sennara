import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from './firebase'
import { getCaseById, getCasePrivate } from './requests'

const CHAT_LIST_LIMIT = 20
const MESSAGES_PAGE_SIZE = 50
const ALLOWED_CHAT_STATUSES = ['matched', 'in_treatment', 'closed']

export async function getChatById(chatId) {
  const snap = await getDoc(doc(db, 'chats', chatId))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

async function resolveParticipantNames(caseItem, currentUid, currentProfile) {
  const patientId = caseItem.patientId
  const studentId = caseItem.acceptedStudentId

  let patientName = 'مريض'
  let studentName = 'طالب'

  if (currentUid === patientId) {
    patientName = currentProfile?.name || 'مريض'
    try {
      const reqSnap = await getDoc(
        doc(db, 'caseRequests', `${caseItem.id}_${studentId}`)
      )
      if (reqSnap.exists() && reqSnap.data().studentName) {
        studentName = reqSnap.data().studentName
      } else {
        const studentSnap = await getDoc(doc(db, 'studentProfiles', studentId))
        if (studentSnap.exists() && studentSnap.data().name) {
          studentName = studentSnap.data().name
        }
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to resolve student name for chat:', err)
      }
    }
  } else if (currentUid === studentId) {
    studentName = currentProfile?.name || 'طالب'
    try {
      const studentSnap = await getDoc(doc(db, 'studentProfiles', currentUid))
      if (studentSnap.exists() && studentSnap.data().name) {
        studentName = studentSnap.data().name
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to read student profile:', err)
      }
    }

    try {
      const priv = await getCasePrivate(caseItem.id)
      if (priv?.revealed && priv?.name) {
        patientName = priv.name
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to read casePrivate for chat:', err)
      }
    }
  }

  return {
    [patientId]: patientName,
    [studentId]: studentName,
  }
}

export async function ensureChatExists(caseItem, currentUid, currentProfile) {
  if (
    !caseItem ||
    !ALLOWED_CHAT_STATUSES.includes(caseItem.status) ||
    !caseItem.acceptedStudentId ||
    (currentUid !== caseItem.patientId && currentUid !== caseItem.acceptedStudentId)
  ) {
    throw new Error('المحادثة دي مش متاحة.')
  }

  const chatId = `chat_${caseItem.id}`
  const chatRef = doc(db, 'chats', chatId)

  // Check if chat already exists; if it does not exist yet, allow get throws
  // permission-denied because resource is null, so we catch and create it.
  try {
    const existingSnap = await getDoc(chatRef)
    if (existingSnap.exists()) {
      return { id: existingSnap.id, ...existingSnap.data() }
    }
  } catch (err) {
    if (err?.code !== 'permission-denied') {
      throw err
    }
  }

  const participantNames = await resolveParticipantNames(
    caseItem,
    currentUid,
    currentProfile
  )

  const newChat = {
    caseId: caseItem.id,
    patientId: caseItem.patientId,
    studentId: caseItem.acceptedStudentId,
    participants: [caseItem.patientId, caseItem.acceptedStudentId],
    participantNames,
    lastMessage: '',
    lastMessageAt: serverTimestamp(),
    lastSenderId: '',
    createdAt: serverTimestamp(),
  }

  await setDoc(chatRef, newChat)
  return { id: chatId, ...newChat }
}

export async function openOrCreateChatById(chatId, currentUid, currentProfile) {
  try {
    const existingSnap = await getDoc(doc(db, 'chats', chatId))
    if (existingSnap.exists()) {
      return { id: existingSnap.id, ...existingSnap.data() }
    }
  } catch (err) {
    if (err?.code !== 'permission-denied') {
      throw err
    }
  }

  if (!chatId.startsWith('chat_')) {
    throw new Error('المحادثة دي مش متاحة.')
  }
  const caseId = chatId.slice('chat_'.length)
  const caseItem = await getCaseById(caseId)
  return ensureChatExists(caseItem, currentUid, currentProfile)
}

export async function listMyChats(uid) {
  const q = query(
    collection(db, 'chats'),
    where('participants', 'array-contains', uid),
    orderBy('lastMessageAt', 'desc'),
    limit(CHAT_LIST_LIMIT)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export function subscribeToMessages(chatId, onData, onError) {
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(MESSAGES_PAGE_SIZE)
  )

  return onSnapshot(
    q,
    (snap) => {
      const items = [...snap.docs]
        .reverse()
        .map((d) => ({ id: d.id, ...d.data() }))
      const oldestDoc =
        snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null
      onData({
        items,
        oldestDoc,
        hasMore: snap.docs.length === MESSAGES_PAGE_SIZE,
      })
    },
    (err) => {
      if (onError) onError(err)
    }
  )
}

export async function loadOlderMessages(chatId, cursorDoc) {
  if (!cursorDoc) {
    return { items: [], oldestDoc: null, hasMore: false }
  }
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'desc'),
    startAfter(cursorDoc),
    limit(MESSAGES_PAGE_SIZE)
  )
  const snap = await getDocs(q)
  const items = [...snap.docs]
    .reverse()
    .map((d) => ({ id: d.id, ...d.data() }))
  const oldestDoc =
    snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null
  return {
    items,
    oldestDoc,
    hasMore: snap.docs.length === MESSAGES_PAGE_SIZE,
  }
}

export async function sendMessage(chatId, senderId, text) {
  const trimmed = String(text || '').trim()
  if (!trimmed || trimmed.length > 2000) {
    throw new Error('الرسالة غير صالحة.')
  }

  await addDoc(collection(db, 'chats', chatId, 'messages'), {
    senderId,
    text: trimmed,
    kind: 'text',
    createdAt: serverTimestamp(),
  })

  try {
    await updateDoc(doc(db, 'chats', chatId), {
      lastMessage: trimmed.slice(0, 120),
      lastMessageAt: serverTimestamp(),
      lastSenderId: senderId,
    })
  } catch (err) {
    if (import.meta.env.DEV) {
      console.error('Failed to update chat preview:', err)
    }
  }
}

export async function updateCaseStatus(caseId, nextStatus) {
  await updateDoc(doc(db, 'cases', caseId), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  })
}
