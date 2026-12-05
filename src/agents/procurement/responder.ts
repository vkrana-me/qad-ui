import {
  approvalMatrix,
  competitiveQuoteThreshold,
  contractCategories,
  legalReviewThreshold,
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
import { extractFromDocument, laptopPrefill, SAMPLE_QUOTE } from "@/agents/procurement/intake"
import { inCoupa, lookupSupplier, sameCompany } from "@/agents/procurement/supplier"
import {
  type IntakeKey,
  type IntakePrefill,
  type IntakeSubmission,
  parseAmount,
  type ProcurementRequest,
  type RequestField,
  type RequestKind,
  type RequestStatus,
  usd,
  type Workflow,
} from "@/lib/procurement"
import type { SupplierPrefill, SupplierRequest, SupplierSubmission } from "@/lib/supplier"

/* ------------------------------------------------------------------ */
/* Demo state — fictional data, kept in memory for this browser tab.   */
/* ------------------------------------------------------------------ */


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

const suppliers: SupplierRequest[] = []
let currentSupplierId: string | null = null
let supSeq = 42

const now = () =>
  new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })

const snapshot = (r: ProcurementRequest): AgentEvent => ({ type: "request", request: structuredClone(r) })
const log = (r: ProcurementRequest, actor: string, action: string) => r.audit.push({ at: now(), actor, action })
const field = (r: ProcurementRequest, key: string) => r.fields.find((f) => f.key === key)?.value ?? ""
const needsContract = (r: ProcurementRequest) =>
  r.kind === "contract" || contractCategories.includes(field(r, "productGroup"))
/** NDAs and other no-spend contracts end when filed — no requisition or PO. */
const needsPO = (r: ProcurementRequest) => r.amount > 0

/** Is the supplier ready to receive a PO? (BRD SUP-06) */
function supplierState(name: string):
  | { state: "active"; id: string }
  | { state: "onboarding"; sr: SupplierRequest }
  | { state: "new" } {
  const sr = suppliers.find((s) => sameCompany(s.legalName, name))
  if (sr?.status === "Active") return { state: "active", id: sr.coupaId ?? sr.id }
  const existing = inCoupa(name)
  if (existing && existing.status === "Active") return { state: "active", id: existing.id }
  if (sr) return { state: "onboarding", sr }
  return { state: "new" }
}

const entityCountry: Record<string, string> = {
  US01: "United States",
  GB01: "United Kingdom",
  NL01: "Netherlands",
  IN01: "India",
  AU01: "Australia",
}

function stagesFor(contract: boolean, po = true) {
  return [
    { label: "Intake", owner: "Requestor", sla: sla.intake },
    { label: "Approval", owner: "Approvers", sla: sla.approval },
    ...(contract
      ? [
          { label: "Contract review", owner: "Procurement → Legal", sla: sla.contract },
          { label: "Signature", owner: "DocuSign", sla: sla.signature },
        ]
      : []),
    po ? { label: "Requisition & PO", owner: "Coupa", sla: sla.po } : { label: "Filed in Coupa", owner: "Coupa", sla: sla.po },
  ].map((s, i) => ({ ...s, status: i === 0 ? ("current" as const) : ("upcoming" as const) }))
}

function setStage(r: ProcurementRequest, label: string, status: RequestStatus) {
  const idx = r.stages.findIndex((s) => s.label === label)
  r.stages.forEach((s, i) => (s.status = i < idx ? "done" : i === idx ? "current" : "upcoming"))
  r.status = status
}

