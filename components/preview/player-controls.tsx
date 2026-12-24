'use client'

import * as React from 'react'
import { Maximize, Pause, Play, Repeat, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatDuration } from '@/lib/job-utils'

const SPEEDS = { '0.5': '0.5×', '1': '1×', '1.25': '1.25×', '1.5': '1.5×', '2': '2×' }

export function PlayerControls({ media, video }: { media: React.RefObject<HTMLVideoElement | null>; video: boolean }) {
  const [s, setState] = React.useState({ playing: false, time: 0, duration: 0, muted: false, speed: 1, loop: false })
  React.useEffect(() => {
    const el = media.current
    if (!el) return
    const read = () => setState({ playing: !el.paused, time: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : 0, muted: el.muted, speed: el.playbackRate, loop: el.loop })
    const events = ['play', 'pause', 'timeupdate', 'durationchange', 'volumechange', 'ratechange', 'seeked']
    events.forEach((e) => el.addEventListener(e, read))
    read()
    return () => events.forEach((e) => el.removeEventListener(e, read))
  }, [media])

  const use = (fn: (el: HTMLVideoElement) => void) => () => { if (media.current) fn(media.current) }
  const skip = (by: number) => use((el) => { el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + by)) })
  // iPhones only allow full screen on the video itself.
  const fullscreen = use((el) => {
    const ios = el as HTMLVideoElement & { webkitEnterFullscreen?: () => void }
    if (el.requestFullscreen) void el.requestFullscreen()
    else ios.webkitEnterFullscreen?.()
  })
  const button = 'max-md:size-11'

  return (
    <div className="flex w-full flex-col gap-1 bg-card px-3 py-2" role="group" aria-label="Player controls">
      <input type="range" aria-label="Seek" className="h-6 w-full accent-primary" min={0} max={s.duration || 0} step="0.1" value={s.time}
        onChange={(e) => { if (media.current) media.current.currentTime = Number(e.target.value) }} />
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="icon-sm" className={button} aria-label="Back 10 seconds" onClick={skip(-10)}><RotateCcw /></Button>
        <Button size="icon-sm" className={button} aria-label={s.playing ? 'Pause' : 'Play'} onClick={use((el) => (el.paused ? void el.play().catch(() => {}) : el.pause()))}>{s.playing ? <Pause /> : <Play />}</Button>
        <Button variant="ghost" size="icon-sm" className={button} aria-label="Forward 10 seconds" onClick={skip(10)}><RotateCw /></Button>
        <span className="px-1 font-mono text-xs">{formatDuration(Math.floor(s.time)) || '0:00'} / {formatDuration(Math.floor(s.duration)) || '0:00'}</span>
        <div className="ml-auto flex items-center gap-1">
          <Select value={String(s.speed)} items={SPEEDS} onValueChange={(v) => { if (v && media.current) media.current.playbackRate = Number(v) }}>
            <SelectTrigger className="h-8 w-20" aria-label="Playback speed"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(SPEEDS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
          <Button variant={s.loop ? 'default' : 'ghost'} size="icon-sm" className={button} aria-label="Loop" aria-pressed={s.loop} onClick={use((el) => { el.loop = !el.loop; setState((v) => ({ ...v, loop: el.loop })) })}><Repeat /></Button>
          <Button variant="ghost" size="icon-sm" className={button} aria-label={s.muted ? 'Unmute' : 'Mute'} aria-pressed={s.muted} onClick={use((el) => { el.muted = !el.muted })}>{s.muted ? <VolumeX /> : <Volume2 />}</Button>
          {video && <Button variant="ghost" size="icon-sm" className={button} aria-label="Full screen" onClick={fullscreen}><Maximize /></Button>}
        </div>
      </div>
    </div>
  )
}
