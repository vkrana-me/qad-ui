import { ArrowRight, ClipboardList, MessageSquare } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { agents } from "@/data/agents"
import { type Conversation, loadConversations } from "@/hooks/use-conversations"

const agent = agents[0]
const chatUrl = `/agents/${agent.slug}`

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60_000)
  if (m < 1) return "Just now"
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d === 1 ? "Yesterday" : `${d} days ago`
}

/** Latest request snapshot in a conversation, if any. */
function latestRequest(c: Conversation) {
  for (const m of [...c.messages].reverse()) {
    if (m.role === "agent" && m.requests?.length) return m.requests[m.requests.length - 1]
  }
}

/** Home: the three most recent conversations, nothing else. */
export default function HomePage() {
  const [recent] = useState(() => loadConversations(agent.slug).slice(0, 3))

  return (
    <section className="qad-container pt-32 pb-20 md:pt-40">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-h4">Recent conversations</h1>
          <Button nativeButton={false} render={<Link to={`${chatUrl}?new=request`} />}>
            <ClipboardList data-icon="inline-start" /> New request
          </Button>
        </div>

        {recent.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed px-6 py-14 text-center">
            <p className="text-body-md">No conversations yet</p>
            <p className="mt-1 text-body-sm text-muted-foreground">Start a new request and it will show up here.</p>
          </div>
        ) : (
          <ul className="mt-8 space-y-3">
            {recent.map((c) => {
              const r = latestRequest(c)
              return (
                <li key={c.id}>
                  <Link
                    to={`${chatUrl}?chat=${c.id}`}
                    className="group flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors outline-none hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <MessageSquare className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-md font-medium">{r?.title ?? c.title}</span>
                      <span className="mt-0.5 block truncate text-body-sm text-muted-foreground">
                        {r ? `${r.id} · ` : ""}
                        {ago(c.updatedAt)}
                      </span>
                    </span>
                    {r && (
                      <Badge variant="outline" className="hidden sm:inline-flex">
                        {r.status}
                      </Badge>
                    )}
                    <ArrowRight
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
