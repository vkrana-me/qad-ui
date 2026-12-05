import { type LucideIcon, ShoppingCart } from "lucide-react"

import { SAMPLE_QUOTE } from "@/agents/procurement/intake"

export const agentCategories = [
  "Procurement",
  "Finance",
  "Sales",
  "Supply Chain",
  "Manufacturing",
] as const

export type AgentCategory = (typeof agentCategories)[number]
export type AgentStatus = "Live" | "Beta" | "Coming soon"

export type Agent = {
  /** URL id: /agents/:slug */
  slug: string
  name: string
  /** Short code shown on the card, e.g. "P2P" */
  code: string
  category: AgentCategory
  status: AgentStatus
  icon: LucideIcon
  /** One line for the catalog card */
  summary: string
  /** Paragraph for the detail page */
  description: string
  capabilities: string[]
  /** Ordered steps the agent runs */
  workflow: string[]
  /** QAD modules / systems it works with */
  integrations: string[]
  /** Suggested first messages shown in an empty chat */
  starterPrompts: { text: string; attachments?: string[] }[]
}

/**
 * Agent catalog. Add a new agent by appending an entry — the /agents grid,
 * filters and /agents/:slug chat page pick it up automatically.
 */
export const agents: Agent[] = [
  {
    slug: "procurement",
    name: "Procurement Agent",
    code: "Procurement",
    category: "Procurement",
    status: "Beta",
    icon: ShoppingCart,
    summary:
      "One front door for procurement requests inside Coupa — from quote to signed contract and PO.",
    description:
      "Describe what you need or attach a quote, contract or SOW. The agent fills in the request, recommends GL, department, product group and legal entity, checks the supplier, budget and purchasing policy, and routes it through QAD's approval matrix. Procurement verifies commercial terms with an AI pre-screen; only contracts that need legal judgment reach Legal, ready to review.",
    capabilities: [
      "Fill the intake form from quotes, contracts, SOWs and prior spend",
      "Recommend GL account, department, product group and legal entity",
      "Check supplier status, available budget and purchasing policy before submission",
      "Route approvals by department, product group and amount (Delegation of Authority)",
      "Pre-screen contracts against QAD-preferred terms; send only legal issues to Legal (GC AI)",
      "Send for DocuSign signature, then create the contract, requisition and PO in Coupa",
      "Park requests waiting on a vendor, requestor or budget owner, with SLAs and a full audit trail",
    ],
    workflow: ["Intake", "Approval", "Contract review", "Signature", "Requisition & PO"],
    integrations: ["Coupa", "GC AI", "DocuSign"],
    starterPrompts: [
      { text: "Raise a request from the sample quote", attachments: [SAMPLE_QUOTE] },
      { text: "I need 5 laptops for new engineers" },
      { text: "We need a mutual NDA with Acme Robotics" },
      { text: "Set up a new supplier for translation services" },
      { text: "Show my requests" },
    ],
  },
]

export const getAgent = (slug: string) => agents.find((a) => a.slug === slug)
