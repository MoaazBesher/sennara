# DATA-MODEL.md - Sennara Firestore model

**Version 8, December 9, 2026.** Changes in version 8: section 15 is new and documents the AI proxy, the one external service the app talks to. No collection, no field, no rule and no index changes. **Version 7, December 9, 2026.** Changes in version 7: `studentProfiles` gains `lastActiveAt`, section 9 now carries the ranking rule and the patient's suggested-students panel, section 12 gains one optional index, and two new modules are named in section 14. No rule change: the `studentProfiles` update rule does not restrict extra keys, so a student writing their own `lastActiveAt` passes as it is. **Version 6, December 9, 2026.** Changes in version 6: reviews gain `patientLabel` (a masked author name), `studentProfiles` gains `ratingSum`, and a patient may now maintain the three rating fields on a student's profile after reviewing a completed case. That last part needs a small addition to the rules, printed at the end of PROMPT-07.md. Version 5: profiles are editable, and both `users/{uid}` and `studentProfiles/{uid}` gain `bio` and `avatar` (a 256x256 JPEG data URL), while `users/{uid}` gains `area` for patients. Version 4: case photos are compressed in the browser and stored **inside the case document** as data URL strings, with no Cloudinary, no Firebase Storage and no third party at all. Version 3 had pointed them at Cloudinary; that is reverted. Version 2 had removed the supervisor role and the whole `approvals` collection, added `area` next to `city` on a case, added `serviceAreas` to student profiles, and moved the feed to locality matching. Everything else is unchanged.

Read this before writing any query, form or rules file. Types are Firestore types.
Enum values are English strings in code, with the Arabic label the UI shows. Store the English value only.

Project: `sennara-gradproject2027` (Spark plan, Firestore in `europe-west8`).
All documents get `createdAt` and `updatedAt` as `serverTimestamp()` unless stated otherwise.
Never write `Date.now()` or `new Date()` into a timestamp field.

---

## 1. Collections at a glance

| Path | Who reads it | Purpose |
| --- | --- | --- |
| `users/{uid}` | the owner only | role, name, phone, city. Private: contains the phone |
| `studentProfiles/{uid}` | any signed-in user, owner writes | faculty, year, service areas, case types the student needs |
| `cases/{caseId}` | any signed-in user, owner writes | the public case post. No name, no phone |
| `casePrivate/{caseId}` | patient, accepted student when revealed | name and phone for one case |
| `caseRequests/{requestId}` | the student, the case's patient | a student asking for a case |
| `chats/{chatId}` | the two participants | one conversation per matched case |
| `chats/{chatId}/messages/{messageId}` | the two participants | the messages |
| `reviews/{caseId}` | patient, student | patient rates the student after a closed case |

One collection beyond the obvious ones (`casePrivate`) exists for one reason: Firestore rules are per-document, not per-field. If a patient's name and phone sat on `cases/{caseId}`, every student browsing the feed could read them, and the anonymity rule in DESIGN.md would be unenforceable. Identity therefore lives in its own document that students cannot read until the patient reveals it.

---

## 2. `users/{uid}`

Document id is the Firebase Auth uid.

| Field | Type | Notes |
| --- | --- | --- |
| `role` | `'student' \| 'patient'` | set at registration, never changed |
| `name` | string | 2-60 chars, shown when the patient reveals |
| `phone` | string | E.164 with country code, e.g. `+201234567890`. Private |
| `city` | string | one of the fixed city list, see section 11 |
| `isAnonymousDefault` | boolean | true = new cases start hidden. Default true |
| `area` | string | optional, 0-40 chars, the patient's own neighbourhood, prefills the composer |
| `bio` | string | optional, max 160 chars |
| `avatar` | string \| null | optional, a JPEG data URL, 256x256, at most 40KB of JPEG |
| `createdAt` | Timestamp | |
| `updatedAt` | Timestamp | |

Example:

