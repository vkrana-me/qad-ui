#!/usr/bin/env node
/**
 * Records a captioned walkthrough of every feature and writes:
 *   public/demo/procurement-agent-demo.gif   (frames captured with Playwright, encoded with gifenc)
 *   public/demo/procurement-agent-demo.webm  (Playwright's own screen recording)
 *
 *   npm run demo:record
 */
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"

import gifenc from "gifenc"
import { chromium } from "playwright"
import { PNG } from "pngjs"

const { applyPalette, GIFEncoder, quantize } = gifenc // CommonJS package
import { build, preview } from "vite"

// In public/ so the build (and Vercel) serves them at /demo/…
const OUT = join(import.meta.dirname, "..", "public", "demo")
const NAME = "procurement-agent-demo"
const VIEW = { width: 1280, height: 760 }
const FRAME_MS = 140

/* ------------------------------------------------------------------ */
/* Overlay: fake cursor, click ripple, caption pill                     */
/* ------------------------------------------------------------------ */

const overlay = () => {
  const mount = () => {
    if (document.getElementById("__demo-cursor")) return
    const cursor = document.createElement("div")
    cursor.id = "__demo-cursor"
    cursor.style.cssText =
      "position:fixed;z-index:2147483647;left:-40px;top:-40px;width:24px;height:24px;pointer-events:none;transform:translate(-4px,-3px)"
    cursor.innerHTML =
      '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 3l15 8.5-6.6 1.6L9.6 20z" fill="#0f1011" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    const caption = document.createElement("div")
    caption.id = "__demo-caption"
    caption.style.cssText =
      "position:fixed;z-index:2147483646;left:16px;bottom:16px;max-width:256px;padding:12px 16px;border-radius:14px;background:rgba(15,16,17,.92);color:#fbfbff;font:500 14px/1.4 'IBM Plex Sans Variable',system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25);opacity:0;transition:opacity .25s;pointer-events:none"
    document.body.append(caption, cursor)
    addEventListener("mousemove", (e) => {
      cursor.style.left = `${e.clientX}px`
      cursor.style.top = `${e.clientY}px`
    }, true)
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div")
      r.style.cssText = `position:fixed;z-index:2147483646;left:${e.clientX - 18}px;top:${e.clientY - 18}px;width:36px;height:36px;border-radius:50%;border:2px solid #f82408;pointer-events:none;transition:transform .4s,opacity .4s`
      document.body.append(r)
      requestAnimationFrame(() => {
        r.style.transform = "scale(1.6)"
        r.style.opacity = "0"
      })
      setTimeout(() => r.remove(), 450)
    }, true)
    if (window.__pendingCaption) window.__caption(window.__pendingCaption)
  }
  window.__caption = (text) => {
    window.__pendingCaption = text
    const el = document.getElementById("__demo-caption")
    if (!el) return
    el.innerHTML = text
    el.style.opacity = text ? "1" : "0"
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount)
  else mount()
}

/* ------------------------------------------------------------------ */

