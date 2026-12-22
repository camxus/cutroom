const e = process.env

// Only public-safe values are inlined into the client bundle (URL + anon/publishable key).
// Falls back to the non-prefixed names the Supabase integration also provides.
const supabaseUrl = e.NEXT_PUBLIC_SUPABASE_URL || e.SUPABASE_URL || ''
const supabaseKey =
  e.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  e.SUPABASE_ANON_KEY ||
  e.SUPABASE_PUBLISHABLE_KEY ||
  ''

/** @type {import('next').NextConfig} */
export default {
  output: 'export',
  typescript: { ignoreBuildErrors: true },
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseKey,
  },
}
