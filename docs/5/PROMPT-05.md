<!-- Paste everything below this line into Antigravity, in the sennara-web project folder. -->

Continue the Sennara project. Steps 1 to 4 are done and working: roles, shell, composer, feed, case detail, requests, accept with reveal, chat, status transitions. This is step 5: case photos, with no storage service at all.

## The plan, and why

There is no Firebase Storage (it needs the Blaze plan and a card), no Cloudinary, and no third-party upload of any kind. The photo is compressed in the browser and stored inside the case document as a JPEG data URL.

This is a deliberate free-tier choice, not a placeholder. The same picker component can later post to Firebase Storage without changing its UI: the last step swaps "produce a data URL" for "upload and get a URL", and the object shape stays the same with `data` becoming `url`. Write the component so that swap is one function.

## Read before you write anything

- `DESIGN.md` - the design system, including the photo rules in sections 7.3 and 7.4.
- `DATA-MODEL.md` - now **version 4**. Section 13 is the photo model and the size budget. It is binding.
- `firestore.rules` - live, unchanged. The `cases` create rule checks `photos is list` and `photos.size() <= 5` and nothing else, so this shape passes. Do not edit the rules.

Then re-read `src/pages/NewCase.jsx`, `src/lib/cases.js`, `src/components/CaseCard.jsx`, `src/pages/CaseDetail.jsx`.

## The exact photo object

At most **2** photos per case (the rules allow 5, the UI does not):

```js
{
  data: 'data:image/jpeg;base64,/9j/4AAQ...',  // the compressed image itself
  width: 900,                                  // the compressed dimensions
  height: 675,
  uploadedBy: '<uid of the signed-in patient>',
  uploadedAt: <Timestamp>
}
```

Nothing else. No filename, no original size, no mime type field.

## Compression, in the browser, no library

New `src/lib/image.js`, exporting `compressPhoto(file)`.

1. Accept `image/jpeg`, `image/png`, `image/webp` only. Otherwise throw with `الصور المسموحة JPG أو PNG أو WebP بس.`
2. Reject a source over 25MB before decoding: `الصورة كبيرة أوي. اختار صورة أصغر.`
3. Decode with `createImageBitmap(file, { imageOrientation: 'from-image' })` so a phone photo taken sideways lands upright. Close the bitmap in a `finally`.
4. Fill the canvas white before drawing (`ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h)`), then draw. A PNG with transparency turns black in JPEG otherwise.
5. Try up to three attempts, in order, stopping at the first that fits:
   - long edge 900, quality 0.6
   - long edge 900, quality 0.5
   - long edge 720, quality 0.45
6. Each attempt: scale to the max long edge without upscaling, draw, `canvas.toBlob(cb, 'image/jpeg', quality)`, and stop when `blob.size <= 140 * 1024`.
7. If all three attempts still exceed 140KB, throw with `الصورة لسه كبيرة بعد الضغط. جرّب صورة تانية.`
8. Return `{ dataUrl, width, height, bytes }`, where `dataUrl` comes from `FileReader.readAsDataURL(blob)`. The base64 string is about a third bigger than `bytes`; that is expected and already in the budget.

Never upload anything, never call the network, never store a `Blob` or an object URL in state.

## Size guards

- Per photo: refuse anything over 140KB after compression, as above.
- Before creating the case, add up the lengths of the `data` strings. If the total exceeds 400,000 characters, refuse with `الصور كبيرة على الحالة. شيل صورة وجرّب تاني.` and do not write.
- Keep the description limit at 1,200 characters, unchanged.

## Composer

`src/pages/NewCase.jsx`, the existing form, photos added between description and city:

