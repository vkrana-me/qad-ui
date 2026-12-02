/**
 * Procurement request model shared by the agent (which produces snapshots)
 * and the chat UI (which renders them as cards).
 */

export type RequestStatus =
  | "Draft"
  | "In approval"
  | "Procurement review"
  | "Legal review"
  | "Out for signature"
  | "PO issued"
  | "Parked"

/** Where a field value came from — shown so users can trust AI-filled data. */
export type FieldSource = "document" | "history" | "user" | "policy"

export type RequestField = {
  key: string
  label: string
  value: string
  source: FieldSource
  /** Why the agent chose this value, e.g. "Matched 4 prior invoices" */
  note?: string
}

export type CheckStatus = "pass" | "warn" | "fail"
export type RequestCheck = { label: string; status: CheckStatus; detail: string }

export type ApprovalStatus = "approved" | "pending" | "waiting"
export type Approver = { role: string; name: string; rule: string; status: ApprovalStatus }

export type ContractTerm = { term: string; preferred: string; found: string; ok: boolean; needsLegal: boolean }
export type ContractReview = {
  lane: "Procurement" | "Legal"
  summary: string
  terms: ContractTerm[]
}

export type StageStatus = "done" | "current" | "upcoming" | "parked"
export type RequestStage = { label: string; status: StageStatus; owner: string; sla: string }

export type AuditEntry = { at: string; actor: string; action: string }

export type ProcurementRequest = {
  id: string
  title: string
  status: RequestStatus
  /** Set while Parked: who/what the request is waiting on */
  parkedOn?: string
  /** Status to return to when un-parked */
  resumeTo?: RequestStatus
  amount: number
  documents: string[]
  fields: RequestField[]
  checks: RequestCheck[]
  approvals: Approver[]
  contract: ContractReview | null
  stages: RequestStage[]
  /** Records created in Coupa */
  outputs: { label: string; id: string }[]
  audit: AuditEntry[]
}

export const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

export const sourceLabel: Record<FieldSource, string> = {
  document: "From document",
  history: "Prior spend",
  user: "You",
  policy: "Policy",
}
