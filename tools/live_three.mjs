// Test branch only: exactly three runs of My situation on the live site, at phone size. Never retried.
import fs from "node:fs";
import { chromium } from "playwright";
if (new Date().toISOString() < "2026-12-30T00:01") { console.log("TOO EARLY, nothing was run"); process.exit(1); }
const LIVE = "https://telegraph-cascade-community.vercel.app";
const T = ["I manage a 60-bed aged care home in Ballarat", "We export chilled beef from Toowoomba to Japan", "I run a small cafe in Hobart"];
fs.mkdirSync("walk", { recursive: true });
const b = await chromium.launch(); let posts = 0;
for (const [i, text] of T.entries()) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = [];
  let reply = null, status = 0, mine = 0;
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("response", async (r) => { if (r.request().method() === "POST" && new URL(r.url()).pathname === "/api/situation") { status = r.status(); reply = await r.json().catch(() => null); } });
  await page.route("**/api/**", (r) => { if (r.request().method() === "GET") return r.continue(); if (new URL(r.request().url()).pathname !== "/api/situation" || ++mine > 1 || ++posts > 3) return r.abort(); return r.continue(); });
  console.log(`## ${text}`);
  try {
    await page.goto(`${LIVE}/footprint`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("What you do").fill(text);
    const s = Date.now();
    await page.getByRole("button", { name: "Show what I depend on" }).click();
    await page.waitForFunction(() => document.querySelector(".brief.about .short"), null, { timeout: 60000 });
    console.log("SECONDS " + ((Date.now() - s) / 1000).toFixed(1));
    await page.waitForFunction(() => !/Checking near you/.test(document.querySelector(".short").innerText), null, { timeout: 35000 }).catch(() => console.log("near you still checking after 35s"));
    await page.screenshot({ path: `walk/live-${i}.png` });
    console.log("SHORT " + (await page.locator(".short").innerText()).replace(/\n+/g, " | "));
    await page.evaluate(() => document.querySelectorAll(".brief.about .fold").forEach((d) => (d.open = true)));
    const all = await page.locator(".brief.about").innerText();
    console.log("BADWORD " + /\b(null|undefined|NaN)\b/.test(all) + " WIDTH " + (await page.evaluate(() => document.documentElement.scrollWidth)));
    console.log("FULL " + all.replace(/\n+/g, " | ").slice(0, 6000));
  } catch (e) { console.log("FAILED " + e.message.slice(0, 200)); await page.screenshot({ path: `walk/live-${i}-fail.png` }).catch(() => {}); console.log("PAGE " + (await page.locator("body").innerText().catch(() => "")).replace(/\n+/g, " | ").slice(0, 900)); }
  console.log(`HTTP ${status} HEARD ${JSON.stringify(reply?.heard || reply?.error || reply?.limited || null)}`);
  if (errs.length) console.log("ERRORS " + errs.join(" / ").slice(0, 400));
  await ctx.close();
}
console.log("RUNS SENT " + posts); await b.close(); process.exit(0);
