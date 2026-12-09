# DESIGN.md - Sennara (سِنّارة) design system

This file is the design contract for the Sennara web app. Read it fully before writing any UI.
Use only the tokens, components and rules defined here. If a value you need is missing, stop and ask.
Do not invent colours, fonts, spacing values, shadows or new component styles.

Stack assumptions: React + Vite (JavaScript), Tailwind CSS v4, Cairo font, Arabic UI, RTL.

---

## 1. Brand feel

Sennara is a place where dental patients post a case and dental students pick it up.

- Clean, credible, calm. A clinic's seriousness with a social feed's ease.
- Social-media-like: one scrolling column of case cards, avatars, timestamps, a composer at the top.
- Arabic first. Type and spacing must look right in Arabic, not like an English layout with Arabic words dropped in.
- Trust signals matter: who posted, what city, how fresh, what status. No hype.
- Not corporate: no stock handshakes, no "enterprise" blue-grey dashboard look, no marketing landing page with three feature boxes.
- Not AI-generated looking: no purple gradients, no glassmorphism, no floating blurry blobs, no emoji as icons, no centred everything.

One accent colour, one font, two shadow levels. Restraint is the design.

---

## 2. Colour tokens

Primary is `#0E7490` (brand-700). Everything else is neutral or semantic.

```css
/* src/index.css */
@import "tailwindcss";

@theme {
  --font-sans: "Cairo", ui-sans-serif, system-ui, sans-serif;

  /* brand (teal) */
  --color-brand-50:  #ecfeff;
  --color-brand-100: #cffafe;
  --color-brand-200: #a5f3fc;
  --color-brand-500: #06b6d4;
  --color-brand-600: #0891b2;
  --color-brand-700: #0e7490; /* PRIMARY */
  --color-brand-800: #155e75;
  --color-brand-900: #164e63;

  /* neutrals (slate) */
  --color-ink:      #0f172a; /* headings, primary text */
  --color-body:     #334155; /* body text */
  --color-muted:    #64748b; /* secondary text, timestamps */
  --color-faint:    #94a3b8; /* placeholders, disabled text */
  --color-line:     #e2e8f0; /* borders, dividers */
  --color-surface:  #ffffff; /* cards, bars */
  --color-canvas:   #f8fafc; /* page background */
  --color-sunken:   #f1f5f9; /* chips, skeletons, inputs on white */

  /* semantic */
  --color-success:    #15803d;
  --color-success-bg: #dcfce7;
  --color-warning:    #b45309;
  --color-warning-bg: #fef3c7;
  --color-danger:     #b91c1c;
  --color-danger-bg:  #fee2e2;
}
```

Usage rules:

- Page background is `bg-canvas`. Cards, bars and sheets are `bg-surface`. Nothing else gets a background.
- Text: `text-ink` for headings and names, `text-body` for paragraphs, `text-muted` for meta, `text-faint` for placeholders.
- Borders are always `border-line`, 1px. Never a grey shadow to fake a border.
- Brand colour is for: primary buttons, active nav item, links, focus rings, the logo, one accent per card at most.
- Semantic colours appear only inside badges, inline validation and toasts. Never as a page background, never as a large fill.
- No gradients anywhere. The one exception: none.

---

## 3. Typography (Cairo)

