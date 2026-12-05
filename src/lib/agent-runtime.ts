/**
 * Agent runtime contract.
 *
 * The chat UI consumes an async stream of AgentEvents. Today a scripted mock
 * implements it (see agents/procurement); to go live, write a responder that
 * calls your backend (SSE / fetch stream) and yields the same events.
 */

import type { IntakePrefill, IntakeSubmission, ProcurementRequest } from "@/lib/procurement"
import type { SupplierPrefill, SupplierRequest, SupplierSubmission } from "@/lib/supplier"

export type AgentTable = {
  caption?: string
  columns: string[]
  rows: (string | number)[][]
}

export type AgentEvent =
  /** Agent started a tool step (e.g. "Looking up REQ-1042") */
  | { type: "step"; id: string; label: string }
  /** Tool step finished */
  | { type: "step-done"; id: string }
  /** Streamed text chunk */
  | { type: "text"; delta: string }
  /** Structured result shown as a table */
  | { type: "table"; table: AgentTable }
  /** Snapshot of a procurement request, rendered as an interactive card */
  | { type: "request"; request: ProcurementRequest }
  /** Pre-filled intake form; the chat opens it for review */
  | { type: "form"; form: IntakePrefill }
  /** Pre-filled new-supplier form; the chat opens it for review */
  | { type: "supplier-form"; form: SupplierPrefill }
  /** Snapshot of a new-supplier request */
  | { type: "supplier"; supplier: SupplierRequest }
  /** Follow-up prompts offered to the user */
  | { type: "suggestions"; items: string[] }

export type ChatTurn = { role: "user" | "agent"; text: string }

/** What the user sent: message text, names of attached documents, or a completed form. */
export type AgentInput = {
  text: string
  attachments: string[]
  form?: IntakeSubmission
  supplier?: SupplierSubmission
}

export type AgentResponder = (
  input: AgentInput,
  history: ChatTurn[],
  signal: AbortSignal
) => AsyncIterable<AgentEvent>

/** Abortable delay used by mock responders to simulate latency. */
export function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("Aborted", "AbortError"))
    const t = setTimeout(resolve, ms)
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(t)
        reject(new DOMException("Aborted", "AbortError"))
      },
      { once: true }
    )
  })
}

/** Yield text word by word so mock replies stream like a real model. */
export async function* streamText(text: string, signal: AbortSignal, ms = 18) {
  for (const word of text.split(/(\s+)/)) {
    if (!word) continue
    await sleep(ms, signal)
    yield { type: "text", delta: word } as AgentEvent
  }
}

/** Run one tool step: announce, wait, complete. */
export async function* toolStep(
  id: string,
  label: string,
  signal: AbortSignal,
  ms = 550
): AsyncGenerator<AgentEvent> {
  yield { type: "step", id, label }
  await sleep(ms, signal)
  yield { type: "step-done", id }
}
