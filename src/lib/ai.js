// The AI proxy: one POST endpoint, no key in the browser. The Worker is already
// deployed and this is its only address. If it is ever redeployed under another
// name, change this one line and nothing else. If the constant is empty, every
// function here is a no-op and the app keeps the local ranking from
// src/lib/match.js. See DATA-MODEL.md section 15.
import { getLang, translate } from '../i18n'
import { buildCaseAnalysis } from './analysis'
import { redrawPhotoForAnalysis } from './image'

// Keep false for real users. The unpaid Gemini tier's terms bar sensitive,
// personal and clinical content, so this card stays dark except for a demo
// with synthetic photos and fictional text. Turning it on for a real
// patient's photo is out of bounds until the project is on a paid plan.
export const ANALYSIS_ENABLED = false

export const AI_LABELS = {
  panelButton: 'اقترحلي طلبة',
  feedButton: 'رتّب الحالات',
  analysisButton: 'حلّل الصورة',
  badge: 'اقتراح ذكاء اصطناعي',
  running: 'بيفكر...',
  panelStatus: 'بنرتّب الاقتراح...',
  feedStatus: 'بنرتّب الحالات...',
  analysisStatus: 'بنحلّل...',
  slowClause: 'العملية بتاخد وقت أطول من المعتاد.',
  honesty: 'اقتراح آلي، وانت اللي تختار.',
  revert: 'رجّع الترتيب العادي',
  fallback: {
    quota: 'الاقتراح الذكي مش متاح دلوقتي، جرّب تاني بعد دقيقة.',
    timeout: 'الاقتراح واخد وقت أطول من المعتاد، جرّب تاني.',
    default: 'الاقتراح الذكي مش متاح دلوقتي، دي الترتيب العادي.',
  },
}

const PROXY_URL = 'https://sennara-ai.sennara-gradproject.workers.dev'

const TIMEOUT_MS = 12000
const RETRY_TIMEOUT_MS = 6000
const ANALYSIS_TIMEOUT_MS = 20000
const ANALYSIS_RETRY_TIMEOUT_MS = 10000
const QUOTA_COOLDOWN_MS = 60000
// Cost & quota rules:
// - One call per tap. No call on mount, in an effect, on scroll, or on a timer.
// - Results are cached for the session in a module-level Map keyed by task, case, and candidate ids.
//   A second tap on the same list costs nothing and returns instantly.
// - MAX_CALLS_PER_SESSION is a hard cap. Past it, rankWithAI returns null/error and the screen shows
//   the fallback line; it does not queue, retry, or wait.
// - A 429 sets a 60-second cooldown (quotaUntil) and schedules one timer to clear it.
// - A 12s timeout gets at most one 6s retry. Other errors do not retry.
const MAX_CALLS_PER_SESSION = 6
const MAX_REASON_CHARS = 80
const MAX_ITEMS = 8

const cache = new Map()
const unsupported = new Set()
const statusListeners = new Set()
let callsThisSession = 0
let quotaUntil = 0
let cooldownTimer = null

function notifyStatusListeners() {
  const status = aiStatus()
  statusListeners.forEach((fn) => fn(status))
}

function startQuotaCooldown() {
  quotaUntil = Date.now() + QUOTA_COOLDOWN_MS
  if (cooldownTimer) {
    clearTimeout(cooldownTimer)
  }
  cooldownTimer = setTimeout(() => {
    quotaUntil = 0
    cooldownTimer = null
    notifyStatusListeners()
  }, QUOTA_COOLDOWN_MS)
  notifyStatusListeners()
}

export function aiEnabled() {
  return PROXY_URL.length > 0
}

export function isTaskUnsupported(task) {
  return unsupported.has(task)
}

export function aiStatus() {
  const now = Date.now()
  if (quotaUntil > now) {
    return {
      available: false,
      reason: 'quota',
      retryAfterMs: quotaUntil - now,
    }
  }
  quotaUntil = 0
  return { available: true, reason: null, retryAfterMs: 0 }
}

