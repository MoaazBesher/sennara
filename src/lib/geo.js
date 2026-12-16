import { getLang } from '../i18n/index.js'
import { normalizePlace } from './format.js'

// City centres for every city in CITIES (src/lib/constants.js), from OpenStreetMap.
// Distance is straight-line, so a 20 km band is not a 20 km drive. That is fine for
// "nearby" and wrong for navigation, and the UI never claims otherwise.
export const CITY_POINTS = {
  'المنصورة':    { lat: 31.0376, lng: 31.3865, governorate: 'الدقهلية' },
  'القاهرة':     { lat: 30.0444, lng: 31.2357, governorate: 'القاهرة' },
  'الجيزة':      { lat: 29.9871, lng: 31.2118, governorate: 'الجيزة' },
  'الإسكندرية':  { lat: 31.1992, lng: 29.8952, governorate: 'الإسكندرية' },
  'طنطا':        { lat: 30.7834, lng: 30.9983, governorate: 'الغربية' },
  'الزقازيق':    { lat: 30.5853, lng: 31.5035, governorate: 'الشرقية' },
  'دمياط':       { lat: 31.4167, lng: 31.8214, governorate: 'دمياط' },
  'بورسعيد':     { lat: 31.2632, lng: 32.3055, governorate: 'بورسعيد' },
  'المنيا':      { lat: 28.0893, lng: 30.7571, governorate: 'المنيا' },
  'أسيوط':       { lat: 27.1833, lng: 31.1854, governorate: 'أسيوط' },
  'سوهاج':       { lat: 26.5477, lng: 31.6993, governorate: 'سوهاج' },
  'الأقصر':      { lat: 25.7021, lng: 32.6472, governorate: 'الأقصر' },
  'أسوان':       { lat: 24.0911, lng: 32.8973, governorate: 'أسوان' },
  'الإسماعيلية': { lat: 30.6044, lng: 32.2771, governorate: 'الإسماعيلية' },
  'الفيوم':      { lat: 29.3074, lng: 30.8400, governorate: 'الفيوم' },
  'بنها':        { lat: 30.4625, lng: 31.1841, governorate: 'القليوبية' },
}

// Anything beyond this is "not near you": the screen says so and shows the closest
// option it could find instead of an empty panel.
export const NEAR_LIMIT_KM = 60

// Two keys per city: the full name, and the name without the leading "ال", so a
// student who typed "منصورة" still resolves to "المنصورة".
const stripArticle = (value) => value.replace(/^ال/, '')

const BY_NORMALIZED = new Map(
  Object.entries(CITY_POINTS).map(([name, point]) => [normalizePlace(name), { name, ...point }]),
)
const BY_BARE = new Map(
  Object.entries(CITY_POINTS).map(([name, point]) => [stripArticle(normalizePlace(name)), { name, ...point }]),
)

export function cityEntry(name) {
  const normalized = normalizePlace(name)
  return BY_NORMALIZED.get(normalized) || BY_BARE.get(stripArticle(normalized)) || null
}

export function governorateOf(name) {
  return cityEntry(name)?.governorate || ''
}

export function isValidPoint(point) {
  return !!point
    && typeof point.lat === 'number'
    && typeof point.lng === 'number'
    && Number.isFinite(point.lat)
    && Number.isFinite(point.lng)
    && Math.abs(point.lat) <= 90
    && Math.abs(point.lng) <= 180
}

// Round to two decimals, about 1.1 km. This is the only shape a point may be stored
// in: a case document is readable by every signed-in user, so an exact pin would
// publish where a patient lives.
export function roundPoint(point) {
  if (!isValidPoint(point)) return null
  return { lat: Math.round(point.lat * 100) / 100, lng: Math.round(point.lng * 100) / 100 }
}

export function pointOf(source) {
  if (!source || !isValidPoint(source.geo)) return null
  return roundPoint(source.geo)
}

// A case: its own pinned point, else the centre of its city.
export function casePoint(caseItem) {
  const pinned = pointOf(caseItem)
  if (pinned) return pinned
  const city = cityEntry(caseItem?.city)
  return city ? { lat: city.lat, lng: city.lng } : null
}

// A student: their pinned point, else the first service area that is a known city,
// else the city on their own account, passed in by the caller.
export function studentPoint(student, fallbackCity) {
  const pinned = pointOf(student)
  if (pinned) return pinned
  for (const area of student?.serviceAreas || []) {
    const city = cityEntry(area)
    if (city) return { lat: city.lat, lng: city.lng }
  }
  const city = cityEntry(fallbackCity)
  return city ? { lat: city.lat, lng: city.lng } : null
}

export function distanceKm(a, b) {
  if (!isValidPoint(a) || !isValidPoint(b)) return null
  const R = 6371
  const rad = (deg) => (deg * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10
}

// Western digits, like every other number in the app.
export function formatDistance(km, lang = getLang()) {
  if (km === null || km === undefined || !Number.isFinite(km)) return ''
  const isEn = lang === 'en'
  if (km < 1) return isEn ? 'Less than 1 km' : 'أقل من 1 كم'
  if (km < 100) return isEn ? `${Math.round(km)} km` : `${Math.round(km)} كم`
  return isEn ? `${Math.round(km / 10) * 10} km` : `${Math.round(km / 10) * 10} كم`
}

export function isNear(km) {
  return km !== null && km <= NEAR_LIMIT_KM
}

// Google Maps accepts a coordinate query with no key and no SDK.
export function mapsUrl(point) {
  if (!isValidPoint(point)) return null
  return `https://www.google.com/maps/search/?api=1&query=${point.lat.toFixed(5)},${point.lng.toFixed(5)}`
}

// The official OpenStreetMap embed: a static frame, no library, no key.
export function osmEmbedUrl(point, spanDeg = 0.03) {
  if (!isValidPoint(point)) return null
  const dLat = spanDeg
  const dLng = spanDeg * 1.4
  const bbox = [point.lng - dLng, point.lat - dLat, point.lng + dLng, point.lat + dLat]
    .map((n) => n.toFixed(5))
    .join(',')
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${point.lat.toFixed(5)},${point.lng.toFixed(5)}`
}
