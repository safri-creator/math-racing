# MATH RACING v2 — Next.js + Supabase + Vercel

> Race Your Brain. Be The Champion.

This repository is being rebuilt in place as a full-stack Next.js App Router platform. The legacy React/Vite build files and legacy Supabase tables are deliberately retained during migration so the current live deployment and existing competition records are not destroyed.

## Stack
- Next.js App Router, React, TypeScript
- Tailwind CSS, Framer Motion
- Three.js, React Three Fiber, Drei
- Supabase Auth, PostgreSQL, Realtime, Storage, Edge Functions
- Recharts, XLSX, jsPDF, QRCode
- Vercel production hosting

## Visual/product direction
- Teacher live control room based on the supplied esports broadcast dashboard: left rail, live event header, top metrics, large 3D track, leaderboard/monitoring to the right, participant table and concise race controls.
- Student arena based on the supplied Neon Math Racing reference: 3D circuit as the main visual, ranking rail, large question/options panel, countdown and difficulty controls.
- Electric blue/navy/purple with neon red/green/gold accents. This is a racing game UI, not a generic admin template.

## Routes currently scaffolded
- / public racing landing
- /login, /register, /forgot-password
- /teacher, /teacher/events, /teacher/live, /teacher/questions, /teacher/students, /teacher/results, /teacher/certificates, /teacher/reports, /teacher/settings
- /student, /student/events, /student/race/[eventId], /student/history, /student/leaderboard, /student/certificates, /student/profile
- /admin Super Admin entry/dashboard

## Environment
Copy .env.example to .env.local and fill:
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY (server/Edge Function only; never NEXT_PUBLIC)
- NEXT_PUBLIC_APP_URL

## Local development
```bash
npm install
npm test
npm run typecheck
npm run dev
```
Open http://localhost:3000.

## Database migration — important
- Earlier `racing_events`, `race_players`, `race_questions`, and `race_answers` tables are legacy V1 and are retained.
- The V2 database is applied and verified on the Supabase staging project, including the additive strict-mode migration. For a fresh staging project, apply these SQL files in order:
  1. `supabase/v2_core_schema.sql`
  2. `supabase/v2_security_roles.sql`
  3. `supabase/v2_competition_rpcs.sql`
  4. `supabase/v2_question_timer.sql`
  5. `supabase/v2_platform_hardening.sql`
  6. `supabase/v2_security_execute_hardening.sql`
  7. `supabase/v2_rls_policy_completion.sql`
  8. `supabase/v2_question_options_policy_fix.sql`
  9. `supabase/v2_session_token_security.sql`
  10. `supabase/v2_event_question_workflows.sql`
  11. `supabase/v2_security_performance_cleanup.sql`
  12. `supabase/v2_operational_rpcs.sql`
  13. `supabase/v2_pause_clock_and_start_state.sql`
  14. `supabase/v2_history_event_visibility.sql`
  15. `supabase/v2_timeout_score_consistency.sql`
  16. `supabase/v2_login_rate_limit.sql`
  17. `supabase/v2_shuffled_options.sql`
  18. `supabase/v2_internal_table_policy_cleanup.sql`
  19. `supabase/v2_class_roster_write_policies.sql`\n  20. `supabase/v2_strict_mode_auto_disqualify.sql`\n  20. `supabase/v2_strict_mode_auto_disqualify.sql`
- V2 tables: profiles, schools, classes, class_members, questions, question_options, events, event_questions, competitions, competition_participants, answers, scores, race_sessions, activity_logs, anti_cheat_logs, certificates, certificate_templates, notifications, app_settings, login_attempts and race_question_states.
- Supabase staging has RLS enabled on all 21 public tables, with no public table left without RLS. Realtime is enabled for events, competitions, participants and notifications.
- Edge Functions deployed to staging: `login-with-identifier` (JWT verification disabled intentionally because this is the login endpoint; failed attempts are rate-limited) and `manage-students` (JWT required; role and ownership are checked server-side; demo seed actions are staging-only).
- The demo event action creates a teacher-owned test class, one waiting competition and 20 server-imported questions across TURBO, ATRAKSI and KECEPATAN. A separate staging-only action creates/resets ten demo student accounts.
- Do not run V2 migrations against production until staging acceptance tests pass. Back up before production cutover. Legacy V1 tables are not dropped.
- Public signup always creates the student role; user metadata cannot self-assign teacher or super-admin.

