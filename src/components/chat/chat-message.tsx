import { Check, ClipboardList, FileText, Loader2 } from "lucide-react"

import { DataTable } from "@/components/chat/data-table"
import { RequestCard } from "@/components/chat/request-card"
import { RichText } from "@/components/chat/rich-text"
import { Button } from "@/components/ui/button"
import type { ChatMessage as Message } from "@/hooks/use-agent-chat"
import type { IntakePrefill, ProcurementRequest } from "@/lib/procurement"
import { cn } from "@/lib/utils"

/** Claude-style message: user in a muted bubble, agent as plain text (no bubble). */
export function ChatMessage({
  message,
  interactive = false,
  onAction,
  onEdit,
  onOpenForm,
}: {
  message: Message
  /** Latest agent reply: its request card accepts input */
  interactive?: boolean
  onAction: (text: string) => void
  onEdit?: (request: ProcurementRequest) => void
  onOpenForm?: (form: IntakePrefill) => void
}) {
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end gap-2">
        {message.attachments?.map((a) => (
          <p key={a} className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-body-sm">
            <FileText className="size-4 text-primary" aria-hidden="true" /> {a}
          </p>
        ))}
        <div className="max-w-[80%] rounded-2xl bg-muted px-4 py-2.5 text-body-md whitespace-pre-wrap">
          {message.text}
        </div>
      </div>
    )
  }
  const requests = message.requests ?? []

  const thinking =
    message.status === "streaming" &&
    !message.text &&
    message.steps.every((s) => s.done)

  return (
    <div>
      <div className="min-w-0 space-y-3">
        {message.steps.length > 0 && (
          <ul className="space-y-1.5 rounded-lg border bg-muted/50 px-3 py-2.5" aria-label="Agent steps">
            {message.steps.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-body-sm text-muted-foreground">
                {s.done ? (
                  <Check className="size-3.5 text-primary" aria-label="done" />
                ) : (
                  <Loader2 className="size-3.5 animate-spin" aria-label="running" />
                )}
                <span className={cn(s.done && "text-foreground/80")}>{s.label}</span>
              </li>
            ))}
          </ul>
        )}

        {thinking && (
          <div className="flex items-center gap-1.5 py-1" aria-label="Agent is thinking">
            {[0, 150, 300].map((d) => (
              <span
                key={d}
                className="size-1.5 animate-pulse rounded-full bg-muted-foreground"
                style={{ animationDelay: `${d}ms` }}
              />
            ))}
          </div>
        )}

        {message.text && (
          <div className="space-y-3">
            <RichText text={message.text} />
          </div>
        )}

        {requests.map((r, i) => (
          <RequestCard
            key={`${r.id}-${i}`}
            request={r}
            interactive={interactive && i === requests.length - 1}
            onAction={onAction}
            onEdit={onEdit}
          />
        ))}

        {(message.forms ?? []).map((f, i) => (
          <FormPrompt key={i} form={f} onOpen={onOpenForm ? () => onOpenForm(f) : undefined} />
        ))}

        {message.tables.map((t, i) => (
          <DataTable key={i} table={t} />
        ))}

        {message.status === "stopped" && (
          <p className="qad-label text-muted-foreground">Stopped</p>
        )}
        {message.status === "error" && (
          <p className="text-body-sm text-destructive">The agent hit an error.</p>
        )}
      </div>
    </div>
  )
}

/** Agent-offered intake form: summary plus a button to (re)open it. */
function FormPrompt({ form, onOpen }: { form: IntakePrefill; onOpen?: () => void }) {
  const filled = Object.values(form.values).filter(Boolean).length
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/8 text-primary">
        <ClipboardList className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body-md font-medium">{form.values.title || "Procurement intake form"}</p>
        <p className="text-body-sm text-muted-foreground">
          {filled ? `${filled} fields pre-filled` : "Blank form"}
          {form.documents.length > 0 && ` from ${form.documents.join(", ")}`}
        </p>
      </div>
      {onOpen && (
        <Button type="button" variant="outline" onClick={onOpen}>
          {filled ? "Review form" : "Open form"}
        </Button>
      )}
    </div>
  )
}
