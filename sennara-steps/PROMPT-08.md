<!-- Paste everything below this line into Antigravity, in the sennara-web project folder. -->

This is a hotfix pass on the Sennara project, not a new step. Everything below comes from a code review of the live repo. Fix exactly these items, in this order, and nothing else.

Rules for this pass:

- Read every file before you change it. The repo is at step 4 plus whatever of steps 5 to 7 has been run locally, so a line described here may have moved. If a file or a described line does not exist, report it and skip that item. Do not invent code to fill the gap.
- No refactors, no new features, no new dependencies, no new colours, no renaming of files.
- Keep the existing style and the Arabic copy tone. Every user-facing string stays Arabic, short, and without exclamation marks.
- Do not change `firestore.rules` content. The published rules are the source of truth; if a fix seems to need a rule change, stop and report it.

## 1. P0: the accept-request transaction dies when a case was never revealed

`src/lib/requests.js`, `acceptCaseRequest`. It reads `casePrivate/{caseId}` inside the `runTransaction` unconditionally. The published rule allows `get` on `casePrivate` only when the document exists and the reader is the patient or the accepted student, so when the reveal toggle was off there is no document at all, `resource` is null in the rule, the read is denied rather than empty, and the whole transaction fails.

This came from step 3, which said "read casePrivate inside the transaction, if it does not exist create it". That instruction assumed a missing document reads back as empty. It does not, under these rules. Write the reasoning as a comment above the function so nobody reintroduces it.

The real fix is not a try/catch around the read: a pre-read is denied for the same reason. It is to stop reading that document at all. `set()` writes a full document, which the rules treat as a create when it is absent and as an update when it is present, and the same payload satisfies both branches.

Replace the function with this shape:

```js
// casePrivate is never read here on purpose. A missing document is not an empty
// read under the published rule: the get is denied because `resource` is null,
// which used to kill this transaction for every case posted with the reveal
// toggle off. set() with the full document is a create when the document is
// absent and an update when it exists, and the same payload satisfies both rules.
export async function acceptCaseRequest({ caseId, requestId, studentId, patientName, patientPhone }) {
  const uid = auth.currentUser.uid
  const caseRef = doc(db, 'cases', caseId)
  const targetRequestRef = doc(db, 'caseRequests', requestId)
  const privateRef = doc(db, 'casePrivate', caseId)

  // Read outside the transaction: a query is not allowed inside one, and the ids
  // of the sibling requests do not need to be atomic with the rest.
  // The rules require patientId on any caseRequests query, so filter on that alone
  // and narrow to this case and to pending in memory. One equality filter needs no
  // composite index; adding status here would ask for one.
  const siblingsSnap = await getDocs(
    query(collection(db, 'caseRequests'), where('patientId', '==', uid)),
  )
  const siblings = siblingsSnap.docs.filter(
    (d) => d.data().caseId === caseId && d.data().status === 'pending' && d.id !== requestId,
  )

  await runTransaction(db, async (tx) => {
    const caseSnap = await tx.get(caseRef)
    if (!caseSnap.exists()) throw new Error('case-missing')
    const caseDoc = caseSnap.data()
    if (caseDoc.patientId !== uid) throw new Error('not-owner')
    if (caseDoc.status !== 'open') throw new Error('case-not-open')

    const targetSnap = await tx.get(targetRequestRef)
    if (!targetSnap.exists()) throw new Error('request-missing')
    if (targetSnap.data().status !== 'pending') throw new Error('request-not-pending')

    tx.update(targetRequestRef, { status: 'accepted', updatedAt: serverTimestamp() })
    siblings.forEach((d) => {
      tx.update(d.ref, { status: 'rejected', updatedAt: serverTimestamp() })
    })
    tx.update(caseRef, {
      status: 'matched',
      acceptedStudentId: studentId,
      contactRevealed: true,
      updatedAt: serverTimestamp(),
    })
    tx.set(privateRef, {
      patientId: uid,
      name: patientName,
      phone: patientPhone,
      revealed: true,
      revealedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  })
}
```

Callers must pass the patient's current `name` and `phone` from his own `users/{uid}` document. If the caller does not have them, read `users/{uid}` first; that read is always allowed for the owner.

## 2. Arabic-only errors, everywhere

`src/pages/CaseDetail.jsx` renders `err.message` for accept and reject, which puts "Missing or insufficient permissions." in front of the patient.

- Add `src/lib/errors.js` exporting `toArabicError(err)`. It returns the mapped Arabic string for the known Firebase codes, and a generic `مش قادرين نكمل العملية. جرّب تاني.` for everything else. It never returns the raw message, and it never returns an empty string.
- Route every catch that surfaces something to the user through it: accept, reject, publish a case, send a request, send a message, save a profile, save a rating, change a case status, load the case, load the feed.
- Grep the whole `src/` for `err.message`, `error.message` and `error?.message` and fix every occurrence. The only place a raw message may appear is a `console.error` inside an `import.meta.env.DEV` guard.
- Known codes to map at minimum: `permission-denied`, `unauthenticated`, `not-found`, `already-exists`, `failed-precondition`, `unavailable`, `resource-exhausted`, `auth/network-request-failed`. For `already-exists` use a message that fits the duplicate-request case, since that is where it actually happens.

## 3. Landing copy still sells a supervisor

`src/pages/Landing.jsx` still describes a doctor reviewing and approving cases. That role was removed from the product in step 2, so the page promises something that does not exist.

Two lines to replace, keeping the same length and tone:

- `تحت إشراف دكتور مختص في العيادات الجامعية` becomes `حالات حقيقية، وطلبة أسنان قريبين منك`
- `يراجع الدكتور المشرف الحالة ويعتمدها` becomes `المريض يقبل الطالب اللي يناسبه`

