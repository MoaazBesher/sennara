<!-- Paste everything below this line into Antigravity, in the sennara-web project folder. -->

Continue the Sennara project. Steps 1 and 2 are done and working: auth, roles, the app shell, the patient composer, the patient's own cases, and the student feed with area filtering. The two composite indexes are live. This is step 3.

## Read before you write anything

Read these three files in the project root completely, again:

- `DESIGN.md` - the design system. Every colour, size, radius, shadow and spacing value comes from it.
- `DATA-MODEL.md` - version 2. Collections, fields, the locality rule, and the legal status transitions in section 4.
- `firestore.rules` - version 2, live and published. Your writes have to satisfy it exactly. Do not edit it, do not add a rule, do not ask for a new collection.

Then re-read the code you already have: `src/lib/cases.js`, `src/lib/format.js`, `src/components/CaseCard.jsx`, `src/pages/CasesFeed.jsx`, `src/pages/Dashboard.jsx`, `src/context/AuthContext.jsx`, `src/App.jsx`.

If a write in this step is rejected with `permission-denied`, stop and report the exact path and the exact error. Do not work around it by changing a query shape, a document id or a rule.

## Scope of this step

1. A case detail page at `/cases/:id`.
2. A student sends a request to take a case, once, with the state visible on the card, the detail page and a new `طلباتي` page.
3. The patient sees the incoming requests on his case and accepts one or rejects them.
4. Accepting moves the case to `matched` and reveals the patient's contact to the accepted student, who gets a WhatsApp link.
5. Nothing else. No chat, no reviews, no notifications, no photo upload, no AI.

## What you may write to Firestore

Exactly these five writes. No other document, no other field, no deletes.

