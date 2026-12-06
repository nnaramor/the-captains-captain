# The Captain's Captain

Invite-only app for a small group of USTA league friends: captaining (rosters, schedules, availability,
lineups with rating-rule validation, scores), notes and ratings on everyone we play with or against,
and casual play sessions (quads and multi-court practice, tennis or pickleball). Mobile-first.

Next.js 16 (App Router) · Tailwind 4 · Supabase (Postgres + RLS, magic-link auth).
Plan and phases: [`docs/PLAN.md`](docs/PLAN.md).

## Run locally

Needs Node 20+ and Docker.

```bash
npm install
npx supabase start                 # Postgres, Auth, and a mail catcher at http://127.0.0.1:54324
cp .env.example .env.local         # fill in from `npx supabase status`
npm run seed                       # demo season; `-- --reset` wipes app tables first
npm run dev                        # http://localhost:3000
```

Sign in as `captain@example.com` (admin, captain of both teams) or `player@example.com` (a regular
player). Sign-in emails land in the local mail catcher; use the link or the 6-digit code.

## Checks

```bash
npm test            # domain logic: rules, ratings, scheduler, quads, CSV, scores, time zones
npm run typecheck
npm run e2e         # browser walkthrough against a freshly seeded local stack with `npm run dev` running
```

## Deploying (hosted Supabase + Vercel or similar)

1. Create a Supabase project. Link it and push the schema: `npx supabase link` then `npx supabase db push`.
2. In Supabase **Auth → Sign In / Providers**, turn off "Allow new users to sign up". The app also
   signs in with `shouldCreateUser: false`, so an uninvited email can't create an account either way.
3. In **Auth → URL Configuration**, set Site URL to your deployment and add `https://<your-domain>/**`
   to redirect URLs.
4. In **Auth → Email Templates**, paste `supabase/templates/magic_link.html` and `invite.html`
   (the local config uses them automatically; hosted projects need them pasted). They send links to
   `/auth/confirm?token_hash=…`, which works even when the email opens in a different browser,
   and include the 6-digit code for phones.
5. Set the env vars from `.env.example` on the host. `SUPABASE_SECRET_KEY` is server-only.
6. Create yourself as the first admin (with `.env.local` pointing at the hosted project):
   `npm run make-admin -- you@example.com "Your Name" M`. Invite everyone else from the Admin tab.

## Layout

- `supabase/migrations` — schema, RLS policies, `save_line_score` RPC (atomic score + history), views.
- `src/lib/domain` — pure, tested logic: `rules.ts` (lineup validation), `ratings.ts`, `scheduler.ts`
  (practice rounds), `quads.ts`, `csv.ts`, `score.ts`, `time.ts`.
- `src/app/(app)` — screens and server actions. `src/proxy.ts` refreshes sessions and gates routes.
- `scripts/seed.ts` — demo data. `e2e/` — Playwright walkthrough scripts.
