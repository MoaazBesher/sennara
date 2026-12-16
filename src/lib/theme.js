const THEME_KEY = 'sennara:theme'
const VALID_THEMES = new Set(['light', 'dark', 'system'])

let mediaQuery = null
let mediaListener = null
const listeners = new Set()

function normalizeTheme(value) {
  return VALID_THEMES.has(value) ? value : 'system'
}

export function resolveIsDark(theme) {
  if (theme === 'dark') return true
  if (theme === 'light') return false
  return Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
  )
}

function applyClasses(isDark) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', isDark)
  root.style.colorScheme = isDark ? 'dark' : 'light'
}

function notifyListeners(theme) {
  const dark = resolveIsDark(theme)
  listeners.forEach((fn) => fn(theme, dark))
}

function detachSystemListener() {
  if (mediaQuery && mediaListener) {
    mediaQuery.removeEventListener('change', mediaListener)
  }
  mediaQuery = null
  mediaListener = null
}

export function getTheme() {
  try {
    return normalizeTheme(localStorage.getItem(THEME_KEY))
  } catch {
    return 'system'
  }
}

export function applyTheme(value) {
  const theme = normalizeTheme(value)
  applyClasses(resolveIsDark(theme))

  detachSystemListener()
  if (
    theme === 'system' &&
    typeof window !== 'undefined' &&
    window.matchMedia
  ) {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    mediaListener = (e) => {
      applyClasses(e.matches)
      notifyListeners('system')
    }
    mediaQuery.addEventListener('change', mediaListener)
  }
  notifyListeners(theme)
}

export function setTheme(value) {
  const theme = normalizeTheme(value)
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // ignore storage errors
  }
  applyTheme(theme)
}

export function subscribeTheme(listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
