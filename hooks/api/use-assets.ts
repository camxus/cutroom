'use client'
import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { assetsApi } from '@/lib/api/assetsApi'
import type { Asset } from '@/lib/types'
import { keys } from './query-keys'
import { useAction } from './use-action'
import { useSession } from './use-auth'

const none: Asset[] = []

export function useAssets(workspaceId?: string) {
  const { session } = useSession()
  const q = useQuery({ queryKey: keys.assets, queryFn: assetsApi.list, enabled: !!session })
  const assets = React.useMemo(() => (workspaceId === undefined ? (q.data ?? none) : (q.data ?? none).filter((a) => a.workspaceId === workspaceId)), [q.data, workspaceId])
  return { assets, loading: !!session && q.isPending }
}

const noFolders: { workspaceId: string; name: string }[] = []

export function useFolders(workspaceId: string) {
  const { session } = useSession()
  const q = useQuery({ queryKey: keys.folders, queryFn: assetsApi.folders, enabled: !!session })
  return {
    folders: (q.data ?? noFolders).filter((f) => f.workspaceId === workspaceId).map((f) => f.name),
    addFolder: useAction(assetsApi.addFolder),
    removeFolder: useAction(assetsApi.removeFolder),
    moveAssets: useAction(assetsApi.move),
  }
}

export function useAssetActions() {
  return {
    addAssets: useAction(assetsApi.add),
    linkAssets: useAction(assetsApi.link),
    unlinkAsset: useAction(assetsApi.unlink),
    deleteAssets: useAction(assetsApi.remove),
  }
}
