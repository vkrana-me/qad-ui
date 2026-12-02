import {
  Check,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  FileText,
  Pause,
  Scale,
  Sparkles,
  TriangleAlert,
} from "lucide-react"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  type CheckStatus,
  type ProcurementRequest,
  type RequestStatus,
  sourceLabel,
} from "@/lib/procurement"
import { cn } from "@/lib/utils"

const statusStyle: Record<RequestStatus, { variant: "default" | "secondary" | "outline"; dot: string }> = {
  Draft: { variant: "outline", dot: "bg-muted-foreground" },
  "In approval": { variant: "secondary", dot: "bg-qad-blue" },
  "Procurement review": { variant: "secondary", dot: "bg-qad-blue" },
  "Legal review": { variant: "secondary", dot: "bg-qad-red-300" },
  "Out for signature": { variant: "secondary", dot: "bg-qad-blue-60" },
  "PO issued": { variant: "default", dot: "bg-emerald-400" },
  Parked: { variant: "outline", dot: "bg-amber-500" },
}

const checkIcon: Record<CheckStatus, { Icon: typeof Check; cls: string; label: string }> = {
  pass: { Icon: CircleCheck, cls: "text-emerald-700", label: "Passed" },
  warn: { Icon: TriangleAlert, cls: "text-amber-700", label: "Needs attention" },
  fail: { Icon: CircleX, cls: "text-destructive", label: "Failed" },
}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="border-t px-5 py-4 sm:px-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="qad-label text-muted-foreground">{title}</h3>
        {aside}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

/**
 * A procurement request as one card: intake form (editable while Draft),
 * checks, approval route, contract lane, lifecycle and audit trail.
 */
