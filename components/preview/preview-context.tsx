'use client'

import * as React from 'react'

interface PreviewState {
  ids: string[]
  index: number
  t?: number
  comment?: string
}

interface PreviewValue {
  state: PreviewState | null
  open: (ids: string[], id: string, t?: number, comment?: string) => void
  close: () => void
  step: (delta: number) => void
}

const PreviewContext = React.createContext<PreviewValue | null>(null)

export function PreviewProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<PreviewState | null>(null)

  const value = React.useMemo<PreviewValue>(
    () => ({
      state,
      open: (ids, id, t, comment) => setState({ t, comment, ids, index: Math.max(0, ids.indexOf(id)) }),
      close: () => setState(null),
      step: (delta) =>
        setState((s) =>
          s ? { ...s, t: undefined, comment: undefined, index: Math.min(s.ids.length - 1, Math.max(0, s.index + delta)) } : s
        ),
    }),
    [state]
  )

  return <PreviewContext.Provider value={value}>{children}</PreviewContext.Provider>
}

export function usePreview() {
  const ctx = React.useContext(PreviewContext)
  if (!ctx) throw new Error('usePreview must be used inside PreviewProvider')
  return ctx
}
