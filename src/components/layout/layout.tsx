import { useEffect } from "react"
import { Outlet, useLocation } from "react-router"

import { SiteHeader } from "@/components/layout/site-header"

export function Layout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