function finishAll(r: ProcurementRequest, status: RequestStatus = "PO issued") {
  r.stages.forEach((s) => (s.status = "done"))
  r.status = status
  r.parkedOn = undefined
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
  const sourcing = field(r, "sourcing")
  const name = field(r, "supplier")
  const sup = supplierState(name)
  r.checks = [
    sup.state === "new"
      ? { label: "Supplier", status: "warn", detail: `${name} isn't in Coupa yet — set it up as a new supplier. Approvals can run now; the PO waits until it's active` }
      : sup.state === "onboarding"
        ? { label: "Supplier", status: "warn", detail: `Onboarding as ${sup.sr.id} (${sup.sr.status.toLowerCase()}) — the PO waits until it's active` }
        : { label: "Supplier", status: "pass", detail: `${name} is active in Coupa (${sup.id}) · risk Low · tax form and insurance on file` },
    {
      label: "Budget",
      status: share > 100 ? "fail" : share > 80 ? "warn" : "pass",
      detail: `${usd(budgetLeft)} available in ${field(r, "costCenter")} FY27 budget · this request uses ${share}%`,
    },
    r.amount <= competitiveQuoteThreshold
      ? { label: "Sourcing", status: "pass", detail: `Under the ${usd(competitiveQuoteThreshold)} competitive-quote threshold` }
      : sourcing === "Existing contract"
        ? { label: "Sourcing", status: "pass", detail: "Bought under an existing contract — no new quotes needed" }
        : sourcing === "Sole source"
          ? { label: "Sourcing", status: "warn", detail: "Sole source — Procurement will confirm the justification" }
          : sourcing === "Competitive quotes (3)"
            ? { label: "Sourcing", status: r.documents.length >= 3 ? "pass" : "warn", detail: `${r.documents.length} of 3 quotes attached — add the rest before Procurement review` }
            : { label: "Sourcing", status: "fail", detail: `Over ${usd(competitiveQuoteThreshold)}: choose competitive quotes, sole source or existing contract` },
    needsContract(r)
      ? {
          label: "Contract",
          status: r.documents.length || r.amount === 0 ? "pass" : "warn",
          detail: `${r.kind === "contract" ? field(r, "contractType") : `${field(r, "productGroup")} needs a contract record`} — ${r.documents.length ? "supplier paper attached" : r.amount === 0 ? "QAD template will be used" : "attach the supplier's contract"}${r.amount && r.amount < legalReviewThreshold ? ` · under ${usd(legalReviewThreshold)}, Procurement can clear it without Legal` : ""}`,
        }
      : { label: "Contract", status: "pass", detail: "No contract record needed for this product group" },
    ...(r.intake?.values.dataAccess === "Yes"
      ? [{ label: "Data protection", status: "warn" as const, detail: "Supplier will access QAD systems or data — QAD DPA and an IT Security review are required" }]
      : []),
    { label: "Duplicates", status: "pass", detail: "No open request or PO for this supplier and item" },
  ]
}

const fmtDate = (iso: string) =>
  iso ? new Date(`${iso}T00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""

const money = (n: number, currency: string) =>
  n.toLocaleString("en-US", { style: "currency", currency: currency || "USD", maximumFractionDigits: 0 })

function fieldsFrom({ values: v, sources: s, notes: n }: IntakeSubmission): RequestField[] {
  const f = (key: string, label: string, value: string, k: IntakeKey): RequestField => ({
    key,
    label,
    value: value || "—",
    source: s[k] ?? "user",
    note: n[k],
  })
  const amount = parseAmount(v.amount)
  return [
    ...(v.contractType ? [f("contractType", "Contract type", v.contractType, "contractType")] : []),
    f("supplier", "Supplier", v.supplier, "supplier"),
    f("description", "Description", v.description, "description"),
    f("amount", "Amount", money(amount, v.currency), "amount"),
    v.endDate
      ? f("term", "Service term", `${fmtDate(v.startDate)} – ${fmtDate(v.endDate)}`, "startDate")
      : f("term", "Need by", fmtDate(v.startDate), "startDate"),
    f("entity", "Legal entity", v.legalEntity, "legalEntity"),
    f("department", "Department", v.department, "department"),
    f("productGroup", "Product group", v.productGroup, "productGroup"),
    f("gl", "GL account", v.glAccount, "glAccount"),
    f("costCenter", "Cost center", v.costCenter, "costCenter"),
    ...(v.sourcing ? [f("sourcing", "Sourcing", v.sourcing, "sourcing")] : []),
    ...(v.autoRenewal ? [f("autoRenewal", "Auto-renews", v.autoRenewal, "autoRenewal")] : []),
    ...(v.dataAccess ? [f("dataAccess", "Accesses QAD data", v.dataAccess, "dataAccess")] : []),
  ]
}

/** Create a request from a submitted form, or update the one it was opened from. */
function upsertFromForm(sub: IntakeSubmission) {
  let r = sub.requestId ? requests.find((x) => x.id === sub.requestId) : undefined
  if (!r) {
    r = {
      id: `PR-2026-0${seq++}`,
      title: "",
      status: "Draft",
      amount: 0,
      documents: [],
      fields: [],
      checks: [],
      approvals: [],
      contract: null,
      stages: [],
      outputs: [],
      audit: [],
    }
    requests.push(r)
  }
  r.title = sub.values.title
  r.kind = sub.kind
  r.amount = parseAmount(sub.values.amount)
  r.documents = sub.documents
  r.fields = fieldsFrom(sub)
  r.intake = structuredClone({ values: sub.values, sources: sub.sources, notes: sub.notes, documents: sub.documents, kind: sub.kind })
  r.stages = stagesFor(needsContract(r), needsPO(r))
  runChecks(r)
  buildApprovals(r)

  const keys = Object.keys(sub.values) as IntakeKey[]
  const byAgent = keys.filter((k) => sub.values[k] && sub.sources[k] && sub.sources[k] !== "user").length
  const filled = keys.filter((k) => sub.values[k]).length
  log(r, "You", `${sub.requestId ? "Updated" : "Submitted"} ${sub.kind} request form — ${byAgent} of ${filled} fields from the agent, ${filled - byAgent} entered or changed by you`)
  if (sub.documents.length) log(r, "Agent", `Attached ${sub.documents.join(", ")}`)
  log(r, "Agent", "Ran supplier, budget and policy checks")
  currentId = r.id
  return r
}

function find(text: string) {
  const id = text.match(/PR-\d{4}-\d{4}/i)?.[0]?.toUpperCase()
  return requests.find((r) => r.id === (id ?? currentId))
}

async function* readDocument(doc: string, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("read", `Reading ${doc}`, signal, 800)
  yield* toolStep("extract", "Extracting supplier, amount, term and entity", signal)
  yield* toolStep("code", "Recommending coding from prior spend", signal)
  const form = extractFromDocument(doc)
  const n = Object.keys(form.values).length
  const why =
    form.kind === "contract"
      ? `It's supplier contract paper (${(form.values.contractType ?? "a contract").toLowerCase()}), so I set it up as a **contract request**.`
      : "It's a quote, so I set it up as a **purchase request**."
  yield* streamText(
    `I read **${doc}**. ${why} I pre-filled **${n} fields**; each one shows where it came from. Check anything marked “Drafted”, then submit.`,
    signal
  )
  yield { type: "form", form }
}

