import { normalizePlace } from './format.js'

// A case needs at least an area match to count as a real suggestion.
export const MIN_MATCH_SCORE = 40

const DAY_MS = 24 * 60 * 60 * 1000

// Weights, out of 100. Area dominates because Sennara is a local product.
// type  = the case type is on the student's requiredCaseTypes list
// recency = whole-day buckets, so the order is stable inside a session
// quiet = a case nobody has asked for yet deserves the attention
// Does not use completedCases (not maintained) or build finished-work history (needs uncreated composite indexes).
export function scoreCase(caseItem, student, now = Date.now()) {
  const areas = (student?.serviceAreas || []).map(normalizePlace)
  const needs = student?.requiredCaseTypes || []

  let area = 0
  if (areas.length && areas.includes(normalizePlace(caseItem.area))) area = 50
  else if (areas.length && areas.includes(normalizePlace(caseItem.city))) area = 40

  const type = needs.includes(caseItem.caseType) ? 30 : 0

  const createdAtMs = caseItem.createdAt?.toMillis?.() ?? 0
  const ageMs = createdAtMs ? now - createdAtMs : Infinity
  const recency =
    ageMs < DAY_MS ? 20 : ageMs < 3 * DAY_MS ? 12 : ageMs < 7 * DAY_MS ? 6 : 0

  const requests = Number(caseItem.requestCount || 0)
  const quiet = requests === 0 ? 10 : requests === 1 ? 6 : requests === 2 ? 3 : 0

  return { score: area + type + recency + quiet, area, type, recency, quiet }
}

// Deterministic: score, then newest first, then id. Same input, same order, always.
export function rankCases(cases, student, now = Date.now()) {
  return cases
    .map((caseItem) => ({ caseItem, match: scoreCase(caseItem, student, now) }))
    .sort((a, b) => {
      if (b.match.score !== a.match.score) return b.match.score - a.match.score
      const at = a.caseItem.createdAt?.toMillis?.() ?? 0
      const bt = b.caseItem.createdAt?.toMillis?.() ?? 0
      if (bt !== at) return bt - at
      return String(a.caseItem.id).localeCompare(String(b.caseItem.id))
    })
    .map((entry) => entry.caseItem)
}

// Up to two short Arabic reasons, strongest first. Used by the patient's
// "طلبة مناسبين" panel only - the feed shows the order, not the reasons.
export function matchReasons(caseItem, student) {
  const reasons = []
  const areas = (student?.serviceAreas || []).map(normalizePlace)
  if (
    areas.includes(normalizePlace(caseItem.city)) ||
    areas.includes(normalizePlace(caseItem.area))
  ) {
    reasons.push('بيخدم منطقتك')
  }
  if ((student?.requiredCaseTypes || []).includes(caseItem.caseType)) {
    reasons.push('مهتم بنوع الحالة دي')
  }
  const count = Number(student?.ratingCount || 0)
  if (count > 0) {
    reasons.push(`تقييمه ${Number(student.ratingAvg || 0).toFixed(1)}`)
  }
  return reasons.slice(0, 2)
}

// The patient's panel order: rating, then how many ratings, then how recently
// the student was last in the app, then name so the list never jitters.
export function sortStudentsForCase(students) {
  return [...students].sort((a, b) => {
    const ar = Number(a.ratingAvg || 0)
    const br = Number(b.ratingAvg || 0)
    if (br !== ar) return br - ar
    const ac = Number(a.ratingCount || 0)
    const bc = Number(b.ratingCount || 0)
    if (bc !== ac) return bc - ac
    const at = a.lastActiveAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0
    const bt = b.lastActiveAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0
    if (bt !== at) return bt - at
    return String(a.name || '').localeCompare(String(b.name || ''), 'ar')
  })
}