```json
{
  "role": "patient",
  "name": "منى عبد الرحمن",
  "phone": "+201234567890",
  "city": "المنصورة",
  "isAnonymousDefault": true,
  "area": "المشاية",
  "bio": "بابا لطفل محتاج تقويم، وبحب أتابع كل خطوة.",
  "avatar": null,
  "createdAt": "2026-12-09T19:04:12Z",
  "updatedAt": "2026-12-09T19:04:12Z"
}
```

Rules note: readable by the owner only. Everywhere a name is needed for display it is denormalised onto the document that is displayed (see section 10).

---

## 3. `studentProfiles/{uid}`

Same document id as the student's `users/{uid}`. Created at registration when `role === 'student'`.

| Field | Type | Notes |
| --- | --- | --- |
| `uid` | string | duplicate of the doc id, for collection-group queries later |
| `name` | string | copy of `users.name`, so lists never need a second read |
| `university` | string | e.g. `جامعة المنصورة` |
| `faculty` | string | e.g. `طب الأسنان` |
| `year` | number | 1-5, or 6 for internship year |
| `serviceAreas` | string[] | 1 to 10 places the student can reach. Each entry is a city from the fixed list or a neighbourhood name, e.g. `["المنصورة", "طلخا", "المشاية"]` |
| `bio` | string | optional, max 160 chars |
| `avatar` | string \| null | optional, a JPEG data URL, 256x256, at most 40KB of JPEG. This is the one avatar other people can see |
| `requiredCaseTypes` | string[] | case type values the student still needs, e.g. `["ortho", "endo"]` |
| `completedCases` | number | denormalised counter, starts 0 |
| `ratingAvg` | number | denormalised average of reviews, starts 0 |
| `ratingCount` | number | starts 0 |
| `ratingSum` | number | sum of every rating given, starts 0. May be missing on profiles created before version 6; a missing value means 0 |
| `lastActiveAt` | Timestamp | optional. Written by the student's own client on sign-in, at most once an hour. Used only to order the patient's suggested-students panel; a missing value falls back to `updatedAt` |
| `createdAt` | Timestamp | |
| `updatedAt` | Timestamp | |

Example:

```json
{
  "uid": "Zx9kQ2mB7dTeL4pR1sVn0aHc3Yj6",
  "name": "أحمد سامي",
  "university": "جامعة المنصورة",
  "faculty": "طب الأسنان",
  "year": 4,
  "serviceAreas": ["المنصورة", "طلخا"],
  "bio": "سنة رابعة، مهتم بالتقويم وحالات الأطفال.",
  "avatar": null,
  "requiredCaseTypes": ["ortho", "endo"],
  "completedCases": 2,
  "ratingAvg": 4.5,
  "ratingCount": 2,
  "lastActiveAt": "2026-12-09T21:40:00Z",
  "createdAt": "2026-12-09T19:10:00Z",
  "updatedAt": "2026-12-09T21:40:00Z"
}
```

`serviceAreas` is what makes the feed local. A student sees the cases whose `city` or `area` matches one of these entries.

**Bio, avatar and area, and who can see them.** These three are profile extras and the published rules do not validate them; the client enforces the limits, so keep the checks in one place. Visibility is decided by which document they sit on:

- `studentProfiles/{uid}` is readable by any signed-in user, so a student's `avatar`, `bio`, name, faculty, year and service areas are public to signed-in users. That is intended: a patient deciding on a student, and the student's own profile page at `/u/<uid>`.
- `users/{uid}` is readable by its owner only, so a patient's `avatar`, `bio` and `area` never leave their own account. A patient stays anonymous in every case, and nobody else can render their avatar.
- Consequence, accepted: the patient sees the student's avatar in the chat header, but the student sees only the initial letter for the patient. There is no field the student may read that carries the patient's image, and adding one needs a rules change.
- `completedCases` exists on the model but nothing maintains it, so treat it as 0 and do not show it. The public profile shows `ratingCount` as `حالات اتقيّمت`, which is the same idea and is actually maintained.
- Avatars are stored the same cheap way as case photos: compressed in a browser canvas to 256x256 at quality 0.6, refused above 40KB, then base64. About 54,600 characters at most, which is nothing against the 1MB document cap.

---

## 4. `cases/{caseId}`

The public post. Holds no name and no phone, on purpose.

