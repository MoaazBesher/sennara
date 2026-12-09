export function normalizePlace(value) {
  return String(value || '')
    .trim()
    .replace(/[\u0640\u064B-\u0652]/g, '') // tatweel and diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

export function caseInAreas(caseItem, serviceAreas) {
  if (!Array.isArray(serviceAreas) || serviceAreas.length === 0) {
    return true
  }
  const normalizedAreas = new Set(serviceAreas.map(normalizePlace).filter(Boolean))
  if (normalizedAreas.size === 0) {
    return true
  }
  return (
    normalizedAreas.has(normalizePlace(caseItem?.city)) ||
    normalizedAreas.has(normalizePlace(caseItem?.area))
  )
}

export function timeAgo(timestamp) {
  if (!timestamp) {
    return 'الآن'
  }
  const date = typeof timestamp.toDate === 'function' ? timestamp.toDate() : new Date(timestamp)
  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))

  if (diffSeconds < 60) {
    return 'الآن'
  }
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) {
    if (diffMinutes === 1) return 'منذ دقيقة'
    if (diffMinutes === 2) return 'منذ دقيقتين'
    if (diffMinutes <= 10) return `منذ ${diffMinutes} دقايق`
    return `منذ ${diffMinutes} دقيقة`
  }
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) {
    if (diffHours === 1) return 'منذ ساعة'
    if (diffHours === 2) return 'منذ ساعتين'
    if (diffHours <= 10) return `منذ ${diffHours} ساعات`
    return `منذ ${diffHours} ساعة`
  }
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) return 'منذ يوم'
  if (diffDays === 2) return 'منذ يومين'
  if (diffDays <= 10) return `منذ ${diffDays} أيام`
  return `منذ ${diffDays} يوم`
}
