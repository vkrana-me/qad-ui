import { Link, NavLink } from "react-router"

import { cn } from "@/lib/utils"

/** Floating dark glass nav bar — mirrors qad.com. */
export function SiteHeader() {
  return (
    <header className="inverse qad-nav fixed inset-x-0 top-0 z-50">
      <div className="mx-auto flex h-14 max-w-[88rem] items-center gap-6 rounded-lg bg-qad-glass/85 pr-2 pl-4 text-foreground backdrop-blur-[5px]">
        <Link to="/" aria-label="QAD AI home" className="flex items-center">
          <img src="/favicon-512.png" alt="" className="size-8 rounded-sm" />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-5">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn("text-nav transition-colors hover:text-foreground", isActive ? "text-foreground" : "text-foreground/80")
            }
          >
            Home
          </NavLink>
        </nav>
      </div>
    </header>
  )
}
