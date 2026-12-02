import { Badge } from "@/components/ui/badge"
import type { AgentStatus } from "@/data/agents"
import { cn } from "@/lib/utils"

const styles: Record<AgentStatus, { variant: "default" | "secondary" | "outline"; dot: string }> = {
  Live: { variant: "default", dot: "bg-qad-red" },
  Beta: { variant: "secondary", dot: "bg-qad-blue-60" },
  "Coming soon": { variant: "outline", dot: "bg-muted-foreground" },
}

export function AgentStatusBadge({
  status,
  className,
}: {
  status: AgentStatus
  className?: string
}) {
  const s = styles[status]
  return (
    <Badge variant={s.variant} className={cn("gap-1.5", className)}>
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", s.dot)} />
      {status}
    </Badge>
  )
}
