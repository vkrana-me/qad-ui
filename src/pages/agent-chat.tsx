import { ClipboardList, Menu, Plus } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { useParams } from "react-router"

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
  const chats = useConversations(slug)
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  // Intake form opened from the menu; a submission starts a new chat
  const [formOpen, setFormOpen] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [pending, setPending] = useState<{ chatId: string; submission: IntakeSubmission } | null>(null)

  const openRequestForm = () => {
    setDrawerOpen(false)
    setFormKey((k) => k + 1)
    setFormOpen(true)
  }

  const { activeId, save } = chats
  const onChange = useCallback((messages: ChatMessage[]) => save(activeId, messages), [activeId, save])

  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [drawerOpen])

  if (!agent) return <NotFoundPage />

  const sidebarProps = {
    agent,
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
          onNewChat={chats.newChat}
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
              onNewChat={() => {
                chats.newChat()
                setDrawerOpen(false)
              }}
            />
          </aside>
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        {/* Mobile-only header: menu + new chat */}
        <header className="flex h-14 shrink-0 items-center justify-between px-3 md:hidden">
          <Button variant="ghost" size="icon" onClick={() => setDrawerOpen(true)} aria-label="Open chats">
            <Menu />
          </Button>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" onClick={openRequestForm} aria-label="New request form">
              <ClipboardList />
            </Button>
            <Button variant="ghost" size="icon" onClick={chats.newChat} aria-label="New chat">
              <Plus />
            </Button>
          </div>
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
