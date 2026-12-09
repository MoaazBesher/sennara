<!-- Paste everything below this line into Antigravity, in the sennara-web project folder. -->

This is step 9 of Sennara: matching. No Cloud Function, no API key, no paid plan, no ML, no external service. Everything here runs in the browser, on documents the published rules already let the client read.

Before you write anything, read these in full:

- `DESIGN.md` - version with sections 7.13, 7.14, 7.15 added. Those three are the new components.
- `DATA-MODEL.md` - now **version 7**. Section 3 gains `lastActiveAt`, section 9 gains the ranking rule, section 12 gains one optional index.
- `firestore.rules` - **live and unchanged by this step.** Do not edit it. If a write here is denied, stop and report; do not open a rule.
- The current code: the feed page (find it with `grep -rn "عرض كل الحالات" src/` - it is `src/pages/CasesFeed.jsx` or `src/components/CasesFeed.jsx`, whichever holds the switch), `src/pages/CaseDetail.jsx`, `src/context/AuthContext.jsx`, `src/lib/format.js`, `src/lib/cases.js`, `src/components/CaseCard.jsx`.

Rules for this step:

- No new dependency. No new colour, radius, shadow or spacing value. No new component library.
- Arabic in the UI, English in the code. Western digits only. No exclamation marks.
- One Firestore module per collection in `src/lib/`. No Firestore call inside a component.
- No score is ever rendered. The ordering is visible; the numbers are not.
- Every list keeps `limit` and `startAfter`. No unbounded query.

## 1. `src/lib/match.js` - the ranking, as pure functions

New file. No Firestore, no React, no async, no `Date.now()` inside the scoring function (the caller passes `now`, so one page load is scored against one clock).

Write it exactly like this:

```js
import { normalizePlace } from './format.js'

// A case needs at least an area match to count as a real suggestion.
export const MIN_MATCH_SCORE = 40

const DAY_MS = 24 * 60 * 60 * 1000

// Weights, out of 100. Area dominates because Sennara is a local product.
// type  = the case type is on the student's requiredCaseTypes list
// recency = whole-day buckets, so the order is stable inside a session
// quiet = a case nobody has asked for yet deserves the attention
export function scoreCase(caseItem, student, now = Date.now()) {
  const areas = (student?.serviceAreas || []).map(normalizePlace)
  const needs = student?.requiredCaseTypes || []

  let area = 0
  if (areas.length && areas.includes(normalizePlace(caseItem.area))) area = 50
  else if (areas.length && areas.includes(normalizePlace(caseItem.city))) area = 40

  const type = needs.includes(caseItem.caseType) ? 30 : 0

  const createdAtMs = caseItem.createdAt?.toMillis?.() ?? 0
  const ageMs = createdAtMs ? now - createdAtMs : Infinity
  const recency = ageMs < DAY_MS ? 20 : ageMs < 3 * DAY_MS ? 12 : ageMs < 7 * DAY_MS ? 6 : 0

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
  if (areas.includes(normalizePlace(caseItem.city)) || areas.includes(normalizePlace(caseItem.area))) {
    reasons.push('بيخدم منطقتك')
  }
  if ((student?.requiredCaseTypes || []).includes(caseItem.caseType)) {
    reasons.push('مهتم بنوع الحالة دي')
  }
  const count = Number(student?.ratingCount || 0)
  if (count > 0) reasons.push(`تقييمه ${Number(student.ratingAvg || 0).toFixed(1)}`)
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
```

Two things it deliberately does not do, and the comments above should say so if you touch them:

- It does not use `completedCases`. Nothing maintains that counter (DATA-MODEL.md section 3), so it is always 0 and a reason line like `خلّص 3 حالات` would be a lie.
- It does not build a history of the student's finished work. That needs `cases where acceptedStudentId == uid` or `caseRequests where studentId == uid`, and both need composite indexes that do not exist yet. The type signal is `requiredCaseTypes`, which the student already fills in. Say that in the comment; do not add the query.

## 2. The student feed: a `مناسب ليك` section and a two-tab toggle

