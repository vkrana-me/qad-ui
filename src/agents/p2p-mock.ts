import {
  type AgentEvent,
  type AgentResponder,
  sleep,
  streamText,
  toolStep,
} from "@/lib/agent-runtime"

/* ------------------------------------------------------------------ */
/* Demo data — fictional, for the scripted P2P agent only.            */
/* ------------------------------------------------------------------ */

type Requisition = {
  id: string
  item: string
  qty: string
  site: string
  supplier: string
  unitPrice: number
  approved: boolean
}

const requisitions: Requisition[] = [
  { id: "REQ-1042", item: "Hydraulic pump seal kit", qty: "200 ea", site: "Plant 2", supplier: "Acme Seals Co.", unitPrice: 14.5, approved: true },
  { id: "REQ-1043", item: "Cold-rolled steel coil 2 mm", qty: "5 t", site: "Plant 1", supplier: "Northwind Steel", unitPrice: 910, approved: true },
  { id: "REQ-1045", item: "Cut-resistant safety gloves", qty: "600 pr", site: "Plant 2", supplier: "SafeHands Ltd.", unitPrice: 3.2, approved: false },
]

type PO = {
  id: string
  supplier: string
  item: string
  value: string
  timeline: [string, string | null][]
}

const purchaseOrders: PO[] = [
  {
    id: "PO-4518",
    supplier: "Acme Seals Co.",
    item: "O-ring assortment",
    value: "$4,820.00",
    timeline: [
      ["PO sent", "Nov 18"],
      ["Supplier confirmed", "Nov 19"],
      ["Goods received", "Nov 26"],
      ["Invoice matched", null],
      ["Payment scheduled", null],
    ],
  },
  {
    id: "PO-4519",
    supplier: "Northwind Steel",
    item: "Steel plate 6 mm",
    value: "$18,200.00",
    timeline: [
      ["PO sent", "Nov 21"],
      ["Supplier confirmed", "Nov 22"],
      ["Goods received", null],
      ["Invoice matched", null],
      ["Payment scheduled", null],
    ],
  },
]

const exceptions = [
  { invoice: "INV-88231", po: "PO-4518", supplier: "Acme Seals Co.", issue: "Price variance", detail: "+4.2% vs PO", amount: "$202.44" },
  { invoice: "INV-88240", po: "PO-4511", supplier: "Northwind Steel", issue: "Quantity mismatch", detail: "Billed 120, received 100", amount: "$1,820.00" },
  { invoice: "INV-88245", po: "PO-4507", supplier: "SafeHands Ltd.", issue: "Missing receipt", detail: "No goods receipt posted", amount: "$960.00" },
]

const payments = [
  { invoice: "INV-88197", supplier: "Acme Seals Co.", amount: 6400, terms: "2/10 net 30", discountBy: "Dec 4" },
  { invoice: "INV-88202", supplier: "Northwind Steel", amount: 22750, terms: "1/15 net 45", discountBy: "Dec 9" },
  { invoice: "INV-88214", supplier: "Delta Fasteners", amount: 3180, terms: "2/10 net 30", discountBy: "Dec 6" },
]

let nextPo = 4521
const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" })

/* ------------------------------------------------------------------ */
/* Intents                                                            */
/* ------------------------------------------------------------------ */

async function* createPo(reqId: string | undefined, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  const req = requisitions.find((r) => r.id === reqId) ?? (reqId ? undefined : requisitions[0])
  yield* toolStep("lookup", `Looking up ${reqId ?? "approved requisitions"}`, signal)
  if (!req) {
    yield* streamText(`I couldn't find **${reqId}**. Open requisitions are ${requisitions.map((r) => r.id).join(", ")}.`, signal)
    yield { type: "suggestions", items: requisitions.map((r) => `Create a PO for ${r.id}`) }
    return
  }
  if (!req.approved) {
    yield* streamText(`**${req.id}** (${req.item}) is still awaiting approval, so I can't raise a PO yet. I've nudged the approver.`, signal)
    yield { type: "suggestions", items: ["Create a PO for REQ-1042", "Show invoices with match exceptions"] }
    return
  }
  yield* toolStep("supplier", `Selecting supplier from contract — ${req.supplier}`, signal)
  yield* toolStep("price", "Applying contract pricing", signal)
  const poId = `PO-${nextPo++}`
  yield* toolStep("create", `Creating ${poId} and sending to supplier`, signal, 700)
  const qtyNum = parseFloat(req.qty)
  const total = req.unitPrice * qtyNum
  // Remember the new PO so follow-up status questions can find it.
  purchaseOrders.push({
    id: poId,
    supplier: req.supplier,
    item: req.item,
    value: usd(total),
    timeline: [
      ["PO sent", new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })],
      ["Supplier confirmed", null],
      ["Goods received", null],
      ["Invoice matched", null],
      ["Payment scheduled", null],
    ],
  })
  const supplierEnd = req.supplier.endsWith(".") ? req.supplier : `${req.supplier}.`
  yield* streamText(`Done — **${poId}** was created from **${req.id}** and sent to ${supplierEnd} I'll track their confirmation and alert you if the delivery date slips.`, signal)
  yield {
    type: "table",
    table: {
      caption: poId,
      columns: ["Item", "Qty", "Unit price", "Total", "Site"],
      rows: [[req.item, req.qty, usd(req.unitPrice), usd(total), req.site]],
    },
  }
  yield { type: "suggestions", items: [`What's the status of ${poId}?`, "Show invoices with match exceptions"] }
}