async function* conversationalForm(qty: number, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("catalog", "Searching Coupa catalog", signal)
  yield* toolStep("code", "Recommending coding from your department's spend", signal)
  yield* streamText(
    `I found the preferred catalog laptop and filled in the intake form for **${qty} units**. Review it and submit — a catalog buy needs no contract or Legal review.`,
    signal
  )
  yield { type: "form", form: laptopPrefill(qty) }
}

const why: Record<Workflow, string> = {
  purchase: "a one-off buy that ends in a purchase order",
  contract: "you'll be agreeing to terms, so Procurement pre-screens them and Legal sees it only if needed",
  supplier: "they aren't in Coupa yet and have to be set up before any PO can go to them",
}

const label: Record<Workflow, string> = {
  purchase: "purchase request",
  contract: "contract request",
  supplier: "new supplier request",
}

/** Guess the workflow from what the user typed. */
function classify(q: string): Workflow | null {
  if (/\b(supplier|vendor)\b/.test(q) && /\b(new|set ?up|add|onboard)/.test(q)) return "supplier"
  if (/onboard/.test(q)) return "supplier"
  if (/contract|agreement|\bnda\b|\bmsa\b|\bsow\b|statement of work|\bdpa\b|renew|terms/.test(q)) return "contract"
  if (/\b(buy|purchase|order|laptops?|licen[cs]es?|equipment|hardware|quote|po)\b/.test(q)) return "purchase"
  return null
}

/** "…with Acme Robotics" / "…from Acme" */
const counterparty = (text: string) =>
  text.match(/\b(?:with|from)\s+([A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*)*)/)?.[1]

async function* frontDoor(signal: AbortSignal, intro = "What do you need? I'll route you to the right workflow:"): AsyncGenerator<AgentEvent> {
  yield* streamText(
    `${intro}\n\n- **Purchase request** — buy goods or services; ends in a PO\n- **Contract request** — a new agreement, SOW, NDA or renewal\n- **New supplier** — set up a supplier who isn't in Coupa yet\n\nOr describe it in your own words, or attach a quote or contract, and I'll pick.`,
    signal
  )
  yield { type: "suggestions", items: ["Start a purchase request", "Start a contract request", "Set up a new supplier"] }
}