| Field | Type | Notes |
| --- | --- | --- |
| `patientId` | string | uid. Never rendered in the UI |
| `caseType` | string | `ortho` \| `filling` \| `prosthodontics` \| `extraction` \| `cleaning` \| `endo` \| `pedo` \| `other` |
| `title` | string | 8-80 chars |
| `description` | string | 20-1200 chars |
| `photos` | `Array<{ data, width, height, uploadedBy, uploadedAt }>` | max 5 in the rules, 2 in the UI. Each `data` is a JPEG data URL of at most about 187,000 characters. See section 13 |
| `city` | string | from the fixed list |
| `area` | string | neighbourhood or area inside that city, free text, 2-40 chars, e.g. `طلخا` or `المشاية` |
| `status` | string | `open` \| `matched` \| `in_treatment` \| `closed` |
| `acceptedStudentId` | string \| null | set in the same transaction that accepts a request |
| `contactRevealed` | boolean | true when the patient has allowed contact for this case |
| `requestCount` | number | denormalised, incremented on each new request |
| `createdAt` | Timestamp | |
| `updatedAt` | Timestamp | |

Example:

```json
{
  "patientId": "Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA",
  "caseType": "ortho",
  "title": "حالة تقويم لطفل 12 سنة",
  "description": "الطفل عنده تزاحم في الأسنان الأمامية العلوية، ومحتاج تقييم لتقويم ثابت. متاح للكشف يوم السبت في المنصورة.",
  "photos": [],
  "city": "المنصورة",
  "area": "المشاية",
  "status": "open",
  "acceptedStudentId": null,
  "contactRevealed": false,
  "requestCount": 0,
  "createdAt": "2026-12-09T19:20:31Z",
  "updatedAt": "2026-12-09T19:20:31Z"
}
```

Case type labels for the UI: `ortho` تقويم, `filling` حشو, `prosthodontics` تركيبات, `extraction` خلع, `cleaning` تنظيف, `endo` علاج عصب, `pedo` أطفال, `other` أخرى.
Status labels: `open` مفتوحة, `matched` تم التطابق, `in_treatment` تحت العلاج, `closed` مغلقة.

Status transitions (only these are legal):

- `open` → `matched` when the patient accepts one request.
- `matched` → `in_treatment` when the patient marks treatment started.
- `in_treatment` → `closed` when the patient closes it.
- `open` → `closed` at any time by the patient (cancel).

---

## 5. `casePrivate/{caseId}`

One document per case, same id as the case. Exists only while the patient has revealed contact for that case.

| Field | Type | Notes |
| --- | --- | --- |
| `patientId` | string | uid, for rules |
| `name` | string | snapshot of `users.name` at reveal time |
| `phone` | string | snapshot of `users.phone` |
| `revealed` | boolean | true while the document exists |
| `revealedAt` | Timestamp | |
| `updatedAt` | Timestamp | |

Example:

```json
{
  "patientId": "Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA",
  "name": "منى عبد الرحمن",
  "phone": "+201234567890",
  "revealed": true,
  "revealedAt": "2026-12-09T20:02:00Z",
  "updatedAt": "2026-12-09T20:02:00Z"
}
```

Read rule: the patient always, the accepted student only when `revealed === true`.
Write rule: the patient only, for a case they own. Hiding contact sets `revealed: false`; the client then stops showing the name. Deleting the document also hides it.

---

## 6. `caseRequests/{requestId}`

Document id is `{caseId}_{studentId}`. That makes one request per student per case structural rather than a rule that can be bypassed, and it lets `firestore.rules` find a request with a `get()` instead of a query.

| Field | Type | Notes |
| --- | --- | --- |
| `caseId` | string | |
| `patientId` | string | denormalised from the case, so rules need no extra read |
| `studentId` | string | uid |
| `studentName` | string | snapshot, so the patient's request list needs one query |
| `studentFaculty` | string | snapshot, e.g. `طب الأسنان - جامعة المنصورة` |
| `studentYear` | number | snapshot |
| `message` | string | optional note from the student, max 300 chars |
| `status` | string | `pending` \| `accepted` \| `rejected` \| `withdrawn` |
| `createdAt` | Timestamp | |
| `updatedAt` | Timestamp | |

