import { p2pMockResponder } from "@/agents/p2p-mock"
import type { AgentResponder } from "@/lib/agent-runtime"

/** Agent slug → responder. Swap a mock for a real backend responder here. */
export const responders: Record<string, AgentResponder> = {
  p2p: p2pMockResponder,
}
