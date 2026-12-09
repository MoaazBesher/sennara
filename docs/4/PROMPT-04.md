<!-- Paste everything below this line into Antigravity, in the sennara-web project folder. -->

Continue the Sennara project. Steps 1 to 3 are done and working: roles, shell, composer, feed, case detail, requests, and accept with contact reveal. This is step 4: the conversation, and the patient's case status actions.

## Read before you write anything

Read these three files in the project root completely, again:

- `DESIGN.md` - the design system. Every colour, size, radius, shadow and spacing value comes from it.
- `DATA-MODEL.md` - version 2. Section 7 is the chat model, section 4 the legal case status transitions.
- `firestore.rules` - version 2, live. The `chats` block and the `messages` subcollection block are what this step has to satisfy. Do not edit them.

Then re-read: `src/lib/cases.js`, `src/lib/requests.js`, `src/pages/CaseDetail.jsx`, `src/components/ContactPanel.jsx`, `src/components/AppShell.jsx`, `src/components/BottomNav.jsx`, `src/components/NavRail.jsx`, `src/App.jsx`.

If a write in this step is rejected with `permission-denied`, stop and report the exact path and the exact error. Do not change a rule, a document id or a query shape to get around it.

## Scope of this step

1. A real-time chat between the patient and the accepted student, opened from the matched case.
2. A `محادثاتي` list for both roles.
3. Two status actions for the patient: start treatment, and close.

Nothing else. No reviews, no notifications, no read receipts, no typing indicators, no attachments, no photo upload, no AI.

## The chat rules, and the three traps in them

Read the `chats` block in `firestore.rules` before you write a line. These are the constraints it imposes, and each one breaks a naive implementation:

**1. The chat can only exist after the case is matched.** The create rule requires `caseData(caseId).status in ['matched', 'in_treatment', 'closed']`. Rules read the state before the write commits, so creating the chat inside the accept transaction is denied, because at that moment the case is still `open`. Create the chat lazily, in its own write, after the case reads as `matched`.

**2. The id and the participants are fixed.** The id must be `chat_<caseId>`, `participants` must be exactly `[patientId, studentId]` in that order, and `participants[0]` must equal `patientId`. Build the array in that order or the create is denied.

**3. Only three fields may ever change on the chat document.** The update rule allows `lastMessage`, `lastMessageAt` and `lastSenderId`, requires `lastSenderId == uid()`, and requires `lastMessage` to be a string of at most 120 characters. Never send the whole document back, never send `participantNames` in an update.

Messages are immutable: no update, no delete. Do not build edit or delete.

## What you may write

**Create `chats/chat_<caseId>`** (use `setDoc` with the deterministic id, never `addDoc`), only when the case is `matched`, `in_treatment` or `closed`, and only if the signed-in user is the patient or the accepted student of that case:

```
caseId: <case id>
patientId: <case.patientId>
studentId: <case.acceptedStudentId>
participants: [<patientId>, <studentId>]
participantNames: { <patientId>: <patient name>, <studentId>: <student name> }
lastMessage: ''
lastMessageAt: serverTimestamp()
lastSenderId: ''
createdAt: serverTimestamp()
```

Patient name and student name: the patient reads his own `users/{uid}`; the student reads `studentProfiles/{uid}`; for the other person's name use `casePrivate` (the patient's name, readable once revealed) and `caseRequests` (`studentName`, `studentFaculty`) for the student. Never read another user's `users` document; it is owner-only and the read is denied.

If the chat document already exists, do nothing. Both sides may race to create it; `setDoc` on the same id settles it, but check first with `getDoc` so a second open does not overwrite a conversation's preview fields.

**Send a message**, two writes, in this order:

1. `addDoc(chats/chat_<caseId>/messages, { senderId: uid, text: <trimmed>, kind: 'text', createdAt: serverTimestamp() })`
2. `updateDoc(chats/chat_<caseId>, { lastMessage: <text truncated to 120>, lastMessageAt: serverTimestamp(), lastSenderId: uid })`

If the second write fails, the message still stands; log it in dev and carry on. Never send more than those three fields in the update.