Example:

```json
{
  "caseId": "8fK2mQ9pLx4Tn6Vb1Wz3Yr7Ca0Sd5",
  "patientId": "Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA",
  "studentId": "Zx9kQ2mB7dTeL4pR1sVn0aHc3Yj6",
  "studentName": "أحمد سامي",
  "studentFaculty": "طب الأسنان - جامعة المنصورة",
  "studentYear": 4,
  "message": "أنا طالب سنة رابعة ومحتاج حالة تقويم لمتطلب الكلية.",
  "status": "pending",
  "createdAt": "2026-12-09T19:31:00Z",
  "updatedAt": "2026-12-09T19:31:00Z"
}
```

Accepting a request is a transaction that sets this request to `accepted`, sets the case to `matched` with `acceptedStudentId`, and sets every other pending request on that case to `rejected`.

---

## 7. `chats/{chatId}` and messages

Chat id convention: `chat_{caseId}`. One conversation per matched case, so ids are predictable and rules stay cheap.

| Field | Type | Notes |
| --- | --- | --- |
| `caseId` | string | |
| `patientId` | string | |
| `studentId` | string | the accepted student |
| `participants` | string[] | `[patientId, studentId]`, used by `array-contains` queries and by the rules |
| `participantNames` | map<string,string> | `{ uid: name }` for both sides, so no extra reads |
| `lastMessage` | string | max 120 chars preview |
| `lastMessageAt` | Timestamp | |
| `lastSenderId` | string | |
| `createdAt` | Timestamp | |

Example:

```json
{
  "caseId": "8fK2mQ9pLx4Tn6Vb1Wz3Yr7Ca0Sd5",
  "patientId": "Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA",
  "studentId": "Zx9kQ2mB7dTeL4pR1sVn0aHc3Yj6",
  "participants": ["Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA", "Zx9kQ2mB7dTeL4pR1sVn0aHc3Yj6"],
  "participantNames": {
    "Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA": "منى عبد الرحمن",
    "Zx9kQ2mB7dTeL4pR1sVn0aHc3Yj6": "أحمد سامي"
  },
  "lastMessage": "أقدر أجي السبت الساعة 5؟",
  "lastMessageAt": "2026-12-09T20:30:00Z",
  "lastSenderId": "Zx9kQ2mB7dTeL4pR1sVn0aHc3Yj6",
  "createdAt": "2026-12-09T20:10:00Z"
}
```

`chats/{chatId}/messages/{messageId}`:

| Field | Type | Notes |
| --- | --- | --- |
| `senderId` | string | must equal the writer's uid |
| `text` | string | 1-2000 chars, trimmed, no HTML |
| `kind` | string | `text` \| `system` (system messages come from the app: matched, closed) |
| `createdAt` | Timestamp | |

Example:

```json
{
  "senderId": "Zx9kQ2mB7dTeL4pR1sVn0aHc3Yj6",
  "text": "أقدر أجي السبت الساعة 5؟",
  "kind": "text",
  "createdAt": "2026-12-09T20:30:00Z"
}
```

Messages are immutable: no update, no delete from the client. Reading is limited to the two participants, tested against `chats/{chatId}.participants`.

---

## 8. `reviews/{caseId}`

Written by the patient after a case is `closed`. The document id is the case id, so a case can be reviewed once.

| Field | Type | Notes |
| --- | --- | --- |
| `caseId` | string | |
| `patientId` | string | author |
| `patientLabel` | string | the author's name, masked for display, e.g. `منى ع.`, max 40 chars |
| `studentId` | string | reviewed student |
| `rating` | number | integer 1-5 |
| `comment` | string | optional, max 500 chars |
| `createdAt` | Timestamp | |

Example:

```json
{
  "caseId": "8fK2mQ9pLx4Tn6Vb1Wz3Yr7Ca0Sd5",
  "patientId": "Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA",
  "patientLabel": "منى ع.",
  "studentId": "Zx9kQ2mB7dTeL4pR1sVn0aHc3Yj6",
  "rating": 5,
  "comment": "التزم بالمواعيد وشرح كل خطوة.",
  "createdAt": "2026-12-20T18:00:00Z"
}
```

