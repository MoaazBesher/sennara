<!-- Paste everything below this line into Antigravity, in the sennara-web project folder. -->

Continue the Sennara project. Step 1 is done: the Vite + React + Tailwind v4 scaffold builds, `.env` has the Firebase values, signup writes to Firestore. This is step 2, and it comes with one product change.

## What changed, and why it matters to your code

There is no supervising doctor in this product. The whole supervisor idea is gone: no doctor role, no approvals collection, no custom claims. Do not add one, and do not leave a stub for one.

Sennara is local instead. A patient posts a case in a city plus an area (a neighbourhood). A student declares the places they can reach in `serviceAreas`. The student's feed shows the cases in their areas first, with an option to see everything.

`DATA-MODEL.md` is version 2 and `firestore.rules` is version 2. Both are in the project root and both are already published. Read them fresh; do not work from memory of the old versions.

## Read before you write anything

Read these three files in the project root completely:

- `DESIGN.md` - the design system. Every colour, size, radius, shadow, spacing value and component shape comes from it.
- `DATA-MODEL.md` - version 2. Collections, fields, enums, the locality rule, the indexes.
- `firestore.rules` - version 2, live. Your code has to satisfy it exactly. Do not edit it.

If a file is not in the project root, stop and tell me. Do not move files around.

Then re-read the code from step 1: `src/lib/firebase.js`, `src/lib/constants.js`, `src/context/AuthContext.jsx`, `src/components/*`, `src/pages/*`, `src/App.jsx`.

## Scope of this step

1. A role-aware app shell after login.
2. Registration gets service areas for students.
3. Patient: the case composer, and a list of their own cases with status chips.
4. Student: the feed of open cases, filtered to their areas, with type/city/search filters, skeletons and empty states.
5. Account: read-only profile plus an editor for a student's service areas.

Do not build requests, chat, reviews, notifications, photo upload or any AI feature. Do not add a notifications page or a dead nav item.

## What you may write to Firestore

Only these, with only these fields. No extras, no renames.

**Create `cases/{caseId}`** with all of:

```
patientId: <uid of the signed-in user>
caseType: <one of the CASE_TYPES values>
title: <string, 8 to 80 characters after trim>
description: <string, 20 to 1200 characters after trim>
photos: []
city: <one of the CITIES values>
area: <string, 2 to 40 characters after trim>
status: 'open'
acceptedStudentId: null
contactRevealed: false
requestCount: 0
createdAt: serverTimestamp()
updatedAt: serverTimestamp()
```

**Only when the patient turns the reveal toggle on**, after the case document exists, run one `writeBatch` that:

- updates that case with `contactRevealed: true` and `updatedAt: serverTimestamp()`;
- sets `casePrivate/{caseId}` with `patientId`, `name` (from `profile.name`), `phone` (from `profile.phone`), `revealed: true`, `revealedAt: serverTimestamp()`, `updatedAt: serverTimestamp()`.

Why in that order: the rules require a new case to start with `contactRevealed: false`, and they require the case to exist before `casePrivate` can be created. Do not create a case already revealed, and do not create `casePrivate` for a hidden case.

**Update `studentProfiles/{uid}`** only to change `serviceAreas` (plus `updatedAt`). Read the current document first, spread it, replace the array. The rules compare several fields on update, so never send a partial object built from scratch.

Reads are limited to `cases`, `studentProfiles` and the signed-in user's own `users` document. Never read `casePrivate` from a feed or a card.

## The app shell

`src/components/AppShell.jsx`, used by every signed-in page. Top bar, role nav, `<main>`.

Top bar, per DESIGN.md section 7.1 with one change for this step (no notifications yet, so do not build a bell):

- start side: `Logo` wordmark `سِنّارة`;
- end side, in this order: the user's name (truncated to `max-w-[120px]` on mobile, full from `md` up), a role badge (`مريض` or `طالب`, hidden below `sm`), an avatar circle with the first letter of the name, and an icon button with `aria-label="تسجيل الخروج"` that signs out and goes to `/`.
- height 56 on mobile, 64 from `md` up, sticky, `bg-surface border-b border-line`.

Navigation, per role, never mixed:

- Patient: `حالاتي` (`/dashboard`), `حالة جديدة` (`/cases/new`), `حسابي` (`/account`).
- Student: `الحالات` (`/cases`), `حسابي` (`/account`).

DESIGN.md section 7.2 shows a four-item nav with notifications. Notifications are not built, so the three items above are the override for now: no bell, no placeholder tab, no disabled tab.

Mobile (below `md`): fixed bottom nav, `BottomNav.jsx`, 64px plus safe-area padding, lucide icon above an 11px label, active item `text-brand-700`. From `md` up: hide the bottom nav and show a 240px start-side rail, `NavRail.jsx`, with the same items stacked, plus the content column `max-w-[680px]`. At 1280px it is rail plus a 680 column, centred, nothing stretched.