The feed today shows open cases in `createdAt` order and filters by `caseInAreas`, with a `عرض كل الحالات` switch. Replace that switch with a segmented control of two tabs, per DESIGN.md section 7.13. Do not change the query: same `status == 'open'`, same `orderBy('createdAt', 'desc')`, same page size, same `تحميل المزيد` with `startAfter`.

- **`مناسب ليك`** (default): the cases already loaded, filtered to the student's areas with the existing `caseInAreas`, ranked with `rankCases`, scored once per load against one `now` held in a ref.
  - Above the list, a section labelled `مناسب ليك` (DESIGN.md 7.14) showing the top 3 of that ranked list, with `MIN_MATCH_SCORE` as the floor.
  - Below it, a divider labelled `باقي الحالات` and the rest of the same ranked list, without the three already shown.
  - If the area filter leaves nothing, keep the existing empty state.
  - If the student has no `serviceAreas` at all, do not render a blank tab: show the empty state from DESIGN.md 7.8 with a secondary button `عدّل المناطق` that goes to `/account`.
- **`الكل`**: exactly what the old switch did. Every loaded open case, in `createdAt` order, no ranking, no section. This is the escape hatch and it stays.

The tab lives in component state only. A reload starts on `مناسب ليك` again, which is what makes the ordering check meaningful.

Be honest about what ranking can see, and put this in a comment: **ranking applies to the page that is loaded, not to the whole collection.** Pagination is `createdAt`-based, so the top 3 are the top 3 of the first page, and they can change when more pages arrive. Server-side ranking would need the score stored on the case and an index on it; that is a later step, not this one.

Do not touch `CaseCard`. No reason line, no score, no badge on a card.

## 3. `src/lib/students.js` - one read for the patient's panel, one write for activity

New file, two exports.

```js
import { collection, doc, getDocs, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { db } from './firebase.js'

const PANEL_LIMIT = 12

// serviceAreas is an array of strings the student typed. Firestore matches them
// exactly, so we query the case city and the case area separately and merge.
// No orderBy here on purpose: an array-contains plus an orderBy needs a composite
// index, and the panel sorts in memory instead.
export async function listStudentsForPlace(city, area) {
  const places = [...new Set([city, area].map((p) => String(p || '').trim()).filter(Boolean))]
  const byId = new Map()
  const snaps = await Promise.all(
    places.map((place) =>
      getDocs(query(collection(db, 'studentProfiles'), where('serviceAreas', 'array-contains', place), limit(PANEL_LIMIT))),
    ),
  )
  snaps.forEach((snap) => snap.docs.forEach((d) => byId.set(d.id, { id: d.id, ...d.data() })))
  return [...byId.values()]
}

// Called from AuthContext at most once an hour. Silent: it must never show a
// toast, never block a render, and never be the reason a screen fails.
export async function pingLastActive(uid) {
  try {
    await updateDoc(doc(db, 'studentProfiles', uid), {
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    if (import.meta.env.DEV) console.error('lastActiveAt', error)
  }
}
```

Why that write is allowed without a rules change, so nobody goes looking: the `studentProfiles` update rule lets the student write their own document, validates the fields it already knew about, and does not restrict extra keys. It does require `updatedAt == request.time`, which is why `updatedAt` is in the same call. A partial `updateDoc` merges into the existing document, so the untouched fields still satisfy the rule.

## 4. `src/context/AuthContext.jsx` - the activity ping

Once the student's `studentProfile` is loaded, call `pingLastActive(uid)` at most once an hour, guarded by `localStorage` key `sennara:lastActivePing` holding the last ping's `Date.now()`. Skip it when there is no `studentProfile` or the role is not `student`. Wrap the whole thing so a denied write changes nothing on screen.

This is a write on sign-in, so keep it out of the render path and out of the dependency list that would loop: the ping updates `studentProfile`, the profile listener fires again, and the throttle is what stops it there.

## 5. `src/components/SuggestedStudents.jsx` - the patient's `طلبة مناسبين` panel

Shown in `CaseDetail.jsx` to the patient on their own case, only while `case.status === 'open'`, below the requests section. A student never renders it.

