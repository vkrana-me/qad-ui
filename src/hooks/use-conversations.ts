import { useCallback, useEffect, useState } from "react"

import type { ChatMessage } from "@/hooks/use-agent-chat"

export type Conversation = {
  id: string
  title: string
  messages: ChatMessage[]
  updatedAt: number
}

const uid = () => Math.random().toString(36).slice(2, 10)
const storageKey = (slug: string) => `qad-ai:chats:${slug}`

/** A reply interrupted by a reload or chat switch can't resume — mark it stopped. */
const settle = (messages: ChatMessage[]): ChatMessage[] =>
  messages.map((m) => (m.role === "agent" && m.status === "streaming" ? { ...m, status: "stopped" } : m))

export function loadConversations(slug: string): Conversation[] {
  try {
    const raw = localStorage.getItem(storageKey(slug))
    const list = raw ? (JSON.parse(raw) as Conversation[]) : []
    return list.map((c) => ({ ...c, messages: settle(c.messages) }))
  } catch {
    return []
  }
}

const titleFrom = (messages: ChatMessage[]) => {
  const first = messages.find((m) => m.role === "user")?.text ?? "New chat"
  return first.length > 48 ? `${first.slice(0, 48).trimEnd()}…` : first
}

/**
 * Chat history for one agent, kept in this browser only (localStorage).
 * The active chat is a draft until its first message is saved.
 */
export function useConversations(slug: string, initialId?: string) {
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations(slug))
  const [activeId, setActiveId] = useState(() => initialId ?? uid())

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(slug), JSON.stringify(conversations))
    } catch {
      // storage unavailable — history just won't persist
    }
  }, [slug, conversations])

  const save = useCallback((id: string, messages: ChatMessage[]) => {
    if (!messages.length) return
    setConversations((prev) => {
      const existing = prev.find((c) => c.id === id)
      const next: Conversation = {
        id,
        title: existing?.title ?? titleFrom(messages),
        messages,
        updatedAt: Date.now(),
      }
      return [next, ...prev.filter((c) => c.id !== id)]
    })
  }, [])

  const newChat = useCallback(() => {
    const id = uid()
    setActiveId(id)
    return id
  }, [])

  const remove = useCallback(
    (id: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== id))
      if (id === activeId) setActiveId(uid())
    },
    [activeId]
  )

  const active = conversations.find((c) => c.id === activeId)

  return {
    conversations,
    activeId,
    activeMessages: active ? settle(active.messages) : [],
    select: setActiveId,
    newChat,
    save,
    remove,
  }
}
