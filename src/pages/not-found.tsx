import { Link } from "react-router"

import { Button } from "@/components/ui/button"

export default function NotFoundPage() {
  return (
    <section className="inverse qad-page-gradient min-h-svh text-foreground">
      <div className="qad-container flex min-h-svh flex-col items-start justify-center pt-24 pb-16">
        <p className="qad-label">404</p>
        <h1 className="mt-4">Page not found</h1>
        <Button variant="dark" size="cta" className="mt-8" nativeButton={false} render={<Link to="/" />}>
          Back home
        </Button>
      </div>
    </section>
  )
}