export function subscribeAiStatus(listener) {
  statusListeners.add(listener)
  return () => {
    statusListeners.delete(listener)
  }
}

export function aiFallbackMessage(errorType, lang = getLang()) {
  if (errorType === 'quota') {
    return translate('ai.fallbackQuota', null, lang)
  }
  if (errorType === 'timeout') {
    return translate('ai.fallbackTimeout', null, lang)
  }
  return translate('ai.fallbackDefault', null, lang)
}

export function applyAiOrder(list, order) {
  if (!Array.isArray(list) || !Array.isArray(order) || order.length === 0) {
    return list || []
  }
  const getId = (item) =>
    String(item?.id || item?.uid || item?.caseItem?.id || item?.student?.id || item?.student?.uid || '')
  const byId = new Map(list.map((item) => [getId(item), item]))
  const ordered = order.map((id) => byId.get(String(id))).filter(Boolean)
  const seen = new Set(ordered.map(getId))
  const rest = list.filter((item) => !seen.has(getId(item)))
  return [...ordered, ...rest]
}

function devLog(message, detail) {
  if (import.meta.env.DEV) console.info('[ai]', message, detail ?? '')
}

// ---- payloads: this is the complete list of what may leave the app ----------

// Case text only. Never patientId, never photos (they are data URLs and can show
// a face), never contactRevealed, never acceptedStudentId, never casePrivate.
export function buildCasePayload(caseItem) {
  return {
    caseType: String(caseItem.caseType || ''),
    city: String(caseItem.city || ''),
    area: String(caseItem.area || ''),
    title: String(caseItem.title || '').slice(0, 80),
    description: String(caseItem.description || '').slice(0, 300),
  }
}

// The student's own need, for the feed. Built from their profile, never from users.
function buildNeedPayload(student) {
  const places = (student?.serviceAreas || []).slice(0, 10).join(', ')
  const types = (student?.requiredCaseTypes || []).slice(0, 8).join(', ')
  return {
    caseType: types,
    city: places,
    area: '',
    title: 'student-need',
    description: '',
  }
}

// A candidate student: id, faculty, year, serviceAreas, rating, requiredCaseTypes, distanceKm.
// Never name, never avatar, never university, never a phone (there is none here).
export function buildStudentPayload(student) {
  return {
    id: String(student.id || student.uid || ''),
    faculty: String(student.faculty || ''),
    year: Number(student.year || 0),
    serviceAreas: (student.serviceAreas || []).slice(0, 10).map(String),
    rating: Number(student.ratingAvg || 0),
    ratingCount: Number(student.ratingCount || 0),
    requiredCaseTypes: (student.requiredCaseTypes || []).slice(0, 8).map(String),
    distanceKm: Number(student.distanceKm || 0),
  }
}

// A candidate case for the feed: same fields, no identity, no photos.
export function buildCaseCandidate(caseItem) {
  return {
    id: String(caseItem.id || ''),
    caseType: String(caseItem.caseType || ''),
    city: String(caseItem.city || ''),
    area: String(caseItem.area || ''),
    title: String(caseItem.title || '').slice(0, 80),
    description: String(caseItem.description || '').slice(0, 300),
    requestCount: Number(caseItem.requestCount || 0),
    distanceKm: Number(caseItem.distanceKm || 0),
  }
}

// ---- response validation ---------------------------------------------------

