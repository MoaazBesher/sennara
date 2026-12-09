// The AI proxy: one POST endpoint, no key in the browser. The Worker is already
// deployed and this is its only address. If it is ever redeployed under another
// name, change this one line and nothing else. If the constant is empty, every
// function here is a no-op and the app keeps the local ranking from
// src/lib/match.js. See DATA-MODEL.md section 15.
const PROXY_URL = 'https://sennara-ai.sennara-gradproject.workers.dev'

const TIMEOUT_MS = 12000
// Cost & quota rules:
// - One call per tap. No call on mount, in an effect, on scroll, or on a timer.
// - Results are cached for the session in a module-level Map keyed by task, case, and candidate ids.
//   A second tap on the same list costs nothing and returns instantly.
// - MAX_CALLS_PER_SESSION is a hard cap. Past it, rankWithAI returns null and the screen shows
//   the fallback line; it does not queue, retry, or wait.
// - A 429 is final for the session: quotaExhausted stops all further calls for the session,
//   and every later tap returns null without a request.
// - No polling, no background refresh, no automatic retry or backoff timer.
const MAX_CALLS_PER_SESSION = 6
const MAX_REASON_CHARS = 80
const MAX_ITEMS = 8

const cache = new Map()
const unsupported = new Set()
let callsThisSession = 0
let quotaExhausted = false

export function aiEnabled() {
  return PROXY_URL.length > 0
}

export function isTaskUnsupported(task) {
  return unsupported.has(task)
}

function devLog(message, detail) {
  if (import.meta.env.DEV) console.info('[ai]', message, detail ?? '')
}

// ---- payloads: this is the complete list of what may leave the app ----------

// Case text only. Never patientId, never photos (they are data URLs and can show
// a face), never contactRevealed, never acceptedStudentId, never casePrivate.
// Note: the description is text the patient wrote themselves, so a patient could
// type their name into it; that is why the proxy is only called on the user's tap.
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

// A candidate student: id, faculty, year, serviceAreas, rating, requiredCaseTypes.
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
  }
}

// ---- response validation ---------------------------------------------------

// Strict on purpose: an id the model invented means the rest of its answer cannot
// be trusted either, so the whole response is thrown away and the local order stays.
// A missing id is fine - the caller appends it in local order.
function validateResponse(data, allowedIds) {
  if (!data || typeof data !== 'object') return null
  if (!Array.isArray(data.order)) return null
  if (data.order.length > allowedIds.size) return null

  const seen = new Set()
  const order = []
  for (const raw of data.order) {
    const id = String(raw || '')
    if (!allowedIds.has(id)) return null
    if (seen.has(id)) continue
    seen.add(id)
    order.push(id)
  }
  if (order.length === 0) return null

  const reasons = {}
  const source =
    data.reasons && typeof data.reasons === 'object' ? data.reasons : {}
  for (const [id, text] of Object.entries(source)) {
    if (!allowedIds.has(id) || typeof text !== 'string') continue
    const clean = text.trim().slice(0, MAX_REASON_CHARS)
    if (clean) reasons[id] = clean
  }
  return { order, reasons }
}

// ---- the one call ----------------------------------------------------------

// Returns { order, reasons } or null. Never throws, never retries, never shows
// anything by itself: the screen decides what to do with null.
export async function rankWithAI({ task = 'rank', caseItem, students }) {
  if (!aiEnabled() || isTaskUnsupported(task) || quotaExhausted) return null

  const list = (Array.isArray(students) ? students : []).slice(0, MAX_ITEMS)
  if (!caseItem || list.length === 0) return null

  const ids = list.map((item) => String(item.id || item.uid || ''))
  const key = `${task}:${caseItem.id || caseItem.city || ''}:${ids.join(',')}`
  const hit = cache.get(key)
  if (hit) {
    devLog('cache hit, no call made', task)
    return hit
  }
  if (callsThisSession >= MAX_CALLS_PER_SESSION) {
    devLog('session budget spent, using the local order', task)
    return null
  }

  const isCases = task === 'rank-cases'
  const body = {
    task,
    case: isCases ? buildNeedPayload(caseItem) : buildCasePayload(caseItem),
    students: list.map(isCases ? buildCaseCandidate : buildStudentPayload),
  }

  callsThisSession += 1
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  let response
  try {
    response = await fetch(PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (error) {
    // Aborted, offline, CORS blocked, DNS dead: all the same to the user.
    devLog('request failed, using the local order', error?.name || 'error')
    return null
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    // 429 is the quota answer: one a day is all the free tier gives us, so the
    // whole session stops asking rather than spending the rest of the budget on
    // failed taps. Every later tap returns null and shows the same line.
    if (response.status === 429) quotaExhausted = true
    if (response.status === 400 || response.status === 404) {
      try {
        const failure = await response.json()
        if (failure && failure.error === 'unknown-task') unsupported.add(task)
      } catch {
        // not JSON, nothing to learn from it
      }
    }
    devLog(`proxy answered ${response.status}, using the local order`, task)
    return null
  }

  let data
  try {
    data = await response.json()
  } catch {
    devLog('response was not JSON, using the local order', task)
    return null
  }

  if (data && data.error) {
    devLog(`proxy reported ${data.error}, using the local order`, task)
    return null
  }

  const allowed = new Set(ids)
  const result = validateResponse(data, allowed)
  if (!result) {
    devLog('response rejected, using the local order', task)
    return null
  }

  const rest = ids.filter((id) => !result.order.includes(id))
  const merged = { order: [...result.order, ...rest], reasons: result.reasons }
  cache.set(key, merged)
  devLog('order came from the proxy', `${task} ${merged.order.length} items`)
  return merged
}
