# DATA-MODEL.md - Sennara Firestore model

Read this before writing any query, form or rules file. Types are Firestore types.
Enum values are English strings in code, with the Arabic label the UI shows. Store the English value only.

Project: `sennara-gradproject2027` (Spark plan, Firestore in `europe-west8`).
All documents get `createdAt` and `updatedAt` as `serverTimestamp()` unless stated otherwise.
Never write `Date.now()` or `new Date()` into a timestamp field.

---

## 1. Collections at a glance

| Path | Who reads it | Purpose |
| --- | --- | --- |
| `users/{uid}` | owner, supervisors | role, name, phone, city. Private: contains phone |
| `studentProfiles/{uid}` | any signed-in user, owner writes | faculty, year, case types the student needs |
| `cases/{caseId}` | any signed-in user, owner writes | the public case post. No name, no phone |
| `casePrivate/{caseId}` | patient, supervisors, accepted student when revealed | name + phone for one case |
| `caseRequests/{requestId}` | the student, the case's patient, supervisors | a student asking for a case |
| `approvals/{approvalId}` | patient, supervisors | the doctor's decision on a case |
| `chats/{chatId}` | the two participants | one conversation per matched case |
| `chats/{chatId}/messages/{messageId}` | the two participants | the messages |
| `reviews/{caseId}` | patient, student, supervisors | patient rates the student after a closed case |

Two collections beyond the obvious ones (`casePrivate`) exist for one reason: Firestore rules are per-document, not per-field. If a patient's name and phone sat on `cases/{caseId}`, every student browsing the feed could read them, and the anonymity rule in DESIGN.md would be unenforceable. Identity therefore lives in its own document that students cannot read until the patient reveals it.

---

## 2. `users/{uid}`

Document id is the Firebase Auth uid.

| Field | Type | Notes |
| --- | --- | --- |
| `role` | `'student' \| 'patient'` | set at registration, never changed |
| `name` | string | 2-60 chars, shown when the patient reveals, and to supervisors |
| `phone` | string | E.164 with country code, e.g. `+201234567890`. Private |
| `city` | string | one of the fixed city list, see 11 |
| `isAnonymousDefault` | boolean | true = new cases start hidden. Default true |
| `photoURL` | string \| null | optional, later |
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
  "photoURL": null,
  "createdAt": "2026-12-09T19:04:12Z",
  "updatedAt": "2026-12-09T19:04:12Z"
}
```

Rules note: readable by the owner and supervisors only. Everywhere a name is needed for display it is denormalised onto the document that is displayed (see section 10).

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
| `requiredCaseTypes` | string[] | case type values the student still needs, e.g. `["ortho", "endo"]` |
| `completedCases` | number | denormalised counter, starts 0 |
| `ratingAvg` | number | denormalised average of reviews, starts 0 |
| `ratingCount` | number | starts 0 |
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
  "requiredCaseTypes": ["ortho", "endo"],
  "completedCases": 2,
  "ratingAvg": 4.5,
  "ratingCount": 2,
  "createdAt": "2026-12-09T19:10:00Z",
  "updatedAt": "2026-12-09T19:10:00Z"
}
```

---

## 4. `cases/{caseId}`

The public post. Holds no name and no phone, on purpose.

| Field | Type | Notes |
| --- | --- | --- |
| `patientId` | string | uid. Never rendered in the UI |
| `caseType` | string | `ortho` \| `filling` \| `prosthodontics` \| `extraction` \| `cleaning` \| `endo` \| `pedo` \| `other` |
| `title` | string | 8-80 chars |
| `description` | string | 20-1200 chars |
| `photos` | string[] | download URLs, max 5. Empty until Storage is enabled |
| `city` | string | from the fixed list |
| `status` | string | `open` \| `matched` \| `in_treatment` \| `closed` |
| `acceptedStudentId` | string \| null | set in the same transaction that accepts a request |
| `contactRevealed` | boolean | mirrors whether `casePrivate/{caseId}` is readable by the accepted student |
| `approvalStatus` | string | `none` \| `pending` \| `approved` \| `rejected`, denormalised from `approvals` |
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
  "status": "open",
  "acceptedStudentId": null,
  "contactRevealed": false,
  "approvalStatus": "none",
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
| `revealed` | boolean | true while the document exists. Set false then delete, or keep and set false |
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