/** Open the purchase or contract form, seeded from what the user said. */
async function* requestForm(kind: RequestKind, text: string, signal: AbortSignal, explain = false): AsyncGenerator<AgentEvent> {
  const form: IntakePrefill = { values: {}, sources: {}, notes: {}, documents: [], kind }
  const party = counterparty(text)
  if (party) {
    form.values.supplier = party
    form.sources.supplier = "user"
    if (supplierState(party).state === "new") form.notes.supplier = "Not in Coupa yet — I'll help you set it up after you submit"
  }
  if (kind === "contract") {
    const q = text.toLowerCase()
    const type = /\bnda\b|non-disclosure/.test(q)
      ? "Non-disclosure agreement (NDA)"
      : /\bsow\b|statement of work/.test(q)
        ? "Statement of work (SOW)"
        : /\bmsa\b|master/.test(q)
          ? "Master services agreement (MSA)"
          : /\bdpa\b/.test(q)
            ? "Data processing agreement (DPA)"
            : /renew/.test(q)
              ? "Renewal / amendment"
              : ""
    if (type) {
      form.values.contractType = type
      form.sources.contractType = "user"
    }
    if (type.includes("NDA")) {
      form.values.title = `Mutual NDA${party ? ` with ${party}` : ""}`
      form.sources.title = "agent"
      form.values.amount = "0"
      form.sources.amount = "policy"
      form.notes.amount = "No spend — QAD's mutual NDA template is used"
      form.values.requestType = "Professional services"
      form.sources.requestType = "agent"
      form.values.productGroup = "Professional services"
      form.sources.productGroup = "agent"
      form.values.glAccount = "6510 · Consulting fees"
      form.sources.glAccount = "agent"
    }
  }
  const lead = explain ? `That's a **${label[kind]}** — ${why[kind]}. ` : ""
  yield* streamText(
    `${lead}Here's the ${label[kind]} form. Upload the ${kind === "contract" ? "supplier's contract, order form or SOW" : "quote"} in the form and I'll pre-fill it, or fill it in yourself.`,
    signal
  )
  yield { type: "form", form }
}

/* ------------------------------------------------------------------ */
/* New-supplier workflow (BRD §6.3)                                    */
/* ------------------------------------------------------------------ */

const supplierSnapshot = (s: SupplierRequest): AgentEvent => ({ type: "supplier", supplier: structuredClone(s) })
const slog = (s: SupplierRequest, actor: string, action: string) => s.audit.push({ at: now(), actor, action })

async function* supplierForm(text: string, signal: AbortSignal, explain = false): AsyncGenerator<AgentEvent> {
  const prefill: SupplierPrefill = { values: {} }
  // "Set up <name> as a new supplier" — link it to the request that needs it
  const named = text.match(/set up (.+?) as a new supplier/i)?.[1]
  const r = named ? [...requests].reverse().find((x) => sameCompany(field(x, "supplier"), named)) : undefined
  if (named) prefill.values.legalName = named
  if (r) {
    prefill.linkedRequestId = r.id
    prefill.values.purchase = r.intake?.values.description || r.title
    const code = r.intake?.values.legalEntity.match(/\((\w+)\)/)?.[1]
    if (code && entityCountry[code]) prefill.values.country = entityCountry[code]
    const data = r.intake?.values.dataAccess
    if (data === "Yes" || data === "No") prefill.values.dataAccess = data
  } else {
    const what = text.match(/supplier (?:for|to supply|who (?:does|provides))\s+(.+)/i)?.[1]
    if (what) prefill.values.purchase = what.replace(/[.?!]$/, "")
  }
  const lead = explain ? `That's a **new supplier request** — ${why.supplier}. ` : ""
  yield* streamText(
    `${lead}I only need the basics: legal name, country, a contact and what you're buying. I'll look up the rest (Dun & Bradstreet, the company website) and check Coupa for duplicates.${r ? ` It's linked to **${r.id}**, so that request gets its PO as soon as the supplier is active.` : ""}`,
    signal
  )
  yield { type: "supplier-form", form: prefill }
}