- A hidden `<input type="file" accept="image/jpeg,image/png,image/webp" multiple>` behind a dashed add tile, `أضف صورة`, 96px tall, `rounded-xl`, `border-2 border-dashed border-line`. The same tile opens the camera on a phone through the native picker; do not add a second camera button.
- Max 2 photos. The add tile disappears at 2.
- Thumbnails 80px, `rounded-xl`, `object-cover`, each with a remove button at the top-start corner, `aria-label="شيل الصورة"`, and a small overlay with `بيتصغّر...` while that photo compresses.
- While any photo is compressing, the submit button is disabled. A compressed photo that fails shows its error under the grid and is not added.
- Helper line under the grid: `صورتين كتير. الصور بتتصغّر تلقائيًا قبل النشر.`
- Everything else in the form stays as it is, including the reveal toggle and the second write that creates `casePrivate`. The photos array goes into the single `cases` create write, so a case is never created half-photographed.

## Rendering

New `src/components/CasePhotos.jsx`, used by the card and the detail page.

- Read `photo.data` and render it directly in an `<img>`. No fetch, no transform, no object URL.
- Always `loading="lazy"`, `decoding="async"`, and a fixed aspect ratio box around the image so nothing jumps.
- `alt` text: the case title plus the photo number, in Arabic. Never the patient's name, never a filename.
- Tolerate a missing or malformed entry (`photo?.data` empty) by skipping it, so a broken case never renders a broken image.

**Card** (DESIGN.md 7.3): one photo is `aspect-[4/3] w-full rounded-xl object-cover`; two are `grid grid-cols-2 gap-1` of `aspect-square rounded-xl object-cover`. No photo block at all when the array is empty.

**Detail page:** both photos stacked, `aspect-[4/3]`, `rounded-xl`, `gap-2`, between the meta line and the description. Tapping does nothing in this step; no lightbox.

## One deliberate change outside the composer

`src/lib/cases.js`: change the feed and own-cases page size from `limit(24)` to `limit(12)`. Every case document now carries up to two photos, so 24 cases would be roughly 9MB per page. Twelve keeps the feed usable on a phone. The `تحميل المزيد` button already handles the rest.

## Files

New: `src/lib/image.js`, `src/components/PhotoPicker.jsx`, `src/components/CasePhotos.jsx`.
Edited: `src/pages/NewCase.jsx`, `src/components/CaseCard.jsx`, `src/pages/CaseDetail.jsx`, `src/lib/cases.js` (the page size only).

No other file changes. `package.json` must not change. No `.env` changes: this step needs no keys.

## Hard rules

- No new dependencies, no image library, no compressor library, no cropper, no drag and drop.
- No new colours, no new spacing values. Everything from DESIGN.md.
- Logical RTL utilities only. No `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right`, `text-left`.
- lucide icons only, no emoji.
- No `console.log`. `console.error` only inside `import.meta.env.DEV`.
- Never store a data URL anywhere except `cases.photos`, never in localStorage, never in `casePrivate`, never in a chat message.

## Acceptance checklist

Report each line as pass or fail.

1. The composer shows `أضف صورة`, picking one image shows a thumbnail with `بيتصغّر...` then the image, and the submit button is disabled while it compresses.
2. Publish a case with 2 photos. The Firebase console shows `photos` as an array of 2 objects, each with `data` starting `data:image/jpeg;base64,`, `width`, `height`, `uploadedBy` equal to the patient's uid, and `uploadedAt`. The document size shown by the console is under 500KB.
3. The card in the feed shows the 2 photos side by side, square and cropped, and the detail page shows both at full width in a 4:3 box.
4. A photo of about 12MB compresses and publishes without an error, and the stored `data` string is a few hundred KB at most.
5. A screenshot PNG with transparency publishes without black areas.
6. A photo that cannot get under 140KB after all three attempts is refused with the Arabic message and is not added to the grid.
7. A PDF is refused before any decoding, with its own Arabic message.
8. Add 2 photos, remove one, publish: exactly 1 photo is stored, and the add tile is back.
9. A case with no photos publishes and its card has no empty photo box.
10. The feed loads 12 cases per page and `تحميل المزيد` brings the next 12.
11. No permission-denied anywhere, and `package.json` is unchanged.

Then report: the file tree, a diff summary, the result of each checklist line, and any error you could not fix.
