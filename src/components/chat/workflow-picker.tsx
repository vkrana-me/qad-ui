import { Building2, ChevronRight, FileSignature, ShoppingCart } from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Workflow } from "@/lib/procurement"

const workflows: { id: Workflow; title: string; detail: string; Icon: typeof ShoppingCart }[] = [
  {
    id: "purchase",
    title: "Purchase request",
    detail: "Buy goods or services from a quote or catalog. Ends in a PO.",
    Icon: ShoppingCart,
  },
  {
    id: "contract",
    title: "Contract request",
    detail: "New agreement, SOW, NDA or renewal. Procurement pre-screens terms; Legal only if needed.",
    Icon: FileSignature,
  },
  {
    id: "supplier",
    title: "New supplier",
    detail: "Set up a supplier who isn't in Coupa yet. Name, country and a contact are enough.",
    Icon: Building2,
  },
]

/** "What do you need?" — the front door for New request. */
export function WorkflowPicker({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (workflow: Workflow) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="px-5 pt-5 pb-4 sm:px-6">
          <DialogTitle className="text-h6 font-normal">What do you need?</DialogTitle>
          <DialogDescription className="text-body-sm">
            Pick one, or describe it in the chat and the agent will route it for you.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-2 border-t px-3 py-3 sm:px-4">
          {workflows.map(({ id, title, detail, Icon }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => onPick(id)}
                className="flex w-full items-center gap-4 rounded-xl p-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/8 text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body-md font-medium">{title}</span>
                  <span className="block text-body-sm text-muted-foreground">{detail}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
