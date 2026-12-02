import { type LucideIcon, ShoppingCart } from "lucide-react"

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
  starterPrompts: string[]
}

/**
 * Agent catalog. Add a new agent by appending an entry — the /agents grid,
 * filters and /agents/:slug chat page pick it up automatically.
 */
export const agents: Agent[] = [
  {
    slug: "p2p",
    name: "Procure-to-Pay Agent",
    code: "P2P",
    category: "Procurement",
    status: "Live",
    icon: ShoppingCart,
    summary:
      "Runs the full purchase cycle — requisition to PO, receipt, three-way match and payment.",
    description:
      "The P2P agent turns approved requisitions into purchase orders, tracks supplier confirmations and goods receipts, performs three-way matching against invoices, and queues clean invoices for payment. Exceptions are routed to the right buyer with context attached.",
    capabilities: [
      "Convert requisitions to purchase orders using preferred suppliers and contract pricing",
      "Chase supplier order confirmations and delivery dates",
      "Three-way match PO, receipt and invoice with tolerance rules",
      "Route price, quantity and tax exceptions to owners",
      "Schedule payments to capture early-payment discounts",
    ],
    workflow: [
      "Requisition approved",
      "PO created and sent to supplier",
      "Supplier confirmation tracked",
      "Goods receipt recorded",
      "Invoice captured and matched",
      "Payment scheduled",
    ],
    integrations: ["Purchasing", "Supplier Management", "Inventory", "Financials"],
    starterPrompts: [
      "Create a PO for REQ-1042",
      "Show invoices with match exceptions",
      "What's the status of PO-4518?",
      "Which payments can capture early-pay discounts?",
    ],
  },
]

export const getAgent = (slug: string) => agents.find((a) => a.slug === slug)
