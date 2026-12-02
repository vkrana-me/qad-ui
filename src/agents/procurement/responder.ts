import {
  approvalMatrix,
  competitiveQuoteThreshold,
  contractCategories,
  policyRef,
  preferredTerms,
  routeFor,
  sla,
} from "@/agents/procurement/policy"
import {
  type AgentEvent,
  type AgentResponder,
  sleep,
  streamText,
  toolStep,
} from "@/lib/agent-runtime"
import {
  type ProcurementRequest,
  type RequestField,
  type RequestStatus,
  usd,
} from "@/lib/procurement"

/* ------------------------------------------------------------------ */
/* Demo state — fictional data, kept in memory for this browser tab.   */
/* ------------------------------------------------------------------ */

export const SAMPLE_QUOTE = "Northbeam_Order_Form_Q-2291.pdf"

const people: Record<string, string> = {
  "Budget owner": "Priya Shah",
  "Department head": "Marcus Lee",
  "VP of function": "Elena Rossi",
  Procurement: "Sam Okafor",
  CFO: "Daniel Ortiz",
}

/** Requests already in flight, so the tracker isn't empty. */
const seeded = [
  { id: "PR-2026-0131", title: "Brand agency SOW — Q1 campaign", status: "Legal review", waitingOn: "Legal (GC AI)", amount: 64_000, age: 4, slaDays: 5 },
  { id: "PR-2026-0127", title: "Sales enablement training", status: "Parked", waitingOn: "Vendor — W-9 missing", amount: 18_500, age: 9, slaDays: null },
  { id: "PR-2026-0124", title: "Plant 2 safety signage", status: "In approval", waitingOn: "Department head", amount: 7_200, age: 3, slaDays: 2 },
  { id: "PR-2026-0119", title: "Office chairs — Barcelona", status: "PO issued", waitingOn: "—", amount: 12_900, age: 6, slaDays: null },
]

const requests: ProcurementRequest[] = []
let currentId: string | null = null
let seq = 148

const now = () =>
  new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })

const snapshot = (r: ProcurementRequest): AgentEvent => ({ type: "request", request: structuredClone(r) })
const log = (r: ProcurementRequest, actor: string, action: string) => r.audit.push({ at: now(), actor, action })
const field = (r: ProcurementRequest, key: string) => r.fields.find((f) => f.key === key)?.value ?? ""
const needsContract = (r: ProcurementRequest) => contractCategories.includes(field(r, "productGroup"))

function stagesFor(contract: boolean) {
  return [
    { label: "Intake", owner: "Requestor", sla: sla.intake },
    { label: "Approval", owner: "Approvers", sla: sla.approval },
    ...(contract
      ? [
          { label: "Contract review", owner: "Procurement → Legal", sla: sla.contract },
          { label: "Signature", owner: "DocuSign", sla: sla.signature },
        ]
      : []),
    { label: "Requisition & PO", owner: "Coupa", sla: sla.po },
  ].map((s, i) => ({ ...s, status: i === 0 ? ("current" as const) : ("upcoming" as const) }))
}

function setStage(r: ProcurementRequest, label: string, status: RequestStatus) {
  const idx = r.stages.findIndex((s) => s.label === label)
  r.stages.forEach((s, i) => (s.status = i < idx ? "done" : i === idx ? "current" : "upcoming"))
  r.status = status
}

function finishAll(r: ProcurementRequest) {
  r.stages.forEach((s) => (s.status = "done"))
  r.status = "PO issued"
}

function buildApprovals(r: ProcurementRequest) {
  const band = routeFor(r.amount)
  r.approvals = band.roles.map((role) => ({
    role,
    name: people[role] ?? "—",
    rule: `${band.band} · ${field(r, "department")}`,
    status: "waiting",
  }))
}

function runChecks(r: ProcurementRequest) {
  const budgetLeft = r.amount > 50_000 ? 142_000 : 38_500
  const share = Math.round((r.amount / budgetLeft) * 100)
  r.checks = [
    {
      label: "Supplier",
      status: "pass",
      detail: `${field(r, "supplier")} is active in Coupa · risk Low · tax form and insurance on file`,
    },
    {
      label: "Budget",
      status: share > 100 ? "fail" : share > 80 ? "warn" : "pass",
      detail: `${usd(budgetLeft)} available in ${field(r, "costCenter")} FY27 budget · this request uses ${share}%`,
    },
    r.amount > competitiveQuoteThreshold
      ? {
          label: "Sourcing",
          status: "warn",
          detail: `Over ${usd(competitiveQuoteThreshold)}: 3 quotes or a sole-source justification is required. Incumbent renewal — justification drafted for you to confirm.`,
        }
      : { label: "Sourcing", status: "pass", detail: "Catalog item under the competitive-quote threshold" },
    needsContract(r)
      ? { label: "Contract", status: "pass", detail: `${field(r, "productGroup")} needs a contract record — supplier paper attached` }
      : { label: "Contract", status: "pass", detail: "Catalog purchase — no contract record needed" },
    { label: "Duplicates", status: "pass", detail: "No open request or PO for this supplier and item" },
  ]
}