## Staging deployment
- Staging URL: https://math-racing-staging-zaenalersaf01-7746.vercel.app
- Vercel project: `math-racing-staging`; project ID: `prj_OLYpUqGkmaYFgzQeHhrnHrAGJPjR`.
- Supabase project: `math-racing-staging`; project ref: `tipwlnnvijrkffehxrma`.
- Supabase Auth URL Configuration must be set manually before account registration: Site URL = `https://math-racing-staging-zaenalersaf01-7746.vercel.app`; add `https://math-racing-staging-zaenalersaf01-7746.vercel.app/auth/callback` to Additional Redirect URLs.
- Vercel already has the staging Supabase URL, publishable key and `NEXT_PUBLIC_APP_URL` for its Preview builds. GitHub Actions automatically runs tests, TypeScript and production build. Same-repository PRs, `main` pushes, and manual workflow runs deploy to Vercel's standard Preview target after validation. Add a GitHub repository secret named `VERCEL_TOKEN` to enable the deployment job. This project has no Vercel custom `staging` environment, so the workflow deliberately uses the supported Preview target.

## First Super Admin bootstrap

After applying all V2 migrations on staging, register and verify the trusted owner's email through `/register`. In `supabase/v2_bootstrap_first_super_admin.sql`, replace `REPLACE-WITH-OWNER-EMAIL` with that exact email, then run the script once in the staging SQL Editor. The script looks up the Auth UUID internally, refuses to run if a Super Admin already exists, and never exposes a privileged role selector through public registration. This explicit one-time action is the only initial role bootstrap. All later teacher promotions must use the authenticated Super Admin screen/RPC. Never accept `role` from public registration metadata.

## Deploy the Supabase Edge Function
The teacher bulk account page uses `manage-students`. After linking the correct Supabase project with the Supabase CLI, deploy it and set secrets:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
supabase functions deploy manage-students
supabase functions deploy login-with-identifier
```

The ten demo accounts and demo competition actions are hard-restricted by the Edge Function to the staging Supabase project URL; they are not enabled by a client-side environment flag. Never place the service-role key in `.env` variables prefixed with `NEXT_PUBLIC_`, in frontend code, or in GitHub source.

## Deployment
Connect this repository to Vercel and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_APP_URL` in the Vercel project. For GitHub Actions Vercel deployment, add repository variable `VERCEL_DEPLOY_ENABLED=true`, variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`, and secret `VERCEL_TOKEN`. The workflow runs automated security/schema smoke tests, TypeScript checking, and a production build; the Vercel job runs only when enabled. Vercel builds the Next.js App Router project from the repository root.

## Security
- Service role key is server-only.
- All role decisions must be enforced server-side and by RLS, not by hidden frontend links.
- Answer correctness must not be exposed to student clients.
- In strict mode, tab/page hiding, focus loss, copy/paste, and required-fullscreen exit automatically disqualify the active rider and revoke the gameplay session. This is limited to signals visible in the current browser; it cannot detect a separate phone/device or guarantee that external AI use is blocked.
- One active race session per participant is enforced by the V2 schema.
- Production migrations need backups, staging verification, and policy review.

## Implementation status
The repository now includes the Next.js V2 app shell, role-protected teacher/student/admin layouts, the 3D racing arena (including a fallen-bike state after strict-mode disqualification), teacher live control room, student gameplay, event creation with per-level quotas/timers, question CRUD and Excel/CSV import, scoped leaderboard RPC, server-timed questions, one active race session token, anti-cheat signal logging, XLSX/CSV/PDF reports, PDF certificates with QR verification, username/email login Edge Function, and an initial Super Admin bootstrap script. CI has passed on earlier commits; always check the latest GitHub Actions run after changes.

This does **not** prove production readiness. The V2 SQL files must still be applied and tested on your Supabase staging project; `manage-students` must be deployed as an Edge Function; Vercel variables and secrets must be configured; and the full multi-account classroom flow must pass before production cutover. No real Supabase or Vercel account was accessed from this repository workflow.

### Immersive student race cockpit

The student race route now uses a fixed, viewport-filling game layout: the 3D arena remains visible behind the HUD, the three difficulty/action controls stay anchored at the bottom (not draggable), and question choices appear in a compact overlay without navigating away from the track. A persistent fullscreen control is available before the first question. Answer outcomes are connected to motorcycle action cues (Turbo burst, Atraksi stunt, Kecepatan burst, and a skid response for incorrect answers).

The 3D scene has been upgraded from primitive placeholder bikes to a more detailed motorcycle/rider silhouette, a longer two-lane circuit, illuminated track edges, stadium lighting, a start grid, finish gantry, and a camera that follows the leading rider. These are procedural Three.js models and effects, not imported photorealistic motorcycle assets. Validate visual quality and frame rate on the actual student devices before classroom use.

### Multi-rider broadcast layout
The 3D race scene supports five lateral lane slots and two staggered depth rows for up to ten visible participants. Teacher Live Race includes a browser fullscreen broadcast mode with a live indicator, rider nameplates and a compact top-five overlay. Fullscreen presentation and multi-device concurrency still require browser/device acceptance testing; this is not a claim of ten-client load-test completion.