async function* fromSupplier(sub: SupplierSubmission, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  const v = sub.values
  yield* toolStep("dup", "Checking Coupa for an existing supplier", signal)
  yield* toolStep("dnb", sub.lookup ? "Using the company lookup from the form" : "Looking up company — Dun & Bradstreet and website", signal, 800)
  yield* toolStep("screen", "Screening OFAC, EU, UN and UK sanctions lists", signal)
  const l = sub.lookup ?? lookupSupplier(v.legalName, v.country, v.purchase)
  const data = v.dataAccess === "Yes"

  const s: SupplierRequest = {
    id: `SR-2026-00${supSeq++}`,
    legalName: v.legalName.trim(),
    country: v.country,
    contact: `${v.contactName} · ${v.contactEmail}`,
    purchase: v.purchase,
    dataAccess: data,
    status: "Invited",
    lookup: l,
    linkedRequestId: sub.linkedRequestId,
    checks: [
      l.coupaMatch
        ? { label: "Duplicate check", status: "warn", detail: `Similar to ${l.coupaMatch.name} (${l.coupaMatch.id}). Procurement confirms it's a different company before activation` }
        : { label: "Duplicate check", status: "pass", detail: "No supplier in Coupa with this name or D-U-N-S" },
      { label: "Sanctions", status: "pass", detail: l.sanctions },
      { label: "Risk assessment", status: l.financialRisk === "Low" ? "pass" : "warn", detail: `Financial risk ${l.financialRisk.toLowerCase()} · ${l.employees} · founded ${l.founded}` },
      { label: "Code of Conduct", status: "warn", detail: "Sent with the invitation — the supplier must accept it" },
      { label: "Mutual NDA", status: "warn", detail: "QAD template sent with the invitation" },
      ...(data ? [{ label: "Security review", status: "warn" as const, detail: "Supplier will access QAD systems or data — IT Security reviews before activation" }] : []),
    ],
    steps: [
      { label: "Requested", owner: "You", status: "done" },
      { label: "Supplier invited", owner: "Coupa portal", status: "current" },
      { label: "Supplier responded", owner: "Supplier", status: "upcoming" },
      ...(data ? [{ label: "Security review", owner: "IT Security", status: "upcoming" as const }] : []),
      { label: "Active", owner: "Procurement", status: "upcoming" },
    ],
    audit: [],
  }
  suppliers.push(s)
  currentSupplierId = s.id
  slog(s, "You", `Requested new supplier ${s.legalName} (${s.country})`)
  slog(s, "Agent", `Looked up D-U-N-S ${l.duns}; sanctions: no matches; financial risk ${l.financialRisk.toLowerCase()}`)
  slog(s, "Agent", `Invited ${v.contactName} to the Coupa supplier portal`)

  const linked = s.linkedRequestId ? requests.find((r) => r.id === s.linkedRequestId) : undefined
  if (linked) {
    runChecks(linked)
    log(linked, "Agent", `Supplier onboarding started (${s.id})`)
  }

  yield* toolStep("invite", `Inviting ${v.contactName} to the Coupa supplier portal`, signal)
  yield* streamText(
    `Created **${s.id}** and invited ${v.contactName} to the Coupa supplier portal. They add their bank and tax details there and accept QAD's Code of Conduct and mutual NDA — I never collect bank details.${l.coupaMatch ? ` I found a similar existing supplier, **${l.coupaMatch.name}**, so Procurement will confirm this is a different company.` : ""}${linked ? ` **${linked.id}** gets its PO as soon as ${s.legalName} is active.` : ""}`,
    signal
  )
  yield supplierSnapshot(s)
  yield { type: "suggestions", items: ["Simulate supplier response", "Show my requests"] }
}

async function* supplierResponded(s: SupplierRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  if (s.status === "Active") {
    yield* streamText(`**${s.legalName}** is already active in Coupa as **${s.coupaId}**.`, signal)
    yield supplierSnapshot(s)
    return
  }
  yield* toolStep("resp", `${s.legalName} completed their Coupa profile — bank and tax details verified by Coupa`, signal, 700)
  yield* toolStep("coc", "Code of Conduct accepted · mutual NDA signed", signal)
  if (s.dataAccess) yield* toolStep("sec", "IT Security approved system and data access", signal)
  if (s.lookup?.coupaMatch) yield* toolStep("dupok", `Procurement confirmed it's not ${s.lookup.coupaMatch.name}`, signal)
  yield* toolStep("activate", "Activating supplier in Coupa", signal)

  s.status = "Active"
  s.coupaId = `SUP-2${String(1000 + supSeq * 7).padStart(4, "0")}`
  s.steps.forEach((x) => (x.status = "done"))
  const done: Record<string, string> = {
    "Code of Conduct": "Accepted by the supplier",
    "Mutual NDA": "Signed by both parties",
    "Security review": "Approved by IT Security",
  }
  if (s.lookup?.coupaMatch) done["Duplicate check"] = `Confirmed different from ${s.lookup.coupaMatch.name}`
  s.checks = s.checks.map((c) => ({ ...c, status: "pass", detail: done[c.label] ?? c.detail }))
  slog(s, s.legalName, "Completed supplier profile (bank and tax details held in Coupa)")
  slog(s, "Agent", `Activated supplier ${s.coupaId}`)

  yield* streamText(`**${s.legalName}** is active in Coupa as **${s.coupaId}**.`, signal)
  yield supplierSnapshot(s)

  const r = s.linkedRequestId ? requests.find((x) => x.id === s.linkedRequestId) : undefined
  if (r) {
    runChecks(r)
    log(r, "Agent", `Supplier ${s.legalName} active (${s.coupaId})`)
    if (r.status === "Parked" && r.parkedOn === "Supplier onboarding") {
      yield { type: "text", delta: "\n\n" }
      yield* issuePO(r, signal, `The hold on **${r.id}** is released.`)
      return
    }
    yield* streamText(`\n\n**${r.id}** can carry on — its PO won't be held.`, signal)
    yield snapshot(r)
    yield { type: "suggestions", items: nextFor(r) }
    return
  }
  yield { type: "suggestions", items: ["Start a purchase request", "Show my requests"] }
}

