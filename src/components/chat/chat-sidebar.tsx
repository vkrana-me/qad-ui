import { ClipboardList, House, PanelLeftClose, PanelLeftOpen, Plus, Trash2, X } from "lucide-react"
import { Link } from "react-router"

import { AgentStatusBadge } from "@/components/agents/agent-status-badge"
import { Button } from "@/components/ui/button"
import type { Agent } from "@/data/agents"
import type { Conversation } from "@/hooks/use-conversations"
import { cn } from "@/lib/utils"

type Props = {
  agent: Agent
  conversations: Conversation[]
  activeId: string
  onSelect: (id: string) => void
  onNewChat: () => void
  /** Open a blank intake form */
  onNewRequest: () => void
  onDelete: (id: string) => void
  collapsed?: boolean
  onToggleCollapse?: () => void
  /** Mobile drawer close */
  onClose?: () => void
}

/** Claude-desktop style sidebar: new chat, agent, recents, home. */
export function ChatSidebar({
  agent,
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onNewRequest,
  onDelete,
  collapsed = false,
  onToggleCollapse,
  onClose,
}: Props) {
  const Icon = agent.icon

  if (collapsed) {
    return (
      <div className="flex h-full w-14 flex-col items-center gap-2 border-r bg-muted/60 py-3">
        <Button variant="ghost" size="icon" onClick={onToggleCollapse} aria-label="Expand sidebar">
          <PanelLeftOpen />
        </Button>
        <Button size="icon" onClick={onNewChat} aria-label="New chat" className="rounded-full">
          <Plus />
        </Button>
        <Button variant="ghost" size="icon" onClick={onNewRequest} aria-label="New request form">
          <ClipboardList />
        </Button>
        <div className="flex-1" />
        <Button variant="ghost" size="icon" nativeButton={false} render={<Link to="/" />} aria-label="Back to home">
          <House />
        </Button>
      </div>
    )
  }

  return (
    <div className="flex h-full w-72 flex-col border-r bg-muted/60">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between gap-2 px-3">
        <Link to="/" className="flex items-center gap-2.5 rounded-md px-1 py-1" aria-label="QAD AI home">
          <img src="/favicon-512.png" alt="" className="size-7 rounded-sm" />
          <span className="text-body-lg font-medium">QAD AI</span>
        </Link>
        {onClose ? (
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close menu">
            <X />
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" onClick={onToggleCollapse} aria-label="Collapse sidebar">
            <PanelLeftClose />
          </Button>
        )}
      </div>

      {/* New chat */}
      <div className="px-3 pt-2">
        <button
          type="button"
          onClick={onNewChat}
          className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-body-md font-medium transition-colors outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-foreground text-background">
            <Plus className="size-4" />
          </span>
          New chat
        </button>
        <button
          type="button"
          onClick={onNewRequest}
          className="mt-0.5 flex w-full items-center gap-3 rounded-lg px-2 py-2 text-body-md transition-colors outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex size-7 items-center justify-center rounded-full border bg-card text-primary">
            <ClipboardList className="size-4" />
          </span>
          New request
        </button>
      </div>

      {/* Agents — current agent highlighted */}
      <div className="px-3 pt-5">
        <p className="px-2 text-body-sm text-muted-foreground">Agents</p>
        <Link
          to={`/agents/${agent.slug}`}
          aria-current="page"
          onClick={onClose}
          className="mt-1.5 flex items-center gap-3 rounded-lg bg-card px-2 py-2 shadow-xs ring-1 ring-border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Icon className="size-4" />
          </span>
          <span className="min-w-0 flex-1 truncate text-body-sm font-medium">{agent.name}</span>
          <AgentStatusBadge status={agent.status} />
        </Link>
      </div>

      {/* Recents */}
      <nav aria-label="Recent chats" className="mt-5 flex min-h-0 flex-1 flex-col px-3">
        <p className="px-2 text-body-sm text-muted-foreground">Recents</p>
        {conversations.length === 0 ? (
          <p className="px-2 pt-2 text-body-sm text-muted-foreground">No chats yet</p>
        ) : (
          <ul className="mt-1.5 -mr-1 flex-1 space-y-0.5 overflow-y-auto pr-1">
            {conversations.map((c) => (
              <li key={c.id} className="group relative">
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  aria-current={c.id === activeId ? "page" : undefined}
                  className={cn(
                    "w-full truncate rounded-lg py-2 pr-9 pl-2 text-left text-body-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    c.id === activeId
                      ? "bg-foreground/8 font-medium text-foreground"
                      : "text-foreground/80 hover:bg-foreground/5"
                  )}
                >
                  {c.title}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(c.id)}
                  aria-label={`Delete chat: ${c.title}`}
                  className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity outline-none group-hover:opacity-100 hover:bg-foreground/10 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </nav>

      {/* Footer */}
      <div className="border-t px-3 py-3">
        <Link
          to="/"
          className="flex items-center gap-3 rounded-lg px-2 py-2 text-body-sm text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          <House className="size-4" /> Back to home
        </Link>
      </div>
    </div>
  )
}
