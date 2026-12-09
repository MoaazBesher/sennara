<!-- Paste everything below this line into Antigravity, in the empty project folder. -->

You are building "Sennara" (سِنّارة), a web app for a dental case marketplace. Patients post dental cases, dental students browse them and request to take one, and a supervising doctor approves. The UI is Arabic and RTL. All code, file names, variables and comments are in English.

## Read before you write anything

Three files sit in the project root. Read all three completely before you create or edit any file:

- `DESIGN.md` - the design system: colour tokens, Cairo type scale, spacing, components, RTL rules, do's and don'ts.
- `DATA-MODEL.md` - the Firestore model, indexes and client conventions.
- `firestore.rules` - the security rules the app has to satisfy.

If one of them is missing, stop and ask me. Do not invent colours, spacing, components, collections or fields. DESIGN.md is binding: where it says no gradients, no emoji icons, no component library, that is a hard rule, not a preference. Never edit `firestore.rules` or `DATA-MODEL.md` yourself.

## Scope of this step

Scaffold the project and build the foundation plus three pages: landing, login, register. Nothing else. No feed, no case composer, no case detail page, no chat, no dashboard content. Do not create Firestore collections by hand and do not deploy anything.

## Stack and setup

1. Create a Vite React project named `sennara-web` in the current folder. JavaScript, not TypeScript.
2. Vite needs Node 20.19 or newer. Run `node -v` first and tell me if it is older.
3. Install exactly these packages:

```
npm install firebase react-router-dom lucide-react
npm install -D tailwindcss @tailwindcss/vite
```

Tailwind v4 is current. Do not install `postcss` or `autoprefixer`, and do not run `npx tailwindcss init`. Do not add a UI library (no MUI, shadcn, Chakra, Bootstrap), no second icon set, no form library, no state manager, no CSS-in-JS.

4. `vite.config.js`: add the `@tailwindcss/vite` plugin to `plugins`.
5. `src/index.css`: begin with `@import "tailwindcss";` then paste the `@theme` block from DESIGN.md section 2 exactly as written. Add the base layer after it:

```css
@layer base {
  html { font-family: var(--font-sans); }
  body { background: var(--color-canvas); color: var(--color-body); }
  h1, h2, h3, h4 { color: var(--color-ink); }
}
```

6. `index.html`: `<html lang="ar" dir="rtl">`, title `سِنّارة`, the three Cairo font link tags from DESIGN.md section 3, and `<meta name="theme-color" content="#0E7490" />`.
7. Delete the Vite demo: `src/App.css`, `src/assets/react.svg`, the counter, the default `index.css` contents, and the favicon reference that points at `vite.svg`.

## Environment variables

Create `.env` and `.env.example`. Both contain these keys, empty in `.env.example`:

```
VITE_FB_API_KEY=
VITE_FB_AUTH_DOMAIN=
VITE_FB_PROJECT_ID=
VITE_FB_STORAGE_BUCKET=
VITE_FB_MESSAGING_SENDER_ID=
VITE_FB_APP_ID=
```

Leave `.env` empty. I will paste the real values. Add `.env` to `.gitignore`. Never hardcode a key, and never ask me for the values.

## Files to create

**`src/lib/firebase.js`**
Initialize Firebase once from `import.meta.env` and export `app`, `auth`, `db`. Before initializing, check every `VITE_FB_*` key; if one is missing, throw an `Error` that names the missing keys, so the app fails loudly instead of rendering a blank screen.

**`src/lib/constants.js`**
`CASE_TYPES`, `CASE_STATUSES` and `CITIES` from DATA-MODEL.md sections 4 and 11, as arrays of `{ value, label }` with the Arabic label. `CITIES` is the fixed list from section 11.

**`src/context/AuthContext.jsx`**
Provider plus a `useAuth()` hook. State: `user` (Firebase user or null), `profile` (`users/{uid}` document or null), `role`, `loading`, `error`.