## Registration: add service areas

`src/pages/Register.jsx` and `AuthContext.signUp` change.

- Students get a `مناطق الخدمة` field after the year select: a set of toggleable chips built from `CITIES`, plus a text input `أضف منطقة تانية` with an add button for a neighbourhood name that is not in the list. Minimum 1, maximum 10. Show the chosen ones as removable chips. If nothing is chosen, default it to the city the student picked.
- Pass `serviceAreas` into `signUp` and write it into `studentProfiles/{uid}` as `serviceAreas`. The rules reject a student profile without it, so signup breaks if you skip this.
- Patients do not see the field and do not get a student profile.
- Keep everything else in the form as it is.

## Patient: the composer (`/cases/new`)

`src/pages/NewCase.jsx`. Follow DESIGN.md section 7.4, minus photos.

Fields, in this order:

1. Case type: selectable chips, one at a time, from `CASE_TYPES`.
2. Title: input, counter `12/80`, max 80.
3. Description: textarea, `min-h-[160px]`, counter `0/1200`, max 1200.
4. City: select from `CITIES`, defaulted to `profile.city`.
5. Area: text input, label `المنطقة أو الحي`, placeholder `مثال: المشاية`, max 40, helper `اكتب أقرب حاجة للعنوان، زي اسم الحي أو الشارع.`
6. Reveal toggle: `إظهار اسمي للطلاب`, default OFF, helper `اسمك ورقمك مش بيظهروا غير لو سمحت بيهم.` When ON, add a second helper: `هيظهر اسمك ورقمك للطالب اللي طلبه واتقبل.`
7. Submit: `انشر الحالة`, primary, full width on mobile.

Rules for this page:

- No photo input, no upload button, no photo placeholder. Storage is not enabled. `photos` is always `[]`.
- Validate before writing: type chosen, title 8 to 80 after trim, description 20 to 1200 after trim, city chosen, area 2 to 40 after trim. Each error under its own field, in Arabic.
- Disable the button and show the spinner inside it while saving, so a double click cannot create two cases.
- On success go to `/dashboard`. On failure keep the form filled and show `مش قادرين ننشر الحالة. جرّب تاني.` above the button. Log the real error with `console.error` in dev only.

## Patient: own cases (`/dashboard`)

`src/pages/Dashboard.jsx`, replacing the placeholder.

- H2 `حالاتي` and a primary `حالة جديدة` button going to `/cases/new`.
- Query: `cases` where `patientId == uid`, `orderBy('createdAt', 'desc')`, `limit(24)`.
- One `CaseCard` per case in the owner variant: the same component with `variant="owner"`, not a second card component. Status badge visible, no `اطلب الحالة` button, no contact details, no student name.
- Status chip labels, exactly these four: `مفتوحة`, `تم التطابق`, `تحت العلاج`, `مغلقة`.
- Skeletons while loading. Empty state: `لسه مفيش حالات. انشر أول حالة.` with the `حالة جديدة` action.

## Student: the feed (`/cases`)

`src/pages/CasesFeed.jsx`. This is the screen the whole product turns on.

**Data**

- Query: `cases` where `status == 'open'`, `orderBy('createdAt', 'desc')`, `limit(24)`. A `تحميل المزيد` secondary button appends the next 24 with `startAfter`.
- Put this in `src/lib/cases.js` as `listOpenCases(cursor)`. No Firestore calls inside the component.

**Area matching**

- `src/lib/format.js` exports `normalizePlace` exactly as written in DATA-MODEL.md section 9, and `timeAgo` for Arabic relative times (`منذ 5 دقايق`, `منذ 3 ساعات`, `منذ يومين`), with 0-9 digits.
- A case is in the student's area when `normalizePlace(case.city)` or `normalizePlace(case.area)` is in the normalised set of `profile.serviceAreas`.
- Write that as one exported helper, `caseInAreas(caseItem, serviceAreas)`, so it can move to the server later without touching the component.
- If `profile.serviceAreas` is missing or empty (accounts created before this step), do not show an empty feed. Show every open case and a one-line banner above the list: `محددتش مناطق خدمتك لسه، فبتشوف كل الحالات.` with a link to `/account`. Same banner path, different wording, when the student turned the toggle on.

**Controls, top of the page, in this order**

- H1 `الحالات المتاحة`, one line under it: `حالات مريض محتاجة طالب. الاسم مخفي لحد ما المريض يختار.`
- A line showing the current scope: `بتشوف حالات في: المنصورة، طلخا` with a `تعديل` link to `/account`, and a switch `عرض كل الحالات` that drops the area filter. Default: area filter on.
- Case type filter: `كل الأنواع` plus one chip per `CASE_TYPES` value, single select.
- City filter: select, `كل المدن` plus `CITIES`.
- Search: input, `ابحث في العنوان أو الوصف`, debounced 250ms, matches title or description with a case-insensitive `includes`.
- A `مسح الفلاتر` ghost button, visible only when something is filtered.