Then read the whole landing page and fix any other sentence that mentions a doctor, an approval, or supervision. The three steps must describe what actually happens: the patient posts a case, students nearby request it, the patient accepts one.

## 4. The request counter can fail silently

`sendCaseRequest` in `src/lib/requests.js` increments `requestCount` from a stale in-memory copy of the case. A second concurrent request then fails the rule that requires exactly `current + 1`, and the error is swallowed.

- Keep the request creation first, with the deterministic id, so a duplicate still fails as `already-exists`.
- Then bump the counter inside a `runTransaction` that reads the case fresh and writes `requestCount: (snap.data().requestCount ?? 0) + 1` with `updatedAt: serverTimestamp()`.
- If the bump fails, do not throw away the request that was already created. Show a soft, non-blocking note on the case page the next time it loads if the counter looks stale, and log the real error in dev. Do not retry in a loop.

## 5. Five smaller correctness items

Each one gets a one-line comment where it is fixed, explaining why.

1. **A rejected request still reads as requested.** In `src/components/CasesFeed.jsx`, the `requestedIds` set is built from every request of the student, including `rejected` and `withdrawn`. Filter to `pending` and `accepted` only, so a rejected case offers `اطلب الحالة` again. Note that the deterministic request id will still block a second create: the button should therefore say `تم الطلب` only for pending, and for a rejected case show `اترفض` in a muted state instead of an enabled button that cannot work.
2. **`ProtectedRoute` lets a wrong role through while the profile is still null.** When `loading` is false and `profile` is null, the role check is skipped, so a patient can open `/cases`. Treat a missing profile as unauthenticated: redirect to `/login`, and never render a protected page before the profile exists.
3. **`ChatRoom` re-subscribes on every profile refresh.** Its effect depends on the `profile` object, so any profile write tears down the snapshot listener and rebuilds the whole thread. Depend on `profile?.uid` (a string) and on `chatId` only, and keep the listener stable across re-renders.
4. **`<button>` nested inside `<a>` in `CaseCard`.** Invalid HTML, and the click target is ambiguous. Make the card a `<div className="relative">` with a `<Link className="absolute inset-0" aria-label={...} />` as an overlay, and give the inner button `relative z-10` so it stays clickable above the overlay. Remove the nested anchor around the button.
5. **Stale copy after the status change.** In the case detail, the line that tells the patient his number arrives with the chat was replaced in step 4. If it is still there, remove it. If the chat button is missing on a matched case, that is a different bug: report it rather than rebuild step 4.

## 6. Repo hygiene, commands not code

Run these from the project root, which is `sennara-web/`. Read the output of each one; if a command refuses because a path is not tracked, that part is already done.

```bash
cd sennara-web

# 1. stop tracking what should never have been committed
git rm -r --cached node_modules dist 2>/dev/null || true

# 2. make sure the ignore file covers them
grep -qxF 'node_modules/' .gitignore || echo 'node_modules/' >> .gitignore
grep -qxF 'dist/' .gitignore || echo 'dist/' >> .gitignore
git add .gitignore

# 3. bring the Firebase config and the spec files into the repo
npx firebase-tools@latest login
npx firebase-tools@latest init firestore --project sennara-gradproject2027
npx firebase-tools@latest firestore:indexes --project sennara-gradproject2027 > firestore.indexes.json

git add firebase.json .firebaserc firestore.rules firestore.indexes.json DESIGN.md DATA-MODEL.md
git status
```

Notes for those commands:

- `firebase init firestore` creates `firebase.json` and `.firebaserc`. When it asks about rules and index files, point it at the existing `firestore.rules` and a new `firestore.indexes.json`. Do not let it overwrite `firestore.rules` with a template; if it does, restore it with `git checkout -- firestore.rules`.
- `firestore:indexes` exports the live indexes, which is exactly what should sit in the repo next to the code. Three indexes are live: cases `patientId`+`createdAt`, cases `status`+`createdAt`, chats `participants`+`lastMessageAt`.
- `firestore.rules` in the repo must stay byte-identical to what is published. If it does not match, say so and stop; do not merge by hand.
- Commit in two commits: one for the untracking, one for the config and spec files. Report the commit hashes.

## Checklist

Report each line as pass or fail.

1. A patient posts a case with the reveal toggle OFF, a student requests it, and the patient accepts. The transaction succeeds, the case reads `matched` with `acceptedStudentId` and `contactRevealed: true`, and `casePrivate/{caseId}` now exists with `revealed: true`.
2. The same accept on a case whose reveal toggle was ON still works, and does not create a second `casePrivate` document.
3. A denied action shows Arabic. Force one by trying to accept a request from the wrong account in a second tab; the UI shows `مش قادرين نكمل العملية. جرّب تاني.` or a mapped message, never "Missing or insufficient permissions.".
4. `grep -rn "\.message" src/` returns nothing that reaches the UI.
5. The landing page has no doctor, no approval and no supervision, in Arabic or in English, and its three steps match what the app actually does.
6. Two students request the same case: the counter reads 2 in the console, and neither request failed silently.
7. A rejected request shows `اترفض` on the card, not a dead `تم الطلب`.
8. A patient who types `/cases` lands on `/dashboard`, not on the student feed.
9. Opening a chat, then saving the profile in another tab, does not reset the thread or duplicate messages.
10. `git status` is clean of `node_modules` and `dist`, and `firebase.json`, `.firebaserc`, `firestore.indexes.json`, `firestore.rules`, `DESIGN.md` and `DATA-MODEL.md` are tracked.

Then report: what changed per item, the two commit hashes, the checklist results, and anything you skipped because the described line was not there.