function newRequest(title: string, amount: number, fields: RequestField[], documents: string[]) {
  const r: ProcurementRequest = {
    id: `PR-2026-0${seq++}`,
    title,
    status: "Draft",
    amount,
    documents,
    fields,
    checks: [],
    approvals: [],
    contract: null,
    stages: [],
    outputs: [],
    audit: [],
  }
  r.stages = stagesFor(needsContract(r))
  runChecks(r)
  buildApprovals(r)
  log(r, "You", "Started request")
  if (documents.length) log(r, "Agent", `Read ${documents.join(", ")} and filled ${fields.filter((f) => f.source === "document").length} fields`)
  log(r, "Agent", "Recommended coding from prior spend; ran supplier, budget and policy checks")
  requests.push(r)
  currentId = r.id
  return r
}

const saasRequest = (doc: string) =>
  newRequest(
    "Observability platform renewal — 12 months",
    86_400,
    [
      { key: "supplier", label: "Supplier", value: "Northbeam Observability Inc.", source: "document", note: "Matched supplier SUP-20418 in Coupa" },
      { key: "description", label: "Description", value: "Observability platform, 120 host licenses", source: "document" },
      { key: "amount", label: "Amount", value: usd(86_400), source: "document", note: "Quote Q-2291, valid to Dec 31" },
      { key: "term", label: "Service term", value: "Jan 1 – Dec 31, 2027", source: "document" },
      { key: "entity", label: "Legal entity", value: "QAD Inc. (US01)", source: "document", note: "Bill-to on the order form" },
      { key: "department", label: "Department", value: "Platform Engineering (4200)", source: "history", note: "Same as last 3 renewals" },
      { key: "productGroup", label: "Product group", value: "IT · SaaS", source: "history" },
      { key: "gl", label: "GL account", value: "6420 · Software subscriptions", source: "history", note: "Used on 4 prior invoices" },
      { key: "costCenter", label: "Cost center", value: "CC-4210", source: "history" },
    ],
    [doc]
  )

const laptopRequest = (qty: number) =>
  newRequest(
    `Engineering laptops × ${qty}`,
    qty * 1_950,
    [
      { key: "supplier", label: "Supplier", value: "Brightline Computers", source: "history", note: "Preferred catalog supplier" },
      { key: "description", label: "Description", value: `${qty} × 14" developer laptop, 32 GB`, source: "user" },
      { key: "amount", label: "Amount", value: usd(qty * 1_950), source: "policy", note: "Catalog price $1,950 each" },
      { key: "term", label: "Need by", value: "Jan 6, 2027", source: "user" },
      { key: "entity", label: "Legal entity", value: "QAD Inc. (US01)", source: "history" },
      { key: "department", label: "Department", value: "Platform Engineering (4200)", source: "history", note: "Your home department" },
      { key: "productGroup", label: "Product group", value: "IT · Hardware", source: "history" },
      { key: "gl", label: "GL account", value: "1610 · Computer equipment", source: "policy", note: "Capitalised over $1,500 per unit" },
      { key: "costCenter", label: "Cost center", value: "CC-4210", source: "history" },
    ],
    []
  )