**1. Student creates `caseRequests/{caseId}_{studentId}`** (document id is the case id, an underscore, and the student's uid):

```
caseId: <the case id>
patientId: <the case's patientId, read from the case>
studentId: <signed-in uid>
studentName: <studentProfiles/{uid}.name>
studentFaculty: <faculty, formatted as "طب الأسنان - جامعة المنصورة">
studentYear: <studentProfiles/{uid}.year>
message: <optional note, max 300 chars, '' when empty>
status: 'pending'
createdAt: serverTimestamp()
updatedAt: serverTimestamp()
```

The rules check `studentName` against `studentProfiles/{uid}.name`, so read the profile and use its exact value. The deterministic id is what prevents a duplicate request: a second create on the same id fails with `already-exists`.

**2. Student then increments the case counter**, in a separate call after the request exists, never in the same batch:

```
update cases/{caseId}  ->  requestCount: <current + 1>, updatedAt: serverTimestamp()
```

Nothing else on that update. If it fails, log it and carry on: the request already exists and the counter is cosmetic. Do not retry it in a loop.

**3. Patient accepts, in one `runTransaction`:**

- `caseRequests/{caseId}_{studentId}`: `status: 'accepted'`, `updatedAt: serverTimestamp()`
- every other pending request on that case: `status: 'rejected'`, `updatedAt: serverTimestamp()`
- `cases/{caseId}`: `status: 'matched'`, `acceptedStudentId: <studentId>`, `contactRevealed: true`, `updatedAt: serverTimestamp()`
- `casePrivate/{caseId}`: if it does not exist, create it with `patientId`, `name`, `phone`, `revealed: true`, `revealedAt: serverTimestamp()`, `updatedAt: serverTimestamp()`. If it exists, update only `revealed: true`, `revealedAt: serverTimestamp()`, `updatedAt: serverTimestamp()`.

Read the case, the target request and `casePrivate` inside the transaction before writing, and abort with an Arabic message if the case is not `open`, the request is not `pending`, or the case is not his.

**4. Patient rejects one request:** `caseRequests/{requestId}` with `status: 'rejected'` and `updatedAt: serverTimestamp()`. The case stays `open`.

**5. Nothing else.** Do not write `studentProfiles`, `users`, `chats`, or `reviews`.

## Queries you may run

- `cases` by id, and the two existing list queries.
- `caseRequests` where `studentId == uid`, and `caseRequests` where `patientId == uid`. Every `caseRequests` query must include one of those two filters, because the rules require it. Sort and filter by case id in JavaScript afterwards; do not add `orderBy` to these queries.
- `studentProfiles/{uid}` for the student's own profile.
- `casePrivate/{caseId}` only on the detail page, and only to render the patient's contact for the accepted student.

No new composite index is needed for any of this. If Firestore asks for one, stop and tell me.

## The detail page `/cases/:id`

`src/pages/CaseDetail.jsx`. This page does not exist yet, so add the route and make the feed card and the dashboard card link to it.

Layout, top to bottom, inside the shell:

- A back link at the start side: `رجوع` with a chevron that flips in RTL, going to `/cases` for a student and `/dashboard` for a patient.
- Header card: the case type chip, the status badge, the title as H1, then a meta line `المدينة · المنطقة · منذ 3 ساعات` using `timeAgo`.
- The description in full, `text-body`, `leading-[1.75]`. No clamp here.
- The poster line: a neutral avatar and `حالة مجهولة`, plus one line `الاسم ورقم التواصل مش بيظهروا غير لما المريض يسمح.` Never render `patientId`.
- Skeletons while loading, one error state `مش قادرين نحمّل الحالة. جرّب تاني.` with a retry button, and a not-found state `الحالة دي مش موجودة.`

Then, depending on who is looking:

**Student, case `open`, no request yet:** a primary button `اطلب الحالة` opening a small form in place: an optional note (textarea, 300 max, label `رسالة للمريض (اختياري)`), a submit `ابعت الطلب`, and a cancel. On success the button becomes the requested state.

**Student, own request `pending`:** a muted panel `طلبك وصل للمريض. هنبلغك أول ما يرد.` and a disabled button `تم الطلب`.

**Student, own request `rejected`:** `المريض اختار طالب تاني.` No retry button; the deterministic id blocks a second request anyway.

**Student, case not `open` and not his accepted case:** a muted line `الحالة دي مش متاحة للطلبات دلوقتي.` and no button.

**Student, request `accepted`** (this is the payoff): a success panel with `المريض قبلك.` then the patient's name and phone from `casePrivate/{caseId}`, the phone rendered `dir="ltr"`, and a primary `كلّم المريض على واتساب` link:

```
https://wa.me/<phone digits only, no plus>?text=<encodeURIComponent('مرحبًا، أنا طالب أسنان واتقبلت حالتي على سنارة.')>
```

Open it with `target="_blank" rel="noopener noreferrer"`. If `casePrivate` is missing or `revealed` is false, show `بيانات التواصل لسه مش متاحة.` and no link.

Fetch `casePrivate/{caseId}` only when this student's own request status is `accepted`. In every other state the read is denied by the rules, so a fetch there would put a permission-denied error in his console for nothing.

**Patient, own case:** below the header, a section `الطلبات` with the count from `requestCount`.

- Each request is a row: student name, `faculty · سنة <year>`, the note if there is one, relative time, and the status badge (`قيد المراجعة`, `مقبول`, `مرفوض`).
- Pending rows get two buttons: `قبول` (primary) and `رفض` (secondary, danger text).
- `قبول` opens a confirm sheet: `هتقبل <اسم الطالب>؟ اسمك ورقمك هيظهروا له، والحالة هتبقى "تم التطابق".` with `قبول الطالب` and `إلغاء`. Nothing is written until he confirms.
- `رفض` opens the same sheet with `هترفض طلب <اسم الطالب>؟ الحالة هتفضل مفتوحة للطلاب التانيين.`
- After a successful accept, the section switches to the matched state: the accepted student's name, faculty and year, and the line `رقمه هيوصلك مع الشات في الخطوة الجاية.` No phone, no WhatsApp button, no placeholder that looks like one.
- If there are no requests: `لسه مفيش طلبات على الحالة دي.` with the case type and city so he knows which case he is looking at.

**Patient, own case, status `matched`:** show the accepted student panel from `acceptedStudentId` and the requests list read-only.

## The student's `طلباتي` page (`/requests`)

`src/pages/MyRequests.jsx`, students only.

- H1 `طلباتي`.
- Query `caseRequests` where `studentId == uid`, then read the case for each request to show its title, city and status. Read cases with `getDoc` per request, at most 20; if there are more, show the first 20 and a `تحميل المزيد` button.
- Each row: case title, `المدينة · المنطقة`, the request status badge, relative time, and a link to `/cases/:id`.
- Sort by `createdAt` descending in JavaScript.
- Empty state: `لسه مبعتش طلبات.` with a button `شوف الحالات` going to `/cases`.
- Add `طلباتي` to the student's nav, so students get `الحالات`, `طلباتي`, `حسابي`. Patients keep `حالاتي`, `حالة جديدة`, `حسابي`.

## The card

`CaseCard` gains two things, nothing else:

- it becomes a link to `/cases/:id` (the whole card, with the inner buttons stopping propagation);
- in the feed variant, when the case is in the student's own request list, the small button shows `تم الطلب` and is disabled, in place of `اطلب الحالة`.

Pass the requested case ids down as a `Set` from `CasesFeed` (one query for the student's requests, built once per load), not one query per card.

## Files

New: `src/lib/requests.js`, `src/pages/CaseDetail.jsx`, `src/pages/MyRequests.jsx`, `src/components/RequestRow.jsx`, `src/components/ConfirmSheet.jsx`, `src/components/ContactPanel.jsx`.
Edited: `src/App.jsx`, `src/components/CaseCard.jsx`, `src/components/CasesFeed.jsx` (only to pass the requested set), `src/components/BottomNav.jsx`, `src/components/NavRail.jsx`, `src/pages/Dashboard.jsx` (cards link out).

No other file changes. `package.json` must not change.

## Hard rules

- No new dependencies, no new colours, no new spacing values, no new component library. Everything from DESIGN.md.
- Logical RTL utilities only. No `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`.
- lucide icons only, no emoji.
- Every destructive action goes through the confirm sheet. No `window.confirm`, no `alert`.
- No `console.log`. `console.error` only inside `import.meta.env.DEV`.
- Never render `patientId`, never render a name or phone for a case whose `contactRevealed` is false, and never read `casePrivate` from a list.
- The confirm sheet traps focus and closes on `Esc`, per DESIGN.md section 10.
- Status transitions only as DATA-MODEL.md section 4 allows: `open` → `matched` on accept, nothing else in this step.

## Acceptance checklist

Run it yourself with two accounts and report each line as pass or fail.

1. `npm run dev` is clean: no console errors, no React warnings, no permission-denied in the console.
2. Patient publishes a case in `المنصورة` / `المشاية` with the reveal toggle OFF. Student (service areas المنصورة) sees it in `/cases`, and the card opens `/cases/:id`.
3. On the detail page the student sees `حالة مجهولة`, no name and no phone anywhere in the page source, then sends a request with a note. The button becomes `تم الطلب`, the card in the feed shows `تم الطلب`, and `طلباتي` lists it as `قيد المراجعة`.
4. Reloading and clicking again cannot create a second request: `caseRequests` holds exactly one document for that case and student.
5. In the Firebase console, `cases/{id}.requestCount` went from 0 to 1.
6. The patient opens the case, sees the request with the student's name, faculty and note, and taps `قبول`. The confirm sheet names the student. After confirming: the case is `matched`, `acceptedStudentId` is set, `contactRevealed` is true, and `casePrivate/{caseId}` exists with `revealed: true`.
7. The student reloads the detail page and sees `المريض قبلك`, the patient's name, the phone, and a WhatsApp button whose link is `https://wa.me/` plus digits only. Clicking it opens WhatsApp with the prefilled Arabic message.
8. The patient reloads his case and sees the accepted student's name, faculty and year, and the line about the chat. No phone and no WhatsApp button on his side, which is correct for this step.
9. A second student requests the same case, then the patient rejects that request: it shows `مرفوض`, the case stays `matched` with the first student, and the rejected student's detail page shows `المريض اختار طالب تاني` with no name and no phone. Their browser console shows no permission-denied, because the page never fetches `casePrivate` for a non-accepted request.
10. A case that no one accepted yet, with one request rejected, stays `open` and still appears in other students' feeds.
11. At 375px the detail page has no horizontal scroll, the confirm sheet is reachable and dismissible, and at 1280px the column stays 680 wide.
12. `package.json` is unchanged, and no new hex value, colour or library appears in `src/`.

Then report: the file tree, a diff summary, the result of each checklist line, and any error you could not fix. Stop there. Do not start step 4.
