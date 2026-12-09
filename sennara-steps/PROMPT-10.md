<!-- Paste everything below this line into Antigravity, in the sennara-web project folder. -->

This is step 10 of Sennara: the AI layer, on top of the rule-based matching from step 9. It adds one optional suggestion per screen. It never replaces the local ranking, it never runs on its own, and when the proxy is missing or unhappy the app behaves exactly as it did after step 9.

Read before you write:

- `DESIGN.md` - section 7.16 is new and covers the button, the label and the fallback line.
- `DATA-MODEL.md` - now **version 8**. Section 15 is the contract for the external service.
- `src/lib/match.js` as step 9 left it, and the two screens that use it: `src/components/SuggestedStudents.jsx` and the feed page.
- `firestore.rules` - unchanged by this step. Nothing here writes to Firestore.

Hard rules for this step:

- The app never holds an API key of any kind. It calls one URL and nothing else.
- No new dependency. `fetch` only. No SDK, no axios.
- The AI is called on a tap, never on load, never in an effect, never on a timer.
- Nothing about the patient leaves the app. The payload is exactly what section 2 builds, and no more.
- Arabic in the UI, English in the code. No exclamation marks. No score, no confidence percentage, no "AI-powered" marketing anywhere.

## 1. `src/lib/ai.js` - one function, one endpoint

New file. It owns the URL, the timeout, the payload, the validation, the session cache and the call budget. Nothing else in the app talks to the proxy.

```js
// The AI proxy: one POST endpoint, no key in the browser. The Worker is already
// deployed and this is its only address. If it is ever redeployed under another
// name, change this one line and nothing else. If the constant is empty, every
// function here is a no-op and the app keeps the local ranking from
// src/lib/match.js. See DATA-MODEL.md section 15.
const PROXY_URL = 'https://sennara-ai.sennara-gradproject.workers.dev'

const TIMEOUT_MS = 12000
// The free tier behind the proxy is small and shared. Six taps per browser session
// is enough for a demo and protects the quota from a curious tester.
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
  return { caseType: types, city: places, area: '', title: 'student-need', description: '' }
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
  const source = data.reasons && typeof data.reasons === 'object' ? data.reasons : {}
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
```

Why `task` exists, and the one thing it needs from the other side: the patient's panel ranks **students for one case** (`task: "rank"`), and the student's feed ranks **cases for one student** (`task: "rank-cases"`). Same endpoint, same body shape, the direction reversed. If the Worker only knows `rank`, it answers `{ "error": "unknown-task" }` with 400, the feed hides its button for the rest of the session, and everything else keeps working. Do not send the feed's work as `rank`: the model would be told it is ranking students and would return student-shaped reasons.

## 2. What may leave the app, and what may not

Send: case type, city, area, a 80 character title and a 300 character description; and for each candidate, only the fields in `buildStudentPayload` / `buildCaseCandidate` above.

Never send: `patientId`, `photos` (data URLs, and a photo can show a face), `contactRevealed`, `acceptedStudentId`, `patientLabel`, any `users/{uid}` field, any `casePrivate` field, a student's `name` or `avatar`, a phone number of any kind.

One thing to say plainly, in a comment in `ai.js` and nowhere in the UI: the description is text the patient wrote themselves, so it is the patient's own words going to a third-party model, and a patient could type their name into it. That is why the call only ever happens on the patient's own tap: the tap is the consent. Never call the proxy while the patient is not looking.

## 3. The patient's panel

In `src/components/SuggestedStudents.jsx` from step 9, keep the local list exactly as it is, and add one control and one state.

- Button, in the panel header row, only when `aiEnabled()` and `!isTaskUnsupported('rank')`: `اقترحلي بالذكاء الاصطناعي`, the small ghost variant from DESIGN.md 7.6. Disabled with a spinner in the button while the call is in flight. One tap, one call.
- Send `students.slice(0, 8)` of the locally sorted candidates, and display the first 5 of the returned order.
- On success: the panel reorders to the returned order, a chip `اقتراح ذكاء اصطناعي` (DESIGN.md 7.5) sits next to the `طلبة مناسبين` heading, and each row's reason line becomes the model's reason for that id, clamped to one line. When the model gave no reason for a row, fall back to `matchReasons` for that row.
- On `null`: keep the local order and show one quiet line under the heading, 12px `text-muted`, `role="status"`: `الاقتراح الذكي مش متاح دلوقتي، دي الترتيب العادي`. Once per tap attempt, never repeated, never a toast, never an error state.
- Without a URL: no button, no chip, no line. The panel is exactly what step 9 shipped.

## 4. The student's feed

