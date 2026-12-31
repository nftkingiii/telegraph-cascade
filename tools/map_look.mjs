// Test branch only: what the map looks like, from a local copy and fixed answers. No service is asked.
import fs from "node:fs";
import { chromium } from "playwright";
import { start } from "./serve.mjs";
import { combine, readAnswer } from "../api/_lib/situation.js";
import { loadCascades } from "../api/_lib/detonate.js";
import { townPlace } from "../api/_lib/grid.js";
const srv = await start(0), base = `http://127.0.0.1:${srv.address().port}`;
fs.mkdirSync("look", { recursive: true });
const A = JSON.parse(fs.readFileSync("tools/look-answers.json", "utf8"));
const need = (kind, what, who = [], if_lost = "work stops the same day") => ({ kind, what, who, behind: "electricity", if_lost });
const R = { needs: [need("payments", "card payments", ["National Australia Bank", "Metcash"], "sales stop within hours"), need("supplies", "milk and bread", ["Coles"], "the menu runs out in 2 days"), need("power", "power for the fridges", ["TasNetworks"], "stock spoils overnight"), need("connection", "internet for the card reader", ["Australia Post"]), need("fuel", "fuel"), need("water", "tap water"), need("people", "two baristas"), need("rules", "food licence"), need("software", "bookings app", ["Xero"])], serves: [need("customers", "people buying lunch", [], "they go to another cafe"), need("resellers", "offices we cater for", [], "meetings go without lunch"), need("community", "a local meeting spot", [], "regulars lose a place to meet")] };
const read = (x) => readAnswer({ answer: JSON.stringify(x) });
const grid = (bad) => ({ window: null, regions: [{ region: "TAS1", name: "Tasmania", states: ["TAS"], supplyLost: bad, events: [], reason: "x" }], notCovered: [], note: "" });
const big = { ...A[2], about: "I run a big cafe in Hobart", states: ["TAS"], town: "Hobart", place: townPlace("TAS", "Hobart"), ...combine([{ miner: "First", read: read(R) }, { miner: "Second", read: read(R) }], loadCascades()), grid: grid(true) };
const none = { ...A[2], about: "I teach piano online", states: [], town: null, place: null, grid: { window: null, regions: [], notCovered: [] } };
const all = [...A, big, none];
const b = await chromium.launch(), out = [];
const views = [["pc", 1440, 900, false, "dark"], ["lap", 1280, 720, false, "light"], ["phone", 390, 844, true, "light"], ["tiny", 360, 640, true, "dark"]];
await Promise.all(views.map(async ([v, w, h, m, theme]) => {
  await Promise.all(all.map(async (ans, i) => {
    if (v === "tiny" && ![2, 4].includes(i)) return; if (v === "lap" && ![0, 4].includes(i)) return;
    const name = `${v}-${i}`;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: m, hasTouch: m, colorScheme: theme });
    await ctx.addInitScript((t) => localStorage.setItem("cascade-theme", t), theme);
    const page = await ctx.newPage(), errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (x) => x.type() === "error" && errs.push(x.text()));
    let go; const held = new Promise((r) => (go = r));
    await page.route("**/api/situation", async (r) => { await held; await r.fulfill({ json: ans }); });
    await page.route("**/api/situation?*", (r) => r.fulfill({ json: { ok: true, now: { state: ans.states[0], city: ans.town || "Perth", named: !!ans.town, region: ans.states[0], hours: 48, storm: { level: i === 4 ? "SEVERE" : "LOW", gustKmh: 28, readAt: new Date().toISOString() }, price: null, calls: [] } } }));
    try {
      await page.goto(base + "/footprint", { waitUntil: "domcontentloaded" });
      await page.getByLabel("What you do").fill(ans.about);
      await page.getByRole("button", { name: "Show what I depend on" }).click();
      await page.waitForTimeout(1500); if (i === 2) { await page.screenshot({ path: `look/${name}-0wait.png` }); const h = () => page.evaluate(() => [...document.querySelectorAll(".stage .node")].map((e) => e.outerHTML.slice(0, 420) + " OP " + getComputedStyle(e.querySelector(".dot")).opacity + getComputedStyle(e.querySelector(".dot")).display + JSON.stringify(e.getBoundingClientRect())).join(" @@ ")); out.push("WAIT " + name + " " + (await h())); await page.waitForTimeout(3000); await page.screenshot({ path: `look/${name}-0wait2.png` }); }
      go(); await page.waitForSelector(".brief.about .short", { timeout: 20000 });
      await page.waitForTimeout(1900); await page.screenshot({ path: `look/${name}-1rest.png` });
      await page.waitForTimeout(2600); if ([0, 2].includes(i)) await page.screenshot({ path: `look/${name}-2play.png` });
      const s = await page.evaluate(() => { const names = [...document.querySelectorAll(".stage .node:not(.leaving) .label")].filter((t) => getComputedStyle(t).opacity !== "0").map((t) => ({ t: t.textContent, b: t.getBoundingClientRect() })); const over = names.flatMap((a, i) => names.slice(i + 1).filter((b) => Math.min(a.b.right, b.b.right) - Math.max(a.b.left, b.b.left) > 2 && Math.min(a.b.bottom, b.b.bottom) - Math.max(a.b.top, b.b.top) > 2).map((b) => a.t + " / " + b.t)); const P = document.querySelector(".panel.right")?.getBoundingClientRect(); const say = document.querySelector(".own-say").getBoundingClientRect(); const off = names.filter((n) => n.b.left < 0 || n.b.right > innerWidth || n.b.top < 0 || (innerWidth < 900 ? n.b.bottom > P.top : n.b.left < P.right) || (Math.min(n.b.right, say.right) > Math.max(n.b.left, say.left) && Math.min(n.b.bottom, say.bottom) > Math.max(n.b.top, say.top))).map((n) => n.t); return { nodes: names.length, over, off, say: document.querySelector(".own-say").innerText, sayBox: [say.left, say.top, say.right, say.bottom].map(Math.round) }; });
      out.push(`## ${name} ${JSON.stringify(s)}`);
      if (i === 4) { await page.waitForTimeout(6000); await page.locator('.stage .node[data-id="me:need:power"]').dispatchEvent("click"); await page.waitForTimeout(2400); await page.screenshot({ path: `look/${name}-3tap.png` }); }
    } catch (e) { out.push(`## ${name} FAILED ${e.message.slice(0, 300)}`); await page.screenshot({ path: `look/${name}-fail.png` }).catch(() => {}); }
    if (errs.length) out.push(`ERR ${name} ${errs.join(" / ").slice(0, 600)}`);
    await ctx.close();
  }));
}));
fs.writeFileSync("look/log.txt", out.join("\n")); console.log(out.join("\n")); await b.close(); process.exit(0);
