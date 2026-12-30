#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Changed in the community continuation, December 2026. See CHANGES.md.
// Headless Chrome: every route at phone, tablet, laptop and desktop sizes in both themes under the production CSP,
// with accessibility checks and the core journeys (select, scenario, replay, layout, search, detonate, footprint).
import { readAnswer, combine, nextQuestions } from "../api/_lib/situation.js";
import { shared } from "../api/_lib/chain.js";
import { reports as checkableReports } from "../public/assurance.js";
import { townIn } from "../api/_lib/conditions.js";
import { loadCascades } from "../api/_lib/detonate.js";
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { start, HEADERS } from "./serve.mjs";

if (process.env.CASCADE_OFFLINE === "1") {
  process.env.TELEGRAPH_API_KEY = process.env.TELEGRAPH_PRIVATE_KEY = process.env.BLOB_READ_WRITE_TOKEN = "";
  const original = globalThis.fetch;
  // Direct transport is stubbed here. No remote URL can leave this process.
  process.env.CASCADE_ALLOW_DIRECT = "1";
  globalThis.fetch = async (url, ...rest) => {
    if (/^http:\/\/127\.0\.0\.1:\d+\//.test(String(url))) return original(url, ...rest);
    const u = new URL(url);
    if (u.pathname === "/footing" && u.searchParams.get("organisation") === "Telstra") {
      const step = (supplier, customer) => ({ supplier, customer, supplies: "mail", quote: "Test dependency", source_url: "https://example.com", document_date: "2026-01-01", source_type: "official statement" });
      const path = [step("Telstra", "Australia Post")];
      const relies_on_it = [{ order: 1, organisation: "Australia Post", path }, ...["NAB", "ATO"].map((organisation) => ({ order: 2, organisation, path: [...path, step("Australia Post", organisation)] }))];
      return Response.json({ result: { query: "impact", reason: "offline fixture", relies_on_it } });
    }
    throw Error("Offline verification");
  };
}
const srv = await start(0);
const base = process.env.CASCADE_BASE || `http://127.0.0.1:${srv.address().port}`;
// The first live feed reads large public lists and holds this process up, so do it before any page is timed.
if (!process.env.CASCADE_BASE) await fetch(`${base}/api/live-feed`).then((r) => r.text()).catch(() => {});
const chromeBin = ["/usr/bin/google-chrome", process.env.CHROME_PATH].find((p) => p && fs.existsSync(p));
const browser = await chromium.launch({ executablePath: chromeBin });
// No page ever prints "null", "undefined" or "NaN". Every page of every journey below is watched as it is drawn: its
// words, and what a screen reader or a tooltip would say. Code samples are left alone.
const printed = new Set();
const openContext = browser.newContext.bind(browser);
browser.newContext = async (options) => {
  const ctx = await openContext(options);
  await ctx.exposeBinding("__printed", ({ page }, text) => printed.add(`${new URL(page.url()).pathname}: ${text}`));
  await ctx.addInitScript(() => {
    const bad = /(?<![\w.])(null|undefined|NaN)(?!\w)/;
    const code = "script, style, pre, code";
    const said = ["aria-label", "title", "placeholder", "alt", "value"];
    const look = (node) => {
      if (node.nodeType === 3) {
        if (bad.test(node.data) && !node.parentElement?.closest(code)) window.__printed?.(node.data.trim().slice(0, 120));
        return;
      }
      if (node.nodeType !== 1 || node.matches(code)) return;
      for (const name of said) {
        const value = node.getAttribute(name);
        if (value && bad.test(value)) window.__printed?.(`${name}="${value.slice(0, 100)}"`);
      }
      node.childNodes.forEach(look);
    };
    new MutationObserver((all) => {
      for (const m of all) m.type === "childList" ? m.addedNodes.forEach(look) : look(m.target);
    }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: said });
  });
  return ctx;
};
// What the server returns for a situation, made by the real code from fixed answers, so no miner is asked here.
function situationReply({ text, answers, domain }, one = false) {
  const row = (kind, what, who = []) => ({ kind, what, who, behind: "something further back", if_lost: "work stops for the day" });
  const read = readAnswer({ answer: JSON.stringify({ needs: [{ ...row("payments", "card payments", ["National Australia Bank", "Commonwealth Bank"]), behind: "electricity" }, { ...row("power", "lights and a sewing machine"), behind: "gas" }], serves: [row("customers", "couples with a date set")] }) });
  const heard = [{ miner: "First", read }, { miner: "Second", read: one ? null : { ...read, needs: read.needs.slice(1) } }];
  const states = answers.map((a) => a.a);
  const lines = combine(heard, loadCascades());
  const dns = domain
    ? {
        domain,
        recordType: "NS",
        status: "checked",
        checkedAt: "2026-12-28",
        resolver: "dns.google",
        providers: ["Akamai", "Shopify"],
        hosts: ["a1-20.akam.net"],
        checks: [
          { miner: "SkyClaim DNS Lookup (#6769)", source: "DNS-over-HTTPS (dns.google, NS)", status: "checked", providers: ["Akamai"] },
          { miner: "Countersign B2B Infrastructure Enricher (#6763)", source: "Public DNS and HTTP headers", status: "checked", providers: ["Shopify", "Akamai"] },
        ],
        crossCheck: { status: "agreed", disagreed: false, result: "Agreed with Countersign Enrich (#6763) on Akamai (NS: a1-20.akam.net)" },
        note: "Checked live via Countersign Enrich (#6763) and SkyClaim DNS (#6769). A shared provider is exposure to check, not evidence of a common attack.",
      }
    : null;
  const dnsRoutes = domain
    ? [{ incidentId: "au-woolworths-dc", origin: "Woolworths Group", via: "org:woolworths group", viaName: "Woolworths Group", route: "shared provider", provider: "Akamai", status: "observed", checkedAt: "2026-12-28", mapDate: "2026-12-28", depth: 2, statement: `Public DNS (NS) on ${domain} via SkyClaim DNS (#6769) and Woolworths Group (origin) both use Akamai. A shared provider is exposure, not evidence of a common attack.` }]
    : [];
  const delays = states.includes("VIC")
    ? {
        fuel: { status: "not-checked", miner: "Countersign Maritime & Delay Risk (#6596)", reason: "it did not answer" },
        payments: { status: "checked", kind: "port wait", miner: "Countersign Maritime & Delay Risk (#6596)", source: "Port of Melbourne shipping schedule", asOf: "2026-12-28", days: { baseline: 2 }, summary: "Port wait at Port of Melbourne (AUMEL): ~48 h (moderate congestion)." },
      }
    : {};
  return { ok: true, about: text, domain: domain || null, answers, states, town: townIn(states[0], [text, ...answers.map((a) => a.a)].join(" ")), ...lines, shared: shared(lines.needs.flatMap((n) => n.names)), agreed: 2, heard: heard.map((h) => ({ miner: h.miner, usable: !!h.read, why: h.read ? null : "Its answer was cut off before the end" })), ask: nextQuestions(heard, states, answers), grid: null, gridRoutes: [], dns, dnsRoutes, delays, calls: [], note: "" };
}
// Everything under the short answer starts folded. This opens it all, as a visitor could by tapping each heading.
const unfold = (page) => page.evaluate(() => document.querySelectorAll(".brief.about .fold").forEach((d) => (d.open = true)));
const routes = ["/live", "/affected", "/money", "/providers", "/detonate", "/replay", "/footprint", "/calibration", "/developers"];
const viewports = [
  [360, 640, true],
  [834, 1112, true],
  [1280, 800, false],
  [1920, 1080, false],
];
const axe = fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const nodes = (page) => page.locator(".stage .node").count();
const settle = (page) => page.waitForFunction(() => document.querySelectorAll(".stage .node").length > 3, null, { timeout: 20000 });