Filters, search and the area filter all run on the loaded set, on the client. This is deliberate: Firestore has no full-text search, and it keeps every filter consistent with what the student can actually see. Put one short comment saying so above the filter code. Do not split this into several queries.

**Cards**

`CaseCard` in the feed variant per DESIGN.md section 7.3: anonymous avatar, `حالة مجهولة` as the name, `city · area` and relative time as meta, status badge, title, 3-line clamped description, case type chip, and a primary small `اطلب الحالة` button that is disabled with the label `قريبًا` in this step. No photo block. Not clickable: `/cases/:id` does not exist yet, so do not add the route.

**States**

- Three `CaseCardSkeleton` while loading, same geometry as the card.
- Filters that match nothing: `مفيش حالات بالمواصفات دي. جرّب تشيل فلتر.` with `مسح الفلاتر`.
- Nothing loaded at all: `لسه مفيش حالات متاحة. ارجع بعد شوية.`

## Account (`/account`)

`src/pages/Account.jsx`.

- Both roles: name, role, city, phone (read-only, `dir="ltr"`), sign-out button.
- Students only: a `مناطق الخدمة` editor. Chips from `CITIES` toggled on and off, a free-text input with an add button for a neighbourhood, removable chips, minimum 1 maximum 10, and a `احفظ` button that updates `studentProfiles/{uid}` as described above. Show `تم الحفظ` inline after saving, and `مش قادرين نحفظ. جرّب تاني.` on failure.
- A line for patients: `تعديل البيانات هييجي في خطوة لاحقة.`

## Route guards

- `/dashboard` and `/cases/new`: patient only. A student there goes to `/cases`.
- `/cases`: student only. A patient there goes to `/dashboard`.
- `/account` and everything else signed-in: both roles.
- Signed out: `/login`.
- Extend `ProtectedRoute.jsx` with an `allow` prop (`'patient'` or `'student'`) instead of a second guard component. While auth loads, show a skeleton, never a flash of the login page.

## Hard rules

- No new dependencies. `package.json` must not change.
- No new colours, fonts, radii, shadows or spacing values. Everything from DESIGN.md. No raw hex in components.
- Logical RTL utilities only. No `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`.
- No emoji as icons. lucide only.
- No component library, no toast library, no form library, no date library.
- No `console.log` left behind. `console.error` only inside `import.meta.env.DEV` guards.
- No mock or sample data in the app. Real Firestore reads only.
- Do not modify `.env`, `firestore.rules`, `vite.config.js`, `index.html`, or the tokens in `src/index.css`.
- If Firestore returns `failed-precondition` about a missing index, do not reshape the query to dodge it. Tell me the exact index it asks for and stop.

## Acceptance checklist

Run this yourself and report each line as pass or fail.

1. `npm run dev` starts clean: no console errors, no React warnings.
2. Register a patient in browser A. Top bar shows the name, `مريض`, sign out. Bottom nav at 375px shows `حالاتي`, `حالة جديدة`, `حسابي`; at 1280px the rail shows the same and the column stays 680 wide.
3. Publish a case in `المنصورة` / `المشاية` with the reveal toggle OFF. You land on `/dashboard`, the case shows `مفتوحة`, and in the console the `cases` document has `contactRevealed: false`, the `area` field set, and there is no `casePrivate` document.
4. Publish a second case with the reveal toggle ON. `contactRevealed` is `true` and `casePrivate/{caseId}` exists with the name and phone.
5. Try a 5-character title, and an empty area. Each is blocked with an Arabic error under its field, and nothing is written.
6. In browser B (different browser or incognito), register a student with service areas `المنصورة` only. `/cases` lists the المنصورة cases as `حالة مجهولة`, with no name, no phone and no profile link anywhere in the page source.
7. In browser A, publish a third case in `طنطا` / `شارع الجيش`. In browser B that case does not appear by default, appears when `عرض كل الحالات` is on, and disappears again when it is off.
8. Type filter, city filter and search each narrow the list; `مسح الفلاتر` restores it; a combination with no match shows the filtered empty state.
9. In the Firebase console, delete the `serviceAreas` field from that student's `studentProfiles` document, then reload `/cases` in browser B. The feed falls back to all open cases with the banner, and nothing crashes. Put the field back afterwards, or save from `/account`.
10. The student visiting `/cases/new` lands on `/cases`. The patient visiting `/cases` lands on `/dashboard`. Signed out, both go to `/login`.
11. Skeletons appear on first load in both lists and nothing jumps when the cards arrive.
12. At 375px there is no horizontal scroll and the bottom nav does not cover the last card.
13. `package.json` is unchanged, and there is no new colour, hex value or library anywhere in `src/`.

Then report: the file tree, a diff summary of what changed, the result of each checklist line, and any error you could not fix. Stop there. Do not start step 3.
