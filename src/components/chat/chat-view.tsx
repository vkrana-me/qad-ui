import { useEffect, useRef } from "react"

import { ChatComposer } from "@/components/chat/chat-composer"
import { ChatMessage } from "@/components/chat/chat-message"
import type { Agent } from "@/data/agents"
import { type ChatMessage as Message, useAgentChat } from "@/hooks/use-agent-chat"
import type { AgentResponder } from "@/lib/agent-runtime"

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
}: {
  agent: Agent
  responder: AgentResponder | undefined
  initialMessages: Message[]
  onChange: (messages: Message[]) => void
}) {
  const { messages, busy, send, stop } = useAgentChat(responder, { initialMessages, onChange })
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
      placeholder="What do you need to buy?"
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
            Raise a purchase request from a quote, contract or SOW, or just describe what you need. I’ll code it, check budget and policy, and route it.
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
    </>
  )
}