Load Cairo from Google Fonts with weights 400, 600, 700 only. No other family. No icon fonts.

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap" rel="stylesheet" />
```

Arabic needs looser line height than Latin. Use these sizes:

| Role | Size / line-height | Weight | Tailwind |
| --- | --- | --- | --- |
| Display (landing only, once per page) | 30px / 1.35 | 700 | `text-[30px] leading-[1.35] font-bold` |
| H1 (page title) | 24px / 1.4 | 700 | `text-2xl leading-[1.4] font-bold` |
| H2 (section) | 20px / 1.45 | 700 | `text-xl leading-[1.45] font-bold` |
| H3 (card title) | 18px / 1.5 | 600 | `text-lg leading-[1.5] font-semibold` |
| Body | 16px / 1.75 | 400 | `text-base leading-[1.75]` |
| Body small | 14px / 1.7 | 400 | `text-sm leading-[1.7]` |
| Caption / meta | 12px / 1.6 | 500 | `text-xs leading-[1.6] font-medium` |
| Button label | 15px / 1 | 600 | `text-[15px] font-semibold` |

Rules:

- Never go below 12px. Body text on mobile is 16px, not 14px.
- One H1 per screen. Do not skip heading levels.
- No uppercase, no letter-spacing, no italics (they read badly in Arabic).
- Numbers stay Western (0-9), never Arabic-Indic (٠١٢). Time ago, prices, counts all use 0-9.
- Long text is clamped, never a ragged wall: title 2 lines, description 3 lines in cards (`line-clamp-2`, `line-clamp-3`).

---

## 4. Spacing, radius, shadow, motion

**Spacing scale** (the only allowed steps): 4 / 8 / 16 / 24 / 32 = `1 / 2 / 4 / 6 / 8`.
Use it for padding, margin, gap. Two allowed exceptions, both fixed: 6px for icon-to-label gaps (`gap-1.5`), 12px for inner padding of inputs, buttons and chips (`px-3`).
Do not use `p-3`, `p-5`, `p-7`, `p-10`, arbitrary `px-[13px]` or `mt-[18px]`.

Typical composition: card padding 16, gap between cards 16, section gap 24, page padding 16 (mobile) / 24 (desktop), max content width 680.

**Radius**

- Cards, sheets on desktop: 16 (`rounded-2xl`)
- Buttons, inputs, selects, textareas: 12 (`rounded-xl`)
- Badges, chips, avatars, pills: full (`rounded-full`)
- Photos inside cards: 12 (`rounded-xl`)
- Never `rounded-lg` mixed with `rounded-2xl` on the same kind of element.

**Shadows** (two levels only)

- Card at rest: `shadow-[0_1px_2px_rgba(15,23,42,0.04)]`
- Card on hover / sticky bars / popovers: `shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)]`
- Modal / sheet: `shadow-[0_24px_48px_-24px_rgba(15,23,42,0.35)]`
- No coloured glows, no `shadow-2xl`, no shadow on text.

**Motion**

- Hover, press, focus: 150ms ease-out. Sheets and drawers: 200ms ease-out.
- Animate `opacity` and `transform` only. Never animate width, height, top or left.
- Respect `prefers-reduced-motion: reduce` and drop to 0ms.
- No entrance animations on lists. No bouncing icons.

---

## 5. RTL and Arabic layout rules

- `<html lang="ar" dir="rtl">`. Set it once in `index.html`, never toggle per component.
- Use logical utilities only: `ms-*` / `me-*` / `ps-*` / `pe-*` / `start-*` / `end-*` / `text-start` / `text-end` / `border-s` / `border-e`.
  Never `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `text-left`, `text-right`.
- Icons that point somewhere (arrow, chevron, back) flip in RTL. Use `rtl:rotate-180` on the icon, or a logical icon name. Do not flip logos, clocks, check marks or avatars.
- Mixed-direction strings: phone numbers, emails, URLs and IDs get `dir="ltr"` and `inline-block`, and sit inside a right-aligned row. Labels stay Arabic on the right.
- Form fields are right-aligned (`text-start`), but email / password / URL inputs are `dir="ltr"` with `text-left` inside, while the label above stays RTL.
- Icons in buttons come before the label in RTL flow (`gap-1.5`), which logical utilities handle automatically.
- Do not mirror or reverse any photograph.
- Punctuation and parentheses follow the Arabic sentence. Do not hardcode `(` `)` around Latin text inside Arabic copy.
- Truncation and `line-clamp` always combine with `text-start`, never a fixed width in px.

---

## 6. Layout shells and breakpoints

Breakpoints: base (mobile, < 640), `sm` 640, `md` 768, `lg` 1024, `xl` 1280. Mobile first.

**Shell A, mobile (< 768px)**

- Sticky top bar, height 56, `bg-surface border-b border-line`, `sticky top-0 z-30`.
- Content: `mx-auto w-full max-w-[640px] px-4 py-4`, and `pb-24` on scrollable pages to clear the bottom nav.
- Fixed bottom nav, height 64 + `pb-[env(safe-area-inset-bottom)]`, `fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-line`.

**Shell B, desktop (>= 1024px)**

- Top bar height 64, full width, logo at start, inline nav links, avatar and notifications at end.
- Below it: `mx-auto max-w-[1120px] px-6 py-6` with a 3-part layout:
  start rail 240px (nav) / main column `max-w-[680px]` / end aside 300px (optional, xl only).
- Bottom nav hidden (`md:hidden` on the nav, `hidden md:block` on the rail).
- The main column never stretches wider than 680. Text lines longer than that are hard to read in Arabic.

**Page containers**