/** Issue the requisition and PO — or hold it until the supplier is active (SUP-06). */
async function* issuePO(r: ProcurementRequest, signal: AbortSignal, lead: string): AsyncGenerator<AgentEvent> {
  const name = field(r, "supplier")
  const sup = supplierState(name)
  if (sup.state !== "active") {
    setStage(r, "Requisition & PO", "Parked")
    r.resumeTo = "Parked"
    r.parkedOn = "Supplier onboarding"
    const cur = r.stages.find((st) => st.status === "current")
    if (cur) cur.status = "parked"
    log(r, "Agent", `Holding PO — ${name} isn't active in Coupa yet`)
    yield* streamText(
      `${lead} The PO can't go to **${name}** until they're active in Coupa, so I've parked **${r.id}** on supplier onboarding${sup.state === "onboarding" ? ` (${sup.sr.id})` : ""}. It issues automatically when onboarding completes.`,
      signal
    )
    yield snapshot(r)
    yield {
      type: "suggestions",
      items: sup.state === "new" ? [`Set up ${name} as a new supplier`, "Show my requests"] : ["Simulate supplier response", "Show my requests"],
    }
    return
  }
  yield* toolStep("req", "Creating requisition in Coupa", signal)
  yield* toolStep("po", `Issuing PO to ${name}`, signal)
  r.outputs = [
    ...r.outputs.filter((o) => o.label === "Contract"),
    { label: "Requisition", id: `REQ-${7000 + seq}` },
    { label: "Purchase order", id: `PO-${5200 + seq}` },
  ]
  finishAll(r)
  log(r, "Agent", `Created ${r.outputs.map((o) => o.id).join(", ")} in Coupa — no re-keying`)
  yield* streamText(`${lead} **${r.outputs.at(-1)?.id}** is issued to ${name}, linked to **${r.id}**.`, signal)
  yield snapshot(r)
  yield { type: "suggestions", items: ["Show the audit trail", "Show my requests"] }
}


async function* fromForm(sub: IntakeSubmission, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  const editing = Boolean(sub.requestId)
  yield* toolStep("save", editing ? `Updating ${sub.requestId}` : "Creating request in Coupa", signal)
  yield* toolStep("checks", "Checking supplier, budget and policy", signal)
  const r = upsertFromForm(sub)
  const blocking = r.checks.filter((c) => c.status === "fail")

  if (!sub.submit || blocking.length) {
    yield* streamText(
      blocking.length
        ? `Saved **${r.id}** as a draft. It can't be submitted yet: ${blocking.map((c) => c.detail.toLowerCase()).join("; ")}.`
        : `Saved **${r.id}** as a draft. Submit it when you're ready.`,
      signal
    )
    yield snapshot(r)
    yield { type: "suggestions", items: blocking.length ? ["Edit the form"] : ["Submit for approval"] }
    return
  }
  yield* submit(r, signal)
}

async function* submit(r: ProcurementRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  if (r.status !== "Draft") {
    yield* streamText(`**${r.id}** was already submitted — it's in **${r.status}**.`, signal)
    yield snapshot(r)
    return
  }
  yield* toolStep("budget", `Reserving ${usd(r.amount)} against budget`, signal)
  yield* toolStep("route", "Routing by department, product group and amount", signal)
  setStage(r, "Approval", "In approval")
  r.approvals[0].status = "pending"
  log(r, "You", "Submitted for approval")
  log(r, "Agent", `Reserved ${usd(r.amount)} in ${field(r, "costCenter")}; routed to ${r.approvals.map((a) => a.role).join(" → ")}`)
  const band = routeFor(r.amount)
  const warns = r.checks.filter((c) => c.status === "warn").length
  yield* streamText(
    `Submitted **${r.id}**. Under the delegation-of-authority matrix (${band.band}), **${r.approvals.length} approver${r.approvals.length > 1 ? "s" : ""}** sign off in order. Budget is reserved and re-checked at each approval.${warns ? ` ${warns} check${warns > 1 ? "s" : ""} flagged for Procurement to follow up.` : ""}`,
    signal
  )
  yield snapshot(r)
  const name = field(r, "supplier")
  yield {
    type: "suggestions",
    items: [
      ...(supplierState(name).state === "new" ? [`Set up ${name} as a new supplier`] : []),
      "Simulate approvals",
      "Park — waiting on budget owner",
    ],
  }
}

