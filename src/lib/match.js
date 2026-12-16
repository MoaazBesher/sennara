import { getLang } from '../i18n/index.js'
import { normalizePlace } from './format.js'
import {
  casePoint,
  distanceKm,
  formatDistance,
  governorateOf,
  isNear,
  studentPoint,
} from './geo.js'

// A case needs at least a nearby or type-supported match to count as a top suggestion.
export const MIN_MATCH_SCORE = 40

const DAY_MS = 24 * 60 * 60 * 1000

function distancePoints(km, exact) {
  if (exact) return 50
  if (km === null || km === undefined) return 6
  if (km <= 5) return 50
  if (km <= 15) return 44
  if (km <= 30) return 36
  if (km <= 60) return 26
  if (km <= 120) return 14
  return 6
}

// Weights, out of 100. Distance dominates because Sennara is a local product.
// type  = the case type is on the student's requiredCaseTypes list
// recency = whole-day buckets, so the order is stable inside a session
// quiet = a case nobody has asked for yet deserves the attention
export function scoreCase(caseItem, student, now = Date.now(), fallbackCity = '') {
  const areas = (student?.serviceAreas || []).map(normalizePlace).filter(Boolean)
  const needs = student?.requiredCaseTypes || []

  const exact =
    areas.length > 0 &&
    (areas.includes(normalizePlace(caseItem?.area)) ||
      areas.includes(normalizePlace(caseItem?.city)))

  const cPoint = casePoint(caseItem)
  const sPoint = studentPoint(student, fallbackCity)
  const distKm = distanceKm(cPoint, sPoint)
  const distScore = distancePoints(distKm, exact)

  const type = needs.includes(caseItem?.caseType) ? 25 : 0

  const createdAtMs = caseItem?.createdAt?.toMillis?.() ?? 0
  const ageMs = createdAtMs ? now - createdAtMs : Infinity
  const recency =
    ageMs < DAY_MS ? 15 : ageMs < 3 * DAY_MS ? 9 : ageMs < 7 * DAY_MS ? 4 : 0

  const requests = Number(caseItem?.requestCount || 0)
  const quiet = requests === 0 ? 10 : requests === 1 ? 6 : requests === 2 ? 3 : 0

  return {
    score: distScore + type + recency + quiet,
    distanceKm: distKm,
    exact,
    type,
    recency,
    quiet,
  }
}

// Deterministic: score, then newest first, then id. Same input, same order, always.
export function rankWithMatch(cases, student, now = Date.now(), fallbackCity = '') {
  return cases
    .map((caseItem) => ({
      caseItem,
      match: scoreCase(caseItem, student, now, fallbackCity),
    }))
    .sort((a, b) => {
      if (b.match.score !== a.match.score) return b.match.score - a.match.score
      const at = a.caseItem.createdAt?.toMillis?.() ?? 0
      const bt = b.caseItem.createdAt?.toMillis?.() ?? 0
      if (bt !== at) return bt - at
      return String(a.caseItem.id).localeCompare(String(b.caseItem.id))
    })
}

export function rankCases(cases, student, now = Date.now(), fallbackCity = '') {
  return rankWithMatch(cases, student, now, fallbackCity).map((entry) => entry.caseItem)
}

export function rankStudents(students, caseItem, now = Date.now()) {
  return [...students]
    .map((student) => ({
      student,
      match: scoreCase(caseItem, student, now),
    }))
    .sort((a, b) => {
      if (b.match.score !== a.match.score) return b.match.score - a.match.score
      const ar = Number(a.student.ratingAvg || 0)
      const br = Number(b.student.ratingAvg || 0)
      if (br !== ar) return br - ar
      const at = a.student.lastActiveAt?.toMillis?.() ?? a.student.updatedAt?.toMillis?.() ?? 0
      const bt = b.student.lastActiveAt?.toMillis?.() ?? b.student.updatedAt?.toMillis?.() ?? 0
      if (bt !== at) return bt - at
      return String(a.student.name || '').localeCompare(String(b.student.name || ''), 'ar')
    })
}

export function hasNearby(rows) {
  return Array.isArray(rows) && rows.some((row) => row?.match?.exact || isNear(row?.match?.distanceKm ?? null))
}

export function nearestRow(rows) {
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null
}

// Up to two short reasons, strongest first.
export function matchReasons(caseItem, student, match, lang = getLang()) {
  const isEn = lang === 'en'
  const reasons = []
  const areas = (student?.serviceAreas || []).map(normalizePlace).filter(Boolean)
  const isExact =
    match?.exact ??
    (areas.length > 0 &&
      (areas.includes(normalizePlace(caseItem?.city)) ||
        areas.includes(normalizePlace(caseItem?.area))))

  if (isExact) {
    reasons.push(isEn ? 'Serves your area' : 'بيخدم منطقتك')
  } else if (match?.distanceKm !== null && match?.distanceKm !== undefined) {
    const label = formatDistance(match.distanceKm, lang)
    if (label) reasons.push(isEn ? `${label} away` : `على بعد ${label}`)
  } else {
    const caseGov = governorateOf(caseItem?.city)
    const sameGov =
      Boolean(caseGov) &&
      (student?.serviceAreas || []).some((area) => governorateOf(area) === caseGov)
    if (sameGov) {
      reasons.push(isEn ? 'Same governorate' : 'نفس المحافظة')
    }
  }

  if ((student?.requiredCaseTypes || []).includes(caseItem?.caseType)) {
    reasons.push(isEn ? 'Needs this case type' : 'مهتم بنوع الحالة دي')
  }

  const count = Number(student?.ratingCount || 0)
  if (count > 0) {
    const avg = Number(student.ratingAvg || 0).toFixed(1)
    reasons.push(isEn ? `Rated ${avg}` : `تقييمه ${avg}`)
  }
  return reasons.slice(0, 2)
}

// Kept for backward compatibility.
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