// Accepts either positional indices (0..ids.length-1) or the original document ids.
// Out-of-range positions or unknown ids reject the entire response.
function validateResponse(data, ids) {
  if (!data || typeof data !== 'object') return null
  if (!Array.isArray(data.order)) return null
  if (data.order.length > ids.length) return null

  const allowedIds = new Set(ids)
  const isPositional = data.order.every((raw) => {
    if (typeof raw === 'number') {
      return Number.isInteger(raw) && raw >= 0 && raw < ids.length
    }
    if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
      const n = Number(raw.trim())
      return n >= 0 && n < ids.length && !allowedIds.has(raw)
    }
    return false
  })

  const seen = new Set()
  const order = []

  if (isPositional) {
    for (const raw of data.order) {
      const pos = typeof raw === 'number' ? raw : Number(String(raw).trim())
      if (!Number.isInteger(pos) || pos < 0 || pos >= ids.length) return null
      const id = ids[pos]
      if (seen.has(id)) continue
      seen.add(id)
      order.push(id)
    }
  } else {
    for (const raw of data.order) {
      const id = String(raw || '')
      if (!allowedIds.has(id)) return null
      if (seen.has(id)) continue
      seen.add(id)
      order.push(id)
    }
  }

  if (order.length === 0) return null

  const reasons = {}
  const source =
    data.reasons && typeof data.reasons === 'object' ? data.reasons : {}
  for (const [key, text] of Object.entries(source)) {
    if (typeof text !== 'string') continue
    let resolvedId = null
    if (isPositional && /^\d+$/.test(key.trim())) {
      const pos = Number(key.trim())
      if (pos >= 0 && pos < ids.length) resolvedId = ids[pos]
    } else if (allowedIds.has(key)) {
      resolvedId = key
    }
    if (!resolvedId) continue
    const clean = text.trim().slice(0, MAX_REASON_CHARS)
    if (clean) reasons[resolvedId] = clean
  }

  return { order, reasons }
}

async function postProxy(body, timeoutMs) {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    const response = await fetch(PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    return { response, timedOut: false, networkError: null }
  } catch (error) {
    return { response: null, timedOut, networkError: error }
  } finally {
    clearTimeout(timer)
  }
}

// ---- the one call ----------------------------------------------------------

// Returns { order, reasons, errorType: null } on success, or { order: null, reasons: {}, errorType } on failure.
export async function rankWithAI({ task = 'rank', caseItem, students }) {
  if (!aiEnabled() || isTaskUnsupported(task)) {
    return { order: null, reasons: {}, errorType: 'unavailable' }
  }
  if (!aiStatus().available) {
    return { order: null, reasons: {}, errorType: 'quota' }
  }

  const list = (Array.isArray(students) ? students : []).slice(0, MAX_ITEMS)
  if (!caseItem || list.length === 0) {
    return { order: null, reasons: {}, errorType: 'unavailable' }
  }

  const ids = list.map((item) => String(item.id || item.uid || ''))
  const key = `${task}:${caseItem.id || caseItem.city || ''}:${ids.join(',')}`
  const hit = cache.get(key)
  if (hit) {
    devLog('cache hit, no call made', task)
    return { ...hit, errorType: null }
  }
  if (callsThisSession >= MAX_CALLS_PER_SESSION) {
    devLog('session budget spent, using the local order', task)
    return { order: null, reasons: {}, errorType: 'quota' }
  }

  const isCases = task === 'rank-cases'
  const body = {
    task,
    case: isCases ? buildNeedPayload(caseItem) : buildCasePayload(caseItem),
    students: list.map((item, index) => {
      const candidate = isCases ? buildCaseCandidate(item) : buildStudentPayload(item)
      return {
        ...candidate,
        id: String(index),
        position: index,
      }
    }),
  }

  callsThisSession += 1
  let attempt = await postProxy(body, TIMEOUT_MS)
  if (attempt.timedOut) {
    devLog('request timed out after 12s, retrying once at 6s', task)
    attempt = await postProxy(body, RETRY_TIMEOUT_MS)
  }

  if (attempt.timedOut) {
    devLog('retry timed out, using the local order', task)
    return { order: null, reasons: {}, errorType: 'timeout' }
  }
  if (attempt.networkError || !attempt.response) {
    devLog('request failed, using the local order', attempt.networkError?.name || 'error')
    return { order: null, reasons: {}, errorType: 'unavailable' }
  }

  const { response } = attempt
  if (!response.ok) {
    if (response.status === 429) {
      startQuotaCooldown()
      devLog('proxy answered 429, starting 60s cooldown', task)
      return { order: null, reasons: {}, errorType: 'quota' }
    }
    if (response.status === 400 || response.status === 404) {
      try {
        const failure = await response.json()
        if (failure && failure.error === 'unknown-task') unsupported.add(task)
      } catch {
        // not JSON, nothing to learn from it
      }
    }
    devLog(`proxy answered ${response.status}, using the local order`, task)
    return { order: null, reasons: {}, errorType: 'unavailable' }
  }

  let data
  try {
    data = await response.json()
  } catch {
    devLog('response was not JSON, using the local order', task)
    return { order: null, reasons: {}, errorType: 'unavailable' }
  }

  if (data && data.error) {
    devLog(`proxy reported ${data.error}, using the local order`, task)
    return { order: null, reasons: {}, errorType: 'unavailable' }
  }

  const result = validateResponse(data, ids)
  if (!result) {
    devLog('response rejected, using the local order', task)
    return { order: null, reasons: {}, errorType: 'unavailable' }
  }

  const rest = ids.filter((id) => !result.order.includes(id))
  const merged = { order: [...result.order, ...rest], reasons: result.reasons }
  cache.set(key, merged)
  devLog('order came from the proxy', `${task} ${merged.order.length} items`)
  return { ...merged, errorType: null }
}

