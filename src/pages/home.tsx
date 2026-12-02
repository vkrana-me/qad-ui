import {
  ArrowRight,
  Briefcase,
  Check,
  ClipboardCheck,
  FileSearch,
  Gauge,
  Receipt,
  Scale,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wallet,
} from "lucide-react"
import { Link } from "react-router"

import { AgentStatusBadge } from "@/components/agents/agent-status-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { agents } from "@/data/agents"

const agent = agents[0]

const flow = [
  { step: "Intake", body: "Chat or form. Attach a quote, contract or SOW and the agent fills the request and recommends coding." },
  { step: "Approval", body: "Routed by department, product group and amount under the Delegation of Authority. Budget is checked before and during approval." },
  { step: "Contract review", body: "AI pre-screens supplier paper against QAD-preferred terms. Procurement negotiates; only legal issues go to Legal in GC AI." },
  { step: "Signature", body: "DocuSign envelope sent to the supplier and QAD's authorised signatory." },
  { step: "Requisition & PO", body: "Contract record, requisition and PO are created in Coupa — nothing re-keyed." },
]

const lanes = [
  {
    icon: UserRound,
    team: "Requestor",
    body: "Describe the need once. See status, who it's waiting on and when it's due — without chasing.",
  },
  {
    icon: Briefcase,
    team: "Procurement",
    body: "Verify commercial terms with an AI pre-screen, negotiate deviations, and close contracts that don't need Legal.",
  },
  {
    icon: Scale,
    team: "Legal",
    body: "Receive only contracts that need legal judgment, as complete, review-ready packages.",
  },
]

const pillars = [
  { icon: Sparkles, title: "Less data entry", body: "Fields come from documents and prior spend. You confirm, not type." },
  { icon: ClipboardCheck, title: "Policy built in", body: "Approval, sourcing, contract, supplier and entity rules from POL-2066-1 applied every time." },
  { icon: Wallet, title: "Budget-aware", body: "Available budget is checked before submission and re-checked at each approval." },
  { icon: Gauge, title: "SLA visibility", body: "Status, workload and cycle time for every team, with monthly reporting. Parked requests stay tracked." },
  { icon: ShieldCheck, title: "Audit-ready", body: "A complete, tamper-resistant trail of every change, check and approval." },
  { icon: FileSearch, title: "Accurate coding", body: "GL account, department, product group and legal entity recommended with the reason shown." },
]

