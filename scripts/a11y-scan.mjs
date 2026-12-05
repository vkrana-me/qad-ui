#!/usr/bin/env node
/**
 * Runtime accessibility scan (axe-core in headless Chromium).
 *
 * Builds the app, serves the production build, opens each screen/state below
 * and runs axe against WCAG 2.2 A/AA. Exits 1 when violations are found.
 *
 *   npm run a11y:scan
 *   A11Y_MIN_IMPACT=serious npm run a11y:scan   # only fail on serious/critical
 *
 * Add a screen: append to `scenarios`.
 */
import { AxeBuilder } from "@axe-core/playwright"
import { chromium } from "playwright"
import { build, preview } from "vite"

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]
const IMPACTS = ["minor", "moderate", "serious", "critical"]
const minImpact = process.env.A11Y_MIN_IMPACT ?? "minor"
if (!IMPACTS.includes(minImpact)) {
  console.error(`A11Y_MIN_IMPACT must be one of: ${IMPACTS.join(", ")}`)
  process.exit(2)
}
const failsBuild = (impact) => IMPACTS.indexOf(impact ?? "minor") >= IMPACTS.indexOf(minImpact)

const desktop = { width: 1440, height: 900 }
const mobile = { width: 375, height: 812 }

/** @type {{ name: string, path: string, viewport?: {width:number,height:number}, setup?: (page: import("playwright").Page) => Promise<void> }[]} */
const scenarios = [
  { name: "Home", path: "/" },
  { name: "Home · mobile", path: "/", viewport: mobile },
  {
    name: "Home · recent conversations",
    path: "/",
    setup: async (page) => {
      await page.evaluate(() => {
        const now = Date.now()
        const chats = ["Observability renewal", "Engineering laptops", "Acme consulting SOW", "Older chat"].map((title, i) => ({
          id: `seed${i}`,
          title,
          updatedAt: now - i * 3_600_000,
          messages: [{ id: `u${i}`, role: "user", text: title }],
        }))
        localStorage.setItem("qad-ai:chats:procurement", JSON.stringify(chats))
      })
      await page.reload({ waitUntil: "networkidle" })
      await page.getByRole("link", { name: /Acme consulting SOW/ }).waitFor()
    },
  },
  { name: "Agent chat · empty", path: "/agents/procurement" },
  {
    name: "Intake form · pre-filled from document",
    path: "/agents/procurement",
    setup: async (page) => {
      await page.getByRole("button", { name: "Raise a request from the sample quote" }).click()
      await page.getByRole("dialog", { name: "New contract request" }).waitFor({ timeout: 20_000 })
    },
  },
  {
    name: "Intake form · validation errors",
    path: "/agents/procurement",
    setup: async (page) => {
      await page.getByRole("button", { name: "New request", exact: true }).click()
      await page.getByRole("button", { name: /Purchase request/ }).click()
      await page.getByRole("button", { name: "Submit request" }).click()
      await page.getByText("Add a short title").waitFor()
    },
  },
  {
    name: "Intake form · date picker open",
    path: "/agents/procurement?new=request",
    setup: async (page) => {
      await page.getByRole("button", { name: /Purchase request/ }).click()
      await page.getByRole("dialog", { name: "New purchase request" }).getByLabel("Start date").click()
      await page.locator("[data-slot=popover-content] button[data-day]").first().waitFor()
      await page.waitForTimeout(300)
    },
  },
  {
    name: "Agent chat · contract review",
    path: "/agents/procurement",
    setup: async (page) => {
      const chip = (name) => page.getByRole("button", { name, exact: true }).last()
      await chip("Raise a request from the sample quote").click()
      await chip("Submit request").click({ timeout: 20_000 })
      await chip("Simulate approvals").click({ timeout: 20_000 })
      await chip("Send to Legal").waitFor({ timeout: 20_000 })
      await page.locator("details summary").last().click()
    },
  },
  {
    name: "New request · workflow picker",
    path: "/agents/procurement?new=request",
    setup: async (page) => {
      await page.getByRole("dialog", { name: "What do you need?" }).waitFor()
      await page.waitForTimeout(300)
    },
  },
  {
    name: "New supplier form · lookup and errors",
    path: "/agents/procurement",
    setup: async (page) => {
      await page.getByRole("button", { name: "Set up a new supplier for translation services" }).click()
      const d = page.getByRole("dialog", { name: "New supplier request" })
      await d.waitFor({ timeout: 20_000 })
      await d.getByLabel("Legal name").fill("Acme Translations Ltd")
      await d.getByLabel("Country").selectOption("United Kingdom")
      await d.getByRole("button", { name: "Look up company" }).click()
      await d.getByText("Company found").waitFor()
      await d.getByRole("button", { name: "Request new supplier" }).click()
      await d.getByText("Add a contact at the supplier").waitFor()
    },
  },
  {
    name: "Agent chat · new supplier card",
    path: "/agents/procurement",
    setup: async (page) => {
      await page.getByRole("button", { name: "Set up a new supplier for translation services" }).click()
      const d = page.getByRole("dialog", { name: "New supplier request" })
      await d.waitFor({ timeout: 20_000 })
      await d.getByLabel("Legal name").fill("Lingua Partners Ltd")
      await d.getByLabel("Country").selectOption("United Kingdom")
      await d.getByLabel("Contact name").fill("Ana Ruiz")
      await d.getByLabel("Contact email").fill("ana@lingua.example")
      await d.getByLabel(/access QAD systems/).selectOption("Yes")
      await d.getByRole("button", { name: "Request new supplier" }).click()
      await page.getByRole("button", { name: "Simulate supplier response", exact: true }).waitFor({ timeout: 20_000 })
      await page.locator("details summary").last().click()
    },
  },
  {
    name: "Agent chat · collapsed sidebar",
    path: "/agents/procurement",
    setup: async (page) => {
      await page.getByRole("button", { name: "Collapse sidebar" }).click()
    },
  },
  {
    name: "Agent chat · mobile drawer",
    path: "/agents/procurement",
    viewport: mobile,
    setup: async (page) => {
      await page.getByRole("button", { name: "Open chats" }).click()
      await page.getByRole("dialog", { name: "Chats" }).waitFor()
    },
  },
  {
    name: "Intake form · mobile",
    path: "/agents/procurement",
    viewport: mobile,
    setup: async (page) => {
      await page.getByRole("button", { name: "New request" }).click()
      await page.getByRole("button", { name: /Contract request/ }).click()
      await page.getByRole("dialog", { name: "New contract request" }).waitFor()
    },
  },
  { name: "404", path: "/does-not-exist" },
]

