import { Link, NavLink } from "react-router"

import { Button } from "@/components/ui/button"
import { agents } from "@/data/agents"
import { cn } from "@/lib/utils"

const agent = agents[0]

const links = [
  { to: "/", label: "Home" },
  { to: `/agents/${agent.slug}`, label: `${agent.code} Agent` },
]

/** Floating dark glass nav bar — mirrors qad.com. */
export function SiteHeader() {
  return (
    <header className="inverse qad-nav fixed inset-x-0 top-0 z-50">
      <div className="mx-auto flex h-14 max-w-[88rem] items-center justify-between rounded-lg bg-qad-glass/85 pr-2 pl-4 text-foreground backdrop-blur-[5px]">
        <div className="flex items-center gap-6">
          <Link to="/" aria-label="QAD AI home" className="flex items-center">
            <img src="/favicon-512.png" alt="" className="size-8 rounded-sm" />
          </Link>
          <nav aria-label="Main" className="flex items-center gap-5">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end
                className={({ isActive }) =>
                  cn(
                    "text-nav transition-colors hover:text-foreground",
                    isActive ? "text-foreground" : "text-foreground/80"
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="light"
            size="nav"
            className="hidden sm:inline-flex"
            nativeButton={false}
            render={<Link to={`/agents/${agent.slug}`} />}
          >
            Start chat
          </Button>
        </div>
      </div>
    </header>
  )
}