- Feed and detail pages: single column, 680 max.
- Browse/discover grid: 1 column under 1024, 2 columns at `lg` (`grid gap-4 lg:grid-cols-2`), never 3.
- Forms: `max-w-[560px]`, fields stacked, `gap-4`, submit button full width on mobile.

---

## 7. Components

Icon set: `lucide-react` only, stroke width 1.75, sizes 16 / 20 / 24. No emoji, no icon fonts, no custom SVG unless it is the logo.

### 7.1 Top bar

- Structure: start side = wordmark `سِنّارة` in `text-xl font-bold text-brand-800` plus a 24px mark once one exists; end side = notifications icon button and avatar.
- Icon button: 40x40, `rounded-full`, hover `bg-sunken`, `aria-label` in Arabic.
- Avatar: 32px, `rounded-full`, falls back to the first letter of the name on `bg-brand-100 text-brand-800`.
- No search field in the top bar on mobile. Search belongs on the cases page.

### 7.2 Bottom nav (mobile only)

- 4 items, maximum 5: `الرئيسية` / `الحالات` / `الإشعارات` / `حسابي`.
- Each item: icon 24 above a 11px label, `flex flex-col items-center justify-center gap-1`, height 64.
- Active: `text-brand-700` icon and label, weight 600. Inactive: `text-muted`, weight 500.
- No badge bubbles except a single count dot on notifications. No labels in English. No "more" overflow menu.

### 7.3 Case card (the core unit)

One case = one card. Never a table row, never a 3-up marketing tile.

- Container: `bg-surface border border-line rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]`, hover adds the second shadow level on desktop only. Whole card links to `/cases/:id`.
- Header row: avatar 40 (or anonymous avatar, see 9) + column of name-or-anonymous + meta line (`المدينة · منذ ٣ ساعات` style, but with 0-9 digits), status badge at the end.
- Title: H3, `line-clamp-2`, `text-ink`.
- Description: body small, `text-muted`, `line-clamp-3`.
- Photos: 1 photo = `aspect-[4/3] w-full rounded-xl object-cover`; 2+ photos = `grid grid-cols-3 gap-1`, each `aspect-square rounded-xl object-cover`, last tile shows `+N` overlay if more than 3.
- Footer row: case-type chip at start, city chip next to it, primary small button `اطلب الحالة` at end (`h-9 px-3 text-sm`). If already requested, the button becomes disabled with `تم الطلب`.
- Nested buttons stop propagation. Nothing in the card reveals contact details.
- Card must not jump when photos load: reserve the aspect ratio.

### 7.4 Post composer

Used on `/cases/new` (and inline at the top of the dashboard feed later).

- Order: case type (chips, single select) → title → description → photos → city → area → anonymity toggle → submit.
- City is a select from the fixed list. Area is free text, 2-40 chars, label `المنطقة أو الحي`, placeholder `مثال: المشاية`. The two together are what make the case local.
- Title: 80 char limit with counter `12/80` in `text-xs text-muted`, aligned to end.
- Description: 1200 char limit, `min-h-[160px]`.
- Photos: max 2, jpg/png/webp, compressed in the browser to a 900px long edge at quality 0.6 and refused above 140KB after compression. Grid of 80px thumbnails with a remove button on the top-start corner. One dashed `border-2 border-dashed border-line rounded-xl` add tile, 96px tall, label `أضف صورة`. Each thumbnail shows its own compressing state; the submit button stays disabled while any photo is still compressing. One photo on a card is a single `aspect-[4/3]` image, two are a `grid grid-cols-2 gap-1` of `aspect-square` images.
- City: select, defaults to the user's saved city.
- Anonymity toggle: label `إظهار اسمي للطلاب`, default OFF, helper text under it: `اسمك ورقمك مش بيظهروا غير لو سمحت بيهم.`
- Submit: primary, full width on mobile, `انشر الحالة`. Disabled until type, title and description are filled. While saving: spinner in the button, same width, inputs disabled.
- Validation appears under the field, not in a modal, not as a browser alert.

### 7.5 Badges and chips

- Case type chip: `bg-brand-50 text-brand-800 text-xs font-semibold rounded-full px-3 py-1`. Types: `تقويم` `حشو` `تركيبات` `خلع` `تنظيف` `علاج عصب` `أطفال` `أخرى`.
- Status badge: always text + colour, never colour alone.
  - `مفتوحة` open: `bg-success-bg text-success`
  - `تم التطابق` matched: `bg-brand-100 text-brand-800`
  - `تحت العلاج` in_treatment: `bg-warning-bg text-warning`
  - `مغلقة` closed: `bg-sunken text-muted`