async function main() {
  await rm(OUT, { recursive: true, force: true })
  await mkdir(OUT, { recursive: true })

  console.log("Building…")
  await build({ logLevel: "error" })
  const server = await preview({ logLevel: "error", preview: { port: 4175, strictPort: false, open: false } })
  const base = server.resolvedUrls?.local[0]?.replace(/\/$/, "")

  const browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: VIEW,
    deviceScaleFactor: 1,
    recordVideo: { dir: OUT, size: VIEW },
  })
  await context.addInitScript(overlay)
  const page = await context.newPage()

  /* frame capture loop */
  const frames = []
  let capturing = true
  const loop = (async () => {
    while (capturing) {
      const t = Date.now()
      try {
        frames.push({ t, png: await page.screenshot({ type: "png", animations: "allow", caret: "initial" }) })
      } catch {
        // page mid-navigation — skip this tick
      }
      await new Promise((r) => setTimeout(r, Math.max(0, FRAME_MS - (Date.now() - t))))
    }
  })()

  /* helpers */
  const pause = (ms) => page.waitForTimeout(ms)
  let caption = ""
  const say = async (text, hold = 600) => {
    caption = text
    await page.evaluate((t) => window.__caption(t), text).catch(() => {})
    await pause(hold)
  }
  page.on("load", () => page.evaluate((t) => window.__caption(t), caption).catch(() => {}))

  let mouse = { x: VIEW.width / 2, y: VIEW.height / 2 }
  const moveTo = async (x, y) => {
    await page.mouse.move(x, y, { steps: 18 })
    mouse = { x, y }
  }
  const click = async (locator, { delay = 250 } = {}) => {
    await locator.waitFor({ state: "visible", timeout: 25_000 })
    await locator.scrollIntoViewIfNeeded()
    const box = await locator.boundingBox()
    await moveTo(box.x + box.width / 2, box.y + box.height / 2)
    await pause(delay)
    await page.mouse.down()
    await page.mouse.up()
  }
  const button = (name) => page.getByRole("button", { name, exact: true }).last()
  const idle = async () => {
    await pause(400)
    await page.getByRole("button", { name: "Stop response" }).waitFor({ state: "detached", timeout: 30_000 })
    await pause(500)
  }
  const scrollChat = async (dy, steps = 6) => {
    const log = page.getByRole("log")
    const box = await log.boundingBox()
    await moveTo(box.x + box.width / 2, box.y + box.height / 2)
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, dy / steps)
      await pause(90)
    }
  }
  const scrollForm = async (dy, steps = 8) => {
    const form = page.locator("[data-slot=dialog-content] form")
    const box = await form.boundingBox()
    await moveTo(box.x + box.width / 2, box.y + box.height / 2)
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, dy / steps)
      await pause(110)
    }
  }
  const typeInto = async (locator, text) => {
    await click(locator)
    await page.keyboard.press("ControlOrMeta+a")
    await page.keyboard.type(text, { delay: 45 })
  }
  const composer = () => page.getByRole("textbox", { name: "Message" })
  const fileFor = (name) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("demo") })

  /* ---------------------------- the tour ---------------------------- */

  console.log("Recording…")
  await page.goto(`${base}/`, { waitUntil: "networkidle" })
  await page.evaluate(() => document.fonts.ready)
  await say("<b>Home</b><br>Your recent conversations — empty on first visit", 1800)

  await click(page.getByRole("button", { name: "New request" }))
  await page.getByRole("dialog", { name: "What do you need?" }).waitFor()
  await say("<b>One front door</b><br>Purchase, contract or new supplier", 1800)
  await click(page.getByRole("button", { name: /Contract request/ }))
  await page.getByRole("dialog", { name: "New contract request" }).waitFor()
  await say("<b>Contract request form</b><br>Upload the supplier's paper to pre-fill it", 1400)

  await click(page.getByRole("button", { name: "Use the sample quote" }))
  await say("<b>Agent reads the document</b><br>…and pre-fills 14 fields", 2200)
  await say("Every field is tagged with its source: document, prior spend, policy or drafted", 1600)
  await scrollForm(520)
  await say("<b>Coding recommended</b><br>Legal entity, department, product group, GL account", 1800)
  await scrollForm(520)
  await say("<b>Policy built in</b><br>Over $25k needs a sourcing method — justification drafted", 1600)
  await typeInto(page.locator("[data-slot=dialog-content] [name=costCenter]"), "CC-4230")
  await say("Edited fields switch to <b>You</b>", 1200)
  await click(button("Submit request"))

  await say("<b>Checks & routing</b><br>Supplier, budget and policy checks; approvers from the DoA matrix", 200)
  await idle()
  await scrollChat(-700)
  await pause(1200)
  await scrollChat(900)
  await pause(1400)

  await say("<b>Approvals</b><br>Each approver signs off in order", 300)
  await click(button("Simulate approvals"))
  await idle()
  await say("<b>Contract pre-screen</b><br>AI compares supplier paper with QAD-preferred terms", 400)
  await scrollChat(-420)
  await pause(2200)
  await scrollChat(1200)

  await say("<b>Clear lanes</b><br>Procurement negotiates; only legal issues go to Legal (GC AI)", 300)
  await click(button("Send to Legal"))
  await idle()
  await say("<b>Legal sign-off → DocuSign</b>", 300)
  await click(button("Simulate Legal sign-off"))
  await idle()
  await say("<b>Signed</b><br>Contract, requisition and PO created in Coupa — no re-keying", 300)
  await click(button("Simulate signature"))
  await idle()
  await scrollChat(-260)
  await pause(1200)
  await say("<b>Audit trail</b><br>Every change, check and approval is logged", 300)
  await click(page.locator("details summary").last())
  await pause(600)
  await scrollChat(500)
  await pause(1800)

  await say("<b>Upload in chat</b><br>The form pops up pre-filled", 300)
  await page.locator("form input[type=file]").first().setInputFiles(fileFor("Acme_Consulting_SOW_2027.pdf"))
  await pause(600)
  await click(page.getByRole("button", { name: "Send message" }))
  await page.getByRole("dialog", { name: "New contract request" }).waitFor({ timeout: 20_000 })
  await say("<b>Routed automatically</b><br>A SOW opens as a contract request", 1600)
  await say("<b>Save as draft</b><br>Come back to it later", 300)
  await click(button("Save draft"))
  await idle()
  await say("<b>Edit in form</b><br>Drafts reopen with everything you entered", 300)
  await click(button("Edit in form"))
  await page.getByRole("dialog").waitFor()
  await pause(900)
  await typeInto(page.locator("[data-slot=dialog-content] [name=amount]"), "64000")
  await page.locator("[data-slot=dialog-content] [name=dataAccess]").selectOption("No")
  await pause(500)
  await click(button("Save and submit"))
  await idle()
  await pause(800)

  await say("<b>New supplier</b><br>Acme isn't in Coupa yet — set it up from the request", 300)
  await click(page.getByRole("button", { name: /^Set up .+ as a new supplier$/ }).last())
  const sup = page.getByRole("dialog", { name: "New supplier request" })
  await sup.waitFor({ timeout: 20_000 })
  await say("<b>Minimal form</b><br>Name, country, contact, what you're buying, data access", 1200)
  await click(sup.getByRole("button", { name: "Look up company" }))
  await sup.getByText("Company found").waitFor()
  await say("<b>Company lookup</b><br>D&amp;B profile, sanctions screen, Coupa duplicate check", 2200)
  await typeInto(sup.getByLabel("Contact name"), "Jordan Blake")
  await typeInto(sup.getByLabel("Contact email"), "jordan@acme.example")
  await sup.getByLabel(/access QAD systems/).selectOption("No")
  await click(button("Request new supplier"))
  await say("<b>Supplier invited to Coupa</b><br>They add bank and tax details themselves", 300)
  await idle()
  await scrollChat(-500)
  await pause(1800)
  await click(button("Simulate supplier response"))
  await say("<b>Supplier active</b><br>The linked request can now get its PO", 300)
  await idle()
  await pause(1400)

  await say("<b>New request from the menu</b><br>Pick a workflow, then upload", 300)
  await click(page.getByRole("button", { name: "New request", exact: true }).first())
  await click(page.getByRole("button", { name: /Purchase request/ }))
  await page.getByRole("dialog", { name: "New purchase request" }).waitFor()
  await page.locator("[data-slot=dialog-content] input[type=file]").setInputFiles(fileFor("Brightline_Laptop_Quote.pdf"))
  await pause(1900)
  await click(button("Submit request"))
  await say("<b>Validation</b><br>Missing fields are flagged and focused", 1600)
  await click(page.locator("[data-slot=dialog-content] [name=startDate]"))
  await pause(500)
  await click(page.locator("[data-slot=popover-content] button[data-day]").filter({ hasText: /^15$/ }).first())
  await pause(700)
  await click(button("Submit request"))
  await say("Submitting from the menu starts a new conversation", 200)
  await idle()
  await pause(1000)

  await say("<b>Park</b><br>Waiting on a vendor, requestor or budget owner — SLA paused", 300)
  await click(button("Park — waiting on budget owner"))
  await idle()
  await pause(800)
  await click(button("Resume request"))
  await idle()

  await say("<b>Track everything</b><br>Status, who it's waiting on, SLA", 300)
  await typeInto(composer(), "Show my requests")
  await page.keyboard.press("Enter")
  await idle()
  await pause(1800)

  await say("<b>Ask about policy</b>", 300)
  await typeInto(composer(), "Who needs to approve a $120k purchase?")
  await pause(300)
  await page.keyboard.press("Enter")
  await idle()
  await pause(1800)

  await say("<b>Back on Home</b><br>Your last three conversations, one click away", 300)
  await click(page.getByRole("link", { name: "Back to home" }))
  await page.getByRole("heading", { name: "Recent conversations" }).waitFor()
  await pause(2800)
  await say("", 600)

  /* ---------------------------- encode ---------------------------- */

  capturing = false
  await loop
  const video = page.video()
  await context.close()
  await browser.close()
  await new Promise((resolve) => server.httpServer.close(resolve))

  const webm = await video.path()
  await rename(webm, join(OUT, `${NAME}.webm`))
  for (const f of await readdir(OUT)) if (f.endsWith(".webm") && !f.startsWith(NAME)) await rm(join(OUT, f))

  console.log(`Encoding ${frames.length} frames…`)
  // Merge identical consecutive frames into one longer frame.
  const merged = []
  for (let i = 0; i < frames.length; i++) {
    const delay = (frames[i + 1]?.t ?? frames[i].t + 1500) - frames[i].t
    const prev = merged.at(-1)
    if (prev && prev.png.equals(frames[i].png)) prev.delay += delay
    else merged.push({ png: frames[i].png, delay })
  }

  // Optional: save a sample of frames for review, e.g. DEMO_FRAMES_DIR=/tmp/frames
  if (process.env.DEMO_FRAMES_DIR) {
    await mkdir(process.env.DEMO_FRAMES_DIR, { recursive: true })
    const step = Math.ceil(merged.length / 16)
    await Promise.all(
      merged
        .filter((_, i) => i % step === 0)
        .map((f, i) => writeFile(join(process.env.DEMO_FRAMES_DIR, `frame-${String(i).padStart(2, "0")}.png`), f.png))
    )
  }

  const decoded = merged.map((f) => ({ ...PNG.sync.read(f.png), delay: f.delay }))
  const { width, height } = decoded[0]
  // One shared palette from a sample of frames keeps colours stable and the file small.
  const sample = decoded.filter((_, i) => i % Math.ceil(decoded.length / 24) === 0)
  const pool = new Uint8Array(sample.reduce((n, f) => n + f.data.length, 0))
  let off = 0
  for (const f of sample) {
    pool.set(f.data, off)
    off += f.data.length
  }
  const palette = quantize(pool, 256)

  const gif = GIFEncoder()
  decoded.forEach((f, i) => {
    const index = applyPalette(f.data, palette)
    gif.writeFrame(index, width, height, { palette: i === 0 ? palette : undefined, delay: Math.max(40, Math.round(f.delay)), repeat: 0 })
  })
  gif.finish()
  await writeFile(join(OUT, `${NAME}.gif`), gif.bytes())

  const secs = Math.round(merged.reduce((n, f) => n + f.delay, 0) / 1000)
  console.log(`✔ ${merged.length} frames · ~${secs}s → public/demo/${NAME}.gif and .webm`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
