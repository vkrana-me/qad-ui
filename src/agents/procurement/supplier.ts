/**
 * Mock company lookup for new-supplier requests.
 *
 * In production this calls Dun & Bradstreet / a web search and Coupa's supplier
 * API. Here it derives a stable, plausible profile from the name so the demo
 * behaves the same every time.
 */
import type { SupplierLookup } from "@/lib/supplier"

export const countries = [
  "United States",
  "United Kingdom",
  "Netherlands",
  "Germany",
  "France",
  "India",
  "Australia",
  "Singapore",
  "Canada",
  "Mexico",
]

/** Suppliers already in Coupa (sample), for the duplicate check. */
export const coupaSuppliers = [
  { id: "SUP-20418", name: "Northbeam Observability Inc.", status: "Active" },
  { id: "SUP-11402", name: "Brightline Computers", status: "Active" },
  { id: "SUP-11820", name: "Acme Holdings Inc.", status: "Active" },
  { id: "SUP-09931", name: "Delta Fasteners LLC", status: "On hold" },
]

const cities: Record<string, string> = {
  "United States": "1200 Market Street, San Francisco, CA 94103",
  "United Kingdom": "20 Old Bailey, London EC4M 7AN",
  Netherlands: "Herengracht 420, 1017 BZ Amsterdam",
  Germany: "Friedrichstraße 68, 10117 Berlin",
  France: "12 Rue de la Paix, 75002 Paris",
  India: "Prestige Tech Park, Bengaluru 560103",
  Australia: "200 George Street, Sydney NSW 2000",
  Singapore: "1 Raffles Place, Singapore 048616",
  Canada: "100 King Street West, Toronto ON M5X 1A9",
  Mexico: "Paseo de la Reforma 250, Mexico City 06600",
}

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 11)
const firstWord = (s: string) => s.toLowerCase().split(/[\s,.]+/)[0] ?? ""

function industryFor(purchase: string) {
  const p = purchase.toLowerCase()
  if (/software|saas|licen|cloud|platform/.test(p)) return "Software publishers"
  if (/consult|services|implementation|advis/.test(p)) return "Management consulting"
  if (/laptop|hardware|computer|device/.test(p)) return "Computer equipment wholesale"
  if (/marketing|agency|event|campaign/.test(p)) return "Advertising agencies"
  if (/freight|shipping|logistic/.test(p)) return "Freight transportation"
  return "Business services"
}

const norm = (s: string) =>
  s.toLowerCase().replace(/\b(inc|ltd|llc|gmbh|bv|b\.v|plc|corp|co|pvt|pty)\b\.?/g, "").replace(/[^a-z0-9]+/g, "")

/** Same company, ignoring case, punctuation and legal suffixes. */
export const sameCompany = (a: string, b: string) => Boolean(norm(a)) && norm(a) === norm(b)

/** Exact Coupa record for this name, if any. */
export const inCoupa = (name: string) => coupaSuppliers.find((s) => sameCompany(s.name, name))

/** Find an existing Coupa supplier with a similar name (possible duplicate). */
export function matchInCoupa(name: string) {
  const w = firstWord(name)
  if (w.length < 3) return undefined
  return coupaSuppliers.find((s) => firstWord(s.name) === w)
}

export function lookupSupplier(name: string, country: string, purchase: string): SupplierLookup {
  const h = hash(name.toLowerCase())
  const slug = name.toLowerCase().replace(/\b(inc|ltd|llc|gmbh|bv|plc|corp|co)\b\.?/g, "").replace(/[^a-z0-9]+/g, "").slice(0, 20)
  const employees = [45, 120, 380, 950, 2400, 7800][h % 6]
  return {
    source: "Dun & Bradstreet + company website (sample data)",
    duns: String(100_000_000 + (h % 899_999_999)).padStart(9, "0"),
    registeredName: name.trim(),
    address: cities[country] ?? `${country}`,
    website: `https://www.${slug || "supplier"}.com`,
    industry: industryFor(purchase),
    employees: `${employees.toLocaleString("en-US")} employees`,
    founded: String(1985 + (h % 36)),
    parent: h % 4 === 0 ? `${name.split(" ")[0]} Group Holdings` : undefined,
    sanctions: "No matches — OFAC, EU, UN and UK lists",
    financialRisk: (["Low", "Low", "Moderate", "Low"] as const)[h % 4],
    coupaMatch: matchInCoupa(name),
  }
}