async function* showExceptions(signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("fetch", "Fetching unmatched invoices", signal)
  yield* toolStep("match", "Running three-way match against POs and receipts", signal, 800)
  yield* streamText(`I found **${exceptions.length} invoices** that failed three-way match. The price variance on INV-88231 is within your 5% tolerance band and can be approved.`, signal)
  yield {
    type: "table",
    table: {
      caption: "Match exceptions",
      columns: ["Invoice", "PO", "Supplier", "Issue", "Detail", "Amount"],
      rows: exceptions.map((e) => [e.invoice, e.po, e.supplier, e.issue, e.detail, e.amount]),
    },
  }
  yield { type: "suggestions", items: ["Approve the price variance on INV-88231", "Which payments can capture early-pay discounts?"] }
}

async function* approveException(invoice: string, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  const ex = exceptions.find((e) => e.invoice === invoice)
  yield* toolStep("check", `Checking ${invoice} against tolerance rules`, signal)
  if (!ex) {
    yield* streamText(`I couldn't find an open exception for **${invoice}**.`, signal)
    return
  }
  if (ex.issue !== "Price variance") {
    yield* streamText(`**${invoice}** has a ${ex.issue.toLowerCase()} (${ex.detail}). That needs a receipt correction or a credit note, so I've routed it to the buyer for ${ex.po}.`, signal)
    return
  }
  yield* toolStep("approve", "Approving variance and updating match", signal)
  yield* toolStep("queue", "Queuing invoice for payment", signal)
  yield* streamText(`Approved. **${invoice}** is now matched and queued for the next payment run. The ${ex.detail} variance (${ex.amount}) was logged against ${ex.supplier} for review.`, signal)
  yield { type: "suggestions", items: ["Which payments can capture early-pay discounts?", "What's the status of PO-4518?"] }
}

async function* poStatus(poId: string, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("lookup", `Looking up ${poId}`, signal)
  const po = purchaseOrders.find((p) => p.id === poId)
  if (!po) {
    yield* streamText(`I don't see **${poId}** in open orders. Try ${purchaseOrders.map((p) => p.id).join(" or ")}.`, signal)
    return
  }
  const done = po.timeline.filter(([, d]) => d)
  const next = po.timeline.find(([, d]) => !d)?.[0]
  yield* streamText(`**${po.id}** — ${po.item} from ${po.supplier} (${po.value}). Last step: **${done.at(-1)?.[0]}** on ${done.at(-1)?.[1]}. Next: ${next ?? "complete"}.`, signal)
  yield {
    type: "table",
    table: {
      caption: `${po.id} progress`,
      columns: ["Step", "Date"],
      rows: po.timeline.map(([s, d]) => [s, d ?? "Pending"]),
    },
  }
  yield { type: "suggestions", items: ["Show invoices with match exceptions", "Create a PO for REQ-1043"] }
}

async function* earlyPay(signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("scan", "Scanning approved invoices for discount terms", signal)
  yield* toolStep("cash", "Checking cash position for the week", signal)
  const rows = payments.map((p) => {
    const pct = parseFloat(p.terms) / 100
    return { ...p, saving: p.amount * pct }
  })
  const total = rows.reduce((s, r) => s + r.saving, 0)
  yield* streamText(`Paying these **${rows.length} invoices** before their discount dates saves **${usd(total)}**. Cash covers all three — shall I schedule them?`, signal)
  yield {
    type: "table",
    table: {
      caption: "Early-pay opportunities",
      columns: ["Invoice", "Supplier", "Amount", "Terms", "Pay by", "Saving"],
      rows: rows.map((r) => [r.invoice, r.supplier, usd(r.amount), r.terms, r.discountBy, usd(r.saving)]),
    },
  }
  yield { type: "suggestions", items: ["Yes, schedule all three payments", "Show invoices with match exceptions"] }
}

async function* schedulePayments(signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("batch", "Creating payment batch", signal)
  yield* toolStep("approve", "Requesting treasury approval", signal, 700)
  yield* streamText("Scheduled. The batch is waiting for treasury approval and will release automatically once approved — before every discount date.", signal)
}

async function* help(signal: AbortSignal): AsyncGenerator<AgentEvent> {
  await sleep(250, signal)
  yield* streamText("I'm the Procure-to-Pay agent. I can turn requisitions into purchase orders, track orders and receipts, three-way match invoices, resolve exceptions and schedule payments. Try one of these:", signal)
  yield {
    type: "suggestions",
    items: [
      "Create a PO for REQ-1042",
      "Show invoices with match exceptions",
      "What's the status of PO-4518?",
      "Which payments can capture early-pay discounts?",
    ],
  }
}

/* ------------------------------------------------------------------ */
/* Router                                                             */
/* ------------------------------------------------------------------ */

export const p2pMockResponder: AgentResponder = async function* (input, _history, signal) {
  const text = input.toLowerCase()
  const req = input.match(/REQ-?\s?(\d{4})/i)
  const po = input.match(/PO-?\s?(\d{4})/i)
  const inv = input.match(/INV-?\s?(\d{5})/i)

  if (inv && /approv|accept|resolve/.test(text)) return yield* approveException(`INV-${inv[1]}`, signal)
  if (/schedule|yes/.test(text) && /pay/.test(text)) return yield* schedulePayments(signal)
  if (req || /(create|raise|make).*(po|purchase order)/.test(text)) return yield* createPo(req ? `REQ-${req[1]}` : undefined, signal)
  if (po) return yield* poStatus(`PO-${po[1]}`, signal)
  if (/exception|mismatch|match|variance|invoice/.test(text)) return yield* showExceptions(signal)
  if (/discount|early|payment|pay/.test(text)) return yield* earlyPay(signal)
  return yield* help(signal)
}
