# Copilot / AI agent instructions (concise)

This file contains pragmatic, repository-specific guidance to help an AI coding agent be immediately productive.

- **Big picture:** Single-page React + TypeScript app built with Vite. Auth and data persistence use Supabase (client in `src/supabaseClient.ts`). UI is small, component-driven; routing is handled inside `App.tsx` with role-based rendering (patient vs clinic/admin).

- **Key files to read first:** `src/supabaseClient.ts`, `src/App.tsx`, `src/assets/components/LoginForm.tsx`, `src/assets/components/RegistrationForm.tsx`, `src/pages/*` (HomePage/AdminHomePage/JoinClinicPage). Tests live under `src/**/__tests__` to see usage patterns.

- **Auth & data flow conventions:**
  - Use Supabase Auth for credentials. Examples: `supabase.auth.signInWithPassword(...)` and `supabase.auth.signUp(...)` (see `LoginForm.tsx` and `RegistrationForm.tsx`).
  - Auth user ID (returned by Supabase) is the canonical link to the app's `users` table — do NOT store raw passwords in the database. Code expects `authData.user.id` to be used as `id` in `users`.
  - There are two main backend tables used directly: `users` (patients) and `clinic` (clinics). Clinic table uses a column named `clinic-name`.
  - Phone numbers: clinics store `phone_number` as numeric; front-end sometimes converts strings to integers before upsert.
  - Roles: expect `'patient'`, `'clinic'`, and `'admin'` as role values — App renders pages by `user.role` in `src/App.tsx`.

- **UI / i18n:** App uses RTL layout and Hebrew strings (many components include `dir="rtl"`). Preserve `dir` attributes and existing Hebrew copy when modifying UIs.

- **Component patterns:**
  - Forms are controlled components using `useState` with a shared `handleInputChange(field, value)` helper.
  - Components use `onSuccess` / `onError` callbacks (e.g., `RegistrationForm` and `LoginForm`) — prefer this pattern rather than introducing global state unless necessary.
  - Loading state: components set `loading` boolean to disable inputs and show progress text.

- **Testing & dev workflow:**
  - Run dev server: `npm run dev` (Vite). Build: `npm run build` (runs `tsc -b && vite build`).
  - Unit/UI tests: uses Vitest + Testing Library. Commands: `npm run test`, `npm run test:ui` (Vitest UI), `npm run test:coverage`.
  - Tests assume a DOM environment (jsdom). Look at `test/setup.ts` for any global test setup.

- **Env / secrets:**
  - Supabase keys come from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `src/supabaseClient.ts`). Do not hardcode secrets — use `.env` or CI secrets.

- **Coding guidelines for AI edits:**
  - Keep changes minimal and consistent with existing style (functional React components, TypeScript types). Prefer small, focused PRs.
  - When touching auth flows, mirror the existing 2-step pattern: 1) Supabase auth action, 2) read/insert/ upsert to `users` or `clinic` table as appropriate.
  - Preserve column names as used in queries (`clinic-name`, `phone_number`) to avoid DB mismatches.
  - Avoid adding new global state managers (Redux, context) unless asked — app is intentionally small and local-state driven.

- **Where to add tests:** Follow existing tests under `src/**/__tests__`. Use Testing Library patterns already present (see `LoginForm.test.tsx` and `RegistrationForm.test.tsx`). Use `vitest` and `@testing-library/react`.

- **Common fixes and gotchas to watch for:**
  - Missing env vars will break `supabaseClient` (ensure `undefined` checks).
  - Do not store passwords in DB tables; if a test or change appears to add a password column, question it.
  - Keep Hebrew/RTL UI behavior intact (labels, placeholders, `dir` attributes).

- **Where to look for more context:**
  - App entry: `src/main.tsx` and `src/App.tsx`.
  - Supabase schema hints: `supabase/seed.sql` and `supabase/hide_password.sql`.
  - Tests: `src/assets/components/__tests__` and `src/pages/__tests__`.

If any guidance is unclear or you want me to expand examples or merge this into an existing instruction file, tell me which sections to expand.```}```.__EOF__