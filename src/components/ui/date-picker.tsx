import { format, isValid, parse } from "date-fns"
import { CalendarIcon } from "lucide-react"
import { useState } from "react"
import { cn } from "cn"

import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

const ISO = "yyyy-MM-dd"

/** "2027-01-04" → Date (local time), or undefined */
const fromIso = (s: string) => {
  if (!s) return undefined
  const d = parse(s, ISO, new Date())
  return isValid(d) ? d : undefined
}

/**
 * shadcn date picker (Popover + Calendar) that reads and writes ISO
 * "yyyy-MM-dd" strings, so it drops in where <input type="date"> was.
 */
export function DatePicker({
  id,
  name,
  value,
  onChange,
  placeholder = "Pick a date",
  minDate,
  className,
  ...aria
}: {
  id?: string
  name?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  /** Earliest selectable date (ISO) */
  minDate?: string
  className?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}) {
  const [open, setOpen] = useState(false)
  const selected = fromIso(value)
  const min = fromIso(minDate ?? "")

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        name={name}
        {...aria}
        className={cn(
          "flex h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 text-left text-body-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
          !selected && "text-muted-foreground",
          className
        )}
      >
        <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate">{selected ? format(selected, "MMM d, yyyy") : placeholder}</span>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          // Day cells use body type, not the theme's mono button style
          className="[&_button]:font-sans [&_button]:normal-case [&_button]:tracking-normal"
          mode="single"
          // Name starts with the visible day number (WCAG 2.5.3 label in name)
          labels={{
            labelDayButton: (day, m) =>
              `${format(day, "d MMMM yyyy, EEEE")}${m.today ? ", today" : ""}${m.selected ? ", selected" : ""}`,
          }}
          selected={selected}
          defaultMonth={selected ?? min}
          disabled={min ? { before: min } : undefined}
          onSelect={(d) => {
            onChange(d ? format(d, ISO) : "")
            setOpen(false)
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  )
}