- `signUp({ email, password, name, phone, city, role, university, faculty, year })`:
  create the auth user, set `displayName`, then write `users/{uid}` with exactly these fields: `role`, `name`, `phone`, `city`, `isAnonymousDefault: true`, `createdAt`, `updatedAt` (both `serverTimestamp()`). Then, if `role === 'student'`, write `studentProfiles/{uid}` with exactly: `uid`, `name`, `university`, `faculty`, `year`, `requiredCaseTypes: []`, `completedCases: 0`, `ratingAvg: 0`, `ratingCount: 0`, `createdAt`, `updatedAt`.
  Write the `users` document before the student profile: the rules read the role from it. If the profile write fails, sign the user out and surface the error; never leave a half-created account.
- `signIn(email, password)`, `signOut()`.
- Subscribe with `onAuthStateChanged`, clean up on unmount, and load the `users/{uid}` document when a user appears.
- One function maps Firebase auth error codes to short Arabic messages, for example `auth/email-already-in-use` -> `الإيميل ده مستخدم بالفعل`, `auth/invalid-credential` -> `الإيميل أو الباسورد غلط`, `auth/weak-password` -> `الباسورد لازم 6 حروف على الأقل`, `auth/network-request-failed` -> `في مشكلة في الاتصال. جرّب تاني.`. No English error text reaches the UI.

**`src/components/`** (only what these pages need)
`Button.jsx`, `TextField.jsx`, `SelectField.jsx`, `Logo.jsx` (the wordmark `سِنّارة`, text only, no icon), `Spinner.jsx`, `FormError.jsx`. Build each to the spec in DESIGN.md section 7. Props for controls: `label`, `error`, `helper`, `disabled`, `dir`. No extra variants, no extra props.

**`src/components/ProtectedRoute.jsx`**
Redirect to `/login` when there is no user, show a skeleton block while auth is loading.

**`src/pages/Landing.jsx`** (`/`)
One H1, one short paragraph about what Sennara is, two buttons: `سجّل كطالب` and `انشر حالة`, both going to `/register` with the role preselected through router state. Below them a numbered list of three steps in Arabic (an ordered list, not three cards): post the case, a student requests it, the doctor approves. One line states the anonymity rule: the patient's name stays hidden until they reveal it.

**`src/pages/Login.jsx`** (`/login`)
Email and password, submit button, inline error above the button, loading state on the button, a link to `/register`. On success go to `/dashboard`.

**`src/pages/Register.jsx`** (`/register`)
Role switch first: `طالب` and `مريض` as two large radio-style buttons, preselected from router state when present. Then name, phone (`dir="ltr"`), city select from `CITIES`, email, password, confirm password. When the role is student, also university, faculty and a year select (1 to 6). Validate on the client before submitting: phone matches `^\+[1-9][0-9]{7,14}$`, password at least 6 characters, the two passwords match. Show each error under its own field. On success go to `/dashboard`.

**`src/pages/Dashboard.jsx`** (`/dashboard`)
Protected placeholder. One H2 `لوحة التحكم`, one paragraph `الحالات هتظهر هنا قريبًا`, a secondary button `تسجيل الخروج`. No cards, no feed.

**`src/App.jsx`**
`BrowserRouter` and routes for `/`, `/login`, `/register`, `/dashboard`, plus a catch-all that redirects to `/`.

## Rules while writing the UI

- RTL: logical utilities only (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`). Never `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `text-left`.
- Mobile first. It has to look right at 360px and at 1440px. No bottom nav in this step.
- Every colour, radius, shadow and spacing value comes from DESIGN.md. No raw hex in components, no inline `style` for colour or spacing.
- Cairo only. Body text 16px, nothing below 12px.
- Every input has a real `<label>`. Icon-only buttons need `aria-label`. Focus rings are never removed.
- Real Arabic copy everywhere. No lorem, no `TODO`, no English placeholder text, no emoji used as an icon.
- No gradients, no glassmorphism, no animated background, no dark mode, no three-feature-cards section, no centred hero with a stock photo.

## Definition of done

- `npm run dev` starts with no errors and a clean console.
- `/` renders the landing page. `/register` creates a real account in Firebase. `/login` signs in. `/dashboard` redirects to `/login` when signed out.
- No files created beyond the ones named here, plus `package.json`, `vite.config.js`, `index.html`, `.env`, `.env.example`, `.gitignore`, `src/main.jsx`, `src/index.css`.
- Then report: the file tree, the full content of `src/lib/firebase.js` and `src/context/AuthContext.jsx`, and any error you could not fix. Stop there. Do not start the next feature.
