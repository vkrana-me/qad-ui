import { useCallback, useEffect, useRef, useState } from "react"

import type { AgentResponder, AgentTable } from "@/lib/agent-runtime"
import type { IntakePrefill, IntakeSubmission, ProcurementRequest } from "@/lib/procurement"
import type { SupplierPrefill, SupplierRequest, SupplierSubmission } from "@/lib/supplier"

export type ToolStep = { id: string; label: string; done: boolean }

export type ChatMessage =
  | { id: string; role: "user"; text: string; attachments?: string[] }
  | {
      id: string
      role: "agent"
      text: string
      steps: ToolStep[]
      tables: AgentTable[]
      /** Request snapshots (absent in chats saved before cards existed) */
      requests?: ProcurementRequest[]
      /** Pre-filled intake forms offered for review */
      forms?: IntakePrefill[]
      /** Pre-filled new-supplier forms */
      supplierForms?: SupplierPrefill[]
      /** New-supplier request snapshots */
      suppliers?: SupplierRequest[]
      suggestions: string[]
      status: "streaming" | "done" | "stopped" | "error"
    }

type AgentMessage = Extract<ChatMessage, { role: "agent" }>

const uid = () => Math.random().toString(36).slice(2, 10)

type Options = {
  /** Messages to resume from (e.g. a saved conversation) */
  initialMessages?: ChatMessage[]
  /** Called whenever the transcript changes, for persistence */
  onChange?: (messages: ChatMessage[]) => void
  /** Called live (not on resume) when the agent offers a pre-filled form */
  onForm?: (form: IntakePrefill) => void
  /** Same, for the new-supplier form */
  onSupplierForm?: (form: SupplierPrefill) => void
}

/** A completed form sent along with the message */
export type SendPayload = { form?: IntakeSubmission; supplier?: SupplierSubmission }

export function useAgentChat(
  responder: AgentResponder | undefined,
  { initialMessages = [], onChange, onForm, onSupplierForm }: Options = {}
) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages)
  const [busy, setBusy] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const onChangeRef = useRef(onChange)
  const onFormRef = useRef(onForm)
  const onSupplierFormRef = useRef(onSupplierForm)

  useEffect(() => {
    onChangeRef.current = onChange
    onFormRef.current = onForm
    onSupplierFormRef.current = onSupplierForm
  }, [onChange, onForm, onSupplierForm])

  // Report transcript changes — not the initial/resumed state, so opening an
  // old chat doesn't re-save it (and bump it to the top of recents).
  const initialRef = useRef(messages)
  useEffect(() => {
    if (messages !== initialRef.current && messages.length) onChangeRef.current?.(messages)
  }, [messages])

  // Abort any in-flight reply when the chat unmounts.
  useEffect(() => () => abortRef.current?.abort(), [])

  const send = useCallback(
    async (raw: string, attachments: string[] = [], payload: SendPayload = {}) => {
      const text = raw.trim() || (attachments.length ? "Read the attached document" : "")
      if (!text || busy || !responder) return

      const history = messages.map((m) => ({ role: m.role, text: m.text }))
      const agentId = uid()
      setMessages((prev) => [
        ...prev,
        { id: uid(), role: "user", text, ...(attachments.length && { attachments }) },
        { id: agentId, role: "agent", text: "", steps: [], tables: [], requests: [], suggestions: [], status: "streaming" },
      ])
      setBusy(true)

      const patch = (fn: (m: AgentMessage) => AgentMessage) =>
        setMessages((prev) =>
          prev.map((m) => (m.id === agentId && m.role === "agent" ? fn(m) : m))
        )

      const controller = new AbortController()
      abortRef.current = controller
      try {
        for await (const ev of responder({ text, attachments, ...payload }, history, controller.signal)) {
          switch (ev.type) {
            case "step":
              patch((m) => ({ ...m, steps: [...m.steps, { id: ev.id, label: ev.label, done: false }] }))
              break
            case "step-done":
              patch((m) => ({ ...m, steps: m.steps.map((s) => (s.id === ev.id ? { ...s, done: true } : s)) }))
              break
            case "text":
              patch((m) => ({ ...m, text: m.text + ev.delta }))
              break
            case "table":
              patch((m) => ({ ...m, tables: [...m.tables, ev.table] }))
              break
            case "request":
              patch((m) => ({ ...m, requests: [...(m.requests ?? []), ev.request] }))
              break
            case "form":
              patch((m) => ({ ...m, forms: [...(m.forms ?? []), ev.form] }))
              onFormRef.current?.(ev.form)
              break
            case "supplier-form":
              patch((m) => ({ ...m, supplierForms: [...(m.supplierForms ?? []), ev.form] }))
              onSupplierFormRef.current?.(ev.form)
              break
            case "supplier":
              patch((m) => ({ ...m, suppliers: [...(m.suppliers ?? []), ev.supplier] }))
              break
            case "suggestions":
              patch((m) => ({ ...m, suggestions: ev.items }))
              break
          }
        }
        patch((m) => ({ ...m, status: "done" }))
      } catch (err) {
        const aborted = err instanceof DOMException && err.name === "AbortError"
        patch((m) => ({
          ...m,
          status: aborted ? "stopped" : "error",
          text: aborted ? m.text : m.text || "Something went wrong. Please try again.",
        }))
      } finally {
        abortRef.current = null
        setBusy(false)
      }
    },
    [busy, messages, responder]
  )

  const stop = useCallback(() => abortRef.current?.abort(), [])

  const reset = useCallback(() => {
    abortRef.current?.abort()
    setMessages([])
  }, [])

  return { messages, busy, send, stop, reset }
}
