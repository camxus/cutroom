# Supabase setup
1. Create a Supabase project.
2. Run `migrations/0001_init.sql` in the SQL editor. It also creates the private `files` Storage bucket. Then run `migrations/0002_recurring_jobs.sql` `migrations/0003_job_types.sql` `migrations/0004_verified_uploads.sql` `migrations/0005_managers_and_folders.sql` `migrations/0006_delete_jobs.sql` `migrations/0007_pro_uploads.sql` `migrations/0008_delete_and_transfer.sql` and `migrations/0009_delete_comments.sql`.
3. Copy .env.example to .env.local and fill in the URL and anon key.
4. In Authentication > URL Configuration, set your site URL.

## Email
Supabase's built-in sender is for testing only (a few emails per hour, to team members only). Before real people sign up, set up your own SMTP under Authentication, then raise the email limit under Rate Limits.
Keep "Confirm email" on: project invites are matched by email address, so an unverified address would let anyone claim an invite.

`tests.sql` checks the authorization rules. It inserts test users, so run it only on a throwaway Postgres.
