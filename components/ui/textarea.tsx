'use client'
import * as React from 'react'
import { GripHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'

const snap = (v: number) => Math.max(64, Math.round(v / 55) * 55)

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, style, ...props }, ref) => {
    const el = React.useRef<HTMLTextAreaElement>(null)
    React.useImperativeHandle(ref, () => el.current!)
    const drag = React.useRef<{ y: number; h: number } | null>(null)
    const [height, setHeight] = React.useState<number>()
    const end = () => { drag.current = null }
    return (
      <div className="relative w-full">
        <textarea ref={el} style={{ ...style, height: height ?? style?.height, resize: 'none' }}
          className={cn('flex min-h-16 w-full rounded-[3px] border-2 border-border bg-transparent px-3 py-2 pr-8 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50', className)}
          {...props} />
        <button type="button" aria-label="Resize text area" title="Drag to resize" disabled={props.disabled || props.readOnly}
          onPointerDown={(e) => { e.preventDefault(); drag.current = { y: e.clientY, h: el.current!.offsetHeight }; e.currentTarget.setPointerCapture(e.pointerId) }}
          onPointerMove={(e) => drag.current && setHeight(snap(drag.current.h + e.clientY - drag.current.y))}
          onPointerUp={end} onPointerCancel={end}
          className="absolute right-1 bottom-1 flex size-5 touch-none cursor-ns-resize select-none items-center justify-center rounded-[3px] text-muted-foreground hover:bg-accent disabled:pointer-events-none disabled:opacity-30">
          <GripHorizontal className="size-3.5" />
        </button>
      </div>
    )
  },
)
Textarea.displayName = 'Textarea'
