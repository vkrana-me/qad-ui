import { ArrowRight, Bot, Check, Factory, LineChart } from "lucide-react"
import { Link } from "react-router"

import { AgentStatusBadge } from "@/components/agents/agent-status-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { agents } from "@/data/agents"

const agent = agents[0]

const features = [
  {
    icon: Bot,
    title: "Agentic AI",
    body: "Agents that plan, act and hand off to people only when judgement is needed.",
  },
  {
    icon: Factory,
    title: "Built for manufacturing",
    body: "Works on top of QAD purchasing, inventory and financials — no new system to learn.",
  },
  {
    icon: LineChart,
    title: "Every step visible",
    body: "Each action the agent takes is shown as it happens, so results are easy to trust.",
  },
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
            Powered by Agentic AI
          </Badge>
          <h1 className="mt-6 max-w-3xl">AI agents for manufacturing operations</h1>
          <p className="mt-6 max-w-xl text-body-xl text-muted-foreground">
            Hand routine procurement work to an agent that knows your suppliers,
            contracts and tolerances — and shows its work.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Button variant="light" size="cta" nativeButton={false} render={<Link to={chatUrl} />}>
              Chat with the {agent.code} agent <ArrowRight data-icon="inline-end" />
            </Button>
            <Button variant="ghostLight" size="cta" nativeButton={false} render={<a href="#agent" />}>
              See what it does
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
              Start a conversation <ArrowRight data-icon="inline-end" />
            </Button>
          </div>

          {/* Static chat preview — whole card clickable via the stretched "Try it yourself" link */}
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
                {agent.starterPrompts[0]}
              </div>
              <div className="space-y-1.5 rounded-lg border bg-muted/50 px-3 py-2.5 text-body-sm text-muted-foreground">
                {["Looking up REQ-1042", "Selecting supplier from contract", "Creating PO and sending to supplier"].map((s) => (
                  <p key={s} className="flex items-center gap-2">
                    <Check className="size-3.5 text-primary" /> {s}
                  </p>
                ))}
              </div>
              <p className="text-body-sm">
                Done — <strong className="font-semibold">PO-4521</strong> was created from{" "}
                <strong className="font-semibold">REQ-1042</strong> and sent to Acme Seals Co.
              </p>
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

      {/* Features */}
      <section className="border-t">
        <div className="qad-container grid gap-5 py-20 md:grid-cols-3">
          {features.map(({ icon: FIcon, title, body }) => (
            <div key={title} className="rounded-2xl border bg-card p-6 text-card-foreground">
              <FIcon className="size-6 text-primary" />
              <h3 className="mt-4 text-h5">{title}</h3>
              <p className="mt-2 text-body-md text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
