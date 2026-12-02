import { Navigate, Route, Routes } from "react-router"

import { Layout } from "@/components/layout/layout"
import { Toaster } from "@/components/ui/sonner"
import { agents } from "@/data/agents"
import AgentChatPage from "@/pages/agent-chat"
import HomePage from "@/pages/home"
import NotFoundPage from "@/pages/not-found"

export default function App() {
  return (
    <>
      <Routes>
        {/* Marketing pages: site nav bar */}
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        {/* Agent workspace: full-screen chat app, no site nav */}
        <Route path="agents" element={<Navigate to={`/agents/${agents[0].slug}`} replace />} />
        {/* Old P2P link → Procurement Agent */}
        <Route path="agents/p2p" element={<Navigate to="/agents/procurement" replace />} />
        <Route path="agents/:slug" element={<AgentChatPage />} />
      </Routes>
      <Toaster position="bottom-right" />
    </>
  )
}