**Patient status actions on `cases/{caseId}`**, one field plus the timestamp each time:

- `matched` → `in_treatment`: `status: 'in_treatment'`, `updatedAt: serverTimestamp()`
- `matched` → `closed` and `in_treatment` → `closed`: `status: 'closed'`, `updatedAt: serverTimestamp()`

Nothing else on that update. Do not touch `acceptedStudentId`, `contactRevealed`, or any content field; the rules reject a content change once the case has left `open`.

Nothing else is written in this step: no `users`, no `studentProfiles`, no `casePrivate`, no `caseRequests`, no `reviews`.

## Queries

- `chats` where `participants` `array-contains` uid, `orderBy('lastMessageAt', 'desc')`, `limit(20)`.
- `chats/chat_<caseId>` by id, and its `messages` subcollection with `orderBy('createdAt', 'desc')`, `limit(50)`, real-time with `onSnapshot`, reversed in memory so the newest message sits at the bottom.
- Older messages: a `الرسائل الأقدم` button that loads 50 more with `startAfter` on the oldest loaded message.
- `cases/{caseId}` by id for the chat header and the case actions.
- `caseRequests` and `casePrivate` exactly as step 3 already does.

**One new composite index is required** for the chat list, collection `chats`, scope Collection: `participants` Array-contains, then `lastMessageAt` Descending. The query in this step will fail with `failed-precondition` until it exists. Do not work around it by dropping the `orderBy`.

## Screens

**`/chats`, `محادثاتي`** (`src/pages/Chats.jsx`), both roles.

- H1 `محادثاتي`.
- One row per chat: the other participant's name from `participantNames`, the case title (read the case once per row, at most 20), the last message preview clamped to one line, and a relative time from `timeAgo`. Newest first.
- When `lastMessage` is empty: preview `ابدأ المحادثة` in `text-muted`.
- A subtle unread dot at the end of the row when `lastMessageAt` is newer than the last time this user opened that chat. Keep it local and simple: store `localStorage['sennara:seen:<chatId>']` as an ISO timestamp when the room opens, compare on the list. No read state in Firestore, no writes.
- Empty state: `لسه مفيش محادثات. المحادثة بتفتح لما المريض يقبل طالب.` with a button to `/cases` for a student and `/dashboard` for a patient.
- Skeletons while loading, three rows, same geometry.

**`/chats/:chatId`, the room** (`src/pages/ChatRoom.jsx`).

- Header: back link `رجوع` to `/chats`, the other person's name as H2, and one line with the case title and its status badge, linking to `/cases/<caseId>`.
- Message list: `flex-1 overflow-y-auto`, oldest at the top, newest at the bottom, grouped by day with a small centred day label (`اليوم`, `أمس`, or a date).
- Bubble, mine: `bg-brand-700 text-white rounded-2xl px-3 py-2 max-w-[80%] ms-auto`, time under it in `text-[11px] text-white/70`. Theirs: `bg-surface border border-line text-ink rounded-2xl px-3 py-2 max-w-[80%] me-auto`, time in `text-[11px] text-muted`. No tails, no avatars in the thread, no read ticks.
- Time format: 24-hour, 0-9 digits, built by hand (`${h}:${String(m).padStart(2, '0')}`). Do not use `toLocaleTimeString('ar-EG')`, it renders Arabic-Indic digits and DESIGN.md forbids them.
- Composer: fixed above the bottom nav on mobile, `mb-16 md:mb-0`, a textarea that grows to 4 lines, max 2000 chars, and a send icon button with `aria-label="ابعت"`. Enter sends, Shift+Enter adds a line. Empty or whitespace-only input keeps the button disabled.
- Empty thread: `لسه مفيش رسائل. ابعت أول رسالة.`
- Auto-scroll to the bottom on open and when a new message arrives while the user is near the bottom; otherwise show a small `رسائل جديدة` button that scrolls down.
- If the chat document does not exist yet and this user is a participant, create it on open, then load. If the read is denied, show `المحادثة دي مش متاحة.` and a link back to `/chats`. Never retry in a loop.
- Clean up every `onSnapshot` subscription on unmount.

