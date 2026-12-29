// Test branch only: the live page on a phone, with real answers from the free service. No paid call leaves the page.
import fs from "node:fs";
import { chromium, devices } from "playwright";
import { situation } from "../api/_lib/situation.js";
import { inShort } from "../public/next.js";
const LIVE = "https://telegraph-cascade-community.vercel.app";
const T = ["I manage a 60-bed aged care home in Ballarat", "We export chilled beef from Toowoomba to Japan", "I drive a refrigerated truck between Darwin and Alice Springs", "I run a small cafe in Hobart"]; const OLD = ["I manage a 60-bed aged care home in Ballarat", "We export chilled beef from Toowoomba to Japan", "I run a small cafe in Hobart", "I am a mobile dog groomer in Perth", "I grow strawberries near Bundaberg", "I run a pharmacy in Cairns, medicines come by road from Brisbane", "I teach piano online from home", "I drive a refrigerated truck between Darwin and Alice Springs", "I run a dental clinic in Wagga Wagga", "Car dealership in Brisbane selling new and used cars"];
fs.mkdirSync("walk", { recursive: true });
const b = await chromium.launch();
const log = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
async function guard(page, near, blocked) {
  await page.route("**/api/**", async (route) => {
    const q = route.request(), u = new URL(q.url());
    if (u.pathname === "/api/situation" && q.method() === "POST") {
      const body = q.postDataJSON();
      let r = await situation({ ...body, env: {} });
      if (!r.ok) r = await situation({ ...body, env: {} });
      page.__last = r;
      return route.fulfill({ status: r.ok ? 200 : 422, json: r });
    }
    if (u.pathname === "/api/situation") {
      const st = u.searchParams.get("near"), CAP = { NSW: "Sydney", VIC: "Melbourne", QLD: "Brisbane", SA: "Adelaide", WA: "Perth", TAS: "Hobart", NT: "Darwin", ACT: "Canberra" };
      return route.fulfill({ json: near ? { ok: true, now: { state: st, city: u.searchParams.get("place") || CAP[st], named: !!u.searchParams.get("place"), region: st, hours: 48, storm: { level: near, gustKmh: 68, readAt: new Date().toISOString() }, price: null, calls: [] } } : { ok: false } });
    }
    if (q.method() !== "GET") { blocked.push(q.method() + " " + u.pathname); return route.abort(); }
    return route.continue();
  });
}
async function one(text, i) {
  const page = await ctx.newPage(), errs = [], blocked = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await guard(page, ["LOW", "SEVERE", "HIGH", null][i % 4], blocked);
  const out = [`## ${text}`];
  try {
    await page.goto(`${LIVE}/footprint`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("What you do").fill(text);
    const s = Date.now();
    await page.getByRole("button", { name: "Show what I depend on" }).click();
    await page.waitForSelector(".brief.about .short", { timeout: 75000 });
    await page.waitForTimeout(1800);
    out.push(`answered in ${((Date.now() - s) / 1000).toFixed(0)}s`);
    await page.screenshot({ path: `walk/${i}-first.png` });
    out.push("HEAD: " + (await page.locator(".brief.about h1,.brief.about h2").first().innerText()));
    out.push("SHORT: " + (await page.locator(".short").innerText()).replace(/\n+/g, " | "));
    const m = await page.evaluate(() => { const r = document.querySelector(".short").getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), wide: document.documentElement.scrollWidth, folds: [...document.querySelectorAll(".brief.about .fold > summary")].map((x) => x.innerText.trim()) }; });
    out.push("BOX: " + JSON.stringify(m));
    const r = page.__last, x = inShort(r);
    out.push("NEEDS: " + r.needs.map((n) => n.kind + ": " + n.said.map((y) => `${y.what} {${y.ifLost}}`).join("; ")).join(" || "));
    out.push("SERVES: " + r.serves.map((n) => n.label + ": " + (n.said || []).map((y) => y.what).join("; ")).join(" || "));
    out.push("ASK: " + JSON.stringify(r.ask) + " STATES " + r.states + " TOWN " + JSON.stringify(r.town));
    if (/null|undefined|NaN/.test(await page.locator(".panel.right").innerText())) out.push("BAD WORD on page");
    if (false) {
      if (i === 6) { const c = page.locator(".short").getByRole("button", { name: "Choose your state" }); if (await c.count()) { await c.click(); await page.waitForTimeout(700); await page.screenshot({ path: `walk/${i}-state.png` }); await page.getByRole("button", { name: "SA", exact: true }).last().click(); await page.getByRole("button", { name: "Update with my answers" }).click(); await page.waitForTimeout(1500); await page.waitForFunction(() => !/You have not said where/.test(document.querySelector(".short")?.innerText || "You have not said where"), null, { timeout: 75000 }); await page.waitForTimeout(1200); await page.screenshot({ path: `walk/${i}-after.png` }); out.push("AFTER STATE: " + (await page.locator(".short").innerText()).replace(/\n+/g, " | ")); } }
      const h = await page.evaluate(() => { document.querySelectorAll(".brief.about .fold").forEach((d) => (d.open = true)); return document.querySelector(".brief.about").scrollHeight; });
      await page.setViewportSize({ width: 390, height: Math.min(h + 700, 9000) }); await page.waitForTimeout(900);
      await page.screenshot({ path: `walk/${i}-open.png` });
    }
  } catch (e) { out.push("FAILED " + e.message.slice(0, 300) + " | page: " + (await page.locator("body").innerText().catch(() => "")).slice(0, 400)); await page.screenshot({ path: `walk/${i}-fail.png` }).catch(() => {}); }
  if (errs.length) out.push("ERRORS: " + errs.join(" / ").slice(0, 500)); if (blocked.length) out.push("BLOCKED: " + blocked.join(", "));
  await page.close(); return out.join("\n");
}
const style = async (path, sel) => { const p = await ctx.newPage(); await guard(p, null, []); await p.goto(LIVE + path); await p.waitForSelector(sel); await p.waitForTimeout(1500); await p.screenshot({ path: `walk/page${path.replace(/\W/g, "-")}.png` }); const r = await p.evaluate((s) => { const e = document.querySelector(s), c = getComputedStyle(e); return `${e.tagName} ${c.fontSize}/${c.fontWeight} ${e.innerText.slice(0, 80)}`; }, sel); await p.close(); return path + " " + r; };
let n = 0; const res = [];
await Promise.all([0, 1, 2].map(async () => { while (n < T.length) { const i = n++; res[i] = await one(T[i], i); } }));
console.log(res.join("\n\n"));
for (const p of []) console.log(await style(p, ".brief h1, .brief h2").catch((e) => p + " " + e.message.slice(0, 100)));
await b.close(); process.exit(0);
