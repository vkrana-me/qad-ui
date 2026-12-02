import type { AgentTable } from "@/lib/agent-runtime"

export function DataTable({ table }: { table: AgentTable }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      {table.caption && (
        <div className="border-b bg-muted px-4 py-2.5 qad-label text-muted-foreground">
          {table.caption}
        </div>
      )}
      {/* Focusable so keyboard users can scroll wide tables (WCAG 2.1.1) */}
      <div
        className="overflow-x-auto outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        tabIndex={0}
        role="region"
        aria-label={table.caption ?? "Results table"}
      >
        <table className="w-full text-left text-body-sm">
          <thead>
            <tr className="border-b">
              {table.columns.map((c) => (
                <th key={c} scope="col" className="px-4 py-2.5 font-medium whitespace-nowrap text-muted-foreground">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, i) => (
              <tr key={i} className="border-b last:border-0">
                {row.map((cell, j) => (
                  <td key={j} className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
