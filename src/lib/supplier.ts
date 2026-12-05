/**
 * New-supplier request model (BRD §6.3 SUP-01…07). Shared by the agent and the UI.
 */
import type { AuditEntry, RequestCheck, StageStatus } from "@/lib/procurement"

/** The minimum the requestor provides (SUP-03). Everything else is looked up. */
export type SupplierValues = {
  legalName: string
  country: string
  website: string
  contactName: string
  contactEmail: string
  purchase: string
  /** Will the supplier access QAD systems or data? */
  dataAccess: "" | "Yes" | "No"
}

export type SupplierKey = keyof SupplierValues

export const emptySupplier: SupplierValues = {
  legalName: "",
  country: "",
  website: "",
  contactName: "",
  contactEmail: "",
  purchase: "",
  dataAccess: "",
}

/** Company profile the agent finds (web / Dun & Bradstreet in production). */
export type SupplierLookup = {
  source: string
  duns: string
  registeredName: string
  address: string
  website: string
  industry: string
  employees: string
  founded: string
  parent?: string
  sanctions: string
  financialRisk: "Low" | "Moderate" | "High"
  /** Possible existing supplier in Coupa (SUP-01 duplicate check) */
  coupaMatch?: { id: string; name: string; status: string }
}

export type SupplierPrefill = {
  values: Partial<SupplierValues>
  /** Purchase or contract request this supplier is needed for */
  linkedRequestId?: string
}

export type SupplierSubmission = {
  values: SupplierValues
  lookup: SupplierLookup | null
  linkedRequestId?: string
}

/** SUP-05 onboarding statuses */
export type OnboardingStatus = "Requested" | "Invited" | "Responded" | "Under review" | "Active" | "Rejected"

export type SupplierRequest = {
  id: string
  legalName: string
  country: string
  contact: string
  purchase: string
  dataAccess: boolean
  status: OnboardingStatus
  lookup: SupplierLookup | null
  checks: RequestCheck[]
  steps: { label: string; owner: string; status: StageStatus }[]
  linkedRequestId?: string
  /** Supplier number once active in Coupa */
  coupaId?: string
  audit: AuditEntry[]
}