/** Apply "Label → value" or "change <label> to <value>" edits from the user. */
function applyEdits(r: ProcurementRequest, text: string) {
  const pairs: [string, string][] = []
  for (const m of text.matchAll(/^\s*([^→\n]+?)\s*→\s*(.+)$/gm)) pairs.push([m[1], m[2]])
  const verbal = text.match(/(?:change|set|update)\s+(?:the\s+)?(.+?)\s+to\s+(.+)/i)
  if (verbal) pairs.push([verbal[1], verbal[2].replace(/[.]$/, "")])

  const changed: string[] = []
  for (const [label, value] of pairs) {
    const f = r.fields.find((x) => x.label.toLowerCase() === label.trim().toLowerCase())
      ?? r.fields.find((x) => x.label.toLowerCase().includes(label.trim().toLowerCase()))
    if (!f || f.value === value.trim()) continue
    log(r, "You", `Changed ${f.label}: ${f.value} → ${value.trim()}`)
    f.value = value.trim()
    f.source = "user"
    f.note = undefined
    changed.push(f.label)
    if (f.key === "amount") {
      const n = Number(value.replace(/[^\d.]/g, ""))
      if (n) r.amount = n
    }
  }
  if (changed.length) {
    r.stages = stagesFor(needsContract(r))
    runChecks(r)
    buildApprovals(r)
  }
  return changed
}

function find(text: string) {
  const id = text.match(/PR-\d{4}-\d{4}/i)?.[0]?.toUpperCase()
  return requests.find((r) => r.id === (id ?? currentId))
}

/* ------------------------------------------------------------------ */
/* Intents                                                             */
/* ------------------------------------------------------------------ */

async function* startFromDocument(doc: string, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("read", `Reading ${doc}`, signal, 800)
  yield* toolStep("extract", "Extracting supplier, amount, term and entity", signal)
  yield* toolStep("code", "Recommending coding from prior spend", signal)
  yield* toolStep("checks", "Checking supplier, budget and policy", signal)
  const r = saasRequest(doc)
  yield* streamText(
    `I read the order form and drafted **${r.id}**. Fields tagged “From document” came from the quote; coding is based on how this supplier was booked before. Review the form, change anything that's wrong, then submit.\n\nOne thing needs you: this is over ${usd(competitiveQuoteThreshold)}, so policy requires 3 quotes or a sole-source justification. I drafted a justification because this is an incumbent renewal.`,
    signal
  )
  yield snapshot(r)
  yield { type: "suggestions", items: ["Submit for approval", "Who needs to approve this?", "Park — waiting on vendor"] }
}

async function* startLaptops(qty: number, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("catalog", "Searching Coupa catalog", signal)
  yield* toolStep("code", "Recommending coding from your department's spend", signal)
  yield* toolStep("checks", "Checking supplier, budget and policy", signal)
  const r = laptopRequest(qty)
  yield* streamText(
    `Drafted **${r.id}** from the preferred catalog. At ${usd(r.amount)} it only needs your budget owner — no contract or Legal review for a catalog buy.`,
    signal
  )
  yield snapshot(r)
  yield { type: "suggestions", items: ["Submit for approval", "Change quantity to 8"] }
}

async function* submit(r: ProcurementRequest, text: string, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  const changed = applyEdits(r, text)
  if (r.status !== "Draft") {
    yield* streamText(`**${r.id}** was already submitted — it's in **${r.status}**.`, signal)
    yield snapshot(r)
    return
  }
  if (changed.length) yield* toolStep("recheck", `Re-checking after your changes to ${changed.join(", ")}`, signal)
  yield* toolStep("budget", `Reserving ${usd(r.amount)} against budget`, signal)
  yield* toolStep("route", "Routing by department, product group and amount", signal)
  setStage(r, "Approval", "In approval")
  r.approvals[0].status = "pending"
  log(r, "You", "Submitted for approval")
  log(r, "Agent", `Reserved ${usd(r.amount)} in ${field(r, "costCenter")}; routed to ${r.approvals.map((a) => a.role).join(" → ")}`)
  const band = routeFor(r.amount)
  yield* streamText(
    `Submitted. Under the delegation-of-authority matrix (${band.band}), **${r.approvals.length} approver${r.approvals.length > 1 ? "s" : ""}** sign off in order. Budget is reserved, and re-checked at each approval.`,
    signal
  )
  yield snapshot(r)
  yield { type: "suggestions", items: ["Simulate approvals", "Park — waiting on budget owner", "Show my requests"] }
}