One review per case, because the document id is the case id: a second create fails, and the `reviews` block allows no update, so a review can never be edited or replaced.

The rating fields on the student's profile are maintained by the patient, in the same client transaction that writes the review, because Spark has no Cloud Functions. Three fields, `ratingAvg`, `ratingCount` and `ratingSum`, plus `updatedAt`. The rules addition printed at the end of `PROMPT-07.md` is what makes that write legal for a patient without opening `studentProfiles` to arbitrary writes.

What that rule can and cannot do, stated plainly: it can restrict the writer to patients, restrict the changed fields to those four, force the count up by exactly one, force the sum up by one to five, and keep the average inside 1 to 5. It cannot join to the review document, so it cannot prove that the review exists, that it belongs to this student, or that the average equals the sum divided by the count. A patient who deliberately writes wrong numbers from the console can skew one student's average. Close that with a Cloud Function when billing is turned on, and do not pretend the client is the authority meanwhile.

`completedCases` is not maintained by this flow. A completed case with a review increments `ratingCount`, which is the honest number of finished cases a student can be judged on, and the public profile shows that instead of a counter nobody updates.

---

## 9. Locality matching (the product rule)

Sennara is local. A patient posts a case in a `city` and an `area`. A student declares the places they can actually reach in `serviceAreas`. The feed shows a student the cases in their areas first.

The rule:

```
a case matches a student when
  normalizePlace(case.city)  is in student.serviceAreas.map(normalizePlace)
  OR normalizePlace(case.area) is in student.serviceAreas.map(normalizePlace)
```

`normalizePlace` lives in `src/lib/format.js`:

```js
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
```

So `المنصورة`, `المنصوره` and ` منصورة ` all compare equal. Store what the user typed; compare normalised.

Two limits, both deliberate for v1:

- **The filter runs in the app, not in the rules.** Firestore rules cannot restrict a `list` query to documents whose city is inside an array on a different document, so the client fetches open cases and filters by `serviceAreas`. A student who pokes the console could read another area's case. That leaks nothing, because a case document carries no identity, and it is acceptable until a Cloud Function or per-area subcollections enforce it. Write the filter in one place so it can move later.
- **No radius, no geohash.** Matching is string equality on place names. Distance matching needs a location on the case and on the student plus geohash queries, and it is a later step. Do not add `lat`/`lng` fields now.

The student always has an escape hatch: a `عرض كل الحالات` toggle that drops the area filter and shows every open case. The default is area-filtered.

### Ranking inside a page

Filtering answers "which cases can this student take". Ranking answers "which of them first". It is a pure function in `src/lib/match.js`, it runs in the browser on the page that is already loaded, and it never changes the query.

Score out of 100, all integers, no randomness:

| Signal | Points | Rule |
| --- | --- | --- |
| Area | 50 | `normalizePlace(case.area)` is one of `serviceAreas` |
| Area | 40 | otherwise, `normalizePlace(case.city)` is one of `serviceAreas` |
| Type | 30 | `case.caseType` is in the student's `requiredCaseTypes` |
| Recency | 20 / 12 / 6 / 0 | case age under 1 day, under 3 days, under 7 days, older |
| Few requests | 10 / 6 / 3 / 0 | `requestCount` is 0, 1, 2, 3 or more |

Area dominates because the product is local. Ties break on `createdAt` newest first, then on document id, so the same inputs always produce the same order. The score is never rendered: the UI shows the order and the section label, nothing else.

Two limits, stated rather than hidden:

- **Ranking only sees the loaded page.** Pagination is `createdAt`-based, so the top three are the top three of the current page, and they can change when the next page arrives. Ranking the whole collection needs the score stored on the case plus an index on it, and a stored score drifts the moment another student requests the case. That is a later step with a Cloud Function, not this one.
- **The type signal is `requiredCaseTypes` only.** `completedCases` is never maintained, so it cannot be used. A real history would come from `cases where acceptedStudentId == uid` or `caseRequests where studentId == uid`, and both need indexes that do not exist.

