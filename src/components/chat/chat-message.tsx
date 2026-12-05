import { Building2, Check, ClipboardList, FileSignature, FileText, Loader2 } from "lucide-react"

import { DataTable } from "@/components/chat/data-table"
import { RequestCard } from "@/components/chat/request-card"
import { RichText } from "@/components/chat/rich-text"
import { SupplierCard } from "@/components/chat/supplier-card"
import { Button } from "@/components/ui/button"
import type { ChatMessage as Message } from "@/hooks/use-agent-chat"
import type { IntakePrefill, ProcurementRequest } from "@/lib/procurement"
import type { SupplierPrefill } from "@/lib/supplier"
import { cn } from "@/lib/utils"

/** Claude-style message: user in a muted bubble, agent as plain text (no bubble). */
export function ChatMessage({
  message,
  interactive = false,
  onAction,
  onEdit,
  onOpenForm,
  onOpenSupplierForm,
}: {
  message: Message
  /** Latest agent reply: its request card accepts input */
  interactive?: boolean
  onAction: (text: string) => void
  onEdit?: (request: ProcurementRequest) => void
  onOpenForm?: (form: IntakePrefill) => void
  onOpenSupplierForm?: (form: SupplierPrefill) => void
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

        {(message.suppliers ?? []).map((s, i) => (
          <SupplierCard key={`${s.id}-${i}`} supplier={s} />
        ))}

        {requests.map((r, i) => (
          <RequestCard
            key={`${r.id}-${i}`}
            request={r}
            interactive={interactive && i === requests.length - 1}
            onAction={onAction}
            onEdit={onEdit}
          />
        ))}

        {(message.forms ?? []).map((f, i) => {
          const filled = Object.values(f.values).filter(Boolean).length
          const contract = f.kind === "contract"
          return (
            <FormPrompt
              key={i}
              Icon={contract ? FileSignature : ClipboardList}
              title={f.values.title || (contract ? "Contract request form" : "Purchase request form")}
              detail={`${filled ? `${filled} fields pre-filled` : "Blank form"}${f.documents.length ? ` from ${f.documents.join(", ")}` : ""}`}
              action={filled ? "Review form" : "Open form"}
              onOpen={onOpenForm ? () => onOpenForm(f) : undefined}
            />
          )
        })}

        {(message.supplierForms ?? []).map((f, i) => (
          <FormPrompt
            key={`s${i}`}
            Icon={Building2}
            title={f.values.legalName ? `New supplier: ${f.values.legalName}` : "New supplier form"}
            detail={f.linkedRequestId ? `For ${f.linkedRequestId} · name, country, contact and what you're buying` : "Name, country, contact and what you're buying"}
            action="Open form"
            onOpen={onOpenSupplierForm ? () => onOpenSupplierForm(f) : undefined}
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

/** Agent-offered form: summary plus a button to (re)open it. */
function FormPrompt({
  Icon,
  title,
  detail,
  action,
  onOpen,
}: {
  Icon: typeof ClipboardList
  title: string
  detail: string
  action: string
  onOpen?: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/8 text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body-md font-medium">{title}</p>
        <p className="text-body-sm text-muted-foreground">{detail}</p>
      </div>
      {onOpen && (
        <Button type="button" variant="outline" onClick={onOpen}>
          {action}
        </Button>
      )}
    </div>
  )
}