// Analyzes the case's first photo (redrawn at 512px, quality 0.7) with optional
// description and caseType. Never sends title, city, area, patientId, or phone.
export async function analyzeCaseWithAI({
  caseId = '',
  photo,
  description = '',
  caseType = '',
}) {
  const task = 'analyze-case'
  if (!ANALYSIS_ENABLED || !aiEnabled() || isTaskUnsupported(task)) {
    return { result: null, errorType: 'unavailable' }
  }
  if (!aiStatus().available) {
    return { result: null, errorType: 'quota' }
  }
  if (!photo) {
    return { result: null, errorType: 'unavailable' }
  }

  const trimmedDescription = String(description || '').trim().slice(0, 300)
  const trimmedCaseType = String(caseType || '').trim()
  const cacheKey = `${task}:${caseId || `${photo.slice(0, 64)}:${photo.length}`}:${trimmedCaseType}:${trimmedDescription}`
  const hit = cache.get(cacheKey)
  if (hit) {
    devLog('cache hit, no call made', task)
    return { result: hit, errorType: null }
  }

  if (callsThisSession >= MAX_CALLS_PER_SESSION) {
    devLog('session budget spent', task)
    return { result: null, errorType: 'quota' }
  }

  let redrawnPhoto
  try {
    redrawnPhoto = await redrawPhotoForAnalysis(photo)
  } catch {
    return { result: null, errorType: 'photo-failed' }
  }

  const casePayload = { photo: redrawnPhoto }
  if (trimmedDescription) {
    casePayload.description = trimmedDescription
  }
  if (trimmedCaseType) {
    casePayload.caseType = trimmedCaseType
  }

  const body = {
    task,
    case: casePayload,
  }

  callsThisSession += 1
  let attempt = await postProxy(body, ANALYSIS_TIMEOUT_MS)
  if (attempt.timedOut) {
    devLog('request timed out after 20s, retrying once at 10s', task)
    attempt = await postProxy(body, ANALYSIS_RETRY_TIMEOUT_MS)
  }

  if (attempt.timedOut) {
    return { result: null, errorType: 'timeout' }
  }
  if (attempt.networkError || !attempt.response) {
    return { result: null, errorType: 'unavailable' }
  }

  const { response } = attempt
  if (!response.ok) {
    if (response.status === 429) {
      startQuotaCooldown()
      return { result: null, errorType: 'quota' }
    }
    if (response.status === 400 || response.status === 404) {
      try {
        const failure = await response.json()
        if (failure && failure.error === 'unknown-task') {
          unsupported.add(task)
        }
      } catch {
        // ignore non-JSON error
      }
    }
    return { result: null, errorType: 'unavailable' }
  }

  let data
  try {
    data = await response.json()
  } catch {
    return { result: null, errorType: 'unavailable' }
  }

  let validated
  try {
    validated = buildCaseAnalysis(data)
  } catch {
    return { result: null, errorType: 'unavailable' }
  }

  const result = {
    quality: validated.quality,
    confidence: validated.confidence,
    summary: validated.summary,
    note: validated.note,
    issues: validated.issues,
    ...(validated.caseType ? { caseType: validated.caseType } : {}),
  }

  cache.set(cacheKey, result)
  return { result, errorType: null }
}