### The patient's suggested-students panel

On the patient's own open case, up to five students who serve the case's place, ordered by `ratingAvg` desc, then `ratingCount` desc, then `lastActiveAt` desc, then name.

The query is `studentProfiles where serviceAreas array-contains <place>`, run once for the case `city` and once for the case `area`, merged by document id, `limit(12)` each, then sorted and trimmed to five in memory. It carries no `orderBy`, which is deliberate: `array-contains` plus an `orderBy` is a composite index, and the panel does not need one. Each document carries an avatar of up to 40KB, so over-fetching is kept to 12 per branch rather than the whole collection.

What this panel cannot do, and should not pretend to:

- **Matching is exact string equality.** `serviceAreas` stores what the student typed. A student who typed `المنصوره` will not be found by a case in `المنصورة`, because `normalizePlace` runs in the browser and cannot be pushed into a Firestore query. Querying both the city and the area covers most of it; the rest is a data-entry problem, not a matching one.
- **It is a suggestion, not a queue.** The panel creates nothing, sends nothing, and shows no phone. A patient still waits for a student to find the case in their own feed and request it. Letting the patient invite a student needs a new collection and a rules block, and it is not part of this step.
- **No `users/{uid}` read.** `studentProfiles` carries no phone and is readable by any signed-in user; the patient's own `users` document is not needed here and reading a student's would be denied.

---

## 10. What is denormalised, and why

| Copied field | Lives on | Source | Why |
| --- | --- | --- | --- |
| `patientId` | cases, caseRequests, casePrivate, chats, reviews | case doc | Firestore rules cannot join. Every rule check must find the owner on the document it is guarding |
| `participants` | chats | case doc | `array-contains` queries need it, and the rules need it without a `get()` |
| `participantNames` | chats | users | the chat list renders two names without reading two private user docs |
| `studentName`, `studentFaculty`, `studentYear` | caseRequests | studentProfiles | the patient's request list renders with one query, and `users` stays unreadable |
| `acceptedStudentId` | cases | accepted request | the feed and the detail page can show "matched" without reading requests |
| `requestCount` | cases | caseRequests | list views need no subqueries. Counters can drift; recompute on the detail page if needed |
| `name`, `phone` | casePrivate | users | snapshot at reveal time, so a later profile edit does not silently re-expose data |
| `completedCases`, `ratingAvg`, `ratingCount` | studentProfiles | reviews, cases | profile cards read one doc |
| `city`, `area` | cases | typed by the patient | the case is filtered by place without reading the patient's profile, which is private |

The cost of denormalisation is that a rename or a phone change does not propagate. That is acceptable here, and for the name and phone it is the point: what the patient revealed stays what the student saw.

---

## 11. Fixed lists

Cities. Store the Arabic string exactly as shown, and reuse it in every select:

`المنصورة`, `القاهرة`, `الجيزة`, `الإسكندرية`, `طنطا`, `الزقازيق`, `دمياط`, `بورسعيد`, `المنيا`, `أسيوط`, `سوهاج`, `الأقصر`, `أسوان`, `الإسماعيلية`, `الفيوم`, `بنها`

Areas are free text, typed by the patient (2-40 chars). No fixed list, because neighbourhood names vary by city and a wrong list is worse than none. Suggested examples to show as placeholder text: `طلخا`, `المشاية`, `توريل`, `شارع الجيش`.

Case types: `ortho` تقويم, `filling` حشو, `prosthodontics` تركيبات, `extraction` خلع, `cleaning` تنظيف, `endo` علاج عصب, `pedo` أطفال, `other` أخرى.

All of these live in `src/lib/constants.js` as `CITIES`, `CASE_TYPES`, `CASE_STATUSES`. No city, area or case type string typed inline anywhere else.

---

## 12. Composite indexes

Create these in the console or in `firestore.indexes.json`. Firestore also prints a direct link when a query fails for a missing index.

**Needed now:**