Read rule: patient always, supervisors always, accepted student only when `revealed === true`.
Write rule: patient only, and only for a case they own. Hiding contact sets `revealed: false`; the client then stops showing the name. Deleting the document also hides it.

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

One request per student per case. The client checks before creating, and the rules require the writer to be the student and `status === 'pending'`. Accepting a request is a transaction that sets this request to `accepted`, sets the case to `matched` with `acceptedStudentId`, and sets every other pending request on that case to `rejected`.

---

## 7. `approvals/{approvalId}`

| Field | Type | Notes |
| --- | --- | --- |
| `caseId` | string | |
| `patientId` | string | denormalised for rules |
| `supervisorId` | string | empty string until a supervisor claims the case, then their uid |
| `supervisorName` | string | snapshot, written by the supervisor when they decide |
| `status` | string | `pending` \| `approved` \| `rejected` |
| `note` | string | optional, max 500 chars, shown to the patient |
| `createdAt` | Timestamp | when the case was sent for approval |
| `decidedAt` | Timestamp \| null | |

Example:

```json
{
  "caseId": "8fK2mQ9pLx4Tn6Vb1Wz3Yr7Ca0Sd5",
  "patientId": "Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA",
  "supervisorId": "Lp7dR1kQw9sT3nYb5cV2mZ8aX4eJ",
  "supervisorName": "د. هشام فتحي",
  "status": "approved",
  "note": "الحالة مناسبة لمتطلب التقويم.",
  "createdAt": "2026-12-09T19:40:00Z",
  "decidedAt": "2026-12-09T20:15:00Z"
}
```

How a supervisor is recognised: for now the client checks `users/{uid}.role`, but the rules cannot read another user's private document to test it. Use a custom claim instead: supervisors get `request.auth.token.supervisor === true`, set once by the project owner in the Firebase console or with the Admin SDK. Document that in the rules file header, and keep `supervisorId` on every approval so a decision is always attributable.

---

## 8. `chats/{chatId}` and messages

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
| `createdAt` | Timestamp | |
| `kind` | string | `text` \| `system` (system messages come from the app: matched, approved, closed) |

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

## 9. `reviews/{caseId}`

Written by the patient after a case is `closed`. The document id is the case id, so a case can be reviewed once.

| Field | Type | Notes |
| --- | --- | --- |
| `caseId` | string | |
| `patientId` | string | author |
| `studentId` | string | reviewed student |
| `rating` | number | integer 1-5 |
| `comment` | string | optional, max 500 chars |
| `createdAt` | Timestamp | |

Example:

```json
{
  "caseId": "8fK2mQ9pLx4Tn6Vb1Wz3Yr7Ca0Sd5",
  "patientId": "Qm3vT8kLpR2sN6yB1cX4wZ7dJ0eA",
  "studentId": "Zx9kQ2mB7dTeL4pR1sVn0aHc3Yj6",
  "rating": 5,
  "comment": "التزم بالمواعيد وشرح كل خطوة.",
  "createdAt": "2026-12-20T18:00:00Z"
}
```

One review per case. Writing it should also bump `studentProfiles/{uid}.ratingAvg` and `ratingCount`. On the Spark plan there are no Cloud Functions, so do that in the same client transaction and accept that a malicious client could skew it. Fix it with a Cloud Function when billing is turned on.

---

## 10. What is denormalised, and why

| Copied field | Lives on | Source | Why |
| --- | --- | --- | --- |
| `patientId` | cases, caseRequests, casePrivate, approvals, chats, reviews | case doc | Firestore rules cannot join. Every rule check must find the owner on the document it is guarding |
| `participants` | chats | case doc | `array-contains` queries need it, and the rules need it without a `get()` |
| `participantNames` | chats | users | chat list renders two names without reading two private user docs |
| `studentName`, `studentFaculty`, `studentYear` | caseRequests | studentProfiles | the patient's request list renders with one query, and `users` stays unreadable |
| `acceptedStudentId` | cases | accepted request | feed and detail can show "matched" without reading requests |
| `requestCount`, `approvalStatus` | cases | caseRequests, approvals | list views need no subqueries. Counters can drift; recompute on the detail page if needed |
| `name`, `phone` | casePrivate | users | snapshot at reveal time, so a later profile edit does not silently re-expose data |
| `completedCases`, `ratingAvg`, `ratingCount` | studentProfiles | reviews, cases | leaderboards and profile cards read one doc |

