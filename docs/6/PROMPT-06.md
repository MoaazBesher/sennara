<!-- Paste everything below this line into Antigravity, in the sennara-web project folder. -->

Continue the Sennara project. Steps 1 to 5 are done and working, including case photos stored as compressed data URLs inside the case document. This is step 6: real profiles.

## Read before you write anything

- `DESIGN.md` - the design system, now including section 7.11, the Avatar component.
- `DATA-MODEL.md` - now **version 5**. Sections 2 and 3 carry the new profile fields, and the note after section 3 explains who can see which avatar.
- `firestore.rules` - live and unchanged. The `users` and `studentProfiles` update rules validate the fields they already knew about and do not restrict extra fields, so `bio`, `avatar` and `area` pass as they are. Do not edit the rules.

Then re-read `src/pages/Account.jsx`, `src/context/AuthContext.jsx`, `src/components/AppShell.jsx`, `src/components/RequestRow.jsx`, `src/pages/ChatRoom.jsx`, `src/lib/image.js`, `src/App.jsx`.

If a write is rejected with `permission-denied`, stop and report the exact path and error. Do not change a rule or a field name to get around it.

## Where each field lives, and why

This is the part that decides the whole step. Two documents, two audiences:

- `studentProfiles/{uid}` is readable by any signed-in user. A student's `avatar` and `bio` go here, because a patient choosing a student, another student, and the public profile page all need to see them.
- `users/{uid}` is readable by its owner only. A patient's `avatar`, `bio` and `area` go here and stay there. Cases are anonymous, so nothing about a patient should be visible to anyone else.

One consequence to build correctly and not fight: the patient can see the student's avatar, but the student can only see the initial letter for the patient. There is no document the student may read that carries the patient's image, and that is correct for now. Do not "fix" it by putting the patient's avatar on a case, a chat or a request.

## The exact fields you may write

**`users/{uid}`** (patient or student), update only:

```
name        string, 2-60 chars
phone       string, E.164, same regex as registration
city        string, from CITIES
area        string, 0-40 chars, patients only
bio         string, 0-160 chars
avatar      string | null, a JPEG data URL, 256x256, at most 40KB of JPEG
updatedAt   serverTimestamp()
```

Use `updateDoc` with only the changed fields plus `updatedAt`. Never `setDoc` the whole object: the rules compare `createdAt`, `role` and `isAnonymousDefault` against the stored document, and a rebuilt object is how those get clobbered.

**`studentProfiles/{uid}`**, update only:

```
name            string, 2-60 chars, kept identical to users/{uid}.name
bio             string, 0-160 chars
avatar          string | null, same limits as above
university      string, max 80
faculty         string, max 80
year            int, 1-6
serviceAreas    string[], 1-10 entries, unchanged unless the patient edits them
requiredCaseTypes string[], unchanged in this step
updatedAt       serverTimestamp()
```

Never write `completedCases`, `ratingAvg` or `ratingCount` here; the rules only allow them to grow, and this step does not touch them.

When a student changes their `name`, update both documents in one `writeBatch`. The two names are denormalised copies and they must not drift apart.

Nothing else is written in this step: no cases, no casePrivate, no caseRequests, no chats, no reviews.

## The avatar, cheap and square

New `src/lib/avatar.js`, exporting `compressAvatar(file)`, the same technique as the case photos, no library:

1. `image/jpeg`, `image/png`, `image/webp` only, else `الصور المسموحة JPG أو PNG أو WebP بس.`
2. Reject a source over 15MB before decoding: `الصورة كبيرة أوي. اختار صورة أصغر.`
3. Decode with `createImageBitmap(file, { imageOrientation: 'from-image' })`, close it in a `finally`.
4. Centre-crop to a square: take the smaller of width and height, and the centred offset on the longer side. A portrait photo must not be squashed.
5. Draw to a 256x256 canvas, white fill first, then `toBlob(cb, 'image/jpeg', 0.6)`.
6. If the result is over 40KB, retry once at quality 0.45. Still over 40KB: throw `الصورة كبيرة. جرّب صورة تانية.`
7. Return `{ dataUrl, bytes }` from `FileReader.readAsDataURL`.

The stored string is at most about 54,600 characters. That is trivial against the 1MB document cap, so do not add other limits.

## `/account`, now an editable profile

`src/pages/Account.jsx`, rebuilt around a form. Both roles:

- Avatar block at the top: a 96px `Avatar`, a `تغيير الصورة` secondary button, and a `شيل الصورة` ghost button when one exists. Picking a photo compresses it and shows it immediately in the preview; nothing is written until `احفظ`.
- Fields: name, phone (`dir="ltr"`), city select from `CITIES`, bio textarea with a `0/160` counter.
- Patients only: an `المنطقة` field, 0-40 chars, helper `بتتكتب تلقائيًا في الحالة الجديدة.`
- Students only: the existing `ServiceAreasEditor`, unchanged, inside the same form, plus university, faculty and year.
- Validation mirrors registration, same Arabic message style, each error under its own field. Block save while anything is invalid or an avatar is still compressing.
- One `احفظ` primary button, disabled until something changed. On success show `تم الحفظ` inline for a few seconds; on failure `مش قادرين نحفظ. جرّب تاني.` with the real error in dev only.
- Keep the sign-out button where it is.

