import { Building2, Loader2, Search, ShieldCheck, TriangleAlert } from "lucide-react"
import { useId, useRef, useState } from "react"

import { countries, lookupSupplier } from "@/agents/procurement/supplier"
import { FormField, FormGroup } from "@/components/chat/intake-form-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { FieldSource } from "@/lib/procurement"
import {
  emptySupplier,
  type SupplierKey,
  type SupplierLookup,
  type SupplierPrefill,
  type SupplierSubmission,
  type SupplierValues,
} from "@/lib/supplier"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  prefill?: SupplierPrefill
  onSubmit: (submission: SupplierSubmission) => void
}

/** Minimal new-supplier form (BRD SUP-03). Mount fresh per prefill (use a `key`). */
export function SupplierFormDialog({ open, onOpenChange, prefill, onSubmit }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(52rem,calc(100svh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <SupplierForm prefill={prefill} onCancel={() => onOpenChange(false)} onSubmit={onSubmit} />
      </DialogContent>
    </Dialog>
  )
}

type Errors = Partial<Record<SupplierKey, string>>

function validate(v: SupplierValues): Errors {
  const e: Errors = {}
  if (!v.legalName.trim()) e.legalName = "Add the supplier's legal name"
  if (!v.country) e.country = "Choose the country"
  if (!v.contactName.trim()) e.contactName = "Add a contact at the supplier"
  if (!v.contactEmail.trim()) e.contactEmail = "Add the contact's email"
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.contactEmail)) e.contactEmail = "Enter an email like name@company.com"
  if (!v.purchase.trim()) e.purchase = "Say what you're buying from them"
  if (!v.dataAccess) e.dataAccess = "Choose yes or no"
  return e
}