- Header `طلبة مناسبين`, subtitle `الأعلى تقييماً في منطقتك` (DESIGN.md 7.14 for the heading style, 7.15 for the row).
- One read on mount, no realtime listener (DATA-MODEL.md section 14: realtime is the chat and the request inbox only). Skeletons while loading, per DESIGN.md 7.9.
- `listStudentsForPlace(caseItem.city, caseItem.area)`, then `sortStudentsForCase`, then the first 5.
- Each row: avatar 40, name, `{faculty} · سنة {year}`, stars and `{ratingAvg} ({ratingCount} تقييم)`, then at most two reasons from `matchReasons`. The whole row is a `Link` to `/u/{studentId}`. No phone, no `users/{uid}` read for these students - `studentProfiles` carries no phone and the rules would deny the user read anyway.
- Empty state, DESIGN.md 7.8, when both queries come back with nothing: title `مفيش طلبة في المنطقة دي لسه`, sentence `الطلبة اللي بيضيفوا منطقتك هيظهروا هنا.` No action button.

The panel is a suggestion, not an invitation: no button that sends anything, no request created from here.

## Fields this step reads

| Document | Fields | Where |
| --- | --- | --- |
| `cases` | `id`, `caseType`, `city`, `area`, `status`, `requestCount`, `createdAt`, `patientId` (owner check only) | feed ranking, panel trigger |
| `studentProfiles` (own) | `serviceAreas`, `requiredCaseTypes` | feed ranking |
| `studentProfiles` (others) | `uid`, `name`, `faculty`, `year`, `serviceAreas`, `requiredCaseTypes`, `avatar`, `ratingAvg`, `ratingCount`, `lastActiveAt`, `updatedAt` | the panel |
| `users` | nothing new | - |

Nothing else. No `casePrivate`, no `caseRequests`, no `reviews` in this step.

## Indexes

None needed, and that is on purpose. `where('serviceAreas', 'array-contains', place)` with no `orderBy` uses the automatic single-field array index, and the panel sorts in memory.

If you ever want the panel ordered by the server instead, this is the index, and only then: Firestore, Indexes, Composite, collection `studentProfiles`, field `serviceAreas` Array-contains, field `ratingAvg` Descending, field `lastActiveAt` Descending, query scope Collection, then Create. Do not create it now.

If a query fails with `failed-precondition` and a console link, stop and report the link. Do not reshape the query to get around it.

## Checklist

Report each line as pass or fail, with the account you used.

1. A student whose `serviceAreas` are `["المنصورة", "طلخا"]` sees a case whose `area` is `طلخا` above a case whose `city` is `المنصورة`, when both were posted the same day, both have the same `requestCount`, and neither type is on the student's list. The area match is worth 10 more than the city match, so the order must flip if you swap those two areas.
2. The `مناسب ليك` section shows at most 3 cards, `باقي الحالات` shows the rest, and no card appears in both.
3. `grep -rn "score" src/` finds the word only in `src/lib/match.js` and in a comment. No number from the ranking is on screen.
4. Switching to `الكل` shows every loaded open case in `createdAt` order, including cases outside the student's areas.
5. Reload the feed twice: the order is identical, card for card.
6. `تحميل المزيد` still appends the next page, and the earlier cards do not reorder except where a newly loaded case outscores them.
7. A patient opens their own open case: the panel lists up to 5 students, ordered by rating, each row linking to `/u/<studentId>`.
8. A patient whose case city has no students in `serviceAreas` sees `مفيش طلبة في المنطقة دي لسه`, not a blank panel.
9. A student account cannot see the panel, and no patient name appears anywhere in it.
10. In the console, a student's `studentProfiles` document shows `lastActiveAt` after sign-in, and a second sign-in within the hour does not write again.
11. No new index was created, and no query in the console network tab failed with `failed-precondition`.
12. `firestore.rules` is byte-identical to what is published.

Then report: what changed per file, the checklist results, and anything you skipped because the code was not where this described it.

Stop there. Do not start step 10, do not add a Cloud Function, do not add an API key, and do not touch the rules.
