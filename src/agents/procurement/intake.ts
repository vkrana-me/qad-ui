/**
 * Intake form options and the (mock) document reader that pre-fills it.
 *
 * SAMPLE VALUES. In production the option lists come from Coupa lookups and
 * the reader is a document-extraction service; the shape stays the same.
 */
import { competitiveQuoteThreshold } from "@/agents/procurement/policy"
import type { IntakeKey, IntakePrefill, IntakeValues, RequestKind } from "@/lib/procurement"
import type { FieldSource } from "@/lib/procurement"

export const SAMPLE_QUOTE = "Northbeam_Order_Form_Q-2291.pdf"

export const options = {
  requestType: ["Software / SaaS", "Hardware", "Professional services", "Marketing services", "Facilities", "Other goods"],
  legalEntity: ["QAD Inc. (US01)", "QAD Europe Ltd (GB01)", "QAD Netherlands B.V. (NL01)", "QAD India Pvt Ltd (IN01)", "QAD Australia Pty Ltd (AU01)"],
  department: [
    "Platform Engineering (4200)",
    "Product Management (4300)",
    "Marketing (5100)",
    "Sales (5200)",
    "Finance (6100)",
    "Legal (6200)",
    "IT Operations (7100)",
    "Plant Operations (8100)",
  ],
  productGroup: ["IT · SaaS", "IT · Hardware", "Professional services", "Marketing services", "Facilities", "Office supplies"],
  glAccount: [
    "6420 · Software subscriptions",
    "1610 · Computer equipment",
    "6510 · Consulting fees",
    "6610 · Marketing programs",
    "6710 · Facilities maintenance",
    "6810 · Office supplies",
  ],
  currency: ["USD", "EUR", "GBP", "INR", "AUD"],
  sourcing: ["Competitive quotes (3)", "Sole source", "Existing contract"],
  contractType: ["Order form", "Master services agreement (MSA)", "Statement of work (SOW)", "Non-disclosure agreement (NDA)", "Data processing agreement (DPA)", "Renewal / amendment"],
  autoRenewal: ["Yes", "No"],
  dataAccess: ["Yes", "No"],
} satisfies Partial<Record<IntakeKey, string[]>>

/** Coding the agent recommends for a request type. */
export const codingFor: Record<string, { productGroup: string; glAccount: string }> = {
  "Software / SaaS": { productGroup: "IT · SaaS", glAccount: "6420 · Software subscriptions" },
  Hardware: { productGroup: "IT · Hardware", glAccount: "1610 · Computer equipment" },
  "Professional services": { productGroup: "Professional services", glAccount: "6510 · Consulting fees" },
  "Marketing services": { productGroup: "Marketing services", glAccount: "6610 · Marketing programs" },
  Facilities: { productGroup: "Facilities", glAccount: "6710 · Facilities maintenance" },
  "Other goods": { productGroup: "Office supplies", glAccount: "6810 · Office supplies" },
}

/** The requester's defaults from prior spend. */
const requesterDefaults = {
  department: "Platform Engineering (4200)",
  costCenter: "CC-4210",
}

type Built = { values: Partial<IntakeValues>; sources: IntakePrefill["sources"]; notes: IntakePrefill["notes"] }

function builder(): Built & { set: (k: IntakeKey, v: string, s: FieldSource, note?: string) => void } {
  const b: Built = { values: {}, sources: {}, notes: {} }
  return {
    ...b,
    set(k, v, s, note) {
      b.values[k] = v
      b.sources[k] = s
      if (note) b.notes[k] = note
    },
  }
}

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase())
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

/** Contract paper (order forms, SOWs, agreements) vs a plain quote or catalog buy. */
export function kindForDocument(name: string): RequestKind {
  return name === SAMPLE_QUOTE || /order|sow|statement|contract|agreement|msa|nda|dpa|renewal|subscription|licen/i.test(name)
    ? "contract"
    : "purchase"
}

