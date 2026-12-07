# AP Agent — Acceptance Criteria (deterministic workflow)

**Scope:** BRD §5.2, Phase 2 AP Agent. Invoice processing inside the existing agent chat (`/agents/procurement`), using the same deterministic pattern as purchase, contract and new-supplier requests.

**Status:** Not built. These ACs define what to build.

## Principles

These apply to every screen below.

| ID | Acceptance criterion |
|---|---|
| AP-P.1 | **Deterministic outcome.** The same invoice, PO, receipt and policy always give the same checks, the same result and the same next stage. No model decides an outcome. |
| AP-P.2 | **Rules are configuration.** Tolerances, duplicate window, approval bands and SLAs live in policy config (same as `policy.ts`), not in screen code or copy. Changing a value changes behaviour with no code change. |
| AP-P.3 | **Extraction is the only AI step.** Fields read from the invoice document are tagged **From document**. Fields from Coupa are tagged **Lookup** (PO, receipt, supplier). The user can correct any extracted field before checks run. |
| AP-P.4 | **Fixed stages.** Every invoice moves through the same stages in order: **Capture → Checks → Exception review (only if needed) → Approval (only if needed) → Ready to pay → Paid**. A stage can be skipped only by a rule, and the card shows it as "Not required". |
| AP-P.5 | **Every action is a button with a fixed label.** Clicking it sends a fixed chat message (e.g. "Short-pay INV-88213") so the conversation is a readable record. Typing the same text does the same thing. |
| AP-P.6 | **Audit.** Every stage change, check result, decision and field correction is logged with time, actor (user name or "AP Agent") and action. |

---

## Screens

| # | Screen | Reuses |
|---|---|---|
| S1 | Entry and workflow choice | Workflow picker, starter prompts |
| S2 | Invoice capture form | Intake form dialog (document pre-fill, source tags) |
| S3 | Invoice card — checks | Request card, `CheckList` |
| S4 | Invoice card — exception review | Request card actions |
| S5 | Exception approval | Approvals section, Delegation of Authority |
| S6 | Park | Park action, stage `parked` |
| S7 | Ready to pay / paid | Outputs, audit trail |
| S8 | My invoices list | Data table ("Show my requests") |

---

## S1 · Entry

| ID | Acceptance criterion |
|---|---|
| AP-1.1 | The workflow picker shows a fourth option, **Supplier invoice**, next to Purchase, Contract and New supplier. |
| AP-1.2 | **Given** the user types a message containing "invoice" (e.g. "Process this invoice", "Review invoice INV-88213"), **then** the agent routes it to the invoice workflow. Matching is by keyword rules, the same way `classify()` routes today. |
| AP-1.3 | **Given** the message has an invoice ID that exists, **then** the agent opens that invoice's card (S3–S7, whichever stage it's in). |
| AP-1.4 | **Given** the invoice ID doesn't exist, **then** the agent replies "I can't find INV-xxxx in Coupa" and offers **Upload an invoice**. No card is shown. |
| AP-1.5 | **Given** the user attaches a PDF and picks Supplier invoice, **then** the capture form (S2) opens pre-filled from it. |
| AP-1.6 | A starter prompt **Process the sample invoice** is shown in an empty chat. |

## S2 · Invoice capture form

| ID | Acceptance criterion |
|---|---|
| AP-2.1 | The form has these fields: Supplier, Remit-to, Invoice number, Invoice date, Due date, PO number, Currency, Lines (description, quantity, unit price, amount), Tax, Total. |
| AP-2.2 | Each field filled from the document shows a **From document** tag. Supplier and PO matched in Coupa show a **Lookup** tag with the Coupa ID (e.g. "Matched SUP-20418"). |
| AP-2.3 | The footer shows "{n} fields filled by the agent". |
| AP-2.4 | Required fields: Supplier, Invoice number, Invoice date, PO number, at least one line, Total. **Submit** stays disabled until all are filled; each missing field shows an inline error on submit attempt. |
| AP-2.5 | **Given** the PO number isn't found in Coupa, **then** the field shows "PO not found in Coupa" and Submit stays disabled. Non-PO invoices are out of scope for Phase 2. |
| AP-2.6 | Editing a pre-filled field changes its tag to **You**. |
| AP-2.7 | **Save draft** keeps the invoice in Capture without running checks. **Cancel** closes the form and creates nothing. |
| AP-2.8 | Submitting creates an invoice record (ID shown, e.g. INV-88213) and moves it to **Checks**. |