function SupplierForm({
  prefill,
  onCancel,
  onSubmit,
}: {
  prefill?: SupplierPrefill
  onCancel: () => void
  onSubmit: (s: SupplierSubmission) => void
}) {
  const uid = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const [values, setValues] = useState<SupplierValues>({ ...emptySupplier, ...prefill?.values })
  const [prefilled, setPrefilled] = useState(() => new Set(Object.keys(prefill?.values ?? {}) as SupplierKey[]))
  const [errors, setErrors] = useState<Errors>({})
  const [lookup, setLookup] = useState<SupplierLookup | null>(null)
  const [looking, setLooking] = useState(false)

  const set = (k: SupplierKey, v: string) => {
    setValues((x) => ({ ...x, [k]: v }))
    setPrefilled((p) => {
      const n = new Set(p)
      n.delete(k)
      return n
    })
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }))
    // A different company invalidates the lookup.
    if (k === "legalName" || k === "country") setLookup(null)
  }

  const runLookup = async () => {
    const e: Errors = {}
    if (!values.legalName.trim()) e.legalName = "Add the name to look it up"
    if (!values.country) e.country = "Choose the country to look it up"
    if (Object.keys(e).length) {
      setErrors((x) => ({ ...x, ...e }))
      formRef.current?.querySelector<HTMLElement>(`[name="${Object.keys(e)[0]}"]`)?.focus()
      return
    }
    setLooking(true)
    await new Promise((r) => setTimeout(r, 1000))
    const found = lookupSupplier(values.legalName, values.country, values.purchase)
    setLookup(found)
    if (!values.website) {
      setValues((x) => ({ ...x, website: found.website }))
      setPrefilled((p) => new Set(p).add("website"))
    }
    setLooking(false)
  }

  const finish = () => {
    const e = validate(values)
    setErrors(e)
    const first = (Object.keys(e) as SupplierKey[]).find((k) => e[k])
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }
    onSubmit({ values, lookup, linkedRequestId: prefill?.linkedRequestId })
  }

  const id = (k: SupplierKey) => `${uid}-${k}`
  const fp = (k: SupplierKey) => ({
    id: id(k),
    source: values[k] && prefilled.has(k) ? ((k === "website" && lookup ? "lookup" : "request") as FieldSource) : undefined,
    error: errors[k],
    note: k === "website" && lookup && prefilled.has(k) ? "Found by the company lookup" : undefined,
  })
  const aria = (k: SupplierKey) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `${id(k)}-err` : undefined,
  })
  const inputCls = "h-10 text-body-sm md:text-body-sm"
  const selectCls =
    "h-10 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-body-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"

  return (
    <>
      <DialogHeader className="px-5 pt-5 pb-4 sm:px-6">
        <DialogTitle className="text-h6 font-normal">New supplier request</DialogTitle>
        <DialogDescription className="text-body-sm">
          Give us the basics. The agent looks up the rest and invites the supplier to Coupa to finish their profile.
        </DialogDescription>
        {prefill?.linkedRequestId && (
          <p className="mt-2 w-fit rounded-md bg-muted px-2 py-1 text-body-sm">
            For request <span className="font-medium">{prefill.linkedRequestId}</span>
          </p>
        )}
      </DialogHeader>

      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          finish()
        }}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <FormGroup title="Company">
          <FormField {...fp("legalName")} label="Legal name" className="sm:col-span-2">
            <Input
              id={id("legalName")}
              name="legalName"
              value={values.legalName}
              onChange={(e) => set("legalName", e.target.value)}
              autoComplete="organization"
              placeholder="e.g. Lingua Partners Ltd"
              className={inputCls}
              {...aria("legalName")}
            />
          </FormField>
          <FormField {...fp("country")} label="Country">
            <select
              id={id("country")}
              name="country"
              value={values.country}
              onChange={(e) => set("country", e.target.value)}
              className={selectCls}
              {...aria("country")}
            >
              <option value="">Select…</option>
              {countries.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </FormField>
          <FormField {...fp("website")} label="Website" optional>
            <Input
              id={id("website")}
              name="website"
              value={values.website}
              onChange={(e) => set("website", e.target.value)}
              inputMode="url"
              placeholder="https://"
              className={inputCls}
              {...aria("website")}
            />
          </FormField>

          <div className="sm:col-span-2">
            {!lookup ? (
              <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed bg-muted/40 p-4 sm:flex-row sm:items-center">
                <Button type="button" variant="outline" onClick={() => void runLookup()} disabled={looking}>
                  {looking ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Search data-icon="inline-start" />}
                  {looking ? "Looking up…" : "Look up company"}
                </Button>
                <p className="text-body-sm text-muted-foreground">
                  Checks Dun &amp; Bradstreet, the company website and Coupa for an existing record. Optional — the agent runs it on submit.
                </p>
              </div>
            ) : (
              <LookupPanel lookup={lookup} />
            )}
            <p role="status" className="sr-only">
              {looking ? "Looking up company" : lookup ? `Found ${lookup.registeredName}` : ""}
            </p>
          </div>
        </FormGroup>

        <FormGroup title="Supplier contact">
          <FormField {...fp("contactName")} label="Contact name">
            <Input
              id={id("contactName")}
              name="contactName"
              value={values.contactName}
              onChange={(e) => set("contactName", e.target.value)}
              className={inputCls}
              {...aria("contactName")}
            />
          </FormField>
          <FormField {...fp("contactEmail")} label="Contact email">
            <Input
              id={id("contactEmail")}
              name="contactEmail"
              type="email"
              value={values.contactEmail}
              onChange={(e) => set("contactEmail", e.target.value)}
              className={inputCls}
              {...aria("contactEmail")}
            />
          </FormField>
        </FormGroup>

        <FormGroup title="What you're buying">
          <FormField {...fp("purchase")} label="What will QAD buy from them?" className="sm:col-span-2">
            <Textarea
              id={id("purchase")}
              name="purchase"
              rows={2}
              value={values.purchase}
              onChange={(e) => set("purchase", e.target.value)}
              className="min-h-0 text-body-sm md:text-body-sm"
              {...aria("purchase")}
            />
          </FormField>
          <FormField {...fp("dataAccess")} label="Will they access QAD systems or data?" className="sm:col-span-2">
            <select
              id={id("dataAccess")}
              name="dataAccess"
              value={values.dataAccess}
              onChange={(e) => set("dataAccess", e.target.value)}
              className={selectCls}
              {...aria("dataAccess")}
            >
              <option value="">Select…</option>
              <option>Yes</option>
              <option>No</option>
            </select>
          </FormField>
          <p className="flex gap-2 text-body-sm text-muted-foreground sm:col-span-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            Don’t add bank or tax details here. The supplier enters them in the Coupa supplier portal.
          </p>
        </FormGroup>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>

      <DialogFooter className="m-0 flex-row flex-wrap items-center justify-end rounded-none px-5 py-3 sm:px-6 sm:py-4">
        <Button type="button" variant="ghost" onClick={onCancel} className="hidden sm:inline-flex">
          Cancel
        </Button>
        <Button type="button" onClick={finish} disabled={looking}>
          Request new supplier
        </Button>
      </DialogFooter>
    </>
  )
}

/** What the company lookup found. */
export function LookupPanel({ lookup: l }: { lookup: SupplierLookup }) {
  const rows: [string, string][] = [
    ["Registered name", l.registeredName],
    ["D-U-N-S", l.duns],
    ["Address", l.address],
    ["Industry", l.industry],
    ["Size", l.employees],
    ["Founded", l.founded],
    ...(l.parent ? ([["Parent", l.parent]] as [string, string][]) : []),
    ["Sanctions", l.sanctions],
    ["Financial risk", l.financialRisk],
  ]
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="flex items-center gap-2 text-body-sm font-medium">
        <Building2 className="size-4 text-primary" aria-hidden="true" /> Company found
        <span className="ml-auto shrink-0 rounded bg-primary/8 px-1.5 text-[0.75rem] leading-5 font-normal text-qad-red-300">
          Looked up
        </span>
      </p>
      {l.coupaMatch && (
        <p className="mt-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-body-sm text-amber-900">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Possible existing supplier: {l.coupaMatch.name} ({l.coupaMatch.id}, {l.coupaMatch.status}). Procurement will confirm before onboarding.
        </p>
      )}
      <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-body-sm text-muted-foreground">{k}</dt>
            <dd className="text-body-sm">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-body-sm text-muted-foreground">Source: {l.source}</p>
    </div>
  )
}