| Collection | Fields | Query it serves |
| --- | --- | --- |
| cases | `status` ASC, `createdAt` DESC | the student feed: open cases, newest first |
| cases | `patientId` ASC, `createdAt` DESC | the patient's own cases |

**Needed when filtering moves to the server, or for later steps:**

| Collection | Fields | Query it serves |
| --- | --- | --- |
| cases | `caseType` ASC, `status` ASC, `createdAt` DESC | feed filtered by case type |
| cases | `status` ASC, `city` ASC, `createdAt` DESC | feed filtered by city |
| cases | `acceptedStudentId` ASC, `createdAt` DESC | a student's active cases |
| caseRequests | `caseId` ASC, `status` ASC, `createdAt` DESC | requests on one case, pending first |
| caseRequests | `studentId` ASC, `createdAt` DESC | a student's request history |
| caseRequests | `patientId` ASC, `status` ASC, `createdAt` DESC | the patient's inbox of requests |
| chats | `participants` ARRAY_CONTAINS, `lastMessageAt` DESC | the chat list |
| reviews | `studentId` ASC, `createdAt` DESC | reviews on a student |
| reviews | `patientId` ASC, `createdAt` DESC | reviews written by a patient |
| messages (collection group) | `createdAt` DESC | a future "all my messages" view |
| studentProfiles | `serviceAreas` ARRAY_CONTAINS, `ratingAvg` DESC, `lastActiveAt` DESC | **optional, not created.** Only if the patient's panel ever moves its ordering to the server. The client sorts in memory today and needs no index |

Single-field indexes on `status`, `city`, `caseType`, `patientId`, `studentId` are automatic; only the combinations above need creating.

Queries must be written so Firestore can use the index: equality filters first, then a single `orderBy`. Do not mix a `where` on another field after `orderBy` without adding an index.

---

## 13. Photos: stored inside the case document

No Firebase Storage (it needs the Blaze plan), no Cloudinary, no third party, no open upload preset, no billing card. The photo is compressed in the browser and stored in the case document itself as a JPEG data URL.

`cases.photos` is an array of at most **2** objects (the rules allow 5, the UI does not):

```json
{
  "data": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ...",
  "width": 900,
  "height": 675,
  "uploadedBy": "Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA",
  "uploadedAt": "2026-12-09T19:20:31Z"
}
```

The rules only check `photos is list` and `size() <= 5`, so this shape passes unchanged. Do not ask for a rule change for photos.

**The size budget, and why the limits are this tight.** A Firestore document is capped at 1 MiB (1,048,576 bytes), and the cap applies to the whole stored document, so the numbers have to add up before anything is written:

- one compressed JPEG is capped at 140KB;
- base64 inflates a file by about a third, so 140KB becomes roughly 187,000 characters;
- two photos are therefore about 374KB of the budget;
- a description of 1,200 Arabic characters is about 2.4KB;
- everything else on the case is under 1KB.

That leaves a case around 380KB, comfortably under the cap with room to grow, and still small enough to write reliably on a phone connection.

**The cost of this choice, stated plainly.** Every read of a case document carries its photos. A feed page of 24 cases would be roughly 9MB, which is why the feed pages at 12 and not 24. If this app ever needs more than 2 photos per case, or a feed of hundreds, the photos have to move out of the document. That migration is cheap by design: the object shape stays, only `data` becomes a `url`, and the picker component keeps its UI and swaps the last step.

Compression happens in a canvas, never on a server: max long edge 900px, JPEG at quality 0.6, with up to three attempts (lower quality, then a smaller edge) before the photo is refused. That also strips EXIF, which the anonymity rule needs.

## 14. Client code conventions

