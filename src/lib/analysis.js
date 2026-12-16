// src/lib/analysis.js
// The AI's reading of one case photo. One document per case, id = caseId.
// Shape and writes only: no React, no components, nothing renders until a later part.

import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore'
import { db } from './firebase'
import { CASE_TYPES } from './constants'

// The feature switch is ANALYSIS_ENABLED in ai.js, defined once there in step 15.
// This module does not declare a second one: import it if you need it.

export const ANALYSIS_QUALITIES = ['clear', 'unclear']
export const ANALYSIS_CONFIDENCES = ['high', 'low']
export const SUMMARY_MAX = 600
export const NOTE_MAX = 300
export const ISSUES_MAX = 3
export const ISSUE_MAX = 120

const COLLECTION = 'caseAnalysis'
const IDS_PER_QUERY = 10 // documentId() 'in' takes at most ten values

const CASE_TYPE_VALUES = CASE_TYPES.map((item) =>
  typeof item === 'string' ? item : item.value
)

function trimTo(value, max) {
  return String(value ?? '').trim().slice(0, max)
}

export function isValidCaseType(value) {
  return CASE_TYPE_VALUES.includes(value)
}

// Builds the exact document the rules accept, or throws before anything is written.
// `createdAt` is passed in on an update so it is carried over, never reset.
export function buildCaseAnalysis(raw, createdAt = null) {
  if (!raw || !ANALYSIS_QUALITIES.includes(raw.quality)) {
    throw new Error('analysis-invalid-quality')
  }
  if (!ANALYSIS_CONFIDENCES.includes(raw.confidence)) {
    throw new Error('analysis-invalid-confidence')
  }

  const isClear = raw.quality === 'clear'
  const summary = trimTo(raw.summary, SUMMARY_MAX)
  const issues = Array.isArray(raw.issues)
    ? raw.issues
        .map((line) => trimTo(line, ISSUE_MAX))
        .filter(Boolean)
        .slice(0, ISSUES_MAX)
    : []

  if (isClear && !summary) throw new Error('analysis-missing-summary')
  if (!isClear && issues.length === 0) throw new Error('analysis-missing-issues')

  const payload = {
    quality: raw.quality,
    confidence: raw.confidence,
    summary: isClear ? summary : '',
    note: trimTo(raw.note, NOTE_MAX),
    issues: isClear ? [] : issues,
    createdAt: createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  }

  if (isValidCaseType(raw.caseType)) payload.caseType = raw.caseType

  return payload
}

// Create when the document is absent, update when it exists. setDoc with the full
// payload satisfies both rules, which is why there is no read-then-branch on write.
export async function saveCaseAnalysis(caseId, raw) {
  if (!caseId) throw new Error('analysis-missing-case')

  const ref = doc(db, COLLECTION, caseId)
  const snap = await getDoc(ref)
  const existing = snap.exists() ? snap.data() : null

  const payload = buildCaseAnalysis(raw, existing?.createdAt ?? null)
  await setDoc(ref, payload)
  return payload
}

export async function getCaseAnalysis(caseId) {
  if (!caseId) return null
  const snap = await getDoc(doc(db, COLLECTION, caseId))
  return snap.exists() ? { caseId: snap.id, ...snap.data() } : null
}

// For the feed's "فيه تحليل" chip: one query per ten ids, a Set of the ones that
// exist. A missing analysis is a normal case, never an error.
export async function listAnalysedCaseIds(caseIds = []) {
  const ids = [...new Set((caseIds || []).filter(Boolean))]
  if (ids.length === 0) return new Set()

  const found = new Set()
  for (let start = 0; start < ids.length; start += IDS_PER_QUERY) {
    const chunk = ids.slice(start, start + IDS_PER_QUERY)
    const snap = await getDocs(
      query(collection(db, COLLECTION), where(documentId(), 'in', chunk))
    )
    snap.docs.forEach((item) => found.add(item.id))
  }
  return found
}

// No delete: the rule allows none. The "امسح التحليل" control in a later part
// clears the card on screen, it never removes this document.
