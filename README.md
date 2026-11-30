# MATH RACING — 3D Mathematics Motorcycle Race

A React 18 + Vite + Three.js / React Three Fiber + Supabase application. The race arena is rendered as a real-time 3D scene with two parallel tracks, 3D motorcycles and riders, stadium geometry, lighting, shadows, and racer positions driven by Supabase participant progress.

## Locked product requirements

- **Visual: true 3D**, not 2.5D, emoji lanes, or a CSS-only race animation.
- Two parallel racing tracks in a 3D stadium.
- Teacher creates events, race codes, questions, and monitors participants.
- Students join using name, class, school, and race code.
- Participant progress from the database drives the 3D motorcycle positions.
- Live teacher dashboard, leaderboard, violation monitoring, recovery audit, and Excel export.
- Strict fullscreen / focus-event anti-cheat with server-side answer validation.
- GitHub Pages frontend; Supabase database, authentication, realtime, and RPC.

## Stack

- React 18, Vite 5
- Three.js 0.170, @react-three/fiber 8, @react-three/drei 9
- Supabase JS 2
- SheetJS (xlsx) for Excel export

## Supabase setup

Create a Supabase project, then run the SQL files in this exact order in SQL Editor:

1. `supabase/schema.sql` — base tables, policies, and core RPC functions.
2. `supabase/anti_cheat.sql` — participant session tokens and violation reporting.
3. `supabase/locked_exam.sql` — sequential server-timed questions and teacher recovery.
4. `supabase/strategy_mode.sql` — Strategy Mode settings, quotas, server-timed category questions, teacher start, student event info, and teacher question review RPCs.
5. `supabase/student_accounts.sql` — email-based student accounts, account-linked race identities, profile sync, and authenticated `join_race(p_code)`.

Do not run the base schema repeatedly on a populated production database unless you have reviewed the migration effects. Back up the database before applying changes to an existing live project.

Enable the `race_players` table in the `supabase_realtime` publication if the teacher dashboard should receive database change events. The dashboard also refreshes periodically as a fallback.

Create the teacher account in Supabase Authentication. Keep public teacher sign-up disabled for production and ensure teacher data access is protected by RLS and teacher ownership checks.

## Student accounts and teacher provisioning

- Students register once with name, email, password, class, and school, then sign in with email/password before entering a race code.
- The account email/user ID is the participant identity. A returning student is reconnected to the existing event participant row; progress and answers are retained.
- Teachers can create individual/bulk student accounts from the app. Bulk format: `name | email | class | school`, one student per line.
- Five test accounts can be provisioned from the teacher account-management screen. Their generated passwords are shown once; save them securely and change them after testing.
- The teacher provisioning endpoint is `supabase/functions/manage-students/index.ts`. Deploy it with the Supabase CLI:
  `supabase functions deploy manage-students`.
- The Edge Function uses Supabase's server-side `SUPABASE_SERVICE_ROLE_KEY` environment secret. Never add that key to GitHub Pages, frontend code, or any `VITE_*` variable.
- The migration automatically grants account-provisioning access to users who already own an event. If the teacher has no event yet, an administrator must grant access in SQL:
  `insert into public.teacher_access(user_id) values ('TEACHER_AUTH_USER_UUID') on conflict do nothing;`
- For self-registration, Supabase Auth email confirmation may be enabled. If enabled, students must verify their email before logging in. Test accounts created by the teacher are pre-confirmed and do not require mailbox access.

## Local development

Install Node.js 20 or newer.

Create `.env.local` in the repository root:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Then run:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Never put a Supabase service-role key in frontend code, GitHub Pages variables, or any `VITE_*` variable. The anon/publishable key is intended for browser use; database security must be enforced by RLS and carefully scoped RPC functions.

## GitHub Pages deployment

The workflow at `.github/workflows/deploy.yml` builds the Vite app and deploys `dist` to GitHub Pages on every push to `main`.

In repository **Settings → Secrets and variables → Actions**, add either repository Variables or Secrets:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Then set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The workflow intentionally stops before deployment if either Supabase setting is missing.

Vite is configured with `base: '/math-racing/'`, matching the project Pages URL:
`https://safri-creator.github.io/math-racing/`.

## 3D arena implementation

`src/Race3D.jsx` contains the shared 3D arena used by both the student view and teacher dashboard. Motorcycles and riders are built from Three.js geometry, so the scene does not depend on a remote model download to render. Two track surfaces, barriers, stadium seating, finish line, lights, shadows, and name/progress labels are rendered in WebGL.

The teacher dashboard passes the live `race_players` rows to the arena. The student view passes the authenticated participant state. Progress maps to the motorcycle's world-space position between start and finish. A disqualified rider is visually marked as DNF.

## Classroom acceptance test

Before using this in a real class, test on the actual laptops/phones and browsers that students will use:

1. Open the published URL and confirm the home page loads without a blank screen.
2. Log in as a teacher; confirm only that teacher's events are visible.
3. Create an event and add at least five questions.
4. Open the event dashboard and verify the two 3D tracks and 3D motorcycles render.
5. Join from two separate student browsers using the event code.
6. Start the event as teacher; both students should leave the lobby.
7. Submit correct and incorrect answers; verify the server saves them and the 3D bikes move according to updated progress.
8. Verify leaderboard, student status, and Excel export.
9. Test fullscreen exit and tab switching; verify the violation is recorded and the server changes participant status according to the configured strict policy.
10. Test teacher recovery and confirm the recovery reason is audited and previously saved answers remain intact.
11. Refresh the teacher dashboard and verify the records remain consistent.

## Security and browser limitations

Fullscreen and browser focus events are deterrents and audit signals, not an unbreakable lockdown. A normal website cannot reliably detect AI use on a second device, prevent every operating-system overlay, or guarantee that a final event reaches the server after a force-close or network loss. For high-stakes assessment, supervise devices or use a managed kiosk/lockdown browser.

Never expose the Supabase service-role key in the browser. Review all RLS policies and SECURITY DEFINER RPC functions before public rollout. Test recovery, duplicate submission, unauthorized event access, and participant-token handling against the actual Supabase project.

## Current implementation boundary

The 3D arena is connected to participant progress in the application. The latest GitHub Actions build and deployment passed. The actual Supabase migration sequence and classroom acceptance tests above must still be completed against the live project before it can honestly be called production-ready. A successful commit or a rendered 3D scene alone does not prove that every database policy, browser, device, and multiplayer workflow works correctly.