The cost of denormalisation is that a rename or a phone change does not propagate. That is acceptable here, and for the name and phone it is the point: what the patient revealed stays what the student saw.

---

## 11. Fixed city list

Store the Arabic string exactly as shown, and reuse it in the composer select:

`المنصورة`, `القاهرة`, `الجيزة`, `الإسكندرية`, `طنطا`, `الزقازيق`, `دمياط`, `بورسعيد`, `المنيا`, `أسيوط`, `سوهاج`, `الأقصر`, `أسوان`, `الإسماعيلية`, `الفيوم`, `بنها`

Keep them in `src/lib/constants.js` as `CITIES`, next to `CASE_TYPES` and `CASE_STATUSES`, and import them everywhere. No city string typed inline.

---

## 12. Composite indexes

Create these in the console or in `firestore.indexes.json`. Firestore will also print a direct link when a query fails for a missing index.

| Collection | Fields | Query it serves |
| --- | --- | --- |
| cases | `status` ASC, `createdAt` DESC | home feed, open cases newest first |
| cases | `status` ASC, `city` ASC, `createdAt` DESC | feed filtered by city |
| cases | `caseType` ASC, `status` ASC, `createdAt` DESC | feed filtered by case type |
| cases | `patientId` ASC, `createdAt` DESC | patient's own cases |
| cases | `acceptedStudentId` ASC, `createdAt` DESC | student's active cases |
| caseRequests | `caseId` ASC, `status` ASC, `createdAt` DESC | requests on one case, pending first |
| caseRequests | `studentId` ASC, `createdAt` DESC | student's request history |
| caseRequests | `patientId` ASC, `status` ASC, `createdAt` DESC | patient's inbox of requests |
| approvals | `supervisorId` ASC, `status` ASC, `createdAt` DESC | supervisor's approval queue |
| approvals | `patientId` ASC, `createdAt` DESC | patient's approval history |
| chats | `participants` ARRAY_CONTAINS, `lastMessageAt` DESC | chat list |
| reviews | `studentId` ASC, `createdAt` DESC | reviews on a student |
| reviews | `patientId` ASC, `createdAt` DESC | reviews written by a patient |
| messages (collection group) | `createdAt` DESC | future "all my messages" view |

Single-field indexes on `status`, `city`, `caseType`, `patientId`, `studentId` are automatic; only the combinations above need creating.

Queries that need an index must also be written so Firestore can use it: filter on equality fields first, then a single `orderBy`. Do not mix `where` on a different field after `orderBy` without adding an index.

---

## 13. Storage layout (not active yet)

Storage needs the Blaze plan, which is not enabled. Keep `cases.photos` empty and show the photo block only when it has items. When Storage is turned on, use:

- `avatars/{uid}/profile.jpg`
- `cases/{caseId}/{photoIndex}-{timestamp}.jpg`

Upload only after the case document exists, so the path owns a real case id, then write the download URLs back to `cases.photos`. Strip EXIF before upload, enforce 5MB and `image/jpeg|png|webp` in `storage.rules`. Do not build an upload UI that silently fails; if Storage is off, the composer hides the photo step.

---

## 14. Client code conventions

- One module per collection in `src/lib/`: `cases.js`, `requests.js`, `chats.js`, `reviews.js`, `users.js`. No Firestore calls inside components.
- Use the modular SDK (`firebase/firestore`: `collection`, `doc`, `query`, `where`, `orderBy`, `limit`, `getDocs`, `onSnapshot`, `serverTimestamp`, `runTransaction`).
- Paginate every list with `limit(20)` and `startAfter`. No unbounded queries.
- Real-time only where it earns it: the chat thread and the patient's request inbox. Everything else is a one-time read with a pull-to-refresh.
- Every write that touches two documents (accept a request, reveal contact, close a case) goes in a `runTransaction`.
- Errors are surfaced with the Arabic message from DESIGN.md, and logged with `console.error` in development only.