Only on the `مناسب ليك` tab, and only when `aiEnabled()` and `!isTaskUnsupported('rank-cases')`.

- Small button next to the segmented toggle: `رتّب بالذكاء الاصطناعي`, small ghost, same loading behaviour.
- Send the first 8 ranked cases of the loaded page with `task: 'rank-cases'`.
- On success: the section heading keeps `مناسب ليك` and gains the chip `اقتراح ذكاء اصطناعي`; the section now shows the top **5** (not 3), each card followed by one line, 12px `text-muted`, holding that case's reason. The rest of the list stays below the `باقي الحالات` divider, without reason lines. Wrap the card and its line in a plain `div` - do not modify `CaseCard`.
- On `null`: local order, the fallback line once, in the same quiet style.
- `الكل` never shows the button and never shows AI reasons.

## 5. Cost and quota, as code comments

Put these in `ai.js` next to the constants, in plain words:

- One call per tap. No call on mount, in an effect, on scroll, or on a timer.
- The result is cached for the session in a module-level `Map` keyed by task, case and candidate ids. A second tap on the same list costs nothing and returns instantly.
- `MAX_CALLS_PER_SESSION` is a hard cap. Past it, the function returns null and the screen shows the same fallback line; it does not queue, retry or wait.
- A 429 is final for the session: the module stops calling the proxy altogether, every later tap returns null without a request, and the screen shows the same fallback line. No automatic retry, no backoff timer, no queue.
- No polling, no background refresh, no "try again" button that loops.

## 6. Development only

Every console line in `ai.js` sits behind `import.meta.env.DEV`, and each one says which produced the order: the proxy, or the local fallback, and why. In a production build Vite strips them; `grep -rn "console" src/lib/ai.js` must show only guarded calls.

## 7. The proxy URL is already in the code

Nothing to configure, nothing to paste, no `.env` line to add.

The Worker is deployed and live at `https://sennara-ai.sennara-gradproject.workers.dev`, and that address is the `PROXY_URL` constant at the top of `src/lib/ai.js`. Do not create an environment variable for it, do not add anything to `.env`, and do not put any AI key anywhere in the app: there is no key in the browser by design, the key lives inside the Worker as a secret.

The Worker side is finished and must not be touched from this prompt: it accepts both `rank` and `rank-cases`, answers the CORS preflight for `http://localhost:5173` and for the two Firebase Hosting origins, caps each call at 8 items, caches an identical request for 10 minutes, and returns `{"error":"quota"}` with status 429 when the free Gemini allowance runs out. Do not deploy, edit or reconfigure it.

## For you, not for the agent

Nothing to do before running this prompt. For reference only: the Gemini key and the Worker live on the sennara.gradproject@gmail.com account, and if you ever want a different model, the `MODEL` line is at the top of the Worker code in the Cloudflare dashboard (Workers and Pages, sennara-ai, Edit code, Deploy). The default is the light model with the larger free daily allowance.

## Checklist

Report each line as pass or fail.

1. Temporarily set `PROXY_URL` to an empty string and reload: the app behaves exactly as after step 9, with no AI button on the patient's case page, none on the feed, no console noise and no request in the network tab. Put the real URL back afterwards and confirm the buttons return.
2. With the real URL in place, the patient's panel shows `اقترحلي بالذكاء الاصطناعي`; one tap reorders the panel, the `اقتراح ذكاء اصطناعي` chip appears, and each row shows a short Arabic reason.
3. The feed's `مناسب ليك` tab shows `رتّب بالذكاء الاصطناعي`; one tap shows 5 cards with a reason each, and `الكل` shows neither.
4. A forced 429 shows the fallback line once, keeps the local order, and a second tap makes no new request (the session stops asking). A stopped Worker behaves the same way: one failed request per tap, and the local order every time.
5. A response with an invented id, a non-array `order`, or a reason that is not a string is ignored: the local order stays and nothing crashes.
6. In the network tab, the request body contains no `patientId`, no `photos`, no name, no phone, no avatar, and no `casePrivate` field. Paste the body into the report.
7. A second tap on the same list makes no request (check the network tab) and returns instantly.
8. After 6 taps in one browser session, the seventh shows the fallback line and sends nothing.
9. `import.meta.env.DEV` guards every console line in `src/lib/ai.js`, and a production build logs nothing.
10. `firestore.rules` is untouched, `.env` is untouched, and `grep -rn "AIza" src/` finds nothing.

Then report: what changed per file, the request body from item 6, the checklist results, and whether the Worker answered `rank-cases` or reported `unknown-task`.

Stop there. No Cloud Function, no Firestore write, no rules change, no key in the app.