// A recorded live run played back to the page, so no miner is called. The screen must end on the result.
const saved = JSON.parse(fs.readFileSync("public/data/cascades/au-woolworths-dc.json", "utf8"));
// Possible exposure more than one link out is hidden until it is asked for, as are the providers.
const drawn = saved.nodes.filter((n) => n.kind !== "provider" && !(n.standing === "possible" && (n.linkSteps ?? 1) > 1)).length;
const sse = (type, data) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
const recording = [
  sse("hello", { transport: "direct-endpoint" }),
  ...saved.nodes.slice(0, 6).map((node) => sse("node", { node })),
  ...saved.links.slice(0, 4).map((link) => sse("link", { link })),
  sse("result", { graph: { ...saved, version: "feedfacecafe" }, change: { addedNodes: [], statusChanges: [], newFindings: [] } }),
].join("");
async function liveRun(page) {
  await page.route(/\/api\/cascade\?.*live=1/, (route) => route.fulfill({ status: 200, contentType: "text/event-stream", body: recording }));
  await page.goto(`${base}/providers?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
  await settle(page);
  await page.getByRole("button", { name: "Investigate now" }).click();
  await page.waitForTimeout(1500);
  assert.match(await page.locator(".panel.right").innerText(), /feedfacecafe/i, "the result is still on screen after the run");
  assert.equal(await nodes(page), drawn, "every node of the result is drawn");
  assert.equal(await page.locator(".stage .node.label-off").count(), 0, "every node is named");
  await page.unroute(/\/api\/cascade\?.*live=1/);
}
// The providers step explains the forecasts for this hack and compares the providers, and leads on to all the scores.
async function insight(page) {
  await page.goto(`${base}/providers?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
  await settle(page);
  const panel = page.locator(".panel.right");
  await page.waitForFunction(() => document.querySelectorAll(".chances.two .chance").length === 8, null, { timeout: 20000 });
  assert.match(await panel.innerText(), /Track record: of \d+ past forecasts, \d+ leaned the right way/, "the forecast says how earlier ones did");
  assert.match(await panel.innerText(), /Do the providers agree\?/);
  assert.ok((await page.locator(".compare").count()) >= 3, "quotes, news and prices are compared");
  await page.getByText("Compare them side by side").click();
  assert.ok((await page.locator(".side-table .trow").count()) > 4, "every provider is in the table");
  const wide = await page.evaluate(() => [...document.querySelectorAll(".next-block, .compare, .side-table")].filter((x) => x.scrollWidth > x.clientWidth + 1).length);
  assert.equal(wide, 0, "nothing runs out of its box");
  await page.getByRole("link", { name: "See how every forecast has done" }).click();
  await page.waitForFunction(() => location.pathname === "/calibration");
  assert.match(await page.locator(".for-hack").innerText(), /For Woolworths Group/, "the scores open with the hack you came from");
  await page.goto(`${base}/providers?id=au-yotpo-retail`, { waitUntil: "domcontentloaded" });
  await settle(page);
  assert.match(await panel.innerText(), /made no forecast for this hack/, "a hack with no forecast says so");
}
// The one button at the foot of the panel leads through all five steps, and each step says where you are.
async function walk(page) {
  // A /live link that names a hack opens that hack.
  await page.goto(`${base}/live?id=au-yotpo-retail`, { waitUntil: "domcontentloaded" });
  await settle(page);
  assert.match(page.url(), /\/affected\?id=au-yotpo-retail$/);
  assert.match(await page.locator(".panel.right h1").innerText(), /Yotpo/);
  await page.goto(`${base}/affected?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
  await settle(page);
  assert.match(await page.locator(".panel.right .map-age").innerText(), /^Map updated \d/);
  // Woolworths reported two incidents: they are shown apart, and the lost sales belong to the second.
  assert.match(await page.locator(".panel.right").innerText(), /Two separate incidents[\s\S]*First incident: [\s\S]*14 million[\s\S]*Everyday Rewards members[\s\S]*The Guardian[\s\S]*Second incident: /);
  // Behind "How Cascade knows this": what the map does not show yet, in plain words.
  await page.locator(".panel.right summary", { hasText: "How Cascade knows this" }).click();
  assert.match(await page.locator(".panel.right").innerText(), /What we still don.t know\s+[^\n]*\?/i);
  await page.goto(`${base}/money?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
  await settle(page);
  assert.match(await page.locator(".panel.right .brief-head").innerText(), /\$180M[\s\S]*second incident only, which began on 8 Dec/);
  // Yahoo's daily closes are public data: named, but not counted as a provider.
  await page.goto(`${base}/providers?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
  await settle(page);
  const rows = await page.locator(".company.provider").allInnerTexts();
  assert.ok(rows.length > 3 && !rows.some((t) => /yahoo/i.test(t)), "public data is not a provider row");
  assert.match(await page.locator(".public-data").innerText(), /not from a provider: Yahoo Finance daily closes/);
  // Opening a provider shows what it was asked, what stands behind the answer, and Telegraph's own test of it.
  await page.route("https://devnode.telegraphprotocol.com/api/miners/*", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { miner: { validation: [{ intent_id: "RESEARCH_SYNTHESIS_GENERAL", state: "approved", graded: 5, passed: 4 }] } } }));
  const spill = page.locator(".answers", { hasText: "spillway" });
  await spill.locator("summary").first().click();
  await spill.getByText("Telegraph tested it with 5 questions of this kind and it passed 4.").waitFor({ timeout: 10000 });
  assert.match(await spill.innerText(), /Where did customer spending go after the Woolworths Group cyber incident\?/);
  await spill.locator(".answer details summary").first().click();
  assert.ok(await spill.locator(".fact a[href^='https://']").count(), "facts link to their source");
  await page.locator("#rail .rail-steps a").first().click();
  await page.waitForFunction(() => location.pathname === "/live" && !location.search);
  assert.equal(await page.locator(".case .case-age").count(), await page.locator("a.case").count(), "every map in the list says when it was updated");
  for (const [i, path] of ["/affected", "/money", "/providers", "/detonate", "/live"].entries()) {
    await page.locator(".next").click();
    await page.waitForFunction((p) => location.pathname === p, path);
    await page.waitForSelector(`.step-dots[aria-label="Step ${((i + 1) % 5) + 1} of 5"]`);
    assert.equal(await page.locator("#rail .rail-steps [aria-current]").getAttribute("href").then((h) => h.split("?")[0]), path);
    assert.ok((await page.locator(".scroll h1:visible").first().innerText()).length > 10, `${path} has a headline`);
    // The list names no hack in its address; every other step keeps the chosen one.
    if (path === "/live") assert.equal(new URL(page.url()).search, "");
    else assert.match(page.url(), /au-woolworths-dc/, "the chosen incident is kept");
  }
}
// The opt-in check of a reported effect, against a mocked index and answer: no request on disclosure or
// selection, exactly one on submit, and the paid-for result survives leaving and coming back. Nothing is
// asked for real.
async function checkReportJourney(page, mobile) {
  const checkable = checkableReports(saved);
  const asked = [];
  await page.route(/\/api\/cascade$/, async (route) => {
    const res = await route.fetch();
    const j = await res.json();
    j.transport = "telegraph-key";
    await route.fulfill({ response: res, json: j });
  });
  await page.route(/\/api\/investigate/, async (route) => {
    const post = route.request().postDataJSON();
    asked.push(post);
    const rep = checkable.find((r) => r.findingId === post.findingId);
    await route.fulfill({
      json: {
        ok: true,
        incidentId: post.incidentId,
        version: saved.version,
        report: rep,
        record: { status: "unresolved" },
        wording: {
          status: "satisfies",
          score: 9.8,
          checks: [
            { requirement: "under 45 words", passed: true, detail: "observed 11; expected under 45 words" },
            { requirement: `include "${rep.subject}"`, passed: true, detail: "term is present" },
          ],
        },
        calls: [
          { ok: true, routedThroughTelegraph: true, transport: "telegraph-key", answeredBy: { id: "6309" }, miner: { id: "6309", slug: "fourcast-sports-intelligence", name: "Fourcast" }, intent: "EVENT_OUTCOME_RESOLUTION_GENERAL", question: rep.event },
          { ok: true, routedThroughTelegraph: true, transport: "telegraph-key", answeredBy: { id: "6898" }, miner: { id: "6898", slug: "cognivern-task-quality", name: "Cognivern" }, intent: "TASK_EXECUTION_QUALITY_GENERAL", question: rep.task },
        ],
        next: [{ question: "Which customers have said this reached them?", falsifier: "A dated statement from each that it was not affected.", status: "unknown" }],
      },
    });
  });
  await page.goto(`${base}/affected?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
  await settle(page);
  if (mobile) {
    await page.locator(".sheet-grip").click();
    await page.waitForTimeout(700);
  }
  const box = page.locator("details.assurance");
  await box.locator(":scope > summary").click();
  assert.equal(asked.length, 0, "opening the check box sent nothing");
  const picker = box.locator('select[aria-label="Reported effect"]');
  const f23 = String(checkable.findIndex((r) => r.findingId === "f23"));
  await picker.selectOption(f23);
  assert.equal(await picker.inputValue(), f23, "the selected report is f23");
  assert.equal(asked.length, 0, "changing the report sent nothing");
  assert.match(await box.innerText(), /Two checks through Telegraph, up to 0\.02 test USDC/);
  const [resp] = await Promise.all([page.waitForResponse((r) => r.url().includes("/api/investigate") && r.request().method() === "POST"), box.getByRole("button", { name: "Check this report" }).click()]);
  assert.ok(resp.ok());
  await box.getByText("An AI service could not confirm this report. That does not mean it is false.").waitFor({ timeout: 15000 });
  assert.equal(asked.length, 1, "the submit sent exactly one request");
  assert.equal(asked[0].action, "check-report");
  assert.equal(asked[0].findingId, "f23", "the request was for the selected report");
  assert.match(await box.innerText(), /A second AI service scored the wording 9\.8\/10/);
  assert.match(await box.innerText(), /not a probability or a check of the facts/, "the trust boundary is stated");
  assert.doesNotMatch(await box.innerText(), /miner|Fourcast|Cognivern/i, "names stay under How this works");
  await box.locator("details summary", { hasText: "How this works" }).click();
  assert.match(await box.innerText(), /fourcast-sports-intelligence[\s\S]*cognivern-task-quality/, "both miners are named");
  await box.locator("details summary", { hasText: "Still open" }).click();
  assert.match(await box.innerText(), /Which customers have said this reached them\?/, "open questions are shown");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "no horizontal overflow with the check open");
  if (mobile) {
    // The phone rail hides the away steps: close and reopen the box in place instead.
    await box.locator(":scope > summary").click();
    await box.locator(":scope > summary").click();
  } else {
    await page.locator("#rail").getByRole("link", { name: "Loss so far" }).click();
    await page.waitForFunction(() => location.pathname === "/money");
    await page.locator("#rail").getByRole("link", { name: "Affected companies" }).click();
    await page.waitForFunction(() => location.pathname === "/affected");
    await box.locator(":scope > summary").click();
  }
  assert.equal(await picker.inputValue(), f23, "the f23 selection survived the rebuild");
  assert.match(await box.innerText(), /A second AI service scored the wording 9\.8\/10/, "the same check is still shown");
  assert.equal(asked.length, 1, "reopening asked nothing again");
  console.log("Report check journey passed", page.viewportSize(), asked.length);
  await page.unroute(/\/api\/investigate/);
  await page.unroute(/\/api\/cascade$/);
}
// Pairs of node names that cover each other.
const clashes = (page) =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll(".stage .node .label")].map((e) => e.getBoundingClientRect());
    return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4)).length;
  });

