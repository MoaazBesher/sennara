const KEY_PREFIX = 'sennara:caseDraft:'

function draftKey(uid) {
  return `${KEY_PREFIX}${uid}`
}

export function loadCaseDraft(uid) {
  if (!uid) return null
  try {
    const raw = localStorage.getItem(draftKey(uid))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      localStorage.removeItem(draftKey(uid))
      return null
    }
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      caseType: typeof parsed.caseType === 'string' ? parsed.caseType : '',
      city: typeof parsed.city === 'string' ? parsed.city : '',
      area: typeof parsed.area === 'string' ? parsed.area : '',
      interview: Array.isArray(parsed.interview) ? parsed.interview : [],
      analysis:
        parsed.analysis && typeof parsed.analysis === 'object'
          ? parsed.analysis
          : null,
    }
  } catch {
    try {
      localStorage.removeItem(draftKey(uid))
    } catch {
      // ignore storage errors
    }
    return null
  }
}

export function saveCaseDraft(uid, draft) {
  if (!uid || !draft) return
  try {
    const payload = {
      title: typeof draft.title === 'string' ? draft.title : '',
      description: typeof draft.description === 'string' ? draft.description : '',
      caseType: typeof draft.caseType === 'string' ? draft.caseType : '',
      city: typeof draft.city === 'string' ? draft.city : '',
      area: typeof draft.area === 'string' ? draft.area : '',
      interview: Array.isArray(draft.interview) ? draft.interview : [],
      analysis:
        draft.analysis && typeof draft.analysis === 'object'
          ? draft.analysis
          : null,
    }
    localStorage.setItem(draftKey(uid), JSON.stringify(payload))
  } catch {
    // ignore storage quota or privacy-mode errors
  }
}

export function clearCaseDraft(uid) {
  if (!uid) return
  try {
    localStorage.removeItem(draftKey(uid))
  } catch {
    // ignore storage errors
  }
}