**Case detail additions** (`src/pages/CaseDetail.jsx`).

- When the case is `matched`, `in_treatment` or `closed`, and the signed-in user is the patient or the accepted student, a primary `افتح المحادثة` button that ensures the chat exists and navigates to `/chats/chat_<caseId>`. This is the entry point that replaces the step 3 line about the chat arriving later, so remove that line.
- Patient only, a `حالة الحالة` panel with the next legal actions:
  - `matched`: `ابدأ العلاج` (primary) and `اقفل الحالة` (secondary, danger text)
  - `in_treatment`: `اقفل الحالة`
  - `closed`: nothing, just the status badge
  - `open`: nothing
- Each action goes through the existing confirm sheet, naming what changes: `هتبدأ العلاج؟ الحالة هتبقى "تحت العلاج".` and `هتقفل الحالة؟ مش هتقدر ترجعها مفتوحة تاني.`
- On success the badge updates in place. On failure show `مش قادرين نغيّر حالة الحالة. جرّب تاني.`

**Navigation.** Add `محادثاتي` to both roles. Patients: `حالاتي`, `حالة جديدة`, `محادثاتي`, `حسابي`. Students: `الحالات`, `طلباتي`, `محادثاتي`, `حسابي`. Four items, within the DESIGN.md limit.

## Files

New: `src/lib/chat.js`, `src/pages/Chats.jsx`, `src/pages/ChatRoom.jsx`, `src/components/MessageBubble.jsx`, `src/components/MessageComposer.jsx`, `src/components/ChatListItem.jsx`, `src/components/CaseStatusActions.jsx`.
Edited: `src/App.jsx`, `src/pages/CaseDetail.jsx`, `src/components/BottomNav.jsx`, `src/components/NavRail.jsx`.

No other file changes. `package.json` must not change.

## Hard rules

- No new dependencies, no new colours, no new spacing values, no component library. Everything from DESIGN.md.
- Logical RTL utilities only. No `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`.
- lucide icons only, no emoji, no image attachments.
- No `window.confirm`, no `alert`; the confirm sheet you built in step 3 handles every destructive action.
- No `console.log`. `console.error` only inside `import.meta.env.DEV`.
- No optimistic message that pretends to be sent: render the message from the snapshot, and show a small sending state on the composer button while the two writes are in flight.
- Never render another user's `users` document, and never render a phone number anywhere in the chat.

## Acceptance checklist

Run it with two accounts and report each line as pass or fail.

1. `npm run dev` is clean, and the `chats` composite index shows as Enabled before testing (otherwise report it and stop).
2. Patient accepts a student's request. On the case detail both sides now see `افتح المحادثة`, and the old "الرقم هيوصلك مع الشات" line is gone.
3. The student opens the chat first: `chats/chat_<caseId>` is created with `participants` in the order `[patientId, studentId]` and `participantNames` holding both names.
4. Student sends `أهلا، أنا أحمد`. The message appears immediately at the bottom, the chat document's `lastMessage` is that text and `lastSenderId` is the student's uid, and the patient's open room shows it without a reload.
5. Patient replies. The student sees it live. Sending an empty message or only spaces keeps the send button disabled.
6. `محادثاتي` on both accounts lists one row with the other person's name, the case title, the last message and a relative time, newest first.
7. A third account, a student who is not the accepted one, opening `/chats/chat_<caseId>` directly sees `المحادثة دي مش متاحة.` with no messages and no permission-denied loop in the console.
8. Patient taps `ابدأ العلاج`: the case reads `in_treatment`, the badge updates in place, and the confirm sheet named the change. Then `اقفل الحالة`: the case reads `closed`.
9. A `closed` case offers no status action, and its chat still opens and still accepts messages.
10. No status action is offered to the student, and a student who tries to change a case status from the console is denied.
11. At 375px the composer sits above the bottom nav and the thread scrolls without covering the last message; at 1280px the column stays 680 wide.
12. `package.json` is unchanged, and no new hex value, colour or library appears in `src/`.

Then report: the file tree, a diff summary, the result of each checklist line, and any error you could not fix. Stop there.
