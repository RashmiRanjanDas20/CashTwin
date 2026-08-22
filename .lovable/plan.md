# CashTwin — Fork Independence Analysis & Separation Plan

No files were changed. This is analysis only.

## 1. Can a fork reach my backend?

**Yes — the database, today.** `.env` is *tracked in git* (it is not listed in `.gitignore`, and `git ls-files` confirms it is committed). It contains:

- `VITE_SUPABASE_URL` / `SUPABASE_URL` — your Lovable Cloud (Supabase) project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_PUBLISHABLE_KEY` — your publishable key
- `VITE_SUPABASE_PROJECT_ID` / `SUPABASE_PROJECT_ID`

So anyone who clones and runs the repo gets an app pointed at **your** backend. Concretely they could: sign up new auth users in your project, create businesses and import financial rows, consume your storage/bandwidth/row quota, and run auth emails. They **cannot** read or edit your business data — every table is protected by RLS scoped to `business_members`, and the publishable key carries no elevated rights. The service-role key and DB password are not in the repo.

**Gemini: no.** `GEMINI_API_KEY` is only read at runtime inside `src/lib/ask/gemini.server.ts` via `process.env`, and it lives as a Lovable Cloud secret — it is not in `.env` and not in git. A fork will simply see "Ask CashTwin is not configured yet" until they add their own key. Zero exposure of your Gemini usage or billing.

## 2. Can a fork affect my Lovable project / repo / deployment?

No. A fork is a separate repo and a separate deploy target. They have no Lovable workspace access, no push access to your repo unless you grant it, and no way to trigger builds or redeploys of your app. The only shared surface is the Supabase project reachable through the committed `.env`.

## 3. Do the specific files you named cause coupling?

| File | Couples the fork to you? |
|---|---|
| `.env` (tracked) | **Yes** — this is the entire problem. |
| `supabase/config.toml` | Contains your project ref; only matters if they run the Supabase CLI. Cosmetic but should be changed. |
| `.lovable/project.json` | Points at your Lovable project record; harmless but should be removed from their copy. |
| `src/server.ts` | No. Generic SSR entry, no identifiers. |
| `src/lib/ask/gemini.server.ts` | No. Reads the key from env at call time; no key or endpoint tied to you. |
| `src/integrations/supabase/*` | No hardcoded values — all read from env. |
| `supabase/migrations/*` | Safe and useful: it is the full schema + RLS, so the teammates can stand up their own database from it. |

## 4. Exact changes for a 100% independent copy

Done in **their** repo, not yours:

1. **Stop shipping your credentials.** Add `.env` to `.gitignore` and untrack it (`git rm --cached .env`), then commit a placeholder `.env.example` with empty values for `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_ID`.
   Note: history rewriting is optional here — your publishable key is a public-by-design key, but see step 6.
2. **Their own Supabase project.** Create one, run every file in `supabase/migrations/` in timestamp order against it, and enable email auth (plus Google if they want it).
3. **Their own env values.** Fill their `.env` locally and set the same vars in their hosting provider.
4. **Their own Gemini key.** Set `GEMINI_API_KEY` as a server-side secret in their host. Never in `.env` committed to git, never in client code.
5. **Drop your project identifiers.** Replace `project_id` in `supabase/config.toml` with their ref; delete `.lovable/project.json`.
6. **Optional hardening for you.** After the handoff, rotate the publishable key on your Lovable Cloud project so the copy that already sits in git history stops resolving. Everything else about your project keeps working.

## 5. Can this be done without touching my project?

Yes. The clean route: create the teammates' GitHub repo from a **sanitized copy** of the source (either push a fresh branch/repo with `.env` removed and `.gitignore` updated, or let them fork and apply steps 1–5 immediately on their side before running it). Your Lovable project, its Cloud backend, its Gemini secret, and the deployed app are untouched and keep running exactly as they do now.

## Recommended handoff order

```text
1. Teammates create their Supabase project
2. Apply supabase/migrations/* in order
3. Clone sanitized repo -> add their .env + GEMINI_API_KEY
4. Run locally, verify signup + Excel import + Ask CashTwin
5. You rotate your publishable key
```

If you want, I can prepare the sanitized-repo changes (gitignore, `.env.example`, a SETUP.md for teammates) as a separate step — that would edit your repo, so say the word first.
