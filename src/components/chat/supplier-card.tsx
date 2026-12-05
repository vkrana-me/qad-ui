import { Clock, CircleDashed, ShieldCheck } from "lucide-react"

import { CheckList, Section } from "@/components/chat/request-card"
import { LookupPanel } from "@/components/chat/supplier-form-dialog"
import { Badge } from "@/components/ui/badge"
import type { OnboardingStatus, SupplierRequest } from "@/lib/supplier"
import { cn } from "@/lib/utils"

const statusDot: Record<OnboardingStatus, string> = {
  Requested: "bg-muted-foreground",
  Invited: "bg-qad-blue",
  Responded: "bg-qad-blue-60",
  "Under review": "bg-qad-red-300",
  Active: "bg-emerald-400",
  Rejected: "bg-destructive",
}

/** A new-supplier request: onboarding progress, lookup, checks and audit. */
export function SupplierCard({ supplier: s }: { supplier: SupplierRequest }) {
  return (
    <article aria-label={`Supplier request ${s.id}`} className="relative overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-sm">
      <header className="px-5 pt-5 pb-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="qad-label text-muted-foreground">
            {s.id} · New supplier{s.linkedRequestId && ` · for ${s.linkedRequestId}`}
          </p>
          <Badge variant={s.status === "Active" ? "default" : "secondary"} className="gap-1.5">
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", statusDot[s.status])} />
            {s.status}
            {s.coupaId && ` · ${s.coupaId}`}
          </Badge>
        </div>
        <h2 className="mt-2 text-h6">{s.legalName}</h2>
        <p className="mt-1 text-body-sm text-muted-foreground">
          {s.country} · {s.contact}
        </p>

        <ol className="mt-5 grid auto-cols-fr grid-flow-col gap-1.5" aria-label="Onboarding progress">
          {s.steps.map((st) => (
            <li key={st.label} className="min-w-0">
              <div
                className={cn(
                  "h-1.5 rounded-full",
                  st.status === "done" && "bg-foreground",
                  st.status === "current" && "bg-primary",
                  st.status === "upcoming" && "bg-border"
                )}
              />
              <p className={cn("mt-1.5 truncate text-body-sm", st.status === "upcoming" ? "text-muted-foreground" : "font-medium")}>
                {st.label}
              </p>
              <p className="truncate text-body-sm text-muted-foreground">
                <span className="sr-only">{st.status}. </span>
                {st.owner}
              </p>
            </li>
          ))}
        </ol>
      </header>

      <Section title="Request">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-body-sm text-muted-foreground">What QAD is buying</dt>
            <dd className="mt-1 text-body-md">{s.purchase}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-body-sm text-muted-foreground">Accesses QAD systems or data</dt>
            <dd className="mt-1 text-body-md">{s.dataAccess ? "Yes" : "No"}</dd>
          </div>
        </dl>
        <p className="mt-4 flex gap-2 text-body-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          Bank and tax details are entered by the supplier in the Coupa supplier portal, never by the agent.
        </p>
      </Section>

      {s.lookup && (
        <Section title="Company lookup">
          <LookupPanel lookup={s.lookup} />
        </Section>
      )}

      <Section title="Checks">
        <CheckList checks={s.checks} />
      </Section>

      <details className="group border-t">
        <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3 qad-label text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-6">
          <span className="flex items-center gap-2">
            <Clock className="size-3.5" aria-hidden="true" /> Audit trail · {s.audit.length} entries
          </span>
          <CircleDashed className="size-3.5 transition-transform group-open:rotate-90" aria-hidden="true" />
        </summary>
        <ol className="space-y-1.5 px-5 pb-4 sm:px-6">
          {s.audit.map((a, i) => (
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