const c = {
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
}

async function main() {
  console.log(c.bold("♿ Accessibility scan") + c.dim(` — WCAG 2.2 A/AA, failing on ${minImpact}+`))

  await build({ logLevel: "error" })
  const server = await preview({ logLevel: "error", preview: { port: 4174, strictPort: false, open: false } })
  const baseUrl = server.resolvedUrls?.local[0]?.replace(/\/$/, "")
  if (!baseUrl) throw new Error("Preview server did not report a URL")

  const browser = await chromium.launch()
  let failures = 0
  let warnings = 0

  try {
    for (const s of scenarios) {
      const context = await browser.newContext({ viewport: s.viewport ?? desktop, reducedMotion: "reduce" })
      const page = await context.newPage()
      await page.goto(baseUrl + s.path, { waitUntil: "networkidle" })
      await page.evaluate(() => document.fonts.ready)
      if (s.setup) await s.setup(page)

      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
      const blocking = violations.filter((v) => failsBuild(v.impact))
      failures += blocking.length
      warnings += violations.length - blocking.length

      if (violations.length === 0) {
        console.log(`${c.green("✔")} ${s.name}`)
      } else {
        console.log(`${blocking.length ? c.red("✖") : c.yellow("!")} ${s.name}`)
        for (const v of violations) {
          const tag = failsBuild(v.impact) ? c.red(v.impact ?? "minor") : c.yellow(v.impact ?? "minor")
          console.log(`    ${tag} ${c.bold(v.id)} — ${v.help} (${v.nodes.length})`)
          for (const n of v.nodes.slice(0, 3)) console.log(c.dim(`        ${n.target.join(" ")}`))
          console.log(c.dim(`        ${v.helpUrl}`))
        }
      }
      await context.close()
    }
  } finally {
    await browser.close()
    await new Promise((resolve) => server.httpServer.close(resolve))
  }

  console.log("")
  if (failures) {
    console.log(c.red(`✖ ${failures} accessibility issue(s) must be fixed.`) + (warnings ? c.dim(` ${warnings} below threshold.`) : ""))
    process.exit(1)
  }
  console.log(c.green(`✔ All ${scenarios.length} screens passed.`) + (warnings ? c.dim(` ${warnings} minor issue(s) below threshold.`) : ""))
}

main().catch((err) => {
  console.error(c.red("Accessibility scan crashed:"), err)
  process.exit(1)
})