export function RequestCard({
  request: r,
  interactive,
  onAction,
}: {
  request: ProcurementRequest
  /** Only the latest card in the chat accepts input */
  interactive: boolean
  onAction: (text: string) => void
}) {
  const editable = interactive && r.status === "Draft"
  const [values, setValues] = useState(() => Object.fromEntries(r.fields.map((f) => [f.key, f.value])))
  const s = statusStyle[r.status]
  const aiFilled = r.fields.filter((f) => f.source === "document" || f.source === "history").length

  const submit = () => {
    const changes = r.fields
      .filter((f) => values[f.key]?.trim() && values[f.key].trim() !== f.value)
      .map((f) => `${f.label} → ${values[f.key].trim()}`)
    onAction([`Submit ${r.id} for approval`, ...changes].join("\n"))
  }

  return (
    <article aria-label={`Request ${r.id}`} className="relative overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-sm">
      {/* Header */}
      <header className="px-5 pt-5 pb-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="qad-label text-muted-foreground">{r.id}</p>
          <Badge variant={s.variant} className="gap-1.5">
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", s.dot)} />
            {r.status}
            {r.parkedOn && ` · waiting on ${r.parkedOn.toLowerCase()}`}
          </Badge>
        </div>
        <h2 className="mt-2 text-h6">{r.title}</h2>
        {r.documents.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {r.documents.map((d) => (
              <li key={d} className="flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-body-sm">
                <FileText className="size-3.5 text-muted-foreground" aria-hidden="true" /> {d}
              </li>
            ))}
          </ul>
        )}

        {/* Lifecycle */}
        <ol className="mt-5 grid auto-cols-fr grid-flow-col gap-1.5" aria-label="Request progress">
          {r.stages.map((st) => (
            <li key={st.label} className="min-w-0">
              <div
                className={cn(
                  "h-1.5 rounded-full",
                  st.status === "done" && "bg-foreground",
                  st.status === "current" && "bg-primary",
                  st.status === "parked" && "bg-amber-500",
                  st.status === "upcoming" && "bg-border"
                )}
              />
              <p className={cn("mt-1.5 truncate text-body-sm", st.status === "upcoming" ? "text-muted-foreground" : "font-medium")}>
                {st.label}
              </p>
              <p className="truncate text-body-sm text-muted-foreground">
                <span className="sr-only">{st.status}. </span>
                {st.status === "parked" ? "SLA paused" : `SLA ${st.sla}`}
              </p>
            </li>
          ))}
        </ol>
      </header>

      {/* Intake form */}
      <Section
        title="Intake form"
        aside={
          <p className="flex items-center gap-1 text-body-sm text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" aria-hidden="true" /> {aiFilled} of {r.fields.length} filled by agent
          </p>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {r.fields.map((f) => (
              <div key={f.key} className="min-w-0">
                <dt className="flex items-center justify-between gap-2 text-body-sm text-muted-foreground">
                  {editable ? <label htmlFor={`${r.id}-${f.key}`}>{f.label}</label> : f.label}
                  <span
                    className={cn(
                      "shrink-0 rounded px-1.5 text-[0.75rem] leading-5",
                      f.source === "user" ? "bg-muted text-foreground" : "bg-primary/8 text-qad-red-300"
                    )}
                  >
                    {sourceLabel[f.source]}
                  </span>
                </dt>
                <dd className="mt-1">
                  {editable ? (
                    <Input
                      id={`${r.id}-${f.key}`}
                      value={values[f.key]}
                      onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                      className="h-9 text-body-sm"
                    />
                  ) : (
                    <p className="text-body-md">{f.value}</p>
                  )}
                  {f.note && <p className="mt-0.5 text-body-sm text-muted-foreground">{f.note}</p>}
                </dd>
              </div>
            ))}
          </dl>
          {editable && (
            <div className="mt-5 flex flex-wrap gap-2">
              <Button type="submit">Submit for approval</Button>
              <Button type="button" variant="outline" onClick={() => onAction(`Park ${r.id} — waiting on vendor`)}>
                <Pause data-icon="inline-start" /> Park
              </Button>
            </div>
          )}
        </form>
      </Section>

      {/* Checks */}
      {r.checks.length > 0 && (
        <Section title="Checks">
          <ul className="space-y-2.5">
            {r.checks.map((c) => {
              const { Icon, cls, label } = checkIcon[c.status]
              return (
                <li key={c.label} className="flex gap-3">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", cls)} aria-label={label} />
                  <p className="text-body-sm">
                    <span className="font-medium">{c.label}.</span>{" "}
                    <span className="text-muted-foreground">{c.detail}</span>
                  </p>
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      {/* Approval route */}
      {r.approvals.length > 0 && (
        <Section title="Approval route" aside={<p className="text-body-sm text-muted-foreground">{r.approvals[0].rule}</p>}>
          <ol className="space-y-2">
            {r.approvals.map((a, i) => (
              <li key={a.role} className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-[0.75rem]",
                    a.status === "approved" ? "bg-foreground text-background" : a.status === "pending" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  )}
                  aria-hidden="true"
                >
                  {a.status === "approved" ? <Check className="size-3.5" /> : i + 1}
                </span>
                <p className="min-w-0 flex-1 text-body-sm">
                  <span className="font-medium">{a.name}</span> <span className="text-muted-foreground">· {a.role}</span>
                </p>
                <span className="text-body-sm text-muted-foreground">
                  {a.status === "approved" ? "Approved" : a.status === "pending" ? "Awaiting" : r.status === "Draft" ? "On submit" : "Queued"}
                </span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {/* Contract lane */}
      {r.contract && (
        <Section
          title="Contract review"
          aside={
            <p className="flex items-center gap-1.5 text-body-sm font-medium">
              <Scale className="size-3.5" aria-hidden="true" /> {r.contract.lane === "Legal" ? "Procurement → Legal" : "Procurement only"}
            </p>
          }
        >
          <p className="text-body-sm text-muted-foreground">{r.contract.summary}</p>
          <div className="mt-3 overflow-x-auto rounded-lg border" role="region" aria-label="Contract terms" tabIndex={0}>
            <table className="w-full text-left text-body-sm">
              <thead className="bg-muted/60 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Term</th>
                  <th className="px-3 py-2 font-medium">QAD-preferred</th>
                  <th className="px-3 py-2 font-medium">Supplier paper</th>
                  <th className="px-3 py-2 font-medium">Owner</th>
                </tr>
              </thead>
              <tbody>
                {r.contract.terms.map((t) => (
                  <tr key={t.term} className="border-t">
                    <td className="px-3 py-2">{t.term}</td>
                    <td className="px-3 py-2 text-muted-foreground">{t.preferred}</td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-1.5">
                        {t.ok ? (
                          <CircleCheck className="size-3.5 shrink-0 text-emerald-700" aria-label="Matches" />
                        ) : (
                          <TriangleAlert className="size-3.5 shrink-0 text-amber-700" aria-label="Deviation" />
                        )}
                        {t.found}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{t.ok ? "—" : t.needsLegal ? "Legal" : "Procurement"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {/* Coupa outputs */}
      {r.outputs.length > 0 && (
        <Section title="Created in Coupa">
          <ul className="flex flex-wrap gap-2">
            {r.outputs.map((o) => (
              <li key={o.id} className="rounded-lg border px-3 py-2">
                <p className="text-body-sm text-muted-foreground">{o.label}</p>
                <p className="font-mono text-body-sm font-medium">{o.id}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Audit */}
      <details className="group border-t">
        <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3 qad-label text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-6">
          <span className="flex items-center gap-2">
            <Clock className="size-3.5" aria-hidden="true" /> Audit trail · {r.audit.length} entries
          </span>
          <CircleDashed className="size-3.5 transition-transform group-open:rotate-90" aria-hidden="true" />
        </summary>
        <ol className="space-y-1.5 px-5 pb-4 sm:px-6">
          {r.audit.map((a, i) => (
            <li key={i} className="grid grid-cols-[7.5rem_1fr] gap-3 text-body-sm">
              <span className="text-muted-foreground">{a.at}</span>
              <span>
                <span className="font-medium">{a.actor}</span> — {a.action}
              </span>
            </li>
          ))}
        </ol>
      </details>
    </article>
  )
}