## S3 · Invoice card — checks

| ID | Acceptance criterion |
|---|---|
| AP-3.1 | The card header shows: status badge, invoice ID, supplier, total (USD, no decimals, e.g. "$31,200"), PO number. |
| AP-3.2 | A stage strip shows all stages from AP-P.4 with status (done / current / upcoming / parked / not required), owner and SLA. |
| AP-3.3 | The agent shows a progress step for each check as it runs (same as `toolStep` today), then the card lists every check with **Pass**, **Warn** or **Fail** and a one-line reason. |
| AP-3.4 | Checks run in this fixed order, each with a fixed rule: |
| | 1. **Supplier active** — supplier is active in Coupa. Fail if not. |
| | 2. **Remit-to matches** — remit-to and bank on the invoice match Coupa. Fail if not (possible fraud). |
| | 3. **No duplicate** — no invoice with the same supplier + invoice number, or same supplier + amount + date, in the duplicate window (config, default 24 months). Fail if found; reason names the matching invoice. |
| | 4. **Arithmetic** — each line's qty × unit price = amount; lines + tax = total. Fail if off by more than $0.01. |
| | 5. **Tax** — tax matches the rate for entity and product group. Warn if different. |
| | 6. **PO match (2-way)** — each line's price and quantity is within PO price and quantity. |
| | 7. **Receipt match (3-way)** — billed quantity ≤ received quantity, per line. Goods lines only; service lines without receipts use the PO only and show "Not required". |
| AP-3.5 | Tolerance for checks 6 and 7: a line is within tolerance if its variance ≤ **$500 or 2% of the line's PO amount, whichever is lower** (config values). Within tolerance → Pass with "Within tolerance (+$x)". Over → Fail. |
| AP-3.6 | **Result rule:** all Pass → **Ready to pay** if the total is under the touchless limit (config), otherwise **Approval**. Any Warn and no Fail → **Exception review** with a "Review" label. Any Fail → **Exception review**. |
| AP-3.7 | A **Lines** section lists each line: description, "PO {ordered} · received {received} · billed {billed}", amount, and a badge: **Matched** (green) or the difference, e.g. "+2 seats" / "+$4,800" (red). |
| AP-3.8 | Totals row shows Invoice total, PO amount, Variance (red when over tolerance). |
| AP-3.9 | Check status is shown as text, not colour or icon alone, and is read out by screen readers. |
| AP-3.10 | **Given** the user stops the response while checks run, **then** the invoice stays in **Checks**, the card shows the checks done so far, and a **Rerun checks** button is shown. |

## S4 · Exception review

| ID | Acceptance criterion |
|---|---|
| AP-4.1 | The status badge reads **Exception** with the first failing check (e.g. "Exception · over PO"). |
| AP-4.2 | The agent explains in one or two sentences which line failed, the numbers, and the tolerance. Text is built from the check results, not free-written. |
| AP-4.3 | Actions shown depend on the failing check (fixed table): |

| Failing check | Actions |
|---|---|
| Over PO / over receipt | **Short-pay matched amount**, **Route to AP**, **Reject to supplier**, **Park** |
| Duplicate | **Reject as duplicate**, **Not a duplicate — route to AP** |
| Remit-to mismatch | **Route to AP** (Reject and Short-pay hidden; bank changes need AP verification) |
| Supplier inactive | **Park on supplier onboarding** |
| Arithmetic / tax | **Reject to supplier**, **Route to AP** |

| ID | Acceptance criterion |
|---|---|
| AP-4.4 | **Short-pay** label shows the amount, e.g. "Short-pay $26,400". The amount is the sum of matched lines (billed capped at received, at PO price). It's never typed in. |
| AP-4.5 | Short-pay moves the invoice to **Approval** if the short-pay amount needs approval under the approval bands, else **Ready to pay**. It also logs a credit-note request to the supplier for the difference. |
| AP-4.6 | **Reject to supplier** opens a short form with Reason (pre-filled from the failing check, editable) and **Send rejection**. Sending marks the invoice **Rejected**, notifies the supplier through the Coupa Supplier Portal, and closes the card's actions. |
| AP-4.7 | **Route to AP** opens a picker of AP queues (from config, e.g. "AP – US01", "AP – Exceptions"). Confirming assigns it, sets the stage owner to that queue, and attaches the check results. |
| AP-4.8 | After any decision, the action buttons are replaced by the outcome badge, so the same decision can't be sent twice. A second click before the reply arrives does nothing. |
| AP-4.9 | **Given** the Coupa call fails, **then** the invoice stays in Exception review, the buttons come back, and the agent says what failed and offers **Try again**. |

