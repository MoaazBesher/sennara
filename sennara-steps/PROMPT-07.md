<!-- Paste everything below this line into Antigravity, in the sennara-web project folder. -->

Continue the Sennara project. Steps 1 to 6 are done and working: roles, shell, composer, feed, case detail, requests, accept with reveal, chat, status transitions, photos, profiles and avatars. This is step 7: ratings and reviews. Deployment is a later step; do not touch hosting.

## Read before you write anything

- `DESIGN.md` - now including section 7.12, stars and review rows.
- `DATA-MODEL.md` - now **version 6**. Section 8 is the review model, and the paragraph under it explains exactly what the rating rule can and cannot enforce.
- `firestore.rules` - live. At the end of this prompt there is a rules block that has to be added to it and published by me before you can test anything. Read the `reviews` and `studentProfiles` blocks first.

Then re-read `src/pages/CaseDetail.jsx`, `src/pages/Dashboard.jsx`, `src/pages/PublicProfile.jsx`, `src/lib/requests.js`.

**The rules block at the end of this file is not live yet.** Add it to the local `firestore.rules` inside `match /studentProfiles/{studentId}`, right after the existing owner `allow update` rule and before `allow delete`. Do not run any deploy command; I publish it from the console. If a rating write fails with `permission-denied`, stop and tell me, because it means the publish has not happened.

## What this step builds

1. A patient rates a student once, on a completed case they own, 1 to 5 stars plus an optional comment.
2. The review is written once and can never be edited.
3. The three rating fields on the student's profile are updated in the same transaction.
4. The student's public page shows the average, the count and the review list.
5. The patient sees his own review on the case page and on the student's page.

Nothing else. No editing a review, no deleting, no replying, no notifications, no rating of patients.

## The exact fields you may write

**Create `reviews/{caseId}`** (the document id is the case id, which is what makes a second rating impossible):

```
caseId: <the case id>
patientId: <signed-in uid>
patientLabel: <masked name, max 40 chars, e.g. "منى ع.">
studentId: <case.acceptedStudentId>
rating: <integer 1 to 5>
comment: <string, max 400 chars, '' when empty>
createdAt: serverTimestamp()
```

The mask: take `users/{uid}.name`, keep the first word, then a space, then the first letter of the last word and a full stop. One-word names stay as they are. `منى عبد الرحمن` becomes `منى ع.`. Never write the full name, never the uid.

**Update `studentProfiles/{studentId}`** with exactly four fields, in the same transaction:

```
ratingCount: <current + 1>
ratingSum:   <current + rating>
ratingAvg:   <ratingSum / ratingCount, to two decimals>
updatedAt:   serverTimestamp()
```

`ratingSum` may be missing on profiles created before this version. Treat a missing value as `Math.round((ratingAvg || 0) * (ratingCount || 0))`, then add the new rating. Never send any other field in that update, and never rebuild the document.

Nothing else is written: no cases, no users, no chats.

## The transaction

Use `runTransaction`, not a batch, because two patients rating the same student at the same moment must not lose an increment; the transaction retries on contention.

1. Read `reviews/{caseId}`. If it exists, stop with the submitted state and write nothing.
2. Read `studentProfiles/{studentId}`.
3. Read `cases/{caseId}` and verify it is `closed`, `patientId` is the signed-in uid, and `acceptedStudentId` matches the student being rated. Refuse otherwise.
4. `transaction.set(reviewRef, {...})` and `transaction.update(profileRef, { ratingAvg, ratingCount, ratingSum, updatedAt })`.

The `reviews` block allows no update, so a second write on an existing review is denied even if the UI is bypassed; that is the real guard, not the button.

## The UI

**`StarRating`** (`src/components/StarRating.jsx`), built to DESIGN.md 7.12:

- Interactive mode: a radiogroup of five buttons, `aria-label` like `3 من 5`, arrow keys move the selection, hover previews, click or Enter selects.
- Display mode: five 16px stars, read only, plus the number to one decimal and the count in `text-muted`.

**The review form**, on the case page (`CaseDetail.jsx`), patient only, when the case is `closed`, `acceptedStudentId` is set, and no review exists:

- A card titled `قيّم الطالب`, with the student's name and avatar, the star input, a comment textarea with a `0/400` counter, and a primary `ابعت التقييم` button.
- Disabled until a star is chosen. Spinner inside the button while the transaction runs.
- After success: replace the form with the submitted review, read only, and `شكرًا، تقييمك اتسجل.`
- On failure: `مش قادرين نسجل التقييم. جرّب تاني.` above the button, form still filled.

**The prompt in the patient's list** (`Dashboard.jsx`): for a `closed` case with an accepted student and no review, a secondary button `قيّم الطالب` on the card row that goes to `/cases/:id`. One query for the patient's own reviews (`reviews` where `patientId == uid`) builds a `Set` of reviewed case ids; do not query per card.