try {
  for (const theme of ["dark", "light"]) {
    for (const [w, h, mobile] of viewports) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, isMobile: mobile, hasTouch: mobile });
      const page = await ctx.newPage();
      if (process.env.CASCADE_OFFLINE === "1") await page.route("https://**/*", (route) => route.abort());
      const errors = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && !/net::ERR|Failed to load resource/.test(m.text()) && errors.push(`console: ${m.text()}`));
      for (const rt of routes) {
        const resp = await page.goto(base + rt, { waitUntil: "domcontentloaded" });
        if (!process.env.CASCADE_BASE) assert.equal(resp.headers()["content-security-policy"], HEADERS["Content-Security-Policy"]);
        await page.waitForSelector(".scroll h1", { timeout: 25000 });
        // My situation starts on a blank map: nothing is drawn until there is something of the visitor's.
        if (!["/calibration", "/developers", "/footprint"].includes(rt)) await settle(page);
        const dims = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, theme: document.documentElement.dataset.theme }));
        assert.ok(dims.sw <= dims.iw, `horizontal overflow on ${rt} at ${w}x${h}`);
        assert.equal(dims.theme, theme, "theme applied before first paint");
        // The credit is on screen on every page, not covered by anything, and leads to the README credits.
        const credit = await page.evaluate(() => {
          const a = document.querySelector(".credit a");
          const r = a.getBoundingClientRect();
          return {
            text: a.textContent,
            href: a.href,
            seen: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest("a") === a,
          };
        });
        assert.equal(credit.text, "Created by Asuran (zkasuran). Continued by the community.");
        assert.match(credit.href, /github\.com\/ace-coderr\/telegraph-cascade#who-built-what$/);
        assert.ok(credit.seen, `credit not visible on ${rt} at ${w}x${h}`);
        if ([360, 1280].includes(w) && !process.env.CASCADE_BASE) {
          // Contrast is judged on the settled page, not part way through the panel fading in.
          // A redraw part way through can take the fading element away, and its "finished" then never comes, so 2 seconds is the most it waits.
          await page.evaluate(() => Promise.race([new Promise((r) => setTimeout(r, 2000)), Promise.all(document.querySelector(".scroll").getAnimations({ subtree: true }).filter((x) => x.effect.getTiming().iterations !== Infinity).map((x) => x.finished.catch(() => {})))]));
          await page.evaluate(axe);
          const issues = await page.evaluate(async () =>
            (await window.axe.run(document)).violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target.join(" "))]),
          );
          assert.deepEqual(issues, [], `${rt} ${theme}: ${JSON.stringify(issues)}`);
        }
      }
      if ([360, 1280].includes(w) && theme === "dark" && !process.env.CASCADE_BASE) await checkReportJourney(page, mobile);

      if (w === 1280 && theme === "dark") {
        await walk(page);
        await page.goto(`${base}/affected?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
        await settle(page);
        const all = await nodes(page);
        assert.ok(all >= 15, `cascade has ${all} nodes`);
        // Select a node: the inspector shows its evidence chain and the map keeps it on screen.
        await page.locator('.node[data-id="org:inghams"]').click();
        await page.waitForSelector(".insp-head h1");
        assert.equal(await page.locator(".insp-head h1").innerText(), "Inghams");
        assert.match(await page.locator(".inspector").innerText(), /how it connects to the origin/i);
        assert.ok(await page.locator('.node[data-id="org:inghams"].selected').count());
        assert.match(page.url(), /node=org%3Ainghams|node=org:inghams/);
        await page.keyboard.press("Escape");
        await page.waitForSelector(".brief .companies");
        // Scenarios change which unconfirmed consequences count, never the confirmed facts.
        await page.locator("#rail").getByRole("link", { name: "Simulate" }).click();
        // The menu stays as it was left, wherever the pointer goes, and after a reload.
        const rail = page.locator("#rail");
        const railWidth = () => rail.evaluate((e) => e.offsetWidth);
        await page.waitForTimeout(400);
        const start = await railWidth();
        await rail.hover();
        await page.waitForTimeout(400);
        assert.equal(await railWidth(), start, "hovering does not open the menu");
        await page.locator("#rail-pin").click();
        await page.mouse.move(1100, 300);
        await page.waitForTimeout(500);
        assert.notEqual(await railWidth(), start, "the button changes the menu, and it stays that way");
        assert.equal(await page.locator("#rail-pin").getAttribute("aria-expanded"), String(start < 100));
        assert.equal(await page.evaluate(() => localStorage.getItem("cascade-menu")), start < 100 ? "open" : "closed");
        await page.locator("#rail-pin").click();
        await page.waitForTimeout(800);
        const confirmed = ["org:inghams", "org:endeavour group"].map((id) => `.stage .node.dim[data-id="${id}"]`).join(", ");
        await page.getByRole("button", { name: "Best case" }).click();
        assert.equal(await page.locator(confirmed).count(), 0, "a confirmed company is never dimmed");
        const best = await page.locator(".stage .node.dim").count();
        await page.getByRole("button", { name: "Worst case" }).click();
        const worst = await page.locator(".stage .node.dim").count();
        assert.ok(best > worst, `best case dims more (${best}) than worst (${worst})`);
        assert.equal(await page.locator(confirmed).count(), 0, "a confirmed company is never dimmed");
        // Order depth filter: H1 dims deeper consequences; All restores.
        // Possible exposure reaches further than one link, so it is shown first to give the filter something to dim.
        await page.getByText("Map options").click();
        const exposure = page.getByRole("button", { name: /^Show possible exposure/ });
        if ((await exposure.getAttribute("aria-pressed")) !== "true") await exposure.click();
        await page.getByRole("button", { name: "H1 hops only" }).click();
        const ord1Dim = await page.locator(".stage .node.dim").count();
        assert.ok(ord1Dim > worst, `1st-order filter dims deeper nodes (${ord1Dim} > ${worst})`);
        assert.ok(await page.locator(".depth-btn span").first().isVisible(), "the depth buttons show their words");
        await page.getByRole("button", { name: "All hops" }).click();
        assert.equal(await page.locator(".stage .node.dim").count(), worst, "All restores depth view");
        // The map boxes close on a press outside, and with Escape.
        const open = page.locator("#map-ui details[open]");
        assert.equal(await open.count(), 1, "Map options stays open while it is used");
        await page.getByText("What the marks mean").click();
        assert.equal(await open.count(), 1, "opening one box closes the other");
        await page.locator(".scroll h1:visible").first().click();
        assert.equal(await open.count(), 0, "a press outside closes the box");
        await page.getByText("What the marks mean").click();
        await page.keyboard.press("Escape");
        assert.equal(await open.count(), 0, "Escape closes the box");
        // Every menu item can be reached on a short window.
        await page.setViewportSize({ width: 1280, height: 500 });
        for (const item of await page.locator("#rail .rail-item:visible").all()) {
          await item.scrollIntoViewIfNeeded();
          const b = await item.boundingBox();
          assert.ok(b.y >= 0 && b.y + b.height <= 500, "a menu item is off the screen");
        }
        await page.setViewportSize({ width: 1280, height: 800 });
        // Zoomed right out, the whole world fits beside the panel.
        for (let i = 0; i < 10; i++) {
          await page.getByRole("button", { name: "Zoom out" }).click();
          await page.waitForTimeout(300);
        }
        const seen = await page.evaluate(() => {
          const m = document.querySelector(".stage .relief").getScreenCTM();
          return { left: m.e - 2272 * m.a, right: m.e + 3872 * m.a, side: document.querySelector("#sheet").getBoundingClientRect().right };
        });
        assert.ok(seen.left >= seen.side && seen.right <= 1280, `the world runs from ${seen.left} to ${seen.right}`);
        // Close up again, the note says who is overseas, and pressing it brings them into view.
        await page.getByRole("button", { name: "Show the whole cascade" }).click();
        await page.waitForTimeout(900);
        assert.equal(await page.locator(".beyond").isVisible(), false);
        for (const [id, side] of [["org:relex solutions", -1], ["org:google cloud", 1]]) {
          const [there, home] = await page.evaluate((id) => [id, "org:woolworths"].map((x) => (document.querySelector(`.node[data-id="${x}"]`) || document.querySelector(".node.origin")).getBoundingClientRect().x), id);
          assert.ok((there - home) * side > 100, `${id} is not drawn overseas`);
        }
        await page.waitForFunction(() => [...document.querySelectorAll(".relief image")].every((e) => e.ready));
        await page.getByRole("button", { name: "Show the whole cascade" }).click();
        await page.waitForTimeout(800);
        await page.getByText("Map options").click();
        // Layout morph and back.
        await page.getByRole("button", { name: "Rings", exact: true }).click();
        await page.waitForFunction(() => document.querySelector(".stage").dataset.layout === "rings");
        await page.getByRole("button", { name: "Map", exact: true }).click();
        await page.waitForFunction(() => document.querySelector(".stage").dataset.layout === "geo");
        // Search palette.
        await page.keyboard.press("Control+k");
        // An example fills the box; its first answer opens the page that holds it.
        await page.locator(".pal-item", { hasText: "cost?" }).click();
        assert.match(await page.locator("#palette input").inputValue(), /cost\?$/);
        assert.match(await page.locator(".pal-item").first().innerText(), /has cost so far/);
        // A company in a hack that is not open is found as well.
        await page.locator("#palette input").fill("kmart");
        await page.locator(".pal-item", { hasText: "Yotpo incident" }).first().waitFor();
        await page.locator("#palette input").fill("zzyzx");
        await page.locator(".pal-none").waitFor();
        await page.locator("#palette input").fill("Coles");
        await page.keyboard.press("Enter");
        await page.waitForSelector(".insp-head h1");
        assert.equal(await page.locator(".insp-head h1").innerText(), "Coles");
        await page.keyboard.press("Escape");
        // Replay: an early date shows fewer nodes.
        await page.goto(`${base}/replay?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
        await settle(page);
        await page.locator("#timeline input[type=range]").fill("3");
        await page.waitForTimeout(600);
        assert.ok((await nodes(page)) < all, "replay hides later consequences");
        assert.doesNotMatch(await page.locator(".panel.right").innerText(), /\$180M|Inghams reported/);
        // Nothing from after the chosen day: no current status, no list of later incidents.
        assert.equal(await page.locator(".scroll .case:visible, .scroll .status:visible").count(), 0, "replay shows today's status or a later incident");
        // Detonate: a longer, worse disruption reaches more organisations.
        await page.goto(`${base}/detonate`, { waitUntil: "domcontentloaded" });
        await page.locator(".panel.left select").selectOption("org:telstra");
        await page.getByRole("button", { name: "24 hours" }).click();
        await page.getByRole("button", { name: "Best", exact: true }).click();
        await page.getByRole("button", { name: "Run simulation" }).click();
        await page.waitForFunction(() => /24 hours · Best case/.test(document.querySelector(".brief.sim .sim-setup")?.textContent || ""), null, { timeout: 30000 });
        assert.match(await page.locator(".brief.sim .lead").first().innerText(), /would feel it|Nobody Cascade knows of/);
        assert.doesNotMatch(await page.locator(".brief.sim").innerText(), /\b(horizon|dependants?|deepest order|exposed)\b/i, "the result is in plain words");
        assert.match(await page.locator(".case-meaning").innerText(), /rely on it directly/);
        const short = Number(await page.locator(".brief.sim .stat .value").first().innerText());
        await page.getByRole("button", { name: "30 days" }).click();
        await page.getByRole("button", { name: "Worst", exact: true }).click();
        await page.waitForFunction(() => /30 days · Worst case/.test(document.querySelector(".brief.sim .sim-setup")?.textContent || ""), null, { timeout: 30000 });
        const long = Number(await page.locator(".brief.sim .stat .value").first().innerText());
        assert.ok(long > short, `30 days worst (${long}) exposes more than 24 hours best (${short})`);
        assert.ok(await page.locator(".sim-banner:not([hidden])").count());
        // An online service also shows how long it might last, from Backcast, and says so when it cannot be read.
        let up = false;
        await page.route(/\/api\/detonate\?recovery=/, (r) =>
          up
            ? r.fulfill({ json: { ok: true, recovery: { service: "Cloudflare", chances: [[1, 0.389, 6], [4, 0.667, 11], [24, 0.944, 16]].map(([hours, chance, fixed]) => ({ hours, chance, fixed, outages: 16, own: true })), companies: [{ name: "BHP Group Limited", use: "answers its name lookups" }], test: { outages: 87, score: 0.1803, baseline: 0.2163 }, liveScored: 0, source: { name: "Backcast", by: "JDollar", url: "https://backcast-two.vercel.app" } } } })
            : r.fulfill({ status: 502, json: { ok: false } }),
        );
        assert.equal(await page.locator(".recovery").count(), 0, "a company has no such figures");
        await page.locator(".panel.left select").selectOption("provider:cloudflare");
        await page.getByRole("button", { name: "Run simulation" }).click();
        await page.locator(".recovery").getByText("could not be read just now").waitFor({ timeout: 30000 });
        up = true;
        await page.getByRole("button", { name: "7 days" }).click();
        await page.locator(".recovery").getByText("94%", { exact: true }).waitFor({ timeout: 30000 });
        assert.match(await page.locator(".recovery").innerText(), /not hacks[\s\S]*From Backcast by JDollar/);
        await page.getByRole("button", { name: /Back to the .* map/ }).click();
        assert.equal(await page.locator(".sim-banner:not([hidden])").count(), 0, "the real map comes back without the simulation label");
        // Footprint: a named supplier traces a route through a cascade.
        await page.goto(`${base}/footprint`, { waitUntil: "domcontentloaded" });
        // Your own situation: plain words in, follow-up answered, and suggestions kept apart from what is on record.
        const sent = [];
        await page.route("**/api/situation", async (route) => {
          sent.push(route.request().postDataJSON());
          await route.fulfill({ json: situationReply(sent.at(-1)) });
        });
        // From an incident's brief to the form, and a first-person search fills it — all without sending anything.
        await page.goto(`${base}/affected?id=au-auspost-edi`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector(".brief", { timeout: 20000 });
        await page.getByRole("button", { name: "How could this affect me?" }).click();
        const aboutBox = page.locator('textarea[aria-label="What you do"]');
        await aboutBox.waitFor({ state: "visible", timeout: 20000 });
        assert.ok(await aboutBox.evaluate((e) => document.activeElement === e), "the textarea is focused");
        assert.equal(sent.length, 0, "navigating sent nothing");
        if (mobile) await page.locator("#menu-btn").click();
        await page.locator("#search-btn").click();
        await page.locator("#palette input").fill("I deliver medical supplies in Brisbane");
        await page.locator(".pal-item").first().click();
        await aboutBox.waitFor({ state: "visible", timeout: 20000 });
        assert.equal(await aboutBox.inputValue(), "I deliver medical supplies in Brisbane");
        // A handoff carries no typed domain: the field is reset to empty.
        assert.equal(await page.getByLabel("Your website domain (optional)").inputValue(), "");
        assert.equal(sent.length, 0, "searching and opening a result sent nothing");
        await page.goto(`${base}/footprint`, { waitUntil: "domcontentloaded" });
        const addresses = [];
        page.on("request", (r) => addresses.push(decodeURIComponent(r.url())));
        await page.getByLabel("What you do").fill("I repair wedding dresses from home");
        await page.getByLabel("Your website domain (optional)").fill("dresses.example.com.au");
        await page.getByRole("button", { name: "Show what I depend on" }).click();
        await page.waitForSelector(".brief.about", { timeout: 20000 });
        await page.waitForFunction(() => {
          const top = document.querySelector(".brief.about h2").getBoundingClientRect().top;
          return top >= 0 && top < innerHeight * 0.8;
        }, null, { timeout: 5000 });
        assert.equal(sent[0].domain, "dresses.example.com.au");
        // The short answer comes first, in three parts, and the rest is folded under it.
        assert.deepEqual(await page.locator(".short h3").allInnerTexts(), ["What could stop you first", "What's happening near you now", "One thing to do first"]);
        assert.match(await page.locator(".short").innerText(), /not checked[\s\S]*You have not said where you are/);
        assert.equal(await page.locator(".brief.about .fold[open]").count(), 0, "the rest starts folded");
        await page.locator(".short").getByRole("button", { name: "Choose your state" }).click();
        assert.ok(await page.getByRole("button", { name: "VIC", exact: true }).last().isVisible(), "the button opens the question");
        await page.locator(".fold > summary", { hasText: "What you rely on" }).click();
        assert.ok(await page.getByRole("button", { name: "What if this failed? Electricity" }).isVisible(), "a heading opens its part");
        await unfold(page);
        assert.match(await page.locator(".panel.right").innerText(), /I repair wedding dresses from home/);
        assert.match(await page.locator(".panel.right").innerText(), /Public DNS and web check/);
        assert.match(await page.locator(".panel.right").innerText(), /dresses\.example\.com\.au/);
        assert.match(await page.locator(".panel.right").innerText(), /with no source/);
        // Further along: a company they may rely on opens to what it relies on, each line with where it comes from.
        const further = page.locator("details.further", { hasText: "Commonwealth Bank" });
        await further.locator("summary").click();
        assert.match(await further.innerText(), /website or email uses[\s\S]*Cloudflare[\s\S]*Public DNS/);
        await page.getByRole("button", { name: "VIC", exact: true }).last().click();
        await page.getByRole("button", { name: "Update with my answers" }).click();
        await page.waitForFunction(() => !document.querySelector(".brief.about .chip.toggle"), null, { timeout: 20000 });
        await unfold(page);
        assert.deepEqual(sent[1].answers, [{ q: "Which state or territory are you in?", a: "VIC" }]);
        // The storm risk is asked for by state and town alone: nothing the person wrote is put in an address.
        await page.waitForFunction(() => document.querySelector(".watch") && !/Reading the storm risk/.test(document.querySelector(".watch").textContent), null, { timeout: 45000 });
        assert.equal(addresses.filter((u) => /\/api\/situation\?near=VIC&place=$/.test(u)).length, 1, "asked by state, and once for both places that show it");
        assert.deepEqual(addresses.filter((u) => /wedding|dresses\b/i.test(u.split("?")[1] || "")), [], "their words are in no address");
        // One thing fails: three cases, assumptions that change the answer, and a map that follows.
        await page.getByRole("button", { name: "What if this failed? Electricity" }).click();
        await page.locator('.stage .node[data-id="mine:power"]').waitFor({ state: "attached", timeout: 10000 });
        assert.ok(await page.locator(".sim-banner:not([hidden])").count(), "a case is marked as a simulation");
        const failing = () => page.locator(".stage .node.s-simulated:not(.leaving)").count();
        const middle = await failing();
        await page.locator(".mine").getByRole("button", { name: "Best case" }).click();
        await page.waitForTimeout(600);
        assert.ok((await failing()) < middle, "the best case reaches less of the map");
        assert.doesNotMatch(await page.locator(".mine").innerText(), /A\$\d/, "no amount without the person's own figure");
        await page.locator(".mine").getByRole("button", { name: "Worst case" }).click();
        await page.getByLabel("What you take on a normal day").fill("200");
        assert.match(await page.locator(".case-out").innerText(), /stops for 14 days[\s\S]*A\$2,800/);
        await page.getByLabel("Days you could carry on without it").fill("30");
        assert.match(await page.locator(".case-out").innerText(), /You carry on/);
        await page.getByLabel("What fails").selectOption("payments");
        assert.match(await page.locator(".case-out").innerText(), /Starting baseline \(port wait\) from a live reading/);
        await page.getByLabel("What fails").selectOption("fuel");
        assert.match(await page.locator(".case-out").innerText(), /Delay figure: not checked/);
        await page.locator('.stage .node[data-id="mine:fuel"]').waitFor({ state: "attached", timeout: 10000 });
        await page.locator('.stage .node[data-id="mine:power"]').dispatchEvent("click");
        assert.ok(await page.locator(".mine").count(), "pressing the map keeps the case open");
        await page.evaluate(axe);
        assert.deepEqual(await page.evaluate(async () => (await window.axe.run(document)).violations.filter((v) => ["serious", "critical"].includes(v.impact)).map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target.join(" "))])), [], "the case form is accessible");
        await page.getByRole("button", { name: "Back to the incident map" }).click();
        assert.equal(await page.locator(".sim-banner:not([hidden]), .stage .node[data-id^='mine:']:not(.leaving)").count(), 0, "the real map comes back");
        // The old record card's button label is aria-only: find it by the section it sits in and the name it shows.
        const recordCard = page
          .locator('.brief.about section:has-text("What has happened") .route.action, .brief.about section:has-text("Linked to an incident") .route.action', { hasText: "National Australia Bank" })
          .first();
        await recordCard.click();
        await page.locator('.stage .node[data-id="you"]:not(.leaving)').waitFor({ state: "attached", timeout: 20000 });
        assert.match(await page.locator('.stage .node[data-id="you"]:not(.leaving)').getAttribute("aria-label"), /Possible exposure/);
        // A named route shows the recorded path and the dated origin evidence, apart from the what-if. The card
        // may be inside the collapsed "named on other incidents" disclosure.
        const otherInc = page.locator('.brief.about details:not(.fold)', { hasText: "named on other incidents" });
        if (await otherInc.count() && (await otherInc.first().getAttribute("open")) === null) {
          await otherInc.locator("summary").first().click();
        }
        await page.locator('.brief.about section:has-text("Could this reach you?") .route.action', { hasText: "National Australia Bank" }).first().click();
        await page.locator(".brief.about .chain-step").first().waitFor({ timeout: 20000 });
        assert.match(await page.locator(".brief.about").innerText(), /What was reported/);
        // Each link's provenance opens without pushing the panel sideways (none exist on an origin-only path).
        const why = page.locator('.brief.about .chain-step details summary', { hasText: "Why this link?" }).first();
        if (await why.count()) {
          await why.click();
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "'Why this link?' opens without horizontal overflow");
        }
        await page.getByRole("button", { name: "Back to all routes" }).click();
        // A demand-switch what-if of the person's own: figures change the modelled map, and ask the miners nothing.
        await page.locator('.brief.about select[aria-label="A need you rely on"]').selectOption({ index: 0 });
        await page.getByRole("button", { name: "Model a switch" }).click();
        // The three editable durations start filled from the case: best, baseline, worst.
        assert.deepEqual(await page.locator(".brief.about .trio input").evaluateAll((xs) => xs.map((x) => x.value)), ["1", "3", "14"]);
        await page.getByLabel("Provider's normal units per day").fill("80");
        await page.getByLabel("Provider's daily capacity").fill("100");
        await page.getByLabel("Extra diverted units per day").fill("35");
        assert.match(await page.locator(".case-out").innerText(), /45/);
        // Editing a duration reruns the same estimate: zero days means nothing queues.
        await page.getByLabel("Baseline, days").fill("0");
        assert.match(await page.locator(".case-out").innerText(), /covered/i);
        await page.getByLabel("Baseline, days").fill("3");
        assert.match(await page.locator(".case-out").innerText(), /45/);
        await page.locator('.stage .node[data-id="rip:queue"]:not(.leaving)').waitFor({ state: "attached", timeout: 10000 });
        assert.match(await page.locator(".sim-banner").innerText(), /connections, not locations/i);
        assert.equal(await page.locator(".stage .basemap.no-geo").count(), 1, "the basemap hides while a model is shown");
        assert.ok((await page.locator(".stage .link .arrowhead").count()) > 0, "modelled links carry arrowheads");
        const sentBefore = sent.length;
        // The optional surcharge pair gives the possible extra bill in plain dollars.
        await page.locator('.brief.about details summary', { hasText: "Your own units" }).click();
        await page.getByLabel("Your units per day").fill("8");
        await page.getByLabel("Extra dollars per one of yours").fill("0.50");
        assert.match(await page.locator(".case-out").innerText(), /A\$12/);
        await page.getByLabel("Extra diverted units per day").fill("10");
        await page.waitForFunction(() => !document.querySelector('.stage .node[data-id="rip:queue"]:not(.leaving)'), null, { timeout: 10000 });
        assert.equal(sent.length, sentBefore, "changing assumptions asks the miners nothing");
        assert.match(await page.locator(".case-out").innerText(), /covered/i);
        await page.getByRole("button", { name: /incident map/ }).last().click();
        assert.equal(await page.locator(".stage .basemap.no-geo").count(), 0, "the basemap returns with the real map");
        assert.equal(await page.locator('.stage .node[data-id^="rip:"]:not(.leaving)').count(), 0, "the real map comes back");

        await page.goto(`${base}/footprint`, { waitUntil: "domcontentloaded" });
        await page.locator("details.known summary").click();
        await page.locator('input[aria-label="Suppliers and providers"]').fill("Inghams");
        await page.locator('input[aria-label="Suppliers and providers"]').dispatchEvent("change");
        await page.getByRole("button", { name: "Find my exposure" }).click();
        await page.waitForSelector(".route", { timeout: 45000 });
        assert.match(await page.locator(".panel.right").innerText(), /Inghams, which you named as a supplier/);
        // Reduced motion: no running animations on the stage.
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(`${base}/live`, { waitUntil: "domcontentloaded" });
        await settle(page);
        await page.waitForTimeout(300);
        const running = await page.evaluate(() => document.querySelector(".stage").getAnimations({ subtree: true }).filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length);
        assert.equal(running, 0, "no looping motion with reduced motion");
        // Theme persists.
        await page.click("#theme-toggle");
        await page.reload({ waitUntil: "domcontentloaded" });
        assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light");
        await insight(page);
        await liveRun(page);
        assert.equal(await clashes(page), 0, "names do not cover each other");
      }
      if (w === 360 && theme === "light") {
        await page.goto(`${base}/live`, { waitUntil: "domcontentloaded" });
        await settle(page);
        // The sheet sits below the map; the list leads into the steps.
        const sheet = await page.locator("#sheet").boundingBox();
        assert.ok(sheet.y > h * 0.5, "the map keeps most of the screen");
        // Touching an icon in the bar shows its name above it, inside the screen.
        for (const [name, text] of [["Current hacks", "Current hacks"], ["Simulate", "Simulate"]]) {
          await page.locator("#rail .rail-steps").getByRole("link", { name }).dispatchEvent("pointerdown", { bubbles: true });
          await page.waitForTimeout(300);
          const tip = page.locator(".rail-tip.on");
          assert.equal(await tip.textContent(), text);
          const [t, bar] = [await tip.boundingBox(), await page.locator("#rail").boundingBox()];
          assert.ok(t.y + t.height <= bar.y && t.x >= 0 && t.x + t.width <= w, "the name sits above its icon, on the screen");
        }
        await page.getByRole("button", { name: "More" }).click();
        for (const name of ["Replay by date", "Forecast scores", "For developers"]) assert.ok(await page.locator("#rail").getByRole("link", { name }).isVisible(), `${name} is in the phone menu`);
        await page.getByRole("button", { name: "More" }).click();
        await page.locator(".case", { hasText: "Yotpo" }).click();
        await page.waitForFunction(() => /Yotpo/.test(document.querySelector(".panel.right h1")?.textContent || ""), null, { timeout: 20000 });
        await page.locator(".sheet-grip").click();
        await page.waitForTimeout(700);
        assert.ok((await page.locator("#sheet").boundingBox()).height > sheet.height, "tapping the grip opens the sheet");
        await page.reload({ waitUntil: "domcontentloaded" });
        await insight(page);
        await liveRun(page);
      }
      assert.deepEqual(errors, [], `${w}x${h} ${theme}: ${errors.join("; ")}`);
      await ctx.close();
    }
  }
  // First-time visitors, on a computer and a phone.
  for (const [w, h, mobile] of [[1440, 900, false], [390, 844, true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // Until the server answers, the dot claims nothing, and then it is drawn again.
    let up = false;
    await page.route("**/api/cascade", (r) => (up ? r.continue() : r.abort()));
    const sent = [];
    await page.route("**/api/situation", async (r) => {
      sent.push(r.request().postDataJSON());
      await r.fulfill({ json: situationReply(sent.at(-1)) });
    });
    await page.route("**/api/situation?*", (r) => r.fulfill({ json: { ok: false } }));
    await page.goto(`${base}/live`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".ask-home");
    assert.match(await page.locator("#net").textContent(), /^Checking/);
    assert.doesNotMatch(await page.locator("#net").getAttribute("title"), /key/i);
    up = true;
    await page.waitForFunction(() => !/Checking/.test(document.querySelector("#net").textContent), null, { timeout: 30000 });
    // My situation is in the menu itself, on a phone too.
    assert.ok(await page.locator("#rail").getByRole("link", { name: "My situation" }).isVisible(), "My situation is in the main menu");
    assert.equal(await page.locator("#rail").getByRole("link", { name: "My situation" }).count(), 1);
    if (mobile) {
      // A word under each icon, and each fits its own space on the narrowest phone.
      await page.setViewportSize({ width: 360, height: h });
      const words = await page.locator(".rail-short:visible").evaluateAll((all) => all.map((s) => ({ word: s.textContent, fits: s.getBoundingClientRect().width <= s.parentElement.getBoundingClientRect().width })));
      assert.deepEqual(words.map((x) => x.word), ["Hacks", "Affected", "Loss", "Sources", "Simulate", "Me", "More"]);
      assert.deepEqual(words.filter((x) => !x.fits), [], "every word fits at 360 px");
      await page.setViewportSize({ width: w, height: h });
    }
    // The way in sits above the list of hacks.
    const box = page.getByLabel("Tell us what you do");
    assert.ok((await box.boundingBox()).y < (await page.locator(".case").first().boundingBox()).y);
    if (mobile) {
      // Tapping the box brings the button into view.
      await box.tap();
      await page.waitForTimeout(900);
      const [button, foot] = [await page.getByRole("button", { name: "See what could affect me" }).boundingBox(), await page.locator("#step-foot").boundingBox()];
      assert.ok(button.y + button.height <= foot.y, "the button is in view");
      assert.match(await page.locator("#step-foot").innerText(), /See who it reached/);
    }
    await box.fill("I sell flowers in Geelong");
    // On a phone the bottom button takes over once something is typed, and there is only one of it.
    if (mobile) assert.equal(await page.locator("#step-foot").innerText(), "See what could affect me");
    await page.getByRole("button", { name: "See what could affect me" }).click();
    await page.waitForSelector(".brief.about", { timeout: 20000 });
    assert.equal(new URL(page.url()).pathname, "/footprint");
    // The result says "AI services". Names and numbers are under "How this works" and "Calls", which start closed.
    await unfold(page);
    const said = await page.locator(".brief.about").innerText();
    assert.match(said, /AI services/);
    assert.doesNotMatch(said, /miner|#\d{4}/i);
    assert.deepEqual([sent.length, sent[0].text, sent[0].domain], [1, "I sell flowers in Geelong", undefined]);
    // Before there is an answer the map is Australia alone, examples only fill the box, and the form is in plain words.
    await page.goto(`${base}/footprint`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("What you do").waitFor();
    await page.waitForTimeout(900);
    assert.equal(await page.getByRole("button", { name: "Show what I depend on" }).count(), 1);
    if (mobile) {
      assert.ok(await page.locator("#step-foot").getByRole("button", { name: "Show what I depend on" }).isVisible(), "the bottom button asks");
      assert.ok((await page.locator("#step-foot").getByRole("link", { name: "Back to current hacks" }).boundingBox()).height < 60, "back is a small link");
    }
    assert.equal(await page.locator(".stage .node:not(.leaving)").count(), 0, "no company is on the map");
    const examples = page.locator(".examples button");
    assert.equal(await examples.count(), 3);
    await examples.nth(1).click();
    assert.equal(await page.getByLabel("What you do").inputValue(), await examples.nth(1).textContent());
    assert.equal(sent.length, 1, "an example asks nothing by itself");
    const form = await page.locator(".panel.left").innerText();
    assert.match(form, /two outside AI services, so leave out names and anything private\. It's free for you, up to 6 times a day\. All visitors share a daily total, so it can run out\./);
    assert.doesNotMatch(form, /miners|#6763|DNS|test USDC/i);
    // A power cut with no sites chosen says what to do.
    await page.goto(`${base}/detonate`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("What fails").selectOption("grid:nsw1");
    await page.getByRole("button", { name: "Run simulation" }).click();
    await page.getByText("Choose where you operate to see your own sites.").waitFor({ timeout: 45000 });
    assert.equal(await page.locator(".brief.sim .stats").count(), 0);
    // The bank that was affected comes before banks that only might have been.
    await page.keyboard.press("Control+k");
    await page.locator("#palette input").fill("which banks were affected");
    await page.waitForFunction(() => /where it began/.test(document.querySelector(".pal-item small")?.textContent || ""), null, { timeout: 30000 });
    assert.deepEqual(errors, [], `first visit ${w}: ${errors.join("; ")}`);
    await ctx.close();
  }
  // Sources on a phone with the panel at half height: once the map is still, no name is drawn over another.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${base}/providers?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
    await settle(page);
    await page.locator(".sheet-grip").press("ArrowUp");
    await page.waitForFunction(() => document.querySelector("#sheet").dataset.snap === "half");
    await page.waitForTimeout(2500);
    const names = await page.evaluate(() => [...document.querySelectorAll(".stage .node:not(.label-off):not(.leaving) .label")].map((l) => ({ text: l.textContent, ...l.getBoundingClientRect().toJSON() })));
    const over = names.flatMap((a, i) => names.slice(i + 1).filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3).map((b) => `${a.text} over ${b.text}`));
    assert.deepEqual(over, []);
    assert.ok(names.some((n) => n.text === "Woolworths Group"), "the company the map is about is named");
    await ctx.close();
  }
  // On a phone the result is below the form. Waiting, failing and a single answer all have to be seen.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let next, held;
    // Each answer waits until the journey lets it go. Letting it go before the request has arrived works too.
    const reply = (kind) => {
      next = kind;
      let open;
      held = new Promise((r) => (open = r));
      return () => open();
    };
    await page.route("**/api/situation", async (r) => {
      const kind = next, wait = held;
      const body = r.request().postDataJSON();
      await wait;
      if (kind === "offline") return r.abort();
      if (kind === "failed") return r.fulfill({ status: 502, json: { ok: false } });
      if (kind === "unclear") return r.fulfill({ status: 422, json: { ok: false, limited: "Cascade could not tell what you do from those words." } });
      if (kind === "limited") return r.fulfill({ status: 429, json: { ok: false, limited: "You have used your 6 runs of your own situation for today." } });
      return r.fulfill({ json: situationReply(body, kind === "one") });
    });
    await page.route("**/api/situation?*", (r) => r.fulfill({ json: { ok: false } }));
    const status = page.locator("#ask-status");
    // Really on screen: the thing at its middle is the message, not something over it or below the fold.
    const seen = () =>
      page.waitForFunction(() => {
        const box = document.querySelector("#ask-status");
        const r = box.getBoundingClientRect();
        return !box.hidden && r.height > 0 && r.bottom <= document.querySelector("#step-foot").getBoundingClientRect().top && box.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }, null, { timeout: 10000 });
    const ask = async (kind, words) => {
      const send = reply(kind);
      await page.getByLabel("What you do").fill(words);
      await page.locator("#step-foot").getByRole("button", { name: "Show what I depend on" }).tap();
      await seen();
      return send;
    };
    await page.goto(`${base}/footprint`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("What you do").waitFor();
    // Slow.
    let send = await ask("good", "I run a car dealership in Brisbane");
    assert.match(await status.innerText(), /Asking two AI services/);
    assert.ok(await page.locator("#step-foot").getByRole("button", { name: "Asking" }).isDisabled());
    await page.locator("#scroll").evaluate((n) => (n.scrollTop = n.scrollHeight));
    await seen();
    send();
    await page.waitForSelector(".brief.about");
    assert.ok(await status.isHidden());
    // What is relied on, then who relies on the person, then what has happened, then the incident routes.
    await unfold(page);
    const titles = await page.locator(".brief.about .sec-title").allInnerTexts();
    const at = (t) => titles.findIndex((x) => x.toLowerCase() === t.toLowerCase());
    assert.ok(at("What you rely on") === 0, titles.join(" | "));
    assert.ok(at("What you rely on") < at("Who relies on you") && at("Who relies on you") < at("What has happened") && at("What has happened") < at("Could this reach you?"), titles.join(" | "));
    assert.match(await page.locator(".brief.about").innerText(), /Suggested by AI, not checked: National Australia Bank/);
    // Words that describe nothing: it says so, keeps them, and does not offer to ask the same again.
    (await ask("unclear", "asdf qwerty nothing"))();
    await status.getByText("could not tell what you do").waitFor();
    await seen();
    assert.equal(await status.getByRole("button", { name: "Try again" }).count(), 0);
    assert.equal(await page.getByLabel("What you do").inputValue(), "asdf qwerty nothing");
    // Failed, then tried again.
    for (const [kind, words, said] of [["failed", "I am a dentist in Perth", /Neither AI service gave an answer that could be read/], ["offline", "I move freight in Melbourne", /The request did not get through/]]) {
      (await ask(kind, words))();
      await status.getByRole("button", { name: "Try again" }).waitFor();
      await seen();
      assert.match(await status.innerText(), said);
      assert.equal(await page.locator(".brief.about").count(), 0, "no older result is left under an error");
      send = reply("good");
      await status.getByRole("button", { name: "Try again" }).tap();
      await seen();
      send();
      await page.waitForSelector(".brief.about");
      assert.ok(await status.isHidden());
    }
    // Refused for the day: the reason is shown and nothing offers to try again.
    (await ask("limited", "I cut hair in Hobart"))();
    await status.getByText("You have used your 6 runs").waitFor();
    await seen();
    assert.equal(await status.getByRole("button").count(), 0);
    // One answer.
    (await ask("one", "I bake bread in Adelaide"))();
    await page.waitForSelector(".brief.about");
    assert.match(await page.locator(".brief.about > .notice").innerText(), /Only one of the two AI services/);
    // The box on the home page does the same.
    await page.goto(`${base}/live`, { waitUntil: "domcontentloaded" });
    send = reply("good");
    await page.getByLabel("Tell us what you do").fill("I sell flowers in Geelong");
    await page.locator("#step-foot").getByRole("button", { name: "See what could affect me" }).tap();
    await seen();
    send();
    await page.waitForSelector(".brief.about");
    // Simulate: the contract box is folded away, an example fills in the choices, and the wait and failure are seen.
    let release;
    const simulated = new Promise((done) => (release = done));
    await page.route("**/api/detonate", async (r) => {
      if (r.request().method() !== "POST") return r.continue();
      await simulated;
      await r.fulfill({ status: 502, json: { ok: false } });
    });
    await page.goto(`${base}/detonate`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("What fails").waitFor();
    assert.equal(await page.getByLabel("Contract terms").isVisible(), false);
    assert.equal(await page.locator(".contract-terms summary").innerText(), "Have a contract? Check what you'd be owed (optional)");
    assert.equal(await page.locator(".panel.left .examples button").count(), 5);
    await page.getByRole("button", { name: "Port of Melbourne closes for a month" }).tap();
    assert.equal(await page.getByLabel("What fails").inputValue(), "infra:port-of-melbourne");
    assert.deepEqual(await page.locator('.panel.left .segment .seg[aria-pressed="true"]').filter({ hasText: /30 days|Worst/ }).allInnerTexts(), ["30 days", "Worst"]);
    await page.getByRole("button", { name: "Run simulation" }).tap();
    await seen();
    assert.match(await status.innerText(), /Running the simulation/);
    release();
    await status.getByRole("button", { name: "Try again" }).waitFor();
    await seen();
    assert.match(await status.innerText(), /The simulation could not be run/);
    // Money: the food figure is inside the group figure, and earnings are never added to sales.
    await page.goto(`${base}/money?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
    await page.locator(".amount-card").first().waitFor();
    const money = await page.locator("#right").innerText();
    assert.match(money, /\$180M in lost sales/);
    assert.match(money, /\$10M to \$20M/);
    assert.match(money, /not added together/);
    assert.doesNotMatch(money.replace(/\$200M for each week/, ""), /\$(190|195|200|320|330|340)M/);
    // The amount says which days it covers, and each name that may gain links to the report that named it.
    assert.match(money, /This covers 8 to 13 December only\. Anything lost after that is not in it\. On 23 Dec, Craig Woolford, MST Marquee, put it at about \$200M for each week/);
    assert.ok(await page.locator(".may-gain a[href^='https://']").count(), "the report that names who may gain is linked");
    assert.match(money, /Woolworths Group shares\s+3 Dec to \d+ Dec\. The market as a whole/);
    assert.equal(await page.locator(".amount-card", { hasText: /\$140M/ }).count(), 0);
    assert.deepEqual(errors, [], `phone waiting: ${errors.join("; ")}`);
    await ctx.close();
  }
  // On a short phone nothing is drawn under the "overseas" button, and tapping a company's name opens it.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${base}/affected?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
    await page.locator(".beyond:not([hidden])").waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
    const under = await page.evaluate(() => {
      const b = document.querySelector(".beyond").getBoundingClientRect();
      const hit = (r) => r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
      return [...document.querySelectorAll("g.node")].filter((n) => [n.querySelector("circle"), n.classList.contains("label-off") ? null : n.querySelector(".label")].some((p) => p && hit(p.getBoundingClientRect()))).map((n) => n.textContent.trim());
    });
    assert.deepEqual(under, [], "no company is behind the overseas button");
    const amazon = page.locator("g.node", { has: page.locator(".label", { hasText: "Amazon" }) }).first();
    const name = await amazon.locator((await amazon.evaluate((n) => n.classList.contains("label-off"))) ? "circle" : ".label").first().boundingBox();
    await page.touchscreen.tap(name.x + name.width / 2, name.y + name.height / 2);
    await page.locator("#right").getByRole("heading", { name: "Amazon", exact: true }).waitFor({ timeout: 10000 });
    await ctx.close();
  }
  // On a phone, Simulate's smallest panel shows its what-if heading and cases whole (Kelly), tapping the grip goes
  // back round to it (Kelly), and the hop buttons are big enough to tap (onchaindc).
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${base}/detonate?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
    const cases = page.locator("#scroll").getByRole("button", { name: "Baseline" }).first();
    await cases.waitFor({ timeout: 30000 });
    await page.waitForTimeout(800);
    const snap = () => page.locator("#sheet").getAttribute("data-snap");
    const hidden = () => page.evaluate(() => {
      const shown = document.querySelector("#scroll").getBoundingClientRect().bottom;
      const title = [...document.querySelectorAll("#scroll .sec-title, #scroll h2, #scroll h3")].find((e) => /goes on$/.test(e.textContent.trim()));
      const cases = [...document.querySelectorAll("#scroll .segment button")].filter((e) => /case$|^Baseline$/.test(e.textContent.trim())).slice(0, 3);
      if (!title || cases.length !== 3) return ["not found"];
      return [title, ...cases].filter((e) => e.getBoundingClientRect().bottom > shown + 0.5).map((e) => e.textContent.trim());
    });
    assert.equal(await snap(), "peek");
    assert.deepEqual(await hidden(), [], "the heading and the three cases are whole above the footer");
    const seen = [];
    for (let i = 0; i < 3; i++) {
      const grip = await page.getByRole("button", { name: "Resize panel" }).boundingBox();
      await page.touchscreen.tap(grip.x + grip.width / 2, grip.y + grip.height / 2);
      await page.waitForTimeout(400);
      seen.push(await snap());
    }
    assert.deepEqual(seen, ["half", "full", "peek"]);
    await page.getByText("Map options").tap();
    for (const b of await page.locator(".depth-btn").all()) {
      const { width, height } = await b.boundingBox();
      assert.ok(width >= 44 && height >= 44, `a hop button is ${width} by ${height}`);
    }
    await ctx.close();
  }
  // A day the list of notices could not be read is said on the pages it could leave short.
  {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.route("**/api/signals", (r) => r.fulfill({ json: { ok: true, lastRun: "2026-12-29T05:53:06.061Z", indexRead: false, events: [] } }));
    for (const path of ["affected", "replay"]) {
      await page.goto(`${base}/${path}?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
      await page.getByText("could not open Woolworths' list of notices").waitFor({ timeout: 30000 });
    }
    // An answer that arrives late adds the note and rebuilds nothing: what the reader opened stays open.
    let release;
    const held = new Promise((r) => (release = r));
    await page.unroute("**/api/signals");
    await page.route("**/api/signals", async (r) => (await held, r.fulfill({ json: { ok: true, lastRun: "2026-12-29T05:53:06.061Z", indexRead: false, events: [] } })));
    await page.goto(`${base}/affected?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
    const box = page.locator("#right details").first();
    await box.locator("summary").first().click();
    release();
    await page.getByText("could not open Woolworths' list of notices").waitFor({ timeout: 30000 });
    assert.equal(await box.evaluate((d) => d.open), true, "a late answer does not close what was opened");
    await ctx.close();
  }
  // A browser that kept a Footprint profile with a sector must still load the app.
  {
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => localStorage.setItem("cascade-footprint-v3", JSON.stringify({ sociSectors: ["food-grocery"], suppliers: ["Inghams"] })));
    const page = await ctx.newPage();
    if (process.env.CASCADE_OFFLINE === "1") await page.route("https://**/*", (route) => route.abort());
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/live", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    assert.deepEqual(errors, [], "a saved sector does not stop the app");
    await settle(page);
    await ctx.close();
  }
  // A Footprint route is exposure: "your organisation" is never drawn with a consequence order.
  {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    if (process.env.CASCADE_OFFLINE === "1") await page.route("https://**/*", (route) => route.abort());
    await page.goto(base + "/footprint", { waitUntil: "domcontentloaded" });
    await page.locator("details.known summary").click();
    const box = page.locator('input[aria-label="Suppliers and providers"]');
    await box.fill("Inghams");
    await box.dispatchEvent("change");
    await page.getByRole("button", { name: "Find my exposure" }).click();
    const you = page.locator('.stage .node[data-id="you"]:not(.leaving)');
    await you.waitFor({ state: "attached", timeout: 45000 });
    assert.match(await you.getAttribute("aria-label"), /Possible exposure/);
    assert.doesNotMatch(await you.getAttribute("aria-label"), /from the hack/);
    await ctx.close();
  }
  // Every incident's own pages, and coming to My situation from one of them.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    if (process.env.CASCADE_OFFLINE === "1") await page.route("https://**/*", (route) => route.abort());
    for (const { incidentId } of loadCascades())
      for (const path of ["affected", "money", "replay", "providers"]) {
        await page.goto(`${base}/${path}?id=${incidentId}`, { waitUntil: "domcontentloaded" });
        await page.locator("#right .brief").first().waitFor({ state: "attached", timeout: 30000 });
      }
    await page.goto(`${base}/affected?id=au-woolworths-dc`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "How could this affect me?" }).click();
    await page.getByText("You came here from the Woolworths").waitFor();
    await page.waitForTimeout(500);
    await ctx.close();
  }
  // Simulate and the Affected page agree on every map: what a case counts and what it says it leaves out add up to the
  // number on the Affected page, Worst counts them all, and nothing extra is said when nothing is left out.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    if (process.env.CASCADE_OFFLINE === "1") await page.route("https://**/*", (route) => route.abort());
    const number = (word) => {
      const i = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"].indexOf(word);
      return i < 0 ? Number(word) : i;
    };
    const maps = loadCascades().map((g) => g.incidentId);
    assert.equal(maps.length, 9, "all nine maps are compared");
    const lines = {};
    for (const id of maps) {
      await page.goto(`${base}/affected?id=${id}`, { waitUntil: "domcontentloaded" });
      const head = await page.locator("#right .brief h1").first().textContent({ timeout: 30000 });
      const total = /^No one else is confirmed affected/.test(head) ? 0 : number(/^(\w+) (?:other was|others were) affected/.exec(head)?.[1]);
      assert.ok(Number.isInteger(total), `${id}: ${head}`);
      await page.goto(`${base}/detonate?id=${id}`, { waitUntil: "domcontentloaded" });
      for (const label of ["Best case", "Baseline", "Worst case"]) {
        await page.locator(".scenario-box").getByRole("button", { name: label, exact: true }).click({ timeout: 30000 });
        const said = await page.locator(".scenario-box .segment ~ p").allTextContents();
        const count = said.find((t) => / as affected: |^No one else is confirmed affected\.$/.test(t));
        const counted = count.startsWith("No one else") ? 0 : number(count.split(" ")[0]);
        const line = await page.locator(".scenario-box .case-split").allTextContents();
        lines[`${id} ${label}`] = line[0] || null;
        if (label === "Worst case") assert.equal(counted, total, `${id}: Worst case counts everyone on the Affected page`);
        if (!line.length) {
          assert.equal(counted, total, `${id}, ${label}: a smaller count is explained`);
          continue;
        }
        const parts = [...line[0].matchAll(/(?:^|\. )(\w+)(?: more)? (?:is|are|rests?) /g)].map((m) => number(m[1]));
        assert.equal(parts.reduce((a, b) => a + b, 0), total, `${id}, ${label}: ${line[0]}`);
        if (label === "Worst case") assert.match(line[0], /and this case includes (it|them)\.$/, id);
        else {
          assert.match(line[0], /so this case leaves (it|them) out\.$/, id);
          assert.equal(parts.length > 1 ? parts[0] : 0, counted, `${id}, ${label}: ${line[0]}`);
          assert.ok(counted < total, `${id}, ${label}: nothing is left out, so nothing extra is said`);
        }
      }
    }
    assert.equal(lines["au-yotpo-retail Baseline"], "Three are confirmed or named by a source. 20 more rest only on news reports, so this case leaves them out.");
    assert.equal(lines["au-yotpo-retail Worst case"], "Three are confirmed or named by a source. 20 more rest only on news reports, and this case includes them.");
    assert.equal(lines["au-woolworths-dc Best case"], "Two are confirmed or named by a source. One more rests only on an estimate by a named source, so this case leaves it out.");
    for (const key of ["au-woolworths-dc Baseline", "au-woolworths-dc Worst case", "au-home-affairs Baseline"]) assert.equal(lines[key], null, key);
    await ctx.close();
  }
  assert.deepEqual([...printed], [], "no page prints null, undefined or NaN");
  console.log("Headless Chrome E2E (4 viewports x 2 themes x 9 routes, guided steps, CSP, axe, journeys, reduced motion): ALL PASSED");
} finally {
  await browser.close();
  srv.close();
}