- Pending request: `قيد المراجعة` on `bg-sunken text-muted`. Accepted: `مقبول` on `bg-success-bg text-success`. Rejected: `مرفوض` on `bg-danger-bg text-danger`.
- Radius full, height 24, no icons inside badges, no outlines.

### 7.6 Buttons

| Variant | Classes |
| --- | --- |
| Primary | `h-11 px-4 rounded-xl bg-brand-700 text-white text-[15px] font-semibold hover:bg-brand-800 active:bg-brand-900 disabled:opacity-50` |
| Secondary | `h-11 px-4 rounded-xl bg-surface border border-line text-ink text-[15px] font-semibold hover:bg-sunken` |
| Ghost | `h-11 px-3 rounded-xl text-brand-700 text-[15px] font-semibold hover:bg-brand-50` |
| Danger | `h-11 px-4 rounded-xl bg-danger text-white text-[15px] font-semibold hover:opacity-90` |
| Small | same colours, `h-9 px-3 rounded-xl text-sm` |

- Minimum touch target 44x44 (use `min-h-11` even on icon buttons).
- One primary button per screen region. Destructive actions never sit next to the primary one.
- Focus: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2`.
- No icon-only primary buttons without an `aria-label`.

### 7.7 Inputs

- Wrapper: label 14px 600 `text-ink` above, field, then optional helper 12px `text-muted` or error 12px `text-danger`.
- Field: `h-11 w-full rounded-xl border border-line bg-surface px-3 text-base text-ink placeholder:text-faint`.
- Focus: `focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none`.
- Error: `border-danger` plus the message, plus `aria-invalid` and `aria-describedby`.
- Textarea: `min-h-[120px] py-3 leading-[1.7] resize-none`.
- Select: same field height, chevron icon at the end, `appearance-none`.
- Never placeholder-as-label. Never a red field without a message.

### 7.8 Empty states

- Block: `mx-auto max-w-sm text-center py-8`, icon in a 56px `bg-brand-50 text-brand-700 rounded-full` circle, title 16 600, one sentence 14 `text-muted`, at most one action button.
- Arabic copy, specific and useful: `لسه مفيش حالات في مدينتك. جرّب توسّع النطاق.` with a secondary button `وسّع النطاق`.
- Never English, never "No data", never lorem, never a sad illustration.
- Matching empty states, use these exactly: feed with no areas saved, `مفيش مناطق محفوظة في بروفايلك` with the button `عدّل المناطق`; patient panel with no students nearby, `مفيش طلبة في المنطقة دي لسه` with the sentence `الطلبة اللي بيضيفوا منطقتك هيظهروا هنا.`

### 7.9 Skeletons

- `bg-sunken rounded-xl animate-pulse`, geometry identical to the real card so nothing jumps on load.
- Use skeletons for lists and cards. Spinners only inside buttons. Never a full-page spinner.

### 7.10 Toast

- Bottom centre, above the bottom nav on mobile (`bottom-20`), `bottom-6` on desktop. `max-w-sm`, `rounded-xl`, `bg-ink text-white text-sm px-4 py-3`, auto-dismiss 4s, one action max.
- `role="status" aria-live="polite"`. Errors use `role="alert"`.
- Success and error are told apart by a 4px start border (`border-s-4 border-success` / `border-danger`), not by recolouring the whole toast.

### 7.11 Avatar

- One component, one shape: `rounded-full`, `object-cover`, `bg-sunken` behind the image.
- Sizes only: 24 (chat row), 32 (top bar), 40 (case card, request row), 56 (chat header), 96 (profile page). Never a custom size.
- Fallback when there is no image: the first letter of the name, `bg-brand-100 text-brand-800`, weight 600, size proportional to the circle. Never a generic person icon, never an emoji, never a coloured random avatar.
- The anonymous poster on a case card is not an avatar: it is a 40px `bg-sunken` circle with no letter and no image.
- On a white background the circle gets a 1px `border-line`, so a pale photo does not melt into the card.

### 7.12 Stars and reviews

- Star icon: lucide `Star`, 20px. Filled `text-brand-700` when active, `text-line` outline when not. Never emoji, never a 10-star scale, never half stars in the input.
- Input: a radiogroup of five buttons, each with `aria-label` such as `3 من 5`, arrow keys move the selection, exactly one value at a time, hover previews the value.
- Display: five 16px stars, then the average to one decimal (`4.7`) and `(3 تقييم)` in `text-muted` 12px. With no reviews: `لسه مفيش تقييم`.
- Review row: no avatar. The masked author name (`منى ع.`) in 14px weight 600, the stars at 14px, the date in 12px `text-muted`, then the comment in 14px `text-body` with `leading-[1.7]`, clamped to 4 lines in a list. Separated by `border-b border-line` and `py-4`; never a card inside a card.

### 7.13 Segmented toggle

Used for `مناسب ليك` / `الكل` on the student feed. Two options, never three.

- Container: `inline-flex w-full sm:w-auto rounded-xl bg-sunken p-1`, `role="tablist"`, `aria-label` naming what it switches.
- Each segment: `flex-1 sm:flex-none h-9 px-4 rounded-lg text-sm font-semibold`, `role="tab"`, `aria-selected`.
- Active: `bg-surface text-ink shadow-[0_1px_2px_rgba(15,23,42,0.06)]`. Inactive: `text-muted hover:text-ink`.
- Focus: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2`.
- No borders on the container, no brand colour on the active segment, no counts inside the labels.