/** Read a document and propose form values. Mock: derives them from the file name. */
export function extractFromDocument(name: string): IntakePrefill {
  const b = builder()

  if (name === SAMPLE_QUOTE) {
    b.set("title", "Observability platform renewal — 12 months", "document")
    b.set("requestType", "Software / SaaS", "document", "Subscription order form")
    b.set("supplier", "Northbeam Observability Inc.", "document", "Matched supplier SUP-20418 in Coupa")
    b.set("description", "Observability platform, 120 host licenses", "document")
    b.set("amount", "86400", "document", "Quote Q-2291, valid to Dec 31")
    b.set("startDate", "2027-01-01", "document")
    b.set("endDate", "2027-12-31", "document")
    b.set("legalEntity", "QAD Inc. (US01)", "document", "Bill-to on the order form")
    b.set("department", requesterDefaults.department, "history", "Same as last 3 renewals")
    b.set("productGroup", "IT · SaaS", "history")
    b.set("glAccount", "6420 · Software subscriptions", "history", "Used on 4 prior invoices")
    b.set("costCenter", requesterDefaults.costCenter, "history")
    b.set("sourcing", "Sole source", "agent", `Over $${competitiveQuoteThreshold / 1000}k — incumbent renewal`)
    b.set(
      "justification",
      "Renewal of the incumbent platform used by all engineering teams. Switching would require re-instrumenting 120 hosts and retraining on-call staff; pricing is within 3% of last year.",
      "agent",
      "Drafted by the agent — please confirm"
    )
    b.set("contractType", "Order form", "document")
    b.set("autoRenewal", "Yes", "document", "Renews annually unless cancelled 30 days before")
    b.set("dataAccess", "Yes", "document", "Ingests QAD system logs and metrics")
  } else {
    const n = name.toLowerCase()
    const type = /sow|service|consult|statement|translat|training/.test(n)
      ? "Professional services"
      : /laptop|hardware|device|server/.test(n)
        ? "Hardware"
        : /marketing|agency|campaign|event/.test(n)
          ? "Marketing services"
          : /order|subscription|licen|saas|renewal|contract/.test(n)
            ? "Software / SaaS"
            : "Other goods"
    const vendor = titleCase(name.replace(/\.[^.]+$/, "").split(/[_\-\s]+/)[0] || "Supplier")
    const amount = Math.round((5_000 + (hash(name) % 115_000)) / 100) * 100
    const supplier = `${vendor} Ltd.`

    b.set("title", `${vendor} — ${type.toLowerCase()}`, "document")
    b.set("requestType", type, "document")
    b.set("supplier", supplier, "document", "Not yet in Coupa — supplier onboarding will start on submit")
    b.set("description", `${type} as described in ${name}`, "document")
    b.set("amount", String(amount), "document")
    if (type !== "Hardware" && type !== "Other goods") {
      b.set("startDate", "2027-01-01", "document")
      b.set("endDate", "2027-12-31", "document")
    }
    b.set("legalEntity", "QAD Inc. (US01)", "document")
    b.set("department", requesterDefaults.department, "history", "Your home department")
    b.set("productGroup", codingFor[type].productGroup, "policy", "Recommended for this request type")
    b.set("glAccount", codingFor[type].glAccount, "policy", "Recommended for this request type")
    b.set("costCenter", requesterDefaults.costCenter, "history")
    if (amount > competitiveQuoteThreshold) b.set("sourcing", "Competitive quotes (3)", "policy", `Required over $${competitiveQuoteThreshold / 1000}k`)
    if (kindForDocument(name) === "contract") {
      b.set("contractType", /sow|statement/.test(n) ? "Statement of work (SOW)" : /nda/.test(n) ? "Non-disclosure agreement (NDA)" : /msa|agreement/.test(n) ? "Master services agreement (MSA)" : "Order form", "document")
      b.set("autoRenewal", "No", "document")
    }
  }

  return { values: b.values, sources: b.sources, notes: b.notes, documents: [name], kind: kindForDocument(name) }
}

/** Build a form from what the user said in chat (laptop scenario). */
export function laptopPrefill(qty: number): IntakePrefill {
  const b = builder()
  b.set("title", `Engineering laptops × ${qty}`, "user")
  b.set("requestType", "Hardware", "user")
  b.set("supplier", "Brightline Computers", "history", "Preferred catalog supplier")
  b.set("description", `${qty} × 14" developer laptop, 32 GB`, "user")
  b.set("amount", String(qty * 1_950), "policy", "Catalog price $1,950 each")
  b.set("startDate", "2027-01-06", "user", "Need-by date")
  b.set("legalEntity", "QAD Inc. (US01)", "history")
  b.set("department", requesterDefaults.department, "history", "Your home department")
  b.set("productGroup", "IT · Hardware", "history")
  b.set("glAccount", "1610 · Computer equipment", "policy", "Capitalised over $1,500 per unit")
  b.set("costCenter", requesterDefaults.costCenter, "history")
  if (qty * 1_950 > competitiveQuoteThreshold) b.set("sourcing", "Existing contract", "policy", "Catalog pricing under master agreement")
  return { values: b.values, sources: b.sources, notes: b.notes, documents: [], kind: "purchase" }
}
