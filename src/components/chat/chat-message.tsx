import { Check, FileText, Loader2 } from "lucide-react"

import { DataTable } from "@/components/chat/data-table"
import { RequestCard } from "@/components/chat/request-card"
import { RichText } from "@/components/chat/rich-text"
import type { ChatMessage as Message } from "@/hooks/use-agent-chat"
import { cn } from "@/lib/utils"

/** Claude-style message: user in a muted bubble, agent as plain text (no bubble). */
export function ChatMessage({
  message,
  interactive = false,
  onAction,
}: {
  message: Message
  /** Latest agent reply: its request card accepts input */
  interactive?: boolean
  onAction: (text: string) => void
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
          />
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
