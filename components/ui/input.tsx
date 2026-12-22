import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

function Input({ className, type, value, onChange, onBlur, onKeyDown, keepBlank, ...props }: React.ComponentProps<"input"> & { keepBlank?: boolean }) {
  // Number fields may be blank while typing. A field left blank becomes 0.
  const [blank, setBlank] = React.useState(false)
  const commit = (e: React.SyntheticEvent<HTMLInputElement>) => {
    if (!blank) return
    e.currentTarget.value = "0"
    onChange?.(e as React.ChangeEvent<HTMLInputElement>)
    setBlank(false)
  }
  return (
    <InputPrimitive
      type={type}
      value={blank ? "" : value}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
        const empty = !keepBlank && type === "number" && e.target.value === ""
        setBlank(empty)
        if (!empty) onChange?.(e)
      }}
      onBlur={(e: React.FocusEvent<HTMLInputElement>) => { commit(e); onBlur?.(e as never) }}
      onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") commit(e); onKeyDown?.(e as never) }}
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-[3px] border-2 border-border bg-transparent px-2.5 py-1 text-sm font-medium transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