### 7.14 Section heading and divider label

For a labelled group inside a page, such as `مناسب ليك` above the feed.

- Heading: `text-[13px] font-semibold text-brand-800`, `mb-2`, `text-start`. No icon, no chip, no background.
- Divider label, for `باقي الحالات`: `mt-6 mb-2 text-[13px] font-semibold text-muted`, with a `border-t border-line pt-4` above it.
- A labelled group never gets its own tinted panel or card wrapper. The cards inside it stay exactly as they are.

### 7.15 Suggestion row (a student, for the patient)

Used in `طلبة مناسبين` on the patient's case page. One row, one student, no button.

- Container: `flex items-center gap-3 rounded-xl border border-line bg-surface p-3 min-h-11 hover:bg-sunken`, the whole row is a `Link` to `/u/:studentId`.
- Avatar 40 (see 7.11), then one column: name 14px weight 600 `text-ink`, then `{faculty} · سنة {year}` in 12px `text-muted`, then the stars at 14px with `4.8 (3 تقييم)` in 12px `text-muted`.
- Reasons: one line, 12px `text-muted`, at most two, separated by `·`, such as `بيخدم منطقتك · تقييمه 4.8`. Never a third line.
- No phone, no request button, no message button, no status badge. The row suggests; it does not act.
- Rows are separated by `gap-2` in the list, not by borders between them.


### 7.16 AI suggestion (optional, never the default)

The AI layer only ever reorders a list the app already built. It is an extra, and the screen has to look finished without it.

- Trigger: a small ghost button, `اقترحلي بالذكاء الاصطناعي` on the patient's panel, `رتّب بالذكاء الاصطناعي` on the student's feed. `h-9 px-3 rounded-xl text-sm font-semibold text-brand-700 hover:bg-brand-50`. Never the primary button on the screen.
- Loading: spinner inside the same button, same width, disabled, `aria-busy="true"`. No skeleton for the list, no full-page spinner.
- Attribution chip, once the list is reordered: `اقتراح ذكاء اصطناعي`, `bg-brand-50 text-brand-800 text-xs font-semibold rounded-full px-3 py-1`, sitting next to the section heading. It is the only place the words appear.
- Reason line: 12px `text-muted`, one line, clamped, directly under the card or the row. No prefix, no icon, no quotes.
- Fallback line, when the proxy is unavailable or over quota: `الاقتراح الذكي مش متاح دلوقتي، دي الترتيب العادي`, 12px `text-muted`, one line, `role="status"`, shown once per attempt, under the heading. Never a toast, never a red error, never a retry button.
- With no proxy configured there is no button, no chip and no fallback line. The screen is exactly the local version.
- Never: a score, a percentage, a confidence meter, a sparkle emoji, a purple gradient, a "Powered by AI" footer, or a label on a list that was not actually reordered.

---

## 8. Copy rules (Arabic)

- Modern Standard Arabic, simple and short. Egyptian flavour is allowed in empty states and toasts, never mixed inside one sentence.
- No exclamation marks. No `عزيزي المستخدم`. No marketing adjectives.
- Buttons are verbs: `انشر الحالة`, `اطلب الحالة`, `احفظ`, `ألغِ`.
- Errors say what happened and what to do: `مش قادرين نحفظ الحالة. جرّب تاني.`
- Dates and times: relative (`منذ ٣ ساعات` written with 0-9, `منذ 3 ساعات`), absolute date only on the detail page.
- No English in the UI except technical identifiers the user typed.

