# Supabase setup
1. Create a Supabase project.
2. Run `migrations/0001_init.sql` in the SQL editor. It also creates the private `files` Storage bucket. Then run `migrations/0002_recurring_jobs.sql` `migrations/0003_job_types.sql` and `migrations/0004_verified_uploads.sql`.
3. Copy .env.example to .env.local and fill in the URL and anon key.
4. In Authentication > URL Configuration, set your site URL.

`tests.sql` checks the authorization rules. It inserts test users, so run it only on a throwaway Postgres.