export default function HomePage() {
  const Icon = agent.icon
  const chatUrl = `/agents/${agent.slug}`

  return (
    <>
      {/* Hero */}
      <section className="inverse qad-hero-gradient text-foreground">
        <div className="qad-container flex flex-col items-center pt-40 pb-24 text-center md:pt-48 md:pb-32">
          <Badge variant="outline" className="qad-label border-qad-white/30 text-qad-white">
            Procurement Agent · inside Coupa
          </Badge>
          <h1 className="mt-6 max-w-4xl">One front door for every procurement request</h1>
          <p className="mt-6 max-w-2xl text-body-xl text-muted-foreground">
            From a quote in your inbox to a signed contract and PO — coded correctly, checked against budget and policy,
            and approved by the right people.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Button variant="light" size="cta" nativeButton={false} render={<Link to={chatUrl} />}>
              Start a request <ArrowRight data-icon="inline-end" />
            </Button>
            <Button variant="ghostLight" size="cta" nativeButton={false} render={<a href="#flow" />}>
              How it works
            </Button>
          </div>
        </div>
      </section>

      {/* Agent spotlight */}
      <section id="agent" className="scroll-mt-20">
        <div className="qad-container grid items-center gap-12 py-20 md:py-28 lg:grid-cols-2">
          <div>
            <p className="qad-label text-primary">Meet your agent</p>
            <h2 className="mt-3 text-h3">{agent.name}</h2>
            <p className="mt-4 text-body-lg text-muted-foreground">{agent.description}</p>
            <ul className="mt-8 space-y-3">
              {agent.capabilities.map((c) => (
                <li key={c} className="flex gap-3 text-body-md">
                  <Check className="mt-1 size-4 shrink-0 text-primary" />
                  {c}
                </li>
              ))}
            </ul>
            <Button size="cta" className="mt-10" nativeButton={false} render={<Link to={chatUrl} />}>
              Raise a request <ArrowRight data-icon="inline-end" />
            </Button>
          </div>

          {/* Static request preview — whole card clickable via the stretched link */}
          <div className="group relative rounded-2xl border bg-card p-5 text-card-foreground shadow-sm transition-colors hover:border-primary/60 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b pb-4">
              <div className="flex items-center gap-3">
                <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-primary">
                  <Icon className="size-5" />
                </div>
                <p className="text-body-md font-medium">{agent.name}</p>
              </div>
              <AgentStatusBadge status={agent.status} />
            </div>
            <div className="space-y-4 pt-5" aria-hidden="true">
              <div className="ml-auto w-fit rounded-2xl rounded-br-sm bg-foreground px-4 py-2.5 text-body-sm text-background">
                Renew our observability platform — quote attached
              </div>
              <div className="rounded-lg border">
                <div className="flex items-center justify-between border-b px-3 py-2">
                  <p className="text-body-sm font-medium">PR-2026-0148 · $86,400</p>
                  <p className="qad-label text-muted-foreground">Draft</p>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-3 text-body-sm">
                  {[
                    ["GL account", "6420 · Software"],
                    ["Department", "Platform Eng."],
                    ["Legal entity", "QAD Inc. (US01)"],
                    ["Approvers", "4, by DoA matrix"],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="space-y-1.5 text-body-sm text-muted-foreground">
                {["Supplier active, risk low", "Budget available — 61% of remaining", "Liability cap → Legal; 3 terms → Procurement"].map((s) => (
                  <p key={s} className="flex items-center gap-2">
                    <Check className="size-3.5 text-primary" /> {s}
                  </p>
                ))}
              </div>
            </div>
            <Link
              to={chatUrl}
              className="mt-6 inline-flex items-center gap-2 qad-label outline-none after:absolute after:inset-0 after:rounded-2xl"
            >
              Try it yourself
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </section>

      {/* Flow */}
      <section id="flow" className="scroll-mt-20 border-t bg-muted/40">
        <div className="qad-container py-20 md:py-28">
          <p className="qad-label text-primary">How a request flows</p>
          <h2 className="mt-3 max-w-2xl text-h3">From need to purchase order, in one place</h2>
          <ol className="mt-12 grid gap-5 md:grid-cols-5">
            {flow.map((f, i) => (
              <li key={f.step} className="rounded-2xl border bg-card p-5">
                <p className="qad-label text-muted-foreground">0{i + 1}</p>
                <h3 className="mt-3 text-h6">{f.step}</h3>
                <p className="mt-2 text-body-sm text-muted-foreground">{f.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Lanes */}
      <section className="border-t">
        <div className="qad-container py-20 md:py-28">
          <p className="qad-label text-primary">A clear lane for every team</p>
          <h2 className="mt-3 max-w-2xl text-h3">Everyone does only the work that needs them</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {lanes.map(({ icon: LIcon, team, body }) => (
              <div key={team} className="rounded-2xl border bg-card p-6">
                <LIcon className="size-6 text-primary" />
                <h3 className="mt-4 text-h5">{team}</h3>
                <p className="mt-2 text-body-md text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pillars */}
      <section className="border-t">
        <div className="qad-container grid gap-x-10 gap-y-10 py-20 sm:grid-cols-2 lg:grid-cols-3">
          {pillars.map(({ icon: PIcon, title, body }) => (
            <div key={title}>
              <PIcon className="size-6 text-primary" />
              <h3 className="mt-4 text-h6">{title}</h3>
              <p className="mt-2 text-body-md text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Phase 2 */}
      <section className="inverse bg-qad-black text-foreground">
        <div className="qad-container flex flex-col gap-8 py-16 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <p className="qad-label text-muted-foreground">Phase 2 · same platform</p>
            <h2 className="mt-3 text-h4">AP Agent and T&amp;E Agent</h2>
            <p className="mt-3 text-body-md text-muted-foreground">
              Review invoices and expense reports, approve what's clean, and send only exceptions to people.
            </p>
          </div>
          <div className="flex gap-3">
            {[
              { icon: Receipt, label: "AP Agent" },
              { icon: Wallet, label: "T&E Agent" },
            ].map(({ icon: XIcon, label }) => (
              <div key={label} className="flex items-center gap-2 rounded-lg border border-qad-white/20 px-4 py-3">
                <XIcon className="size-4" />
                <span className="text-body-sm">{label}</span>
                <span className="qad-label text-muted-foreground">Soon</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
