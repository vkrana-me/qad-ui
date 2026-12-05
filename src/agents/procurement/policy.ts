/**
 * Purchasing policy as configuration, not code (BRD §1.5).
 *
 * SAMPLE VALUES for the demo. Replace with QAD's Procurement Purchasing Policy
 * (POL-2066-1) and the Delegation of Authority / Signature Approval Matrix.
 */

export const policyRef = "POL-2066-1 (sample values)"

/** Delegation of Authority: approvers by amount band. Roles are cumulative. */
export const approvalMatrix: { upTo: number; band: string; roles: string[] }[] = [
  { upTo: 10_000, band: "Up to $10k", roles: ["Budget owner"] },
  { upTo: 50_000, band: "$10k – $50k", roles: ["Budget owner", "Department head"] },
  { upTo: 250_000, band: "$50k – $250k", roles: ["Budget owner", "Department head", "VP of function", "Procurement"] },
  { upTo: Infinity, band: "Over $250k", roles: ["Budget owner", "Department head", "VP of function", "Procurement", "CFO"] },
]

/** Above this amount, 3 competitive quotes or a sole-source justification are required. */
export const competitiveQuoteThreshold = 25_000

/**
 * Contracts below this value with no legal-only deviations skip Legal and are
 * cleared by Procurement (meeting feedback: "skip Legal under ~$25k").
 */
export const legalReviewThreshold = 25_000

/** Product groups that always need a contract record (not catalog buys). */
export const contractCategories = ["IT · SaaS", "Professional services", "Marketing services"]

/** QAD-preferred commercial terms. `legal: true` deviations need Legal judgment. */
export const preferredTerms: { term: string; preferred: string; legal: boolean }[] = [
  { term: "Payment terms", preferred: "Net 60", legal: false },
  { term: "Price increase cap", preferred: "≤ 5% per year", legal: false },
  { term: "Auto-renewal notice", preferred: "≥ 60 days", legal: false },
  { term: "Termination for convenience", preferred: "30 days' notice", legal: false },
  { term: "Limitation of liability", preferred: "≥ 12 months' fees", legal: true },
  { term: "Data protection", preferred: "QAD DPA attached", legal: true },
  { term: "Governing law", preferred: "Entity's home jurisdiction", legal: true },
]

/** Service levels per step (business days). */
export const sla = {
  intake: "1 day",
  approval: "2 days",
  procurement: "2 days",
  legal: "5 days",
  /** Procurement pre-screen plus Legal, when needed */
  contract: "up to 7 days",
  signature: "3 days",
  po: "1 day",
}

export const routeFor = (amount: number) =>
  approvalMatrix.find((b) => amount <= b.upTo) ?? approvalMatrix[approvalMatrix.length - 1]
