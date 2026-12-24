# Supabase setup
1. Create a Supabase project.
2. Run `migrations/0001_init.sql` in the SQL editor. It also creates the private `files` Storage bucket. Then run `migrations/0002_recurring_jobs.sql` `migrations/0003_job_types.sql` `migrations/0004_verified_uploads.sql` and `migrations/0005_managers_and_folders.sql`.
3. Copy .env.example to .env.local and fill in the URL and anon key.
4. In Authentication > URL Configuration, set your site URL.

## Email
The app needs no email provider. Under Authentication > Sign In / Providers > Email, turn "Confirm email" off.
Project invites are matched by email address, and without confirmation nobody proves they own one: whoever signs up first with an invited address gets that invite.

`tests.sql` checks the authorization rules. It inserts test users, so run it only on a throwaway Postgres.