async function* approveAll(r: ProcurementRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  for (const a of r.approvals.filter((x) => x.status !== "approved")) {
    yield* toolStep(`ap-${a.role}`, `${a.name} (${a.role}) approved`, signal, 450)
    a.status = "approved"
    log(r, a.name, `Approved as ${a.role}`)
  }

  if (!needsContract(r)) {
    yield* toolStep("req", "Creating requisition in Coupa", signal)
    yield* toolStep("po", `Issuing PO to ${field(r, "supplier")}`, signal)
    r.outputs = [
      { label: "Requisition", id: `REQ-${7000 + seq}` },
      { label: "Purchase order", id: `PO-${5200 + seq}` },
    ]
    finishAll(r)
    log(r, "Agent", `Created ${r.outputs.map((o) => o.id).join(" and ")} in Coupa`)
    yield* streamText(`All approved. **${r.outputs[1].id}** is issued to ${field(r, "supplier")} and the requisition is closed.`, signal)
    yield snapshot(r)
    yield { type: "suggestions", items: ["Show my requests", "Show the audit trail"] }
    return
  }

  yield* toolStep("prescreen", "AI pre-screen of supplier paper vs QAD-preferred terms", signal, 900)
  const found: Record<string, string> = {
    "Payment terms": "Net 30",
    "Price increase cap": "7% per year",
    "Auto-renewal notice": "30 days",
    "Limitation of liability": "6 months' fees",
  }
  const terms = preferredTerms.map((t) => ({
    term: t.term,
    preferred: t.preferred,
    found: found[t.term] ?? t.preferred,
    ok: !(t.term in found),
    needsLegal: t.legal && t.term in found,
  }))
  const legal = terms.some((t) => t.needsLegal)
  const commercial = terms.filter((t) => !t.ok && !t.needsLegal).length
  r.contract = {
    lane: legal ? "Legal" : "Procurement",
    summary: legal
      ? `${commercial} commercial deviations for Procurement to negotiate · 1 needs legal judgment`
      : `${commercial} commercial deviations · no legal judgment needed`,
    terms,
  }
  setStage(r, "Contract review", "Procurement review")
  log(r, "Agent", `Pre-screened contract: ${r.contract.summary}`)
  yield* streamText(
    `All ${r.approvals.length} approvals are in. I compared the supplier's paper with QAD-preferred terms: Procurement can negotiate the **${commercial} commercial deviations**, but the **liability cap** needs legal judgment.\n\nI can send Legal a review-ready package in GC AI: the contract, this pre-screen, the approvals and the business context.`,
    signal
  )
  yield snapshot(r)
  yield { type: "suggestions", items: ["Send to Legal", "Park — waiting on vendor"] }
}

async function* toLegal(r: ProcurementRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("pkg", "Assembling review package", signal)
  yield* toolStep("gcai", "Opening matter in GC AI", signal)
  setStage(r, "Contract review", "Legal review")
  log(r, "Sam Okafor", "Agreed commercial terms: Net 60, 5% cap, 60-day renewal notice")
  log(r, "Agent", "Sent review package to Legal (GC AI matter LGL-3382)")
  yield* streamText(`Sent to Legal as matter **LGL-3382** with a 5-day SLA. Procurement settled the commercial terms in parallel.`, signal)
  yield snapshot(r)
  yield { type: "suggestions", items: ["Simulate Legal sign-off", "Show my requests"] }
}

async function* legalDone(r: ProcurementRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("redline", "Legal accepted redline: liability cap 12 months' fees", signal)
  yield* toolStep("docusign", "Sending envelope via DocuSign", signal)
  if (r.contract) r.contract.terms.forEach((t) => (t.ok = true))
  setStage(r, "Signature", "Out for signature")
  log(r, "Legal", "Approved final redline")
  log(r, "Agent", "DocuSign envelope ENV-55120 sent to supplier and QAD signatory")
  yield* streamText(`Legal signed off. DocuSign envelope **ENV-55120** is out with the supplier, then QAD's authorised signatory.`, signal)
  yield snapshot(r)
  yield { type: "suggestions", items: ["Simulate signature", "Park — waiting on vendor"] }
}

async function* signed(r: ProcurementRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("con", "Filing signed contract in Coupa", signal)
  yield* toolStep("req", "Creating requisition from approved request", signal)
  yield* toolStep("po", `Issuing PO to ${field(r, "supplier")}`, signal)
  r.outputs = [
    { label: "Contract", id: `CON-${3100 + seq}` },
    { label: "Requisition", id: `REQ-${7000 + seq}` },
    { label: "Purchase order", id: `PO-${5200 + seq}` },
  ]
  finishAll(r)
  log(r, "DocuSign", "Envelope completed")
  log(r, "Agent", `Created ${r.outputs.map((o) => o.id).join(", ")} in Coupa — no re-keying`)
  yield* streamText(`Signed and done. The contract, requisition and PO are now in Coupa, linked to **${r.id}**.`, signal)
  yield snapshot(r)
  yield { type: "suggestions", items: ["Show the audit trail", "Show my requests"] }
}

