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
  | "Completed"
  | "Parked"

/** The three front-door workflows (meeting feedback: route by what the user needs). */
export type RequestKind = "purchase" | "contract"
export type Workflow = RequestKind | "supplier"

/** Where a field value came from — shown so users can trust AI-filled data. */
export type FieldSource = "document" | "history" | "user" | "policy" | "agent" | "request" | "lookup"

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
  kind?: RequestKind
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
  /** The form behind this request, so it can be reopened for editing */
  intake?: Omit<IntakeSubmission, "submit" | "requestId">
}

export const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

export const sourceLabel: Record<FieldSource, string> = {
  document: "From document",
  history: "Prior spend",
  user: "You",
  policy: "Policy",
  agent: "Drafted",
  request: "From request",
  lookup: "Looked up",
}

/* ------------------------------------------------------------------ */
/* Intake form                                                         */
/* ------------------------------------------------------------------ */

export type IntakeValues = {
  title: string
  requestType: string
  supplier: string
  description: string
  amount: string
  currency: string
  startDate: string
  endDate: string
  legalEntity: string
  department: string
  productGroup: string
  glAccount: string
  costCenter: string
  sourcing: string
  justification: string
  /** Contract requests only */
  contractType: string
  autoRenewal: string
  dataAccess: string
}

export type IntakeKey = keyof IntakeValues

/** Values the agent proposes for the form, with where each one came from. */
export type IntakePrefill = {
  values: Partial<IntakeValues>
  sources: Partial<Record<IntakeKey, FieldSource>>
  notes: Partial<Record<IntakeKey, string>>
  documents: string[]
  /** Purchase or contract; the form lets the user switch */
  kind?: RequestKind
  /** Set when the form edits an existing request */
  requestId?: string
}

/** A completed form sent to the agent. */
export type IntakeSubmission = {
  values: IntakeValues
  sources: Partial<Record<IntakeKey, FieldSource>>
  notes: Partial<Record<IntakeKey, string>>
  documents: string[]
  kind: RequestKind
  requestId?: string
  /** false = save as draft */
  submit: boolean
}

export const emptyIntake: IntakeValues = {
  title: "",
  requestType: "",
  supplier: "",
  description: "",
  amount: "",
  currency: "USD",
  startDate: "",
  endDate: "",
  legalEntity: "",
  department: "",
  productGroup: "",
  glAccount: "",
  costCenter: "",
  sourcing: "",
  justification: "",
  contractType: "",
  autoRenewal: "",
  dataAccess: "",
}

export const parseAmount = (s: string) => Number(s.replace(/[^\d.]/g, "")) || 0
