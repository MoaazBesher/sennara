import { createContext, createElement, useCallback, useContext, useState } from 'react'
import ar from './ar'
import en from './en'

const LANG_KEY = 'sennara:lang'
const DICTS = { ar, en }
const loggedMissing = new Set()

function normalizeLang(value) {
  return value === 'en' ? 'en' : 'ar'
}

export function getLang() {
  try {
    return normalizeLang(localStorage.getItem(LANG_KEY))
  } catch {
    return 'ar'
  }
}

export function applyLang(value) {
  const lang = normalizeLang(value)
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.lang = lang
    root.dir = lang === 'en' ? 'ltr' : 'rtl'
  }
  return lang
}

export function setLang(value) {
  const lang = normalizeLang(value)
  try {
    localStorage.setItem(LANG_KEY, lang)
  } catch {
    // ignore storage errors
  }
  applyLang(lang)
  return lang
}

export function translate(key, vars = null, lang = getLang()) {
  const dict = DICTS[normalizeLang(lang)]
  if (!Object.prototype.hasOwnProperty.call(dict, key)) {
    if (import.meta.env.DEV) {
      throw new Error(`Missing i18n key: ${key}`)
    }
    if (!loggedMissing.has(key)) {
      loggedMissing.add(key)
      console.error(`Missing i18n key: ${key}`)
    }
    return key
  }

  let template = dict[key]
  if (vars && typeof vars === 'object') {
    for (const [k, v] of Object.entries(vars)) {
      template = template.replaceAll(`{${k}}`, String(v ?? ''))
    }
  }
  return template
}

const LangContext = createContext(null)

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => applyLang(getLang()))

  const changeLang = useCallback((nextLang) => {
    const applied = setLang(nextLang)
    setLangState(applied)
  }, [])

  const t = useCallback(
    (key, vars = null) => translate(key, vars, lang),
    [lang]
  )

  return createElement(
    LangContext.Provider,
    { value: { lang, setLang: changeLang, t } },
    children
  )
}

export function useLang() {
  const ctx = useContext(LangContext)
  if (ctx) return ctx
  return {
    lang: getLang(),
    setLang,
    t: (key, vars = null) => translate(key, vars, getLang()),
  }
}