async function* park(r: ProcurementRequest, text: string, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  const who = /budget/i.test(text) ? "Budget owner" : /requestor|me\b/i.test(text) ? "Requestor" : "Vendor"
  if (r.status !== "Parked") r.resumeTo = r.status
  r.status = "Parked"
  r.parkedOn = who
  const cur = r.stages.find((s) => s.status === "current")
  if (cur) cur.status = "parked"
  log(r, "You", `Parked — waiting on ${who.toLowerCase()}`)
  yield* toolStep("park", `Parking ${r.id} and pausing its SLA clock`, signal)
  yield* streamText(`Parked. **${r.id}** stays on everyone's list as “waiting on ${who.toLowerCase()}”, and I'll send a reminder in 3 business days.`, signal)
  yield snapshot(r)
  yield { type: "suggestions", items: ["Resume request", "Show my requests"] }
}

async function* resume(r: ProcurementRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  if (r.status !== "Parked") {
    yield* streamText(`**${r.id}** isn't parked — it's in **${r.status}**.`, signal)
    return
  }
  r.status = r.resumeTo ?? "Draft"
  r.parkedOn = undefined
  const cur = r.stages.find((s) => s.status === "parked")
  if (cur) cur.status = "current"
  log(r, "You", "Resumed request")
  yield* streamText(`Resumed. **${r.id}** is back in **${r.status}** and its SLA clock is running again.`, signal)
  yield snapshot(r)
  yield { type: "suggestions", items: nextFor(r) }
}

function nextFor(r: ProcurementRequest) {
  switch (r.status) {
    case "Draft": return ["Submit for approval"]
    case "In approval": return ["Simulate approvals"]
    case "Procurement review": return ["Send to Legal"]
    case "Legal review": return ["Simulate Legal sign-off"]
    case "Out for signature": return ["Simulate signature"]
    default: return ["Show my requests"]
  }
}

async function* tracker(signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("list", "Loading your requests", signal)
  const rows = [
    ...requests.map((r) => [
      r.id,
      r.title,
      r.status,
      r.status === "Parked" ? r.parkedOn ?? "—" : r.status === "PO issued" ? "—" : r.stages.find((s) => s.status === "current")?.owner ?? "—",
      usd(r.amount),
      r.status === "Parked" ? "Paused" : r.status === "PO issued" ? "Met" : "On track",
    ]),
    ...seeded.map((s) => [
      s.id,
      s.title,
      s.status,
      s.waitingOn,
      usd(s.amount),
      s.slaDays === null ? (s.status === "Parked" ? "Paused" : "Met") : s.age > s.slaDays ? "Breached" : s.age === s.slaDays ? "Due today" : "On track",
    ]),
  ]
  const open = rows.filter((r) => r[2] !== "PO issued").length
  const parked = rows.filter((r) => r[2] === "Parked").length
  yield* streamText(
    `You have **${open} open requests**.${parked ? ` ${parked} ${parked > 1 ? "are" : "is"} parked, with the SLA clock paused.` : ""}`,
    signal
  )
  yield {
    type: "table",
    table: { caption: "My requests", columns: ["Request", "Title", "Status", "Waiting on", "Amount", "SLA"], rows },
  }
  yield { type: "suggestions", items: ["Resume PR-2026-0127", "Who needs to approve a $120k purchase?"] }
}

async function* approvalQuestion(text: string, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  const m = text.match(/\$?\s*([\d,.]+)\s*(k|m)?/i)
  const amount = m ? Number(m[1].replace(/,/g, "")) * (m[2]?.toLowerCase() === "k" ? 1_000 : m[2]?.toLowerCase() === "m" ? 1_000_000 : 1) : find(text)?.amount
  yield* toolStep("doa", "Reading Delegation of Authority matrix", signal)
  if (amount) {
    const band = routeFor(amount)
    yield* streamText(`A **${usd(amount)}** purchase falls in **${band.band}**, so it needs: ${band.roles.join(" → ")}.`, signal)
    await sleep(100, signal)
  }
  yield {
    type: "table",
    table: {
      caption: `Approval matrix · ${policyRef}`,
      columns: ["Amount", "Approvers (in order)"],
      rows: approvalMatrix.map((b) => [b.band, b.roles.join(" → ")]),
    },
  }
  yield { type: "suggestions", items: ["What are QAD's preferred contract terms?", "Show my requests"] }
}

