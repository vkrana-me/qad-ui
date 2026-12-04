import { ClipboardList, Menu } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { useParams, useSearchParams } from "react-router"

import { responders } from "@/agents"
import { ChatSidebar } from "@/components/chat/chat-sidebar"
import { ChatView } from "@/components/chat/chat-view"
import { IntakeFormDialog } from "@/components/chat/intake-form-dialog"
import { Button } from "@/components/ui/button"
import { getAgent } from "@/data/agents"
import type { ChatMessage } from "@/hooks/use-agent-chat"
import { useConversations } from "@/hooks/use-conversations"
import type { IntakeSubmission } from "@/lib/procurement"
import NotFoundPage from "@/pages/not-found"

/** Full-screen agent workspace, laid out like Claude desktop. */
export default function AgentChatPage() {
  const { slug = "" } = useParams()
  const agent = getAgent(slug)
  // Deep links from Home: ?chat=<id> opens a conversation, ?new=request the form
  const [params, setParams] = useSearchParams()
  const chats = useConversations(slug, params.get("chat") ?? undefined)
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  // Intake form opened from the menu; a submission starts a new chat
  const [formOpen, setFormOpen] = useState(() => params.get("new") === "request")
  const [formKey, setFormKey] = useState(0)
  const [pending, setPending] = useState<{ chatId: string; submission: IntakeSubmission } | null>(null)

  const openRequestForm = () => {
    setDrawerOpen(false)
    setFormKey((k) => k + 1)
    setFormOpen(true)
  }

  const { activeId, save } = chats
  const onChange = useCallback((messages: ChatMessage[]) => save(activeId, messages), [activeId, save])

  // Deep-link params are one-shot; drop them so the URL doesn't go stale.
  useEffect(() => {
    if (params.size) setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on mount
  }, [])

  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [drawerOpen])

  if (!agent) return <NotFoundPage />

  const sidebarProps = {
    conversations: chats.conversations,
    activeId,
    onDelete: chats.remove,
    onNewRequest: openRequestForm,
  }

  return (
    <div className="flex h-svh bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden md:block">
        <ChatSidebar
          {...sidebarProps}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          onSelect={chats.select}
        />
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Chats">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-qad-black/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 max-w-[85vw] bg-background shadow-xl">
            <ChatSidebar
              {...sidebarProps}
              onClose={() => setDrawerOpen(false)}
              onSelect={(id) => {
                chats.select(id)
                setDrawerOpen(false)
              }}
            />
          </aside>
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        {/* Mobile-only header: menu + new request */}
        <header className="flex h-14 shrink-0 items-center justify-between px-3 md:hidden">
          <Button variant="ghost" size="icon" onClick={() => setDrawerOpen(true)} aria-label="Open chats">
            <Menu />
          </Button>
          <Button variant="ghost" size="icon" onClick={openRequestForm} aria-label="New request">
            <ClipboardList />
          </Button>
        </header>

        <ChatView
          key={activeId}
          agent={agent}
          responder={responders[slug]}
          initialMessages={chats.activeMessages}
          onChange={onChange}
          autoSubmit={pending?.chatId === activeId ? pending.submission : undefined}
          onAutoSubmitted={() => setPending(null)}
        />
      </main>

      <IntakeFormDialog
        key={formKey}
        open={formOpen}
        onOpenChange={setFormOpen}
        onSubmit={(submission) => {
          setFormOpen(false)
          setPending({ chatId: chats.newChat(), submission })
        }}
      />
    </div>
  )
}
