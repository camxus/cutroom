# Supabase setup
1. Create a Supabase project.
2. Run migrations/0001_init.sql in the SQL editor.
3. Copy .env.example to .env.local and fill in the URL and anon key.
4. In Authentication > URL Configuration, set your site URL.

The screens still read from lib/store.tsx. Only the API and hooks use Supabase so far.
