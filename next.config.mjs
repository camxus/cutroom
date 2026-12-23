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
  // The Mac app bundles static files (mac/build.sh sets this). The web build runs on a server so /p/<slug> works.
  output: process.env.CUTONE_STATIC === '1' ? 'export' : undefined,
  typescript: { ignoreBuildErrors: true },
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseKey,
  },
}
