# cutONE

cutONE is a Mac desktop app built with Swift (window, menus, glass, file panels, local server) and an existing React/Next.js web app for its screens.

## Requirements

- macOS 13+
- Xcode
- Node 24
- pnpm

## Build

On a Mac, run:

```bash
pnpm mac
```

This runs `mac/build.sh`, which:
1. Installs frontend dependencies
2. Builds the Next.js app
3. Builds the Swift app in release mode
4. Packages `mac/dist/cutONE.app`
5. Creates `mac/dist/cutONE.dmg`

The result is `mac/dist/cutONE.dmg`.

## Accounts (Supabase)

<<<<<<< HEAD
Put `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`, run `supabase/migrations/0001_init.sql` once on a fresh project, then `0002_recurring_jobs.sql` `0003_job_types.sql` `0004_verified_uploads.sql` `0005_managers_and_folders.sql` `0006_delete_jobs.sql` and `0007_pro_uploads.sql`, and build.

Free accounts can upload up to 50 MB per file. To make someone Pro, run the insert shown at the top of `0007_pro_uploads.sql`. Bigger uploads also need a paid Supabase plan with a higher "Global file size limit". Set `NEXT_PUBLIC_UPGRADE_URL` to the page the Upgrade button opens.
=======
Put `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`, run `supabase/migrations/0001_init.sql` once on a fresh project, then `0002_recurring_jobs.sql` `0003_job_types.sql` `0004_verified_uploads.sql` and `0005_managers_and_folders.sql`, and build.
>>>>>>> 562c27ff842043bac549dbbaecb2ada5f550f09d

In Supabase Auth, turn "Confirm email" off (Sign In / Providers > Email), and set the Site URL to your web app. Never add the service role key.

## Data

Supabase is the only source of truth; the app cannot run without it. This device keeps the sign-in and the list of public projects you opened, nothing else.

`lib/api/*Api.ts` talks to Supabase, `hooks/api/use-*.ts` wraps it with React Query, and row level security plus database functions decide who may do what. `supabase/tests.sql` checks those rules (throwaway database only).

## Recurring jobs and calendar

Owners can set a job to repeat weekly, every two weeks or monthly. Jobs are created up to 60 days ahead when a member opens the app. The workspace Calendar tab shows jobs by their "Delivered by" date.

## Web hosting

Deploy the Next.js app to a server host such as Vercel (`pnpm build`). Public links (`/p/<slug>`) need a server; the static export is only for the Mac app. Set `NEXT_PUBLIC_WEB_URL` to this address before building the Mac app.

## Signing in

Workspaces you create are yours. Invited emails can contribute to the projects they were invited to. Anyone with a public link gets a read-only view without prices.

Settings are read when the app is built: after changing `.env.local`, run `pnpm mac` again and quit the old app.

## First launch

The app is not notarized. On first launch, allow it in System Settings > Privacy & Security.

## Tech

- Swift (macOS 13+)
- Next.js 16, React 19, Tailwind CSS
- shadcn UI, Supabase
- pnpm workspace
