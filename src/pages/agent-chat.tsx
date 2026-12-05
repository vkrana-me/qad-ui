import { ClipboardList, Menu } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { useParams, useSearchParams } from "react-router"

import { responders } from "@/agents"
import { ChatSidebar } from "@/components/chat/chat-sidebar"
import { ChatView } from "@/components/chat/chat-view"
import { IntakeFormDialog } from "@/components/chat/intake-form-dialog"
import { SupplierFormDialog } from "@/components/chat/supplier-form-dialog"
import { WorkflowPicker } from "@/components/chat/workflow-picker"
import { Button } from "@/components/ui/button"
import { getAgent } from "@/data/agents"
import type { ChatMessage, SendPayload } from "@/hooks/use-agent-chat"
import { useConversations } from "@/hooks/use-conversations"
import type { RequestKind, Workflow } from "@/lib/procurement"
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
  // New request: pick a workflow, fill its form; a submission starts a new chat
  const [pickerOpen, setPickerOpen] = useState(() => params.get("new") === "request")
  const [open, setOpen] = useState<{ form: RequestKind | "supplier" | null; key: number }>({ form: null, key: 0 })
  const [pending, setPending] = useState<{ chatId: string; payload: SendPayload } | null>(null)

  const openPicker = () => {
    setDrawerOpen(false)
    setPickerOpen(true)
  }
  const pick = (w: Workflow) => {
    setPickerOpen(false)
    setOpen((o) => ({ form: w, key: o.key + 1 }))
  }
  const close = () => setOpen((o) => ({ ...o, form: null }))
  const startChat = (payload: SendPayload) => {
    close()
    setPending({ chatId: chats.newChat(), payload })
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
    onNewRequest: openPicker,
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
          <Button variant="ghost" size="icon" onClick={openPicker} aria-label="New request">
            <ClipboardList />
          </Button>
        </header>

        <ChatView
          key={activeId}
          agent={agent}
          responder={responders[slug]}
          initialMessages={chats.activeMessages}
          onChange={onChange}
          autoSubmit={pending?.chatId === activeId ? pending.payload : undefined}
          onAutoSubmitted={() => setPending(null)}
        />
      </main>

      <WorkflowPicker open={pickerOpen} onOpenChange={setPickerOpen} onPick={pick} />
      <IntakeFormDialog
        key={`i${open.key}`}
        open={open.form === "purchase" || open.form === "contract"}
        onOpenChange={(o) => !o && close()}
        prefill={
          open.form === "purchase" || open.form === "contract"
            ? { values: {}, sources: {}, notes: {}, documents: [], kind: open.form }
            : undefined
        }
        onSubmit={(form) => startChat({ form })}
      />
      <SupplierFormDialog
        key={`s${open.key}`}
        open={open.form === "supplier"}
        onOpenChange={(o) => !o && close()}
        onSubmit={(supplier) => startChat({ supplier })}
      />
    </div>
  )
}