---

## 9. Anonymity rule (product rule, not optional)

A case post shows the poster as anonymous until they choose to reveal contact.

- Default state: every case card and case page shows `حالة مجهولة` with a neutral avatar (a 40px `bg-sunken` circle, no initial letter, no photo), no name, no phone, no link to a profile.
- `patientId` lives on the document, but the UI must not render it, derive a name from it, or expose it in the page title, meta description, share preview or notification text.
- The composer has an explicit toggle (`إظهار اسمي للطلاب`, default off). Turning it on sets `contactRevealed` and shows the name on that case only.
- After that, the patient can still hide it again from the case page. Hiding takes effect immediately on every surface.
- Contact details (phone) appear only to the student whose request was accepted, and only when `contactRevealed` is true. Never to browsing students, never on the feed.
- The patient always sees their own identity. There is no third role in this product.
- Photo uploads strip EXIF before upload.
- Any reveal action is a deliberate tap with a confirm sheet that names exactly what becomes visible.

---

## 10. Accessibility basics

- Text contrast at least 4.5:1 (`text-muted` on `bg-canvas` passes; `text-faint` is for placeholders only).
- Visible focus ring on every interactive element. Never `outline-none` without a replacement.
- Every input has a real `<label htmlFor>`. Every icon-only button has `aria-label`.
- Images: case photos get `alt` = case title plus index; decorative icons get `aria-hidden="true"`.
- Keyboard: modals trap focus and close on `Esc`; the first field is focused on open.
- Semantic landmarks: `<header>`, `<nav>`, `<main>`, `<footer>`. One `<main>` per page.
- State changes announced with `aria-live`. Form errors linked with `aria-describedby`.
- Works at 200% zoom and at 320px width without horizontal scroll.
- Respect `prefers-reduced-motion`.

---

## 11. Do's and don'ts

Do:

- Keep one column of content at 680 max and let whitespace do the work.
- Use the brand colour once per card (one chip or one button), not three times.
- Show status as Arabic text inside the badge, always.
- Reserve space for images and skeletons so the layout never jumps.
- Make the primary action obvious per screen and hide the rest behind secondary styling.
- Use real Arabic copy in every screen you build, even placeholders. Realistic sample cases: `حالة تقويم لطفل 12 سنة في المنصورة`.

Don't:

- No purple, indigo or pink gradients. No `bg-gradient-to-r` anywhere.
- No emoji as icons (no 🦷 ✅ 📍). Use lucide.
- No lorem ipsum, no `TODO`, no `Text here`, no `Lorem` in Arabic clothing.
- No centred everything: headings and body align `text-start`.
- No three equal feature cards in a row. No "Features / Pricing / Testimonials" landing page.
- No glassmorphism, no backdrop-blur panels, no floating blobs, no animated mesh backgrounds.
- No giant hero with a stock photo of a smiling dentist.
- No dark mode for now. Do not add a theme toggle.
- No component library (MUI, shadcn, Chakra, Bootstrap). Plain Tailwind on plain elements.
- No inline `style={{}}` for colour or spacing. Tokens only.
- No `!important`, no arbitrary values outside the ones named in this file.
- No fake data in the production build. Sample data lives in a clearly named file and is removed before shipping.
- No new colours, fonts, radii or shadows, even if a component "needs" one.

---

## 12. Acceptance checklist

Before you call a screen done, verify:

1. Every colour comes from the tokens above. No raw hex in components.
2. Spacing values are only 4 / 8 / 16 / 24 / 32, plus the two allowed exceptions.
3. No physical-direction utilities; only logical ones. Page reads correctly RTL at 320px and 1440px.
4. Cairo loads, body text is 16px, no size below 12px.
5. Each screen has one H1 and a single primary action.
6. Status badges show Arabic text, not just colour.
7. Anonymous cases show `حالة مجهولة` and leak no name, phone or profile link.
8. Focus rings visible, labels present, tap targets at least 44px.
9. No emoji, no gradient, no lorem, no English placeholder copy.
10. Loading uses skeletons; errors use inline messages; empty states use real Arabic sentences.
11. A ranked list shows its order and never a score, a percentage or a match number.
12. A suggestion row links to `/u/:studentId` and carries no phone number and no action button.
13. An AI-reordered list carries the `اقتراح ذكاء اصطناعي` chip, and a failed or missing proxy leaves the list in local order with one quiet Arabic line, never an error dialog.