async function* approveAll(r: ProcurementRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  for (const a of r.approvals.filter((x) => x.status !== "approved")) {
    yield* toolStep(`ap-${a.role}`, `${a.name} (${a.role}) approved`, signal, 450)
    a.status = "approved"
    log(r, a.name, `Approved as ${a.role}`)
  }

  if (!needsContract(r)) return yield* issuePO(r, signal, "All approved.")

  yield* toolStep("prescreen", "AI pre-screen of supplier paper vs QAD-preferred terms", signal, 900)
  const found: Record<string, string> = {
    "Payment terms": "Net 30",
    "Price increase cap": "7% per year",
    "Auto-renewal notice": "30 days",
    "Limitation of liability": "6 months' fees",
  }
  // QAD paper (e.g. the mutual NDA template) has no deviations; small contracts skip Legal.
  const qadPaper = r.documents.length === 0
  const small = r.amount < legalReviewThreshold
  const terms = preferredTerms.map((t) => {
    const dev = !qadPaper && t.term in found
    return { term: t.term, preferred: t.preferred, found: dev ? found[t.term] : t.preferred, ok: !dev, needsLegal: dev && t.legal && !small }
  })
  const legal = terms.some((t) => t.needsLegal)
  const commercial = terms.filter((t) => !t.ok && !t.needsLegal).length
  r.contract = {
    lane: legal ? "Legal" : "Procurement",
    summary: qadPaper
      ? "QAD template — no deviations"
      : legal
        ? `${commercial} commercial deviations for Procurement to negotiate · 1 needs legal judgment`
        : `${commercial} deviations for Procurement · under ${usd(legalReviewThreshold)}, no Legal review`,
    terms,
  }
  setStage(r, "Contract review", "Procurement review")
  log(r, "Agent", `Pre-screened contract: ${r.contract.summary}`)
  if (!legal) {
    yield* streamText(
      qadPaper
        ? `All approved. This is on **QAD's own template**, so there's nothing to negotiate and no Legal review. Procurement confirms and it goes for signature.`
        : `All approved. It's under **${usd(legalReviewThreshold)}**, so Procurement clears the ${commercial} deviations itself — no Legal review.`,
      signal
    )
    yield snapshot(r)
    yield { type: "suggestions", items: ["Simulate Procurement sign-off", "Park — waiting on vendor"] }
    return
  }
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

async function* procurementCleared(r: ProcurementRequest, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  yield* toolStep("clear", "Procurement cleared the terms", signal)
  yield* toolStep("docusign", "Sending envelope via DocuSign", signal)
  if (r.contract) r.contract.terms.forEach((t) => (t.ok = true))
  setStage(r, "Signature", "Out for signature")
  log(r, "Sam Okafor", "Cleared contract terms (no Legal review needed)")
  log(r, "Agent", "DocuSign envelope ENV-55121 sent to supplier and QAD signatory")
  yield* streamText(`Procurement cleared the terms. DocuSign envelope **ENV-55121** is out with the supplier, then QAD's authorised signatory.`, signal)
  yield snapshot(r)
  yield { type: "suggestions", items: ["Simulate signature", "Park — waiting on vendor"] }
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
  r.outputs = [{ label: "Contract", id: `CON-${3100 + seq}` }]
  log(r, "DocuSign", "Envelope completed")
  log(r, "Agent", `Filed ${r.outputs[0].id} in Coupa`)
  if (!needsPO(r)) {
    finishAll(r, "Completed")
    yield* streamText(`Signed. **${r.outputs[0].id}** is filed in Coupa, linked to **${r.id}**. No spend, so there's no PO.`, signal)
    yield snapshot(r)
    yield { type: "suggestions", items: ["Show the audit trail", "Show my requests"] }
    return
  }
  yield* issuePO(r, signal, `Signed. The contract is filed in Coupa as **${r.outputs[0].id}**.`)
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
  if (r.parkedOn === "Supplier onboarding") {
    yield* streamText(`**${r.id}** resumes by itself once ${field(r, "supplier")} is active in Coupa.`, signal)
    yield snapshot(r)
    yield { type: "suggestions", items: ["Simulate supplier response", "Show my requests"] }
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
    case "Procurement review": return [r.contract?.lane === "Legal" ? "Send to Legal" : "Simulate Procurement sign-off"]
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
      r.status === "Parked" ? r.parkedOn ?? "—" : r.status === "PO issued" || r.status === "Completed" ? "—" : r.stages.find((s) => s.status === "current")?.owner ?? "—",
      usd(r.amount),
      r.status === "Parked" ? "Paused" : r.status === "PO issued" || r.status === "Completed" ? "Met" : "On track",
    ]),
    ...suppliers.map((s) => [
      s.id,
      `New supplier — ${s.legalName}`,
      s.status,
      s.status === "Active" ? "—" : "Supplier",
      "—",
      s.status === "Active" ? "Met" : "On track",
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
  const open = rows.filter((r) => !["PO issued", "Completed", "Active"].includes(String(r[2]))).length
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

/* ------------------------------------------------------------------ */

export const procurementResponder: AgentResponder = async function* ({ text, attachments, form, supplier }, _history, signal) {
  const q = text.toLowerCase().trim()
  await sleep(250, signal)

  if (form) return yield* fromForm(form, signal)
  if (supplier) return yield* fromSupplier(supplier, signal)
  if (attachments.length) return yield* readDocument(attachments[0], signal)
  if (/sample quote/.test(q)) return yield* readDocument(SAMPLE_QUOTE, signal)

  // Front door: explicit workflow choices (chips, picker, slash commands)
  if (/^\/request-po\b|^start a purchase/.test(q)) return yield* requestForm("purchase", text, signal)
  if (/^\/request-contract\b|^start a contract/.test(q)) return yield* requestForm("contract", text, signal)
  if (/^\/new-supplier-request\b|^set up (a )?new supplier|as a new supplier/.test(q)) return yield* supplierForm(text, signal)

  if (/my requests|open requests|status of|show requests|workload/.test(q)) return yield* tracker(signal)
  if (!/^simulate/.test(q) && /who (needs to )?approve|approval matrix|approvals? (does|do|for)/.test(q)) return yield* approvalQuestion(text, signal)
  if (/preferred (contract )?terms/.test(q)) return yield* termsQuestion(signal)

  if (/supplier respon/.test(q)) {
    const id = text.match(/SR-\d{4}-\d{4}/i)?.[0]?.toUpperCase()
    const s = suppliers.find((x) => x.id === (id ?? currentSupplierId))
    if (s) return yield* supplierResponded(s, signal)
  }

  const laptops = q.match(/(\d+)?\s*laptops?/)
  if (laptops) return yield* conversationalForm(Number(laptops[1] ?? 5), signal)
  if (/^(\/|new request|raise a request|start a request|what can you do|help)/.test(q)) return yield* frontDoor(signal)
  if (/^open (a |the )?(blank )?(intake |purchase )?form/.test(q)) return yield* requestForm("purchase", text, signal)

  const r = find(text)
  if (r) {
    if (/^resume/.test(q)) return yield* resume(r, signal)
    if (/park/.test(q)) return yield* park(r, text, signal)
    if (/submit/.test(q)) return yield* submit(r, signal)
    if (/audit/.test(q)) return yield* auditTrail(r, signal)
    if (/approv/.test(q) && r.status === "In approval") return yield* approveAll(r, signal)
    if (/send to legal/.test(q) && r.status === "Procurement review") return yield* toLegal(r, signal)
    if (/procurement sign/.test(q) && r.status === "Procurement review") return yield* procurementCleared(r, signal)
    if (/legal sign/.test(q) && r.status === "Legal review") return yield* legalDone(r, signal)
    if (/signature|signed/.test(q) && r.status === "Out for signature") return yield* signed(r, signal)
    if (/PR-\d{4}-\d{4}/i.test(text) || /^(status|where)/.test(q)) {
      yield* streamText(`**${r.id}** is in **${r.status}**.`, signal)
      yield snapshot(r)
      yield { type: "suggestions", items: nextFor(r) }
      return
    }
  }

  // Free text: work out which workflow it is and say why
  const wf = classify(q)
  if (wf === "supplier") return yield* supplierForm(text, signal, true)
  if (wf) return yield* requestForm(wf, text, signal, true)
  return yield* frontDoor(signal, "I'm not sure which workflow that is yet. What do you need?")
}