async function* termsQuestion(signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* streamText(
    "Procurement checks every contract against these terms first. Only deviations marked **Legal** go to Legal; Procurement negotiates the rest.",
    signal
  )
  yield {
    type: "table",
    table: {
      caption: `QAD-preferred terms · ${policyRef}`,
      columns: ["Term", "Preferred", "Deviation goes to"],
      rows: preferredTerms.map((t) => [t.term, t.preferred, t.legal ? "Legal" : "Procurement"]),
    },
  }
}

async function* auditTrail(r: ProcurementRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("audit", `Loading audit trail for ${r.id}`, signal)
  yield* streamText(`Every change to **${r.id}** is logged with who did it and when. The log can't be edited.`, signal)
  yield {
    type: "table",
    table: { caption: `Audit trail · ${r.id}`, columns: ["When", "Who", "What"], rows: r.audit.map((a) => [a.at, a.actor, a.action]) },
  }
}

async function* askForDetails(signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* streamText(
    "Happy to set that up. Attach the quote, contract or SOW and I'll fill in the request from it. Or tell me **what** you're buying, **from whom**, roughly **how much**, and **when** you need it.",
    signal
  )
  yield { type: "suggestions", items: ["Use the sample quote", "I need 5 laptops for new engineers"] }
}

/* ------------------------------------------------------------------ */

export const procurementResponder: AgentResponder = async function* ({ text, attachments }, _history, signal) {
  const q = text.toLowerCase()
  await sleep(250, signal)

  if (attachments.length) return yield* startFromDocument(attachments[0], signal)
  if (/sample quote/.test(q)) return yield* startFromDocument(SAMPLE_QUOTE, signal)
  if (/my requests|open requests|status of|show requests|workload/.test(q)) return yield* tracker(signal)
  if (/who (needs to )?approve|approval matrix|approvals? (does|do|for)/.test(q)) return yield* approvalQuestion(text, signal)
  if (/preferred (contract )?terms/.test(q)) return yield* termsQuestion(signal)

  const laptops = q.match(/(\d+)?\s*laptops?/)
  if (laptops && !/change quantity/.test(q)) return yield* startLaptops(Number(laptops[1] ?? 5), signal)

  const r = find(text)
  if (/change quantity to (\d+)/.test(q) && r) {
    const n = Number(q.match(/change quantity to (\d+)/)![1])
    yield* toolStep("reprice", `Repricing for ${n} units`, signal)
    applyEdits(r, `Amount → ${usd(n * 1_950)}\nDescription → ${n} × 14" developer laptop, 32 GB`)
    r.title = `Engineering laptops × ${n}`
    yield* streamText(`Updated to **${n} laptops** (${usd(r.amount)}). The approval route ${routeFor(r.amount).roles.length > 1 ? "now includes the department head" : "is unchanged"}.`, signal)
    yield snapshot(r)
    yield { type: "suggestions", items: ["Submit for approval"] }
    return
  }

  if (/^(i need|we need|buy|purchase|order|renew|raise|new request|start)/.test(q)) return yield* askForDetails(signal)
  if (!r) {
    yield* streamText("I can raise a procurement request from a quote or a description, track your requests, and explain approval and contract rules.", signal)
    yield { type: "suggestions", items: ["Use the sample quote", "I need 5 laptops for new engineers", "Show my requests"] }
    return
  }

  if (/^resume/.test(q)) return yield* resume(r, signal)
  if (/park/.test(q)) return yield* park(r, text, signal)
  if (/submit/.test(q)) return yield* submit(r, text, signal)
  if (/audit/.test(q)) return yield* auditTrail(r, signal)
  if (/approv/.test(q) && r.status === "In approval") return yield* approveAll(r, signal)
  if (/send to legal/.test(q) && r.status === "Procurement review") return yield* toLegal(r, signal)
  if (/legal sign/.test(q) && r.status === "Legal review") return yield* legalDone(r, signal)
  if (/signature|signed/.test(q) && r.status === "Out for signature") return yield* signed(r, signal)
  if (/change|set|update|→/.test(q)) {
    const changed = applyEdits(r, text)
    yield* streamText(changed.length ? `Updated ${changed.join(", ")}. Checks and approval route are re-run.` : "I couldn't match that to a field on the form.", signal)
    yield snapshot(r)
    yield { type: "suggestions", items: nextFor(r) }
    return
  }

  yield* streamText(`**${r.id}** is in **${r.status}**.`, signal)
  yield snapshot(r)
  yield { type: "suggestions", items: nextFor(r) }
}
