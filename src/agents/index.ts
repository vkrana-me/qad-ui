import { procurementResponder } from "@/agents/procurement/responder"
import type { AgentResponder } from "@/lib/agent-runtime"

/** Agent slug → responder. Swap a mock for a real backend responder here. */
export const responders: Record<string, AgentResponder> = {
  procurement: procurementResponder,
}
