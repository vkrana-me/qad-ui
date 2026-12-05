import { useCallback, useEffect, useRef, useState } from "react"

import { ChatComposer } from "@/components/chat/chat-composer"
import { ChatMessage } from "@/components/chat/chat-message"
import { IntakeFormDialog } from "@/components/chat/intake-form-dialog"
import { SupplierFormDialog } from "@/components/chat/supplier-form-dialog"
import type { Agent } from "@/data/agents"
import { type ChatMessage as Message, type SendPayload, useAgentChat } from "@/hooks/use-agent-chat"
import type { AgentResponder } from "@/lib/agent-runtime"
import type { IntakePrefill, IntakeSubmission, ProcurementRequest } from "@/lib/procurement"
import type { SupplierPrefill, SupplierSubmission } from "@/lib/supplier"

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"
}

/** One conversation. Mount with a `key` per conversation to switch chats. */
export function ChatView({
  agent,
  responder,
  initialMessages,
  onChange,
  autoSubmit,
  onAutoSubmitted,
}: {
  agent: Agent
  responder: AgentResponder | undefined
  initialMessages: Message[]
  onChange: (messages: Message[]) => void
  /** A form completed outside this chat (sidebar) to send on mount */
  autoSubmit?: SendPayload
  onAutoSubmitted?: () => void
}) {
  const [form, setForm] = useState<{ open: boolean; prefill?: IntakePrefill; key: number }>({ open: false, key: 0 })
  const openForm = useCallback((prefill?: IntakePrefill) => setForm((f) => ({ open: true, prefill, key: f.key + 1 })), [])
  const [supplierForm, setSupplierForm] = useState<{ open: boolean; prefill?: SupplierPrefill; key: number }>({ open: false, key: 0 })
  const openSupplierForm = useCallback(
    (prefill?: SupplierPrefill) => setSupplierForm((f) => ({ open: true, prefill, key: f.key + 1 })),
    []
  )
  const { messages, busy, send, stop } = useAgentChat(responder, {
    initialMessages,
    onChange,
    onForm: openForm,
    onSupplierForm: openSupplierForm,
  })

  const submitForm = useCallback(
    (sub: IntakeSubmission) => {
      setForm((f) => ({ ...f, open: false }))
      const title = sub.values.title
      const text = sub.requestId
        ? `${sub.submit ? "Update and submit" : "Update"} ${sub.requestId}: ${title}`
        : `${sub.submit ? `Submit ${sub.kind} request` : "Save draft"}: ${title}`
      void send(text, [], { form: sub })
    },
    [send]
  )

  const submitSupplier = useCallback(
    (sub: SupplierSubmission) => {
      setSupplierForm((f) => ({ ...f, open: false }))
      void send(`Request new supplier: ${sub.values.legalName}`, [], { supplier: sub })
    },
    [send]
  )

  const editRequest = (r: ProcurementRequest) =>
    r.intake && openForm({ ...structuredClone(r.intake), requestId: r.id })

  // Sidebar submissions arrive with a fresh chat. Deferred so StrictMode's
  // mount/unmount/mount doesn't abort the reply it starts.
  useEffect(() => {
    if (!autoSubmit) return
    const t = setTimeout(() => {
      if (autoSubmit.form) submitForm(autoSubmit.form)
      else if (autoSubmit.supplier) submitSupplier(autoSubmit.supplier)
      onAutoSubmitted?.()
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mount
  }, [])

  const dialog = (
    <>
      <IntakeFormDialog
        key={form.key}
        open={form.open}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        prefill={form.prefill}
        onSubmit={submitForm}
      />
      <SupplierFormDialog
        key={`s${supplierForm.key}`}
        open={supplierForm.open}
        onOpenChange={(open) => setSupplierForm((f) => ({ ...f, open }))}
        prefill={supplierForm.prefill}
        onSubmit={submitSupplier}
      />
    </>
  )
  const scrollRef = useRef<HTMLDivElement>(null)
  const Icon = agent.icon

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
  }, [messages])

  const composer = (autoFocus?: boolean) => (
    <ChatComposer
      onSend={send}
      onStop={stop}
      busy={busy}
      autoFocus={autoFocus}
      placeholder="What do you need? Describe it, or attach a quote or contract"
    />
  )

  /* Empty: centered greeting + composer + starter chips */
  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-16">
        <div className="w-full max-w-2xl">
          <div className="flex items-center justify-center gap-3">
            <Icon className="size-7 text-primary" />
            <h1 className="text-h4 font-normal">{greeting()}</h1>
          </div>
          <p className="mt-2 text-center text-body-md text-muted-foreground">
            Tell me what you need — a purchase, a contract or a new supplier — and I’ll route it to the right workflow, fill in the form and check it against policy.
          </p>
          <div className="mt-8">{composer(true)}</div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {agent.starterPrompts.map((p) => (
              <button
                key={p.text}
                type="button"
                onClick={() => send(p.text, p.attachments)}
                className="rounded-lg border bg-card px-3 py-1.5 text-body-sm text-foreground/80 transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {p.text}
              </button>
            ))}
          </div>
        </div>
        {dialog}
      </div>
    )
  }

  const last = messages.at(-1)
  const followUps = !busy && last?.role === "agent" && last.status === "done" ? last.suggestions : []

  return (
    <>
      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        className="relative flex-1 overflow-y-auto"
      >
        <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-8">
          {messages.map((m) => (
            <ChatMessage
              key={m.id}
              message={m}
              interactive={!busy && m === last}
              onAction={(t) => send(t)}
              onEdit={editRequest}
              onOpenForm={openForm}
              onOpenSupplierForm={openSupplierForm}
            />
          ))}
          {followUps.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Suggested follow-ups">
              {followUps.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-lg border bg-card px-3 py-1.5 text-body-sm text-foreground/80 transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl px-4 pb-3">
        {composer()}
        <p className="mt-2 text-center text-body-sm text-muted-foreground">
          Demo data · responses are scripted
        </p>
      </div>
      {dialog}
    </>
  )
}
