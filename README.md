# Cutroom

Cutroom is a Mac desktop app built with Swift (window, menus, glass, file panels, local server) and an existing React/Next.js web app for its screens.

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
4. Packages `mac/dist/Cutroom.app`
5. Creates `mac/dist/Cutroom.dmg`

The result is `mac/dist/Cutroom.dmg`.

## Accounts (Supabase)

Put `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`, run the migrations in `supabase/migrations/` in order, and build.

In Supabase Auth, keep "Confirm email" and "Secure email change" on, and set the Site URL to your web app. Never add the service role key.

## Demo data

Demo data is off unless `NEXT_PUBLIC_USE_MOCKS=true` (in `.env.local`, or a GitHub repository variable of the same name).

## Signing in

Anyone not signed in is a public viewer. With Supabase keys, accounts with the manager role get the manager view. Without keys there is no account server: sign-in is remembered on the device and is not verified.

Settings are read when the app is built: after changing `.env.local`, run `pnpm mac` again and quit the old app.

## First launch

The app is not notarized. On first launch, allow it in System Settings > Privacy & Security.

## Tech

- Swift (macOS 13+)
- Next.js 16, React 19, Tailwind CSS
- shadcn UI, Supabase
- pnpm workspace
