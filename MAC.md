# cutONE for Mac (Swift)

The window, menus, glass, file panels and local server are Swift (`mac/`). The screens are the existing React app.

On a Mac with Xcode, Node 24 and pnpm:

    pnpm mac

The result is `mac/dist/cutONE.dmg`. Without a Mac, push to GitHub and run the "Build Mac app" action.
The app is not notarized: on first launch allow it in System Settings > Privacy & Security.

## Accounts (Supabase)
Put NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in `.env.local`, run the migrations in order, and build.
In Supabase Auth, turn "Confirm email" off (Sign In / Providers > Email), and set the Site URL to your web app. Never add the service role key.

## Demo data
Demo data is off unless `NEXT_PUBLIC_USE_MOCKS=true` (in `.env.local`, or the GitHub repository variable of the same name).

## Signing in
Anyone not signed in is a public viewer. With Supabase keys, accounts with the manager role get the manager view.
Without keys there is no account server: sign-in is remembered on the device and is not verified.

Settings are read when the app is built: after changing `.env.local` in the project root, run `pnpm mac` again (or restart `pnpm dev`) and quit the old app.