**The student's public page** (`PublicProfile.jsx`):

- Always: the average to one decimal, the star display, and `(N تقييم)`, or `لسه مفيش تقييم` when the count is 0. Replace the old `حالات خلّصها` stat with `حالات اتقيّمت` bound to `ratingCount`, because `completedCases` is not maintained anywhere and always reads 0.
- Review list: for the student viewing their own page, list every review, newest first, one query `reviews` where `studentId == uid`, sorted client-side by `createdAt` descending, capped at 20 with a `تحميل المزيد` button.
- For a patient viewing someone else's page, list only that patient's own review for that student: one query `reviews` where `patientId == uid`, filtered client-side by `studentId`. Do not attempt to list other people's reviews; the rules deny it.
- Each row: masked `patientLabel`, stars, relative date, comment clamped to 4 lines.

**The patient's own review** also shows on the case page in read-only form once submitted, whether it was submitted today or last week.

## Queries, and the one index question

- `reviews` where `patientId == uid` (patient's history and the reviewed-set on the dashboard).
- `reviews` where `studentId == uid` (a student's own page).

Both are single-field equality queries and use the automatic indexes. **No composite index is needed for this step.** Do not add `orderBy` to either; sort in JavaScript.

## Files

New: `src/lib/reviews.js`, `src/components/StarRating.jsx`, `src/components/ReviewForm.jsx`, `src/components/ReviewList.jsx`.
Edited: `src/pages/CaseDetail.jsx`, `src/pages/Dashboard.jsx`, `src/pages/PublicProfile.jsx`, `firestore.rules` (the local copy only, the block at the end of this file).

No other file changes. `package.json` must not change. No `.env` changes.

## Hard rules

- No new dependencies, no star library, no form library.
- No new colours or spacing values. Everything from DESIGN.md, including the star colours.
- Logical RTL utilities only. No `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right`, `text-left`.
- lucide icons only, no emoji, no `⭐`.
- No `console.log`. `console.error` only inside `import.meta.env.DEV`.
- Never write a full patient name, a uid or a phone number into a review or anywhere it can be read by someone else.
- Never let a student rate, never let a patient rate a case that is not `closed`, never let a rating be edited.

## Acceptance checklist

Report each line as pass or fail.

1. The local `firestore.rules` contains the block from the end of this file inside `match /studentProfiles/{studentId}`, and I have confirmed the publish before you tested.
2. A patient closes a case with an accepted student. The case page shows `قيّم الطالب` with the student's name and avatar.
3. Submitting 5 stars with a comment writes `reviews/{caseId}` with `patientId`, `patientLabel` like `منى ع.`, `studentId`, `rating: 5`, the comment and `createdAt`, and the form turns into the read-only review.
4. In the console, the student's `studentProfiles` document now has `ratingCount: 1`, `ratingSum: 5`, `ratingAvg: 5`.
5. Reloading the case page shows the review and no form; calling the create again from the console is denied.
6. A rating on a case that is not `closed`, and a rating by a student, are both refused by the rules, and the UI never offers them.
7. Three reviews on one student from three patients give `ratingCount: 3`, the right `ratingSum`, and `ratingAvg` equal to sum divided by count to two decimals.
8. The student's `/u/:studentId` shows the average, the count and all three reviews, each with a masked name and no full name anywhere in the page source.
9. A patient opening the same page sees the average and count but only his own review, with no permission-denied in the console.
10. `package.json` is unchanged, and no new hex value or colour appears in `src/`.

Then report: the file tree, a diff summary, the result of each checklist line, and any error you could not fix.

---

## The rules block to add

Paste it inside `match /studentProfiles/{studentId}`, immediately after the existing owner `allow update` rule and before `allow delete`:

```
      // A patient may maintain only the rating fields of a student's profile,
      // one increment at a time. The rules cannot join to the review document,
      // so they cannot prove the review exists, that it belongs to this student,
      // or that the average equals sum divided by count. They do enforce who may
      // write, which fields may change, and the shape of the increment.
      allow update: if isPatient()
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(
             ['ratingAvg', 'ratingCount', 'ratingSum', 'updatedAt'])
        && request.resource.data.ratingCount == resource.data.ratingCount + 1
        && request.resource.data.ratingSum is number
        && request.resource.data.ratingSum >= resource.data.get('ratingSum', 0) + 1
        && request.resource.data.ratingSum <= resource.data.get('ratingSum', 0) + 5
        && request.resource.data.ratingAvg is number
        && request.resource.data.ratingAvg >= 1
        && request.resource.data.ratingAvg <= 5
        && request.resource.data.updatedAt == request.time;
```

Everything else in `firestore.rules` stays exactly as it is. The `reviews` block already allows this create: it checks the case owner, the `closed` status and the matching `studentId`, and it allows no update or delete.