## The Avatar component

New `src/components/Avatar.jsx`, built to DESIGN.md section 7.11: `rounded-full`, `object-cover`, sizes 24, 32, 40, 56, 96 only, `bg-sunken` behind the image, first-letter fallback on `bg-brand-100 text-brand-800`, 1px `border-line`.

Use it everywhere an avatar already exists, replacing any ad-hoc markup, and in the new places:

- `AppShell` top bar, 32px, the signed-in user's own avatar. A student's avatar comes from `studentProfiles`, a patient's from `users`.
- `RequestRow` on the case detail, 40px, the requesting student's avatar. Read `studentProfiles/{studentId}` for the row, in parallel, at most 20 rows, and fall back to the initial letter if the read fails.
- `ChatRoom` header, 56px, the other participant's avatar when it can be read. On the patient's side that is the student's, from `studentProfiles`. On the student's side it is the patient's, which the rules do not allow, so it renders the initial letter; do not attempt the read.
- The anonymous poster on a `CaseCard` keeps the neutral 40px circle with no letter and no image. Never render a patient avatar on a case.

`AuthContext` gains `studentProfile` (the `studentProfiles/{uid}` document) loaded alongside the existing `profile` when the role is `student`, and kept in sync after a save. One place to read it, so the shell, the account page and the request rows do not each fetch it.

## The public student page, `/u/:studentId`

`src/pages/PublicProfile.jsx`. Signed-in only, both roles may view it.

- Read `studentProfiles/{studentId}` once. If it does not exist, show `الصفحة دي مش موجودة.` with a back link.
- Header: 96px avatar, the name as H1, then `faculty · university · سنة <year>`.
- A stats row: `completedCases` as `حالات خلّصها`, `ratingAvg` with `ratingCount` as `التقييم`, in two small cards, `bg-sunken rounded-xl`, numbers in 0-9 digits. When `ratingCount` is 0 show `لسه مفيش تقييم` instead of a number.
- Service areas as chips, `bg-brand-50 text-brand-800`.
- The bio in `text-body`, `leading-[1.75]`, or nothing at all when it is empty.
- No phone, no contact button, no case list. The chat is the channel and it opens from the case.
- Link to it from the `RequestRow` name and from the `ChatRoom` header name.

## Files

New: `src/lib/avatar.js`, `src/components/Avatar.jsx`, `src/components/AvatarPicker.jsx`, `src/pages/PublicProfile.jsx`.
Edited: `src/pages/Account.jsx`, `src/context/AuthContext.jsx`, `src/components/AppShell.jsx`, `src/components/RequestRow.jsx`, `src/pages/ChatRoom.jsx`, `src/App.jsx` (the `/u/:studentId` route).

No other file changes. `package.json` must not change. No `.env` changes. No new index: every read here is a single document by id.

## Hard rules

- No new dependencies, no cropper library, no image library.
- No new colours, sizes or spacing values. Everything from DESIGN.md, including the avatar sizes.
- Logical RTL utilities only. No `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right`, `text-left`.
- lucide icons only, no emoji.
- No `console.log`. `console.error` only inside `import.meta.env.DEV`.
- Never store an avatar anywhere but those two documents, and never copy a patient's avatar onto a case, chat or request.
- Never render a phone number on `/u/:studentId`.

## Acceptance checklist

Report each line as pass or fail.

1. Edit the name, city, area and bio on a patient account, save, reload: everything persisted, `تم الحفظ` appeared, and the top bar shows the new name.
2. Pick an avatar: it is centre-cropped square, 256x256, stored on `users/{uid}` as a data URL of about 54,600 characters or fewer, and it shows in the top bar after a reload.
3. A student picks an avatar: it lands on `studentProfiles/{uid}`, not on `users/{uid}`, and it shows in the top bar.
4. In the patient's browser, the student's avatar appears on the request row, in the chat header and on `/u/<studentId>`.
5. In the student's browser, the chat header with a patient shows the initial letter, and the console shows no permission-denied.
6. A patient opens `/u/<studentId>`: name, faculty, university, year, service areas, completed cases, rating and bio all render, and there is no phone number anywhere.
7. `/u/<a patient uid>` and `/u/nonsense` both show `الصفحة دي مش موجودة.`
8. An older account with no bio and no avatar renders the initial letter and an empty bio, with no broken image and no layout jump.
9. A phone that does not match the regex, and a bio of 161 characters, are both blocked with Arabic errors under their fields and nothing is written.
10. An avatar that cannot get under 40KB after both attempts is refused with `الصورة كبيرة. جرّب صورة تانية.`
11. A student who changes their name shows the new name on both `users/{uid}` and `studentProfiles/{uid}` in the console.
12. `package.json` is unchanged, and no new hex value or colour appears in `src/`.

Then report: the file tree, a diff summary, the result of each checklist line, and any error you could not fix.
