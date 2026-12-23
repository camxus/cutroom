import { PublicDeliverablesPage } from '@/components/public/public-deliverables-page'

// The Mac app is a static export and needs one path to build. A web server renders any slug.
export function generateStaticParams() {
  return [{ slug: '_' }]
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return <PublicDeliverablesPage slug={slug} />
}
