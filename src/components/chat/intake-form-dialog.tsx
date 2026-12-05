import { FileText, Loader2, Sparkles, Upload, X } from "lucide-react"
import { useId, useRef, useState } from "react"

import { codingFor, extractFromDocument, options, SAMPLE_QUOTE } from "@/agents/procurement/intake"
import { competitiveQuoteThreshold } from "@/agents/procurement/policy"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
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
import {
  emptyIntake,
  type FieldSource,
  type IntakeKey,
  type IntakePrefill,
  type IntakeSubmission,
  type IntakeValues,
  parseAmount,
  type RequestKind,
  sourceLabel,
  usd,
} from "@/lib/procurement"
import { cn } from "@/lib/utils"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Values proposed by the agent; omit for a blank form */
  prefill?: IntakePrefill
  onSubmit: (submission: IntakeSubmission) => void
}

/** Procurement intake form in a modal. Mount fresh per prefill (use a `key`). */
export function IntakeFormDialog({ open, onOpenChange, prefill, onSubmit }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(52rem,calc(100svh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <IntakeForm prefill={prefill} onCancel={() => onOpenChange(false)} onSubmit={onSubmit} />
      </DialogContent>
    </Dialog>
  )
}

type Errors = Partial<Record<IntakeKey, string>>

const required: [IntakeKey, string][] = [
  ["title", "Add a short title"],
  ["requestType", "Choose a request type"],
  ["supplier", "Add the supplier"],
  ["amount", "Enter the amount"],
  ["startDate", "Choose a date"],
  ["legalEntity", "Choose the legal entity"],
  ["department", "Choose the department"],
  ["productGroup", "Choose the product group"],
  ["glAccount", "Choose the GL account"],
  ["costCenter", "Add the cost center"],
]

function validate(v: IntakeValues, draft: boolean, kind: RequestKind): Errors {
  const e: Errors = {}
  if (draft) {
    if (!v.title.trim()) e.title = "Add a short title to save a draft"
    return e
  }
  for (const [k, msg] of required) if (!v[k].trim()) e[k] = msg
  // A no-spend contract (e.g. an NDA) may be 0
  const zeroOk = kind === "contract" && v.amount.trim() === "0"
  if (v.amount && !parseAmount(v.amount) && !zeroOk) e.amount = "Enter a number, e.g. 12500"
  if (kind === "contract") {
    if (!v.contractType) e.contractType = "Choose the contract type"
    if (!v.dataAccess) e.dataAccess = "Tell us whether the supplier will access QAD systems or data"
  }
  if (v.endDate && v.startDate && v.endDate < v.startDate) e.endDate = "End date must be after the start date"
  if (parseAmount(v.amount) > competitiveQuoteThreshold) {
    if (!v.sourcing) e.sourcing = "Required over the competitive-quote threshold"
    if (v.sourcing === "Sole source" && !v.justification.trim()) e.justification = "Explain why only this supplier can do the work"
  }
  return e
}

function IntakeForm({
  prefill,
  onCancel,
  onSubmit,
}: {
  prefill?: IntakePrefill
  onCancel: () => void
  onSubmit: (s: IntakeSubmission) => void
}) {
  const uid = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [values, setValues] = useState<IntakeValues>({ ...emptyIntake, ...prefill?.values })
  const [sources, setSources] = useState(prefill?.sources ?? {})
  const [notes, setNotes] = useState(prefill?.notes ?? {})
  const [documents, setDocuments] = useState(prefill?.documents ?? [])
  const [kind, setKind] = useState<RequestKind>(prefill?.kind ?? "purchase")
  const [reading, setReading] = useState<string | null>(null)
  const [banner, setBanner] = useState<string | null>(
    prefill?.documents.length && !prefill.requestId
      ? `Pre-filled ${Object.keys(prefill.values).length} fields from ${prefill.documents.join(", ")}`
      : null
  )
  const [errors, setErrors] = useState<Errors>({})

  const editing = Boolean(prefill?.requestId)
  const amount = parseAmount(values.amount)
  const needsSourcing = amount > competitiveQuoteThreshold
  const agentCount = (Object.keys(values) as IntakeKey[]).filter((k) => values[k] && sources[k] && sources[k] !== "user").length

  /** User edit: value becomes theirs. */
  const set = (k: IntakeKey, v: string) => {
    setValues((x) => ({ ...x, [k]: v }))
    setSources((s) => ({ ...s, [k]: "user" as FieldSource }))
    setNotes((n) => ({ ...n, [k]: undefined }))
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }))

    // Recommend coding for the request type unless the user already chose it.
    if (k === "requestType" && codingFor[v]) {
      const rec = codingFor[v]
      const patch: Partial<IntakeValues> = {}
      if (sources.productGroup !== "user") patch.productGroup = rec.productGroup
      if (sources.glAccount !== "user") patch.glAccount = rec.glAccount
      setValues((x) => ({ ...x, ...patch }))
      setSources((s) => ({ ...s, ...Object.fromEntries(Object.keys(patch).map((p) => [p, "policy"])) }))
      setNotes((n) => ({ ...n, ...Object.fromEntries(Object.keys(patch).map((p) => [p, "Recommended for this request type"])) }))
    }
  }

  /** Read a document and fill every field the user hasn't typed themselves. */
  const readDocument = async (name: string) => {
    if (documents.includes(name)) return
    setReading(name)
    setDocuments((d) => [...d, name])
    await new Promise((r) => setTimeout(r, 1100))
    const found = extractFromDocument(name)
    const keys = (Object.keys(found.values) as IntakeKey[]).filter((k) => sources[k] !== "user" || !values[k])
    setValues((x) => ({ ...x, ...Object.fromEntries(keys.map((k) => [k, found.values[k]])) }))
    setSources((s) => ({ ...s, ...Object.fromEntries(keys.map((k) => [k, found.sources[k]])) }))
    setNotes((n) => ({ ...n, ...Object.fromEntries(keys.map((k) => [k, found.notes[k]])) }))
    if (found.kind) setKind(found.kind)
    setErrors({})
    setReading(null)
    setBanner(`Pre-filled ${keys.length} fields from ${name}`)
  }

  const finish = (submit: boolean) => {
    const e = validate(values, !submit, kind)
    setErrors(e)
    const first = (Object.keys(e) as IntakeKey[]).find((k) => e[k])
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }
    // Contract-only fields don't travel with a purchase request.
    const v = kind === "contract" ? values : { ...values, contractType: "", autoRenewal: "", dataAccess: "" }
    onSubmit({ values: v, sources, notes, documents, kind, requestId: prefill?.requestId, submit })
  }

  /* ---------------- field renderers ---------------- */

  const id = (k: IntakeKey) => `${uid}-${k}`
  const describedBy = (k: IntakeKey) =>
    [errors[k] && `${id(k)}-err`, notes[k] && `${id(k)}-note`].filter(Boolean).join(" ") || undefined

  /** Props shared by every FormField for key k */
  const fp = (k: IntakeKey) => ({
    id: id(k),
    source: values[k] ? sources[k] : undefined,
    error: errors[k],
    note: notes[k],
  })

  const text = (k: IntakeKey, props: React.ComponentProps<"input"> = {}) => (
    <Input
      id={id(k)}
      name={k}
      value={values[k]}
      onChange={(e) => set(k, e.target.value)}
      aria-invalid={errors[k] ? true : undefined}
      aria-describedby={describedBy(k)}
      className="h-10 text-body-sm md:text-body-sm"
      {...props}
    />
  )

  const select = (k: keyof typeof options) => (
    <select
      id={id(k)}
      name={k}
      value={values[k]}
      onChange={(e) => set(k, e.target.value)}
      aria-invalid={errors[k] ? true : undefined}
      aria-describedby={describedBy(k)}
      className="h-10 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-body-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
    >
      <option value="">Select…</option>
      {options[k].map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  )

  const date = (k: IntakeKey, minDate?: string) => (
    <DatePicker
      id={id(k)}
      name={k}
      value={values[k]}
      onChange={(v) => set(k, v)}
      minDate={minDate}
      aria-invalid={errors[k] ? true : undefined}
      aria-describedby={describedBy(k)}
    />
  )

  const area = (k: IntakeKey, rows = 2) => (
    <Textarea
      id={id(k)}
      name={k}
      rows={rows}
      value={values[k]}
      onChange={(e) => set(k, e.target.value)}
      aria-invalid={errors[k] ? true : undefined}
      aria-describedby={describedBy(k)}
      className="min-h-0 text-body-sm md:text-body-sm"
    />
  )

  return (
    <>
      <DialogHeader className="px-5 pt-5 pb-4 sm:px-6">
        <DialogTitle className="text-h6 font-normal">
          {editing ? `Edit ${prefill?.requestId}` : kind === "contract" ? "New contract request" : "New purchase request"}
        </DialogTitle>
        <DialogDescription className="text-body-sm">
          {kind === "contract"
            ? "Upload the supplier's contract, order form or SOW and the agent pre-fills the form. Procurement pre-screens the terms; Legal sees it only if needed."
            : "Upload a quote and the agent pre-fills the form. Check what it found, then submit."}
        </DialogDescription>
        <div role="radiogroup" aria-label="Request kind" className="mt-3 inline-flex w-fit rounded-lg bg-muted p-0.5">
          {(["purchase", "contract"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                "rounded-md px-3 py-1 text-body-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                kind === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {k === "purchase" ? "Purchase" : "Contract"}
            </button>
          ))}
        </div>
      </DialogHeader>

      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          finish(true)
        }}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        {/* Documents */}
        <div className="border-t px-5 py-5 sm:px-6">
          <p className="qad-label text-muted-foreground">Supporting documents</p>
          <div className="mt-3 flex flex-col items-start gap-3 rounded-xl border border-dashed bg-muted/40 p-4 sm:flex-row sm:items-center">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.doc,.docx,.txt"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void readDocument(f.name)
                e.target.value = ""
              }}
            />
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={Boolean(reading)}>
              <Upload data-icon="inline-start" /> Upload document
            </Button>
            <p className="text-body-sm text-muted-foreground">
              {kind === "contract" ? "Contract, order form or SOW" : "Quote or order"} · PDF or Word.{" "}
              {!documents.includes(SAMPLE_QUOTE) && (
                <button
                  type="button"
                  onClick={() => void readDocument(SAMPLE_QUOTE)}
                  disabled={Boolean(reading)}
                  className="rounded text-foreground underline underline-offset-3 outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  Use the sample quote
                </button>
              )}
            </p>
          </div>

          {documents.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Attached documents">
              {documents.map((d) => (
                <li key={d} className="flex items-center gap-1.5 rounded-lg border bg-card py-1 pr-1 pl-2 text-body-sm">
                  {reading === d ? (
                    <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <FileText className="size-3.5 text-primary" aria-hidden="true" />
                  )}
                  {d}
                  <button
                    type="button"
                    onClick={() => setDocuments((x) => x.filter((n) => n !== d))}
                    disabled={reading === d}
                    aria-label={`Remove ${d}`}
                    className="flex size-5 items-center justify-center rounded text-muted-foreground outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <p role="status" className="mt-3 flex items-center gap-1.5 text-body-sm empty:hidden">
            {reading ? (
              <>Reading {reading}…</>
            ) : banner ? (
              <>
                <Sparkles className="size-3.5 text-primary" aria-hidden="true" /> {banner}. Fields the agent filled are tagged.
              </>
            ) : null}
          </p>
        </div>

        <FormGroup title="Request">
          <FormField {...fp("title")} label="Title" className="sm:col-span-2">
            {text("title", { placeholder: "e.g. Observability platform renewal" })}
          </FormField>
          <FormField {...fp("requestType")} label="Request type">
            {select("requestType")}
          </FormField>
          <FormField {...fp("supplier")} label="Supplier">
            {text("supplier", { autoComplete: "organization" })}
          </FormField>
          <FormField {...fp("description")} label="What are you buying?" optional className="sm:col-span-2">
            {area("description")}
          </FormField>
        </FormGroup>

        <FormGroup title="Cost and timing">
          <div className="grid grid-cols-[1fr_6.5rem] gap-3">
            <FormField {...fp("amount")} label="Amount">
              {text("amount", { inputMode: "decimal", placeholder: "0" })}
            </FormField>
            <FormField {...fp("currency")} label="Currency">
              {select("currency")}
            </FormField>
          </div>
          <div className="hidden sm:block" />
          <FormField {...fp("startDate")} label={values.requestType === "Hardware" || values.requestType === "Other goods" ? "Need by" : "Start date"}>
            {date("startDate")}
          </FormField>
          <FormField {...fp("endDate")} label="End date" optional>
            {date("endDate", values.startDate)}
          </FormField>
        </FormGroup>

        <FormGroup title="Coding">
          <FormField {...fp("legalEntity")} label="Legal entity">
            {select("legalEntity")}
          </FormField>
          <FormField {...fp("department")} label="Department">
            {select("department")}
          </FormField>
          <FormField {...fp("productGroup")} label="Product group">
            {select("productGroup")}
          </FormField>
          <FormField {...fp("glAccount")} label="GL account">
            {select("glAccount")}
          </FormField>
          <FormField {...fp("costCenter")} label="Cost center">
            {text("costCenter", { placeholder: "CC-0000" })}
          </FormField>
        </FormGroup>

        {kind === "contract" && (
          <FormGroup title="Contract">
            <FormField {...fp("contractType")} label="Contract type">
              {select("contractType")}
            </FormField>
            <FormField {...fp("autoRenewal")} label="Auto-renews?" optional>
              {select("autoRenewal")}
            </FormField>
            <FormField {...fp("dataAccess")} label="Will the supplier access QAD systems or data?" className="sm:col-span-2">
              {select("dataAccess")}
            </FormField>
          </FormGroup>
        )}

        {needsSourcing && (
          <FormGroup title={`Sourcing · over ${usd(competitiveQuoteThreshold)}`}>
            <FormField {...fp("sourcing")} label="Sourcing method">
              {select("sourcing")}
            </FormField>
            <div className="hidden sm:block" />
            <FormField {...fp("justification")}
              label={values.sourcing === "Sole source" ? "Sole-source justification" : "Business justification"}
              optional={values.sourcing !== "Sole source"}
              className="sm:col-span-2"
            >
              {area("justification", 3)}
            </FormField>
          </FormGroup>
        )}
        {/* Hidden submit so Enter in a field submits */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>

      <DialogFooter className="m-0 flex-row flex-wrap items-center justify-end rounded-none px-5 py-3 sm:px-6 sm:py-4">
        <p className="mr-auto hidden text-body-sm text-muted-foreground sm:block">
          {agentCount > 0 ? `${agentCount} fields filled by the agent` : "All fields entered by you"}
        </p>
        {/* Phones close with the X; keep the footer to one row */}
        <Button type="button" variant="ghost" onClick={onCancel} className="hidden sm:inline-flex">
          Cancel
        </Button>
        <Button type="button" variant="outline" onClick={() => finish(false)} disabled={Boolean(reading)}>
          Save draft
        </Button>
        <Button type="button" onClick={() => finish(true)} disabled={Boolean(reading)}>
          {editing ? "Save and submit" : "Submit request"}
        </Button>
      </DialogFooter>
    </>
  )
}

export function FormField({
  id,
  label,
  optional,
  className,
  source,
  error,
  note,
  children,
}: {
  id: string
  label: string
  optional?: boolean
  className?: string
  source?: FieldSource
  error?: string
  note?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-body-sm font-medium">
          {label}
          {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
        </label>
        {source && source !== "user" && (
          <span className="shrink-0 rounded bg-primary/8 px-1.5 text-[0.75rem] leading-5 text-qad-red-300">{sourceLabel[source]}</span>
        )}
      </div>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p id={`${id}-err`} className="mt-1 text-body-sm text-destructive">
          {error}
        </p>
      ) : (
        note && (
          <p id={`${id}-note`} className="mt-1 text-body-sm text-muted-foreground">
            {note}
          </p>
        )
      )}
    </div>
  )
}

export function FormGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t px-5 py-5 sm:px-6">
      <legend className="sr-only">{title}</legend>
      <p aria-hidden="true" className="qad-label text-muted-foreground">
        {title}
      </p>
      <div className="mt-4 grid gap-x-5 gap-y-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}
