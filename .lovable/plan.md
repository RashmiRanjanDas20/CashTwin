# CashTwin — Public/Team Repo Sanitization: Verification

Analysis only. No files were changed.

## Verdict on your plan

Your 8 steps are correct as far as they go, but they are **not sufficient**. Three real gaps were found by inspecting the repo.

## A. Is it enough for independence?

Almost. With your steps done, a teammate's copy would no longer point at your Supabase project or your Gemini key. But these remain:

1. **Google sign-in goes through the Lovable auth broker.** `src/routes/auth.tsx` calls `lovable.auth.signInWithOAuth("google", ...)` from `src/integrations/lovable/index.ts` (`@lovable.dev/cloud-auth-js`). That broker is tied to Lovable, not to their Supabase project. In their copy Google sign-in will not work until they either replace it with `supabase.auth.signInWithOAuth` configured in their own project, or drop Google and keep email/password. It cannot consume your resources or read your data, but it is a broken feature, not an independent one.
2. **Your public URLs are hardcoded** as `https://cashtwin.lovable.app` in `src/routes/index.tsx`, `src/routes/auth.tsx` (canonical + og:url), `src/routes/sitemap[.]xml.ts`, and `public/robots.txt`. Harmless to you functionally, but their deployment would advertise your domain in canonical tags and sitemap — bad for both sides' SEO. Replace with their domain or an env-driven base URL.
3. **`.env` is currently tracked in git** (confirmed via `git ls-files`). Adding it to `.gitignore` alone does nothing for an already-tracked file — the copy must also untrack it (`git rm --cached .env`), and if they branch off your existing history, your URL and publishable key remain visible in past commits. A fresh repo with no history is the clean route.

Note: the file you named is actually `src/lib/ask/gemini.server.ts` (not `askGemini.server.ts`). It is fine as-is — it reads `process.env["GEMINI_API_KEY"]` inside the function, no key or account reference in code.

## B. Other files with references to your infrastructure

| File | Contains | Action |
|---|---|---|
| `.env` (tracked) | your Supabase URL, project id, publishable key | remove + untrack, ship `.env.example` |
| `supabase/config.toml` | `project_id = "poywgz..."` | placeholder, as you planned |
| `.lovable/project.json` | Lovable template/revision record | delete, as you planned |
| `.lovable/plan.md` | tracked planning notes that quote your project details | delete from the public copy |
| `src/routes/index.tsx`, `src/routes/auth.tsx`, `src/routes/sitemap[.]xml.ts`, `public/robots.txt` | `cashtwin.lovable.app` | replace with their domain |
| `AGENTS.md`, `bunfig.toml`, `vite.config.ts`, `package.json` | mention Lovable packages/tooling only — no identifiers | keep (see E) |
| `src/lib/lovable-error-reporting.ts` | calls optional `window.__lovableEvents` hooks | keep; no-ops outside the Lovable editor, sends nothing anywhere |
| `tsconfig.tsbuildinfo` | build cache, no secrets | ideally gitignore it |

No service-role key and no database password exist anywhere in the repo — correct and important.

## C. Effect on your current project

None. Removing `.env` and `.lovable/project.json` **in the separate copy only** has zero effect on your Lovable-synced repo, your Cloud backend, or the deployed app. The only caution: do not perform these deletions in your own working repo.

## D. Are the migrations complete?

`supabase/migrations/` has 15 files covering tables, RLS policies, grants, functions and triggers — that is the full schema and it is enough to recreate the database structure. It does **not** cover Supabase project-level settings, which teammates must configure by hand in their own project:

- enable Email auth provider (and confirm-email preference)
- enable + configure the Google provider with their own OAuth client, if they keep Google sign-in
- Site URL and redirect URLs for their domain
- `GEMINI_API_KEY` as a server-side env var/secret on their host

No storage buckets, edge functions or cron jobs are used, so nothing else is missing.

## E. Do server/runtime files auto-connect to your environment?

- `src/server.ts` — generic SSR error wrapper. No identifiers, no connection.
- `vite.config.ts` — uses `@lovable.dev/vite-tanstack-config`, a public npm build preset. It configures Vite/Nitro only; it does not phone home or bind to your project. Safe to keep; can be swapped for plain TanStack Start config later if they want zero Lovable packages.
- `src/lib/ask/gemini.server.ts` — env-driven, safe.
- `src/integrations/supabase/*` — all env-driven, no hardcoded values.
- `src/integrations/lovable/index.ts` — the one genuine coupling, via the Google OAuth broker (see A.1).

Nothing in their copy would reach your Cloud backend once `.env` is replaced.

## F. SAFE TO MAKE PUBLIC — final checklist

**Must be present**
- Full `src/`, `public/`, `package.json`, `bun.lock`, `tsconfig.json`, `vite.config.ts`, `components.json`, `eslint.config.js`
- `supabase/migrations/` (all 15 files, run in timestamp order)
- `supabase/config.toml` with `project_id = "YOUR_SUPABASE_PROJECT_ID"`
- `.env.example` with empty placeholders for: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_ID`, `GEMINI_API_KEY`
- `.gitignore` containing `.env` and `tsconfig.tsbuildinfo`
- `SETUP.md`: create Supabase project → run migrations → enable email auth (+ Google if kept) → fill `.env` → set `GEMINI_API_KEY` server-side → replace the `cashtwin.lovable.app` URLs → `bun install && bun run dev`

**Must NOT be present**
- `.env` (not in the working tree and not in git history)
- `.lovable/` (both `project.json` and `plan.md`)
- Any occurrence of `poywgzdamixbdkxnuxkg` or `*.supabase.co` belonging to you
- Any `cashtwin.lovable.app` URL left in `index.tsx`, `auth.tsx`, `sitemap[.]xml.ts`, `robots.txt`
- Any Gemini key, service-role key or DB password, in code, docs or history
- Working Google sign-in claims — either rewire it to their Supabase OAuth or note it as disabled

**Recommended after handoff**
- Rotate your Supabase publishable key so the value already in git history stops resolving.

## If you want me to prepare this

I can produce the sanitized set (`.gitignore` entry, `.env.example`, `SETUP.md`, config placeholder, URL de-hardcoding) as an explicit next step — that edits your repo, so only on your say-so.