// Guided case-interview call. Session cache is intentionally off because every
// question depends on the patient's latest answer. Never sends photo, name, phone, or uid.
export async function caseInterviewWithAI({
  caseType,
  city = '',
  area = '',
  messages = [],
  final = false,
}) {
  const task = 'case-interview'
  if (!ANALYSIS_ENABLED || !aiEnabled() || isTaskUnsupported(task)) {
    return { done: null, question: '', description: '', errorType: 'unavailable' }
  }
  if (!aiStatus().available) {
    return { done: null, question: '', description: '', errorType: 'quota' }
  }
  const cleanType = String(caseType || '').trim()
  if (!cleanType) {
    return { done: null, question: '', description: '', errorType: 'unavailable' }
  }
  if (callsThisSession >= MAX_CALLS_PER_SESSION) {
    devLog('session budget spent', task)
    return { done: null, question: '', description: '', errorType: 'quota' }
  }

  const sanitizedMessages = (Array.isArray(messages) ? messages : [])
    .slice(0, 8)
    .filter((m) => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
    .map((m) => ({
      role: m.role,
      text: m.text.trim(),
    }))
    .filter((m) => m.text.length > 0)

  const body = {
    task,
    case: {
      caseType: cleanType,
      city: String(city || '').trim(),
      area: String(area || '').trim(),
    },
    messages: sanitizedMessages,
    final: Boolean(final),
  }

  callsThisSession += 1
  let attempt = await postProxy(body, TIMEOUT_MS)
  if (attempt.timedOut) {
    devLog('request timed out after 12s, retrying once at 6s', task)
    attempt = await postProxy(body, RETRY_TIMEOUT_MS)
  }

  if (attempt.timedOut) {
    return { done: null, question: '', description: '', errorType: 'timeout' }
  }
  if (attempt.networkError || !attempt.response) {
    return { done: null, question: '', description: '', errorType: 'unavailable' }
  }

  const { response } = attempt
  if (!response.ok) {
    if (response.status === 429) {
      startQuotaCooldown()
      return { done: null, question: '', description: '', errorType: 'quota' }
    }
    if (response.status === 400 || response.status === 404) {
      try {
        const failure = await response.json()
        if (failure && failure.error === 'unknown-task') {
          unsupported.add(task)
        }
      } catch {
        // ignore non-JSON error
      }
    }
    return { done: null, question: '', description: '', errorType: 'unavailable' }
  }

  let data
  try {
    data = await response.json()
  } catch {
    return { done: null, question: '', description: '', errorType: 'unavailable' }
  }

  if (!data || typeof data.done !== 'boolean') {
    return { done: null, question: '', description: '', errorType: 'unavailable' }
  }

  if (data.done === false) {
    if (Boolean(final)) {
      return { done: null, question: '', description: '', errorType: 'unavailable' }
    }
    if (typeof data.question !== 'string') {
      return { done: null, question: '', description: '', errorType: 'unavailable' }
    }
    const question = data.question.replace(/\s+/g, ' ').trim().slice(0, 200)
    if (!question) {
      return { done: null, question: '', description: '', errorType: 'unavailable' }
    }
    return { done: false, question, description: '', errorType: null }
  }

  if (typeof data.description !== 'string') {
    return { done: null, question: '', description: '', errorType: 'unavailable' }
  }
  const description = data.description.trim()
  if (description.length < 20 || description.length > 1200) {
    return { done: null, question: '', description: '', errorType: 'unavailable' }
  }

  return { done: true, question: '', description, errorType: null }
}
