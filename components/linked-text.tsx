'use client'
import * as React from 'react'
import { openExternal } from '@/lib/native'

const URLS = /(\b(?:https?:\/\/|www\.)[^\s<>"]+)/gi

/** Drops the punctuation that ends a sentence, but keeps a bracket the address itself opened. */
function trimUrl(url: string) {
  const count = (c: string) => url.split(c).length - 1
  while (/[.,;:!?'\]}]$/.test(url) || (url.endsWith(')') && count(')') > count('('))) url = url.slice(0, -1)
  return url
}

/** Turns web addresses into highlighted links, cut short with … when too wide. `children` renders the text between them. */
export function LinkedText({ text, children = (part) => part }: { text: string; children?: (part: string) => React.ReactNode }) {
  const parts = text.split(URLS)
  // Odd parts are addresses. Trailing punctuation moves back into the text that follows.
  for (let i = 1; i < parts.length; i += 2) {
    const url = trimUrl(parts[i])
    parts[i + 1] = parts[i].slice(url.length) + parts[i + 1]
    parts[i] = url
  }
  return <>{parts.map((part, i) => {
    if (!(i % 2)) return <React.Fragment key={i}>{children(part)}</React.Fragment>
    const href = /^www\./i.test(part) ? `https://${part}` : part
    return <a key={i} href={href} title={href} target="_blank" rel="noopener noreferrer"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); void openExternal(href) }}
      className="inline-block max-w-[calc(100%-1ch)] truncate rounded-[3px] bg-info-subtle px-0.5 align-bottom font-medium text-primary underline underline-offset-2 hover:no-underline">{part}</a>
  })}</>
}
