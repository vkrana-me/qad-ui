import { ArrowUp, Square } from "lucide-react"
import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

/** Claude-style composer: roomy rounded box with send/stop in the footer. */
export function ChatComposer({
  onSend,
  onStop,
  busy,
  placeholder,
  autoFocus,
}: {
  onSend: (text: string) => void
  onStop: () => void
  busy: boolean
  placeholder: string
  autoFocus?: boolean
}) {
  const [value, setValue] = useState("")
  const ref = useRef<HTMLTextAreaElement>(null)

  const submit = () => {
    if (!value.trim() || busy) return
    onSend(value)
    setValue("")
    ref.current?.focus()
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="rounded-2xl border bg-card shadow-sm transition-colors focus-within:border-foreground/25 focus-within:shadow-md"
    >
      <Textarea
        ref={ref}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
        rows={1}
        placeholder={placeholder}
        aria-label="Message"
        className="max-h-60 min-h-14 resize-none border-0 bg-transparent px-4 pt-4 pb-1 text-body-md shadow-none focus-visible:ring-0 md:text-body-md"
      />
      <div className="flex items-center justify-end gap-2 px-3 pb-3">
        {busy ? (
          <Button type="button" size="icon" variant="secondary" onClick={onStop} aria-label="Stop response" className="rounded-lg">
            <Square className="fill-current" />
          </Button>
        ) : (
          <Button type="submit" size="icon" disabled={!value.trim()} aria-label="Send message" className="rounded-lg">
            <ArrowUp />
          </Button>
        )}
      </div>
    </form>
  )
}
