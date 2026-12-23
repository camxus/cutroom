import { PublicJobPage } from '@/components/public/public-job-page'

// The Mac app is a static export and needs one path to build. A web server renders any slug.
export function generateStaticParams() {
  return [{ slug: '_', jobId: '_' }]
}

export default async function Page({ params }: { params: Promise<{ slug: string; jobId: string }> }) {
  const { slug, jobId } = await params
  return <PublicJobPage slug={slug} jobId={jobId} />
}
