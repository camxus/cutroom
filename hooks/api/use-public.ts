'use client'
import * as React from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { publicApi, type PublicProject } from '@/lib/api/publicApi'
import { configured } from '@/lib/api/client'
import { forgetShared, rememberShared, useSharedSlugs } from '@/lib/shared-store'
import { keys } from './query-keys'

const options = (slug: string) => ({
  queryKey: keys.public(slug),
  queryFn: () => publicApi.project(slug),
  enabled: configured && !!slug,
  staleTime: 0,
})

/** Loads on open, refetches on focus, and keeps the device's list of visited projects current. */
export function usePublicProject(slug: string) {
  const q = useQuery(options(slug))
  React.useEffect(() => {
    if (q.data) rememberShared(slug)
    else if (q.data === null) forgetShared(slug)
  }, [q.data, slug])
  return { data: q.data, loading: q.isPending && configured, failed: q.isError || !configured }
}

/** The projects opened on this device, fetched from Supabase. Dead links drop off. */
export function useSharedProjects() {
  const slugs = useSharedSlugs()
  const results = useQueries({ queries: slugs.map(options) })
  const gone = slugs.filter((_, i) => results[i].data === null).join()
  React.useEffect(() => { if (gone) gone.split(',').forEach(forgetShared) }, [gone])
  const projects = results.map((r) => r.data).filter((d): d is PublicProject => !!d)
  return { projects, loading: configured && results.some((r) => r.isPending), count: slugs.length }
}