- One module per collection in `src/lib/`: `cases.js`, `requests.js`, `chats.js`, `reviews.js`, `users.js`, `students.js` (reads of other people's `studentProfiles` plus the `lastActiveAt` ping). No Firestore calls inside components.
- Pure logic with no Firestore and no React lives in `src/lib/match.js` and is unit-testable by hand: `scoreCase`, `rankCases`, `matchReasons`, `sortStudentsForCase`.
- Use the modular SDK (`firebase/firestore`: `collection`, `doc`, `query`, `where`, `orderBy`, `limit`, `getDocs`, `onSnapshot`, `serverTimestamp`, `runTransaction`, `writeBatch`).
- Paginate every list with `limit(12)` and `startAfter`. No unbounded queries. Twelve, not twenty-four, because every case document now carries up to two photos and the feed pays for all of them on every page.
- Real-time only where it earns it: the chat thread and the patient's request inbox. Everything else is a one-time read with a manual refresh.
- Every write that touches two documents (accept a request, reveal contact, close a case) goes in a `writeBatch` or `runTransaction`.
- Errors are surfaced with the Arabic message from DESIGN.md, and logged with `console.error` in development only.

---

## 15. The AI proxy (the one external service)

The app calls one URL and nothing else. It holds no key of any kind: the Gemini key lives in a Cloudflare Worker, and the browser only ever sees that Worker's address.

- URL from `VITE_AI_PROXY_URL`. Missing or empty means the AI layer is off: no button, no request, no message. The local ranking from `src/lib/match.js` is the product.
- One endpoint, `POST` with a JSON body, called only when a person taps a button. Never on load, never in an effect, never on a timer.
- Code lives in `src/lib/ai.js` and nowhere else. Components ask it for an order and get either an order or `null`.

### Request

```json
{
  "task": "rank",
  "case": { "caseType": "ortho", "city": "المنصورة", "area": "المشاية", "title": "...", "description": "..." },
  "students": [
    { "id": "uid", "faculty": "طب الأسنان", "year": 4, "serviceAreas": ["المنصورة"], "rating": 4.5, "ratingCount": 2, "requiredCaseTypes": ["ortho"] }
  ]
}
```

`task` is `rank` when the patient's panel ranks students for one case, and `rank-cases` when the student's feed ranks cases for one student. In the second form, `case` carries the student's own need (`caseType` and `city` hold comma-joined `requiredCaseTypes` and `serviceAreas`) and `students` holds candidate cases with `id`, `caseType`, `city`, `area`, `title`, `description`, `requestCount`. At most 8 items per call, title capped at 80 characters, description at 300.

### What is never sent

`patientId`, `photos` (data URLs, and a photo can show a face), `contactRevealed`, `acceptedStudentId`, any `users/{uid}` field, any `casePrivate` field, a student's `name` or `avatar`, and any phone number. The payload builders in `ai.js` are the complete list of fields that may leave the app; nothing else may be added to them.

The description is free text the patient wrote, so it is the patient's own words going to a third-party model, and a patient could type their name into it. That is why the call only ever happens on the patient's own tap: the tap is the consent.

### Response

```json
{ "order": ["uid2", "uid1"], "reasons": { "uid2": "بيخدم منطقتك" } }
```

Validated strictly, then either used or thrown away:

- `order` must be an array, no longer than the input list.
- Every id in `order` must exist in the input. An invented id rejects the whole response; the local order stays.
- Duplicate ids are collapsed. Ids the model left out keep their local order and are appended after the ranked ones.
- `reasons` values must be strings, trimmed and capped at 80 characters. Entries for unknown ids are dropped.

### Failure behaviour

| Situation | What the user sees |
| --- | --- |
| `VITE_AI_PROXY_URL` missing or empty | No AI button anywhere. The app is the local version |
| 429 from the Worker | The fallback line once, local order, and no further calls that session |
| Timeout (12s), network error, CORS refusal | The fallback line, local order |
| Response that fails validation | The fallback line, local order, nothing logged in production |
| Worker does not know `rank-cases` | That button hides for the session, the rest of the app is unaffected |

### Budget

One call per tap, one result cached per list for the session, and a hard cap of 6 calls per browser session. No retry, no backoff, no queue, no polling. The free tier behind the Worker is small and shared, so the cap protects the demo.

### Two things that belong to the Worker, not to the app

- It must answer the CORS preflight (`OPTIONS`) for `http://localhost:5173` and for the hosting domain. A JSON `POST` always triggers it. A CORS error in the console is the Worker's problem; the app falls back and does not work around it.
- The key is a Worker secret. It never enters the repo, `.env`, or the bundle.