## S5 · Exception approval

| ID | Acceptance criterion |
|---|---|
| AP-5.1 | Approvers come from the approval bands in config, by amount and entity. The card lists each approver with role, name, rule (e.g. "Over $25k") and status (approved / pending / waiting). |
| AP-5.2 | Approvers are asked in order. The next one is notified only after the previous approves. |
| AP-5.3 | **Reject** by any approver sends the invoice back to **Exception review** with their comment. |
| AP-5.4 | The approval SLA (config) shows on the stage. Past SLA, the stage shows "Overdue" and the approver gets one reminder. |
| AP-5.5 | All approved → **Ready to pay**. |

## S6 · Park

| ID | Acceptance criterion |
|---|---|
| AP-6.1 | **Park** asks who it's waiting on: Supplier (credit note / corrected invoice), Receiver (goods receipt), or Buyer (PO change). |
| AP-6.2 | A parked invoice shows **Parked · waiting on {who}**, the current stage shows "parked", and the SLA clock pauses. |
| AP-6.3 | **Given** the awaited event happens (receipt posted, PO changed, credit note received), **then** the invoice un-parks and reruns checks automatically. |
| AP-6.4 | **Resume** un-parks by hand and reruns checks. |
| AP-6.5 | **Given** the supplier is inactive, **then** the invoice parks on supplier onboarding and resumes when the supplier is active (same as PO issue today). |

## S7 · Ready to pay / paid

| ID | Acceptance criterion |
|---|---|
| AP-7.1 | Ready to pay shows the approved amount, the payment due date (invoice due date or payment terms from the PO, whichever is later) and the scheduled payment run. |
| AP-7.2 | Outputs list the records created in Coupa (invoice ID, payment ID once paid). |
| AP-7.3 | **Paid** shows paid date and payment reference. The card has no actions. |
| AP-7.4 | An **Audit trail** section lists every entry from AP-P.6, newest last. **Show audit trail** in chat shows the same list. |

## S8 · My invoices

| ID | Acceptance criterion |
|---|---|
| AP-8.1 | **Show my invoices** shows a table: Invoice, Supplier, Total, Status, Stage owner, Due date, Days in stage. |
| AP-8.2 | Sorted by due date, soonest first. Overdue SLAs show "Overdue" in the Days column. |
| AP-8.3 | Clicking an invoice ID sends "Open INV-xxxx" and shows its card. |
| AP-8.4 | With no invoices: "No invoices yet" and **Upload an invoice**. |

---

## Cross-cutting

| ID | Acceptance criterion |
|---|---|
| AP-X.1 | Works at 375 px wide: card sections stack, the Lines table scrolls inside the card, no page-level horizontal scroll. |
| AP-X.2 | WCAG 2.2 AA in light and dark themes. `npm run a11y` passes with new scenarios for S2, S3 (exception) and S8. |
| AP-X.3 | Every button, form field and picker works by keyboard only, with visible focus. |
| AP-X.4 | Money shows as currency with separators. Card totals have no decimals; line amounts show cents. |
| AP-X.5 | Reopening a conversation shows each invoice card in its latest state, not the state when it was first shown. |

## Test data

Sample invoices to cover each path:

| Invoice | Path |
|---|---|
| INV-88213 · Northwind Analytics · PO-2026-0412 · $31,200 | Line 2 billed 12 seats, 10 received → over PO by $4,800 → Exception |
| Clean invoice, under touchless limit | All Pass → Ready to pay |
| Clean invoice, over touchless limit | All Pass → Approval |
| Same number as a paid invoice | Duplicate → Exception |
| Remit-to bank differs from Coupa | Remit-to mismatch → Route to AP only |
| Supplier not yet active | Parked on supplier onboarding |
| Line $300 over (under $500 and 2%) | Pass, within tolerance |

## Open questions

1. Tolerance: confirm "$500 or 2%, whichever is lower", and per line vs per invoice.
2. Touchless limit: what amount can go straight to Ready to pay with no approver?
3. Does short-pay approval follow the purchasing approval bands or a separate AP matrix?
4. Credit-note request on short-pay: sent automatically, or confirmed by the user first?
5. Non-PO invoices: confirm out of scope for Phase 2.
6. Which AP queues exist per entity?
