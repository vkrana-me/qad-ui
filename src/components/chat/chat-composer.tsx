import { ArrowUp, FileText, Paperclip, Square, X } from "lucide-react"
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
  onSend: (text: string, attachments: string[]) => void
  onStop: () => void
  busy: boolean
  placeholder: string
  autoFocus?: boolean
}) {
  const [value, setValue] = useState("")
  const [files, setFiles] = useState<string[]>([])
  const ref = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const canSend = (value.trim() || files.length) && !busy

  const submit = () => {
    if (!canSend) return
    onSend(value, files)
    setValue("")
    setFiles([])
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
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2 px-4 pt-3" aria-label="Attached documents">
          {files.map((f) => (
            <li key={f} className="flex items-center gap-1.5 rounded-lg border bg-muted/50 py-1 pr-1 pl-2 text-body-sm">
              <FileText className="size-3.5 text-primary" aria-hidden="true" />
              {f}
              <button
                type="button"
                onClick={() => setFiles((x) => x.filter((n) => n !== f))}
                aria-label={`Remove ${f}`}
                className="flex size-5 items-center justify-center rounded text-muted-foreground outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-2 px-3 pb-3">
        {/* Demo: only the file name is passed to the agent; nothing is uploaded. */}
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.doc,.docx,.txt"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const names = Array.from(e.target.files ?? [], (f) => f.name)
            setFiles((x) => [...new Set([...x, ...names])])
            e.target.value = ""
          }}
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={() => fileRef.current?.click()}
          aria-label="Attach quote, contract or SOW"
          className="rounded-lg text-muted-foreground"
        >
          <Paperclip />
        </Button>
        {busy ? (
          <Button type="button" size="icon" variant="secondary" onClick={onStop} aria-label="Stop response" className="rounded-lg">
            <Square className="fill-current" />
          </Button>
        ) : (
          <Button type="submit" size="icon" disabled={!canSend} aria-label="Send message" className="rounded-lg">
            <ArrowUp />
          </Button>
        )}
      </div>
    </form>
  )
}
