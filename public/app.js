// SPDX-License-Identifier: Apache-2.0
// Changed in the community continuation, December 2026. See CHANGES.md.
// Telegraph Cascade. One persistent map with one panel beside it. Five steps lead through a hack (what happened, who it
// reached, what it cost, who says so, what could follow); Replay, My situation, Forecast scores and Developers are tools.
import { $, el, div, span, btn, icon, link, modal, toast, request, getStorage, save, date, details, json, source } from "./ui.js";
import { SIM_EXAMPLES, needsSites, answer, groups, tenantsOf, lengthOf, recoveryWords } from "./simulate.js";
import { createStage } from "./stage.js";
import { CASES, furtherBack, startCase, tidy, allCases, workOut, caseMap } from "./cases.js";
import { createSheet } from "./sheet.js";
import { createTide } from "./tide.js";
import { STEPS, stepOf, inWords, head, nameOf, affectedHead, incidentOn, incidentsApart, affectedLists, moneyHead, amountCards, providersHead, weeklyCard, furtherCards, providerRows, sharedServices, reached } from "./steps.js";
import { whatNext, providerComparison } from "./insight.js";
import { find, examples } from "./find.js";
import { inShort, nearShort, nextSteps, tell, follow, watchWords, capitalNote } from "./next.js";
import { ripplePanel, newRipple } from "./ripple-panel.js";
import { rippleMap, aiName } from "./ripples.js";
import { reportPanel } from "./report-panel.js";
import { STATUS, KINDS, projectAsOf, forecastsAsOf, stats as cascadeStats, diff, audM, range, applyStanding, companyNames, quoteCounts, VISITOR_SITUATIONS, regulator } from "./core.js";
import { badge, chip, stat, section, nodeInspector, moneyLedger, callCard, callRoute, routeSummary, questionRow, evidenceItem, verificationLine } from "./panels.js";

const seed = window.CASCADE_SEED || { incidents: [], calibration: { metrics: {}, ledger: [] }, mcpEvidence: { mcp_investigations: [] } };
const ROUTES = {
  ...Object.fromEntries(STEPS.map((s) => [s.route, { title: s.title, icon: s.icon, step: true }])),
  replay: { title: "Replay by date", icon: "replay" },
  footprint: { title: "My situation", icon: "pin" },
  calibration: { title: "Forecast scores", icon: "pulse" },
  developers: { title: "For developers", icon: "book" },
};
// Sector names as in section 8D of the Security of Critical Infrastructure Act 2018; ids match api/_lib/soci.js.
const SOCI_CHOICES = [["communications", "Communications"], ["data-cloud", "Data storage or processing"], ["financial", "Financial services and markets"], ["water", "Water and sewerage"], ["energy", "Energy"], ["health", "Health care and medical"], ["research", "Higher education and research"], ["food-grocery", "Food and grocery"], ["transport", "Transport"], ["space", "Space technology"], ["defence", "Defence industry"]];
const SOCI_URL = "https://www.legislation.gov.au/C2018A00029/latest/text";
const state = {
  route: "live",
  index: null,
  incidentId: null,
  cascade: null,
  selected: null,
  scenario: "baseline",
  asOf: null,
  maxDepth: null,
  playing: null,
  detonate: { target: null, hours: 168, scenario: "baseline", result: null, day: null, targets: null, contract: "", backup: "" },
  footprint: { input: normaliseProfile(getStorage("cascade-footprint-v3", {})), result: null, route: null, about: { text: "", domain: "", answers: {}, result: null, error: null, busy: false, run: 0, ripple: null, opened: new Set() } },
  live: { running: false, events: [], source: null },
  step: "live",
  mapOptions: false,
};
// Stored profiles come from this browser only; anything malformed is reset rather than trusted.
function normaliseProfile(p) {
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").map((x) => x.slice(0, 80)).slice(0, 20) : []);
  const text = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  return { orgName: text(p?.orgName, 80), domain: text(p?.domain, 120), suppliers: list(p?.suppliers), customers: list(p?.customers), sociSectors: list(p?.sociSectors).filter((s) => SOCI_CHOICES.some(([id]) => id === s)), states: list(p?.states).filter((s) => /^(NSW|VIC|QLD|WA|SA|TAS|ACT|NT)$/.test(s)), industries: list(p?.industries), gridDate: /^\d{4}-\d{2}-\d{2}$/.test(p?.gridDate || "") ? p.gridDate : "" };
}
const app = $("#app");
const left = $("#left");
const right = $("#right");
const timeline = $("#timeline");
// The part of the screen the map can use: everything not covered by the header, panels, sheet or timeline.
function insets() {
  const W = innerWidth,
    H = innerHeight;
  const shown = (e) => e && !e.hidden && getComputedStyle(e).display !== "none" && getComputedStyle(e).opacity !== "0";
  const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
  const out = { top: 14, left: 14, right: 14, bottom: 14 };
  if (window.matchMedia("(max-width: 899px)").matches) {
    const sh = box("#sheet");
    if (sh && sh.left > W * 0.3) out.right = W - sh.left + 10;
    else if (sh) out.bottom = H - sh.top + 10;
  } else {
    const sh = box("#sheet");
    if (sh) out.left = sh.right + 14;
    const ui = box("#map-ui .tool-group");
    if (ui && ui.height) out.bottom = H - ui.top + 8;
  }
  const t = box("#timeline");
  if (shown($("#timeline")) && t && t.height) out.bottom = Math.max(out.bottom, H - t.top + 8);
  return out;
}
const stage = createStage($("#stage-host"), {
  onSelect: (id) => select(id),
  onBackground: () => state.selected && select(null),
  insets,
});
const sheet = createSheet($("#sheet"), $("#sheet-head"), { onSnap: () => stage.fit(null, { ms: 400 }) });
const tide = createTide($("#tide"));
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- routing ----------
function routeFromPath() {
  const p = location.pathname.replace(/^\/+|\/+$/g, "") || "live";
  return ROUTES[p] ? p : "live";
}
// The first step is the list of hacks, so its links name none: a /live link that does name one was made to open that hack.
function href(route, id = state.incidentId) {
  if (route === "live") return "/live";
  return `/${route}${id ? `?id=${encodeURIComponent(id)}` : ""}`;
}
function routeLink(route, ...kids) {
  const a = link(href(route), ...kids);
  a.dataset.route = route;
  return a;
}
function go(route, { id = state.incidentId, replace = false } = {}) {
  const url = href(route, id);
  history[replace ? "replaceState" : "pushState"](null, "", url);
  return boot({ keepCascade: id === state.incidentId });
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[data-route]");
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  go(a.dataset.route, { id: a.dataset.id || state.incidentId });
});
addEventListener("popstate", () => boot({ keepCascade: true }));

// ---------- the rail: five steps, then the tools ----------
const TOOLS = ["replay", "footprint", "calibration", "developers"];
// One word under each icon of the phone's bar. The full name stays what the link is called.
const SHORT = { live: "Hacks", affected: "Affected", money: "Loss", providers: "Sources", detonate: "Simulate", footprint: "Me" };
const short = (word) => {
  const s = span("rail-short", word);
  s.setAttribute("aria-hidden", "true");
  return s;
};
function buildRail() {
  const item = (k) => {
    const a = routeLink(k, icon(ROUTES[k].icon, 20), span("rail-word", ROUTES[k].title), SHORT[k] ? short(SHORT[k]) : null);
    a.className = "rail-item";
    return a;
  };
  const search = btn("rail-item", "Search", palette, icon("search", 20), span("rail-word", "Search"));
  search.id = "search-btn";
  const theme = btn("rail-item", "Dark theme", () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem("cascade-theme", t);
    } catch {}
    sync();
  }, span("rail-ico"), span("rail-word", "Dark theme"));
  theme.id = "theme-toggle";
  const sync = () => {
    const dark = document.documentElement.dataset.theme === "dark";
    theme.setAttribute("aria-pressed", String(dark));
    theme.firstChild.replaceChildren(icon(dark ? "sun" : "moon", 20));
  };
  sync();
  const net = div("rail-item net");
  net.id = "net";
  const menu = btn("rail-item menu-btn", "More", () => setMenu(!document.body.classList.contains("menu-open")), icon("menu", 20), short("More"));
  menu.id = "menu-btn";
  menu.setAttribute("aria-label", "More");
  menu.setAttribute("aria-expanded", "false");
  // On a computer the menu opens and closes only with this button, and the choice is kept.
  const pin = btn("rail-item rail-pin", "Open menu", () => setRail(!document.documentElement.classList.contains("rail-open"), true), icon("menu", 20), span("rail-word", "Close menu"));
  pin.id = "rail-pin";
  const home = routeLink("live", icon("layers", 26), span("rail-word", "Cascade"));
  home.className = "rail-item brand";
  home.setAttribute("aria-label", "Telegraph Cascade home");
  const mineItem = item("footprint");
  mineItem.classList.add("rail-mine");
  const steps = div("rail-steps", span("rail-mark"), ...STEPS.map((s) => item(s.route)), mineItem);
  const tools = div("rail-tools", search, ...TOOLS.map(item), div("rail-gap"), theme, net);
  const tip = span("rail-tip");
  tip.setAttribute("aria-hidden", "true");
  $("#rail").replaceChildren(pin, home, steps, tools, menu, tip);
  nameIcons($("#rail"), tip);
  setRail(document.documentElement.classList.contains("rail-open"));
}
function setRail(open, chosen = false) {
  document.documentElement.classList.toggle("rail-open", open);
  const pin = $("#rail-pin");
  pin.setAttribute("aria-expanded", String(open));
  pin.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  // A closed menu shows icons only, so each says its name on hover.
  for (const e of document.querySelectorAll("#rail .rail-item:not(.menu-btn, .net)")) open ? e.removeAttribute("title") : (e.title = e === pin ? "Open menu" : e.querySelector(".rail-word")?.textContent || "");
  if (!chosen) return;
  try {
    localStorage.setItem("cascade-menu", open ? "open" : "closed");
  } catch {}
  setTimeout(() => stage.fit(null, { ms: 400 }), reduced() ? 0 : 340);
}
// On phones the bar has room for icons only, so touching, hovering or focusing one shows its name above it.
function nameIcons(rail, tip) {
  let timer = 0;
  const show = (e) => {
    const item = e.target.closest(".rail-steps .rail-item, .menu-btn");
    clearTimeout(timer);
    if (!item) return tip.classList.remove("on");
    tip.textContent = item.id === "menu-btn" ? "More" : ROUTES[item.dataset.route].title;
    const [bar, box, half] = [rail.getBoundingClientRect(), item.getBoundingClientRect(), tip.offsetWidth / 2];
    const middle = box.x + box.width / 2 - bar.x;
    tip.style.left = `${Math.max(half + 8, Math.min(bar.width - half - 8, middle))}px`;
    tip.classList.add("on");
  };
  const hide = (wait) => {
    clearTimeout(timer);
    timer = setTimeout(() => tip.classList.remove("on"), wait);
  };
  rail.addEventListener("pointerdown", show);
  rail.addEventListener("pointerover", show);
  rail.addEventListener("focusin", (e) => e.target.matches(":focus-visible") && show(e));
  rail.addEventListener("focusout", () => hide(0));
  // After a touch the name stays a moment, long enough to read.
  for (const end of ["pointerup", "pointercancel", "pointerleave"]) rail.addEventListener(end, (e) => hide(e.pointerType === "mouse" ? (end === "pointerleave" ? 0 : 1400) : 1400));
  // Holding an icon to read its name should not open the browser's link menu over it.
  rail.addEventListener("contextmenu", (e) => matchMedia("(max-width: 899px)").matches && e.target.closest(".rail-steps, .menu-btn") && e.preventDefault());
}
function setMenu(open) {
  document.body.classList.toggle("menu-open", open);
  $("#menu-btn").setAttribute("aria-expanded", String(open));
}
function updateRail() {
  setMenu(false);
  for (const a of document.querySelectorAll("#rail a[data-route]")) {
    a.href = href(a.dataset.route);
    if (a.classList.contains("brand")) continue;
    if (a.dataset.route === state.route) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  const i = stepOf(state.route);
  const mark = document.querySelector(".rail-mark");
  mark.hidden = i < 0;
  mark.style.setProperty("--i", String(Math.max(0, i)));
}
// The one button that always says what comes next. On a tool page it leads back to the step you came from.
// On a phone, where the visitor is asking about themselves, the button asks, and it takes over from the one in the form.
const phone = matchMedia("(max-width: 899px)");
phone.addEventListener("change", () => renderFoot());
function renderFoot() {
  const i = stepOf(state.route);
  const foot = $("#step-foot");
  // On a tool page on a wide screen the way back ends the guide, where it can't hide a button or an open list.
  if (i < 0 && !phone.matches) $("#scroll").append(foot);
  else $(".sheet-body .credit").before(foot);
  const asks = (label, inForm) => {
    const text = state.footprint.about.busy ? "Asking\u2026" : label;
    const b = btn("next", text, () => $(inForm)?.click(), text);
    b.disabled = state.footprint.about.busy;
    return b;
  };
  if (phone.matches && state.route === "footprint") {
    const back = STEPS[stepOf(state.step)];
    const small = nextLink(back.route, `Back to ${back.title.toLowerCase()}`);
    small.className = "back-link";
    return foot.replaceChildren(small, asks("Show what I depend on", ".about-go"));
  }
  if (phone.matches && state.route === "live" && !state.selected && $(".ask-home textarea")?.value.trim())
    return foot.replaceChildren(asks("See what could affect me", ".ask-home .btn"));
  if (i < 0) {
    const back = STEPS[stepOf(state.step)];
    const small = nextLink(back.route, `Back to ${back.title.toLowerCase()}`);
    small.className = "back-link";
    return foot.replaceChildren(small);
  }
  const dots = div("step-dots", ...STEPS.map((_, k) => el("i", k === i ? "on" : "")));
  dots.setAttribute("role", "img");
  dots.setAttribute("aria-label", `Step ${i + 1} of ${STEPS.length}`);
  foot.replaceChildren(dots, nextLink(STEPS[(i + 1) % STEPS.length].route, STEPS[i].next));
}
function nextLink(route, text) {
  const a = routeLink(route, text);
  a.className = "next";
  return a;
}
// What the dot says comes from the server. Until it answers, or while the saved copy is on screen, nothing is claimed.
let feedEpoch = null;
function netStatus() {
  const n = $("#net");
  const mode = state.index?.transport === "snapshot" ? null : state.index?.transport;
  const [tone, label, title] = !mode
    ? ["", "Checking", "Waiting for the server to say how it sends its calls."]
    : throughTelegraph()
      ? [" ok", "Calls go through Telegraph", "New calls from this server go through Telegraph. Each call says how it went; saved maps keep how they were made."]
      : mode === "direct-endpoint"
        ? [" warn", "Calls go straight to miners", "No Telegraph key is configured on this server, so each miner is asked directly, not through Telegraph. Each call says how it went."]
        : [" warn", "New calls are off", "This server is not set up to make new calls. Saved maps keep how they were made."];
  n.replaceChildren(span("rail-ico", span(`dot${tone}`)), span("rail-word", span("", label), feedEpoch ? el("small", "", `Epoch ${feedEpoch}`) : null));
  n.title = title;
}

// Say "through Telegraph" only when this server's calls go through it.
function throughTelegraph() {
  return !!state.index?.transport?.startsWith("telegraph");
}

// ---------- map controls, legend ----------
function mapUi() {
  const ui = $("#map-ui");
  const layout = btn("tool", "Switch layout", () => {
    stage.setLayout(stage.layout === "geo" ? "rings" : "geo");
    mapUi();
  }, icon(stage.layout === "geo" ? "rings" : "map", 16), span("", stage.layout === "geo" ? "Rings" : "Map"));
  layout.title = stage.layout === "geo" ? "Arrange by steps from the hack" : "Arrange by location";
  const layerBtn = (name, label, ico) => {
    const b = btn("tool", label, () => {
      stage.setLayer(name, !stage.layers[name]);
      mapUi();
      if (name === "infrastructure") paint({ fit: false });
    }, icon(ico, 15), span("", label));
    b.setAttribute("aria-pressed", String(!!stage.layers[name]));
    b.setAttribute("aria-label", label);
    return b;
  };
  const possible = (current()?.nodes || []).filter((n) => n.standing === "possible");
  const allShown = stage.layers.exposure === true || (stage.layers.exposure == null && possible.every((n) => (n.linkSteps ?? 1) <= 1));
  const exposure = btn("tool", `Show possible exposure (${possible.length})`, () => {
    stage.setLayer("exposure", !allShown);
    mapUi();
  }, icon("question", 15), span("", `Show possible exposure (${possible.length})`));
  exposure.setAttribute("aria-pressed", String(allShown));
  // Phones hide the words, so the button keeps its name here.
  exposure.setAttribute("aria-label", `Show possible exposure (${possible.length})`);
  const depthBtns = [
    { val: null, text: "All", aria: "All hops" },
    { val: 1, text: "1", aria: "H1 hops only" },
    { val: 2, text: "2", aria: "H2 max hops" },
    { val: 3, text: "3", aria: "H3 max hops" },
  ].map((d) => {
    const b = btn("tool depth-btn", d.aria, () => {
      state.maxDepth = d.val;
      const g = current();
      if (g) applyDim(g);
      mapUi();
    }, span("", d.text));
    b.setAttribute("aria-pressed", String(state.maxDepth === d.val));
    b.setAttribute("aria-label", d.aria);
    return b;
  });
  // A modelled map has no geography: its layout is fixed and the saved-map options do not apply.
  const options = mine()
    ? null
    : details(
        "Map options",
        div("tool-group", layout, layerBtn("infrastructure", "Online services", "cloud")),
        possible.length ? div("tool-group", exposure) : null,
        div("depth-line", el("small", "", "Steps from the hack"), div("tool-group depth-group", ...depthBtns)),
      );
  if (options) {
    options.className = "legend map-options";
    options.open = state.mapOptions;
    options.ontoggle = () => (state.mapOptions = options.open);
    options.querySelector("summary").replaceChildren(icon("filter", 14), span("", "Map options"));
  }
  ui.replaceChildren(
    div("tool-group", btn("tool icon-only", "Zoom in", () => stage.zoom(1.5), icon("plus", 16)), btn("tool icon-only", "Zoom out", () => stage.zoom(1 / 1.5), icon("minus", 16)), btn("tool icon-only", "Show the whole cascade", () => stage.fitAll(), icon("reset", 16))),
    ...(options ? [options] : []),
    legend(),
  );
}
function legend() {
    const item = (cls, text) => span(`lg ${cls}`, el("i"), text);
  const box = details(
    "Key",
    div("lg-grid", item("o-0", "Origin"), item("o-1", "1 step away"), item("o-2", "2 steps"), item("o-3", "3 steps"), item("o-4", "4 or more")),
    div("lg-grid", item("st-confirmed", "Confirmed"), item("st-stated", "Named in disclosure"), item("st-estimated", "Estimate"), item("st-documented", "Documented link, effect unknown"), item("st-observed", "Observed (market, DNS)"), item("st-possible", "Possible exposure: relationship only"), item("st-simulated", "Simulation")),
    div("lg-grid", item("shape-circle", "Organisation"), item("shape-sector", "Group or sector"), item("shape-market", "Shareholders"), item("shape-provider", "Provider"), item("unplaced", "Location not known, drawn near the company that links it")),
    el("small", "muted", "Halo size shows a quantified amount: red for losses, green for estimated gains. Moving dashes show the direction consequences travel. Lines are relationships, not freight routes. Companies sit at their head office, which is not always where the effect was felt. Cascade follows Australian incidents only."),
  );
  box.className = "legend";
  const summary = box.querySelector("summary");
  summary.replaceChildren(...[icon("info", 14), span("", "What the marks mean")]);
  return box;
}

// ---------- data ----------
async function loadIndex() {
  if (state.index) return state.index;
  try {
    state.index = await request("/api/cascade", null, 12000);
  } catch {
    const i = await request("/data/cascades/index.json", null, 8000).catch(() => ({ cascades: [] }));
    state.index = {
      transport: "snapshot",
      incidents: seed.incidents.map((x) => ({ ...x, ...(i.cascades.find((c) => c.id === x.id) || {}) })),
      discovered: [],
      capabilities: [],
      gaps: [],
    };
    askAgain();
  }
  netStatus();
  return state.index;
}
// The saved copy is on screen because the server did not answer. Ask again, and take its answer when it comes.
function askAgain(waits = [3, 10, 30, 60]) {
  if (!waits.length) return;
  setTimeout(
    () =>
      request("/api/cascade", null, 20000)
        .then((index) => {
          state.index = index;
          netStatus();
        })
        .catch(() => askAgain(waits.slice(1))),
    waits[0] * 1000,
  );
}
const cache = new Map();
async function loadCascade(id) {
  if (cache.has(id)) return cache.get(id);
  let g;
  try {
    g = await request(`/api/cascade?id=${encodeURIComponent(id)}`, null, 15000);
  } catch {
    g = companyNames(await request(`/data/cascades/${encodeURIComponent(id)}.json`, null, 15000));
  }
  cache.set(id, g);
  return g;
}
const incidentMeta = (id) => seed.incidents.find((i) => i.id === id) || state.index?.incidents.find((i) => i.id === id) || null;

// ---------- painting ----------
// The Simulate step keeps the real map until a simulation has been run.
const simulating = () => state.route === "detonate" && !!state.detonate.result;
// A case worked out for your own situation, or a modelled switch between providers, takes the map while it is open.
const mine = () => (state.route === "footprint" && state.footprint.about.result && (state.footprint.about.cases || state.footprint.about.ripple?.model)) || null;
// On My situation, until there is something of the visitor's own to draw, the map is Australia alone.
const BLANK = { incidentId: "blank", nodes: [], links: [], findings: [] };
function current() {
  if (simulating()) return state.detonate.result;
  if (mine()) {
    const a = state.footprint.about;
    return a.cases ? caseMap(a.result, a.cases) : rippleMap(a.result, a.ripple.route, a.ripple.g, a.ripple.inputs, a.ripple.days[a.ripple.case]);
  }
  if (state.route === "footprint" && !state.footprint.route) return BLANK;
  let g = state.cascade;
  if (!g) return null;
  if (state.asOf) g = projectAsOf(g, state.asOf);
  if (state.route === "footprint" && state.footprint.route?.incidentId === g.incidentId) g = withYou(g, state.footprint.route);
  return g;
}
function withYou(g, r) {
  if (!r.via) return g;
  // A route is exposure: you are drawn faint as possible, with no consequence order.
  const you = { id: "you", name: r.route === "suggested" || !state.footprint.result ? "You" : state.footprint.result?.self?.name || "Your organisation", kind: "organisation", status: "unknown", standing: "possible", depth: null, linkSteps: 1, tags: ["you"], place: r.place || null };
  return { ...g, nodes: [...g.nodes, you], links: [...g.links, { id: "l_you", from: r.via, to: "you", kind: r.route === "shared provider" ? "infrastructure" : "dependency", status: r.route === "suggested" ? "unknown" : r.route === "shared provider" ? "observed" : "documented", standing: "possible", relation: r.statement }] };
}
// Shading only where the organisation's own dated notices name an affected area (projected to the replay date).
function regionsFor(g) {
  if (!g || simulating()) return [];
  return [...new Set((g.findings || []).filter((f) => f.kind === "geography").flatMap((f) => f.regions || []))];
}
function paint({ fit = true, reveal = true, redraw = false } = {}) {
  const g = current();
  if (app.dataset.route !== state.route) {
    app.dataset.route = state.route;
    sheet.refit();
  }
  app.classList.toggle("doc-mode", ["calibration", "developers"].includes(state.route));
  stage.setLayer("money", state.route === "money");
  if (g) {
    // The map a live run produced names every node, until another incident or view is opened.
    stage.setLayer("names", !simulating() && !mine() && !state.asOf && state.live.named === state.incidentId);
    // A modelled map is cheap to rebuild and its labels carry the figures, so it redraws on every change.
    stage.render(g, { simulation: simulating() || !!mine(), fitView: fit, reveal, redraw: redraw || !!g.mine });
    stage.setRegions(regionsFor(g));
    stage.setRegions(simulating() ? g.regions || [] : [], "simulated");
    // Where only a state is known, the state itself is marked, before any route is picked too.
    const said = state.route === "footprint" ? (state.footprint.route?.place || state.footprint.about.result?.place) : null;
    const areas = [said, ...g.nodes.filter((n) => n.depth !== 0).map((n) => n.place)].map((p) => (p && p.lat == null ? p.area : null));
    stage.setRegions(areas.filter(Boolean), "yours");
    applyDim(g);
    if (state.selected && g.nodes.some((n) => n.id === state.selected)) stage.select(state.selected, { focus: false });
  }
  mapUi();
}
function scenarioKeep(g, scenario = state.scenario) {
  if (state.route !== "detonate" || simulating() || scenario === "worst") return null;
  // Possible exposure is already drawn faint and is never counted, so a scenario does not dim it further.
  const keep = new Set(g.nodes.filter((n) => n.standing === "possible" || n.depth === 0 || n.kind === "provider" || n.kind === "market" || ["confirmed", "stated", "origin", "observed"].includes(n.status) || (scenario === "baseline" && n.status === "estimated")).map((n) => n.id));
  return keep;
}
function depthAllowed(g, keep) {
  if (state.maxDepth == null) return keep;
  const maxD = state.maxDepth;
  const allow = new Set();
  for (const n of g.nodes) {
    if (keep && !keep.has(n.id)) continue;
    if (n.depth === 0) {
      allow.add(n.id);
    } else if (n.standing === "possible") {
      if ((n.linkSteps ?? 1) <= maxD) allow.add(n.id);
    } else if (n.depth != null) {
      if (n.depth <= maxD) allow.add(n.id);
    }
  }
  for (const n of g.nodes) {
    if (keep && !keep.has(n.id)) continue;
    if (n.kind === "market" || n.kind === "provider") {
      const linked = g.links.some((l) => (l.to === n.id && allow.has(l.from)) || (l.from === n.id && allow.has(l.to)));
      if (linked) allow.add(n.id);
    }
  }
  return allow;
}
function applyDim(g) {
  // A modelled map keeps every node lit: saved-map dim rules do not apply to it.
  if (mine()) return stage.dim(null);
  let keep = null;
  if (state.route === "money") {
    keep = new Set(g.nodes.filter((n) => n.depth === 0 || n.kind === "market" || (n.money || []).length || (n.tags || []).includes("possible beneficiary")).map((n) => n.id));
  } else if (simulating() && state.detonate.day != null) {
    keep = new Set(g.nodes.filter((n) => n.depth === 0 || (n.exposedFromDay ?? 0) <= state.detonate.day).map((n) => n.id));
  } else {
    keep = scenarioKeep(g);
  }
  stage.dim(depthAllowed(g, keep));
}

function select(id, { focus = true } = {}) {
  // The map of a case has nothing on record behind it, so pressing something only lights up its links.
  if (mine()) return stage.select(id, { focus });
  state.selected = id;
  const picked = current()?.nodes.find((n) => n.id === id);
  if (picked?.standing === "possible" && (picked.linkSteps ?? 1) > 1 && stage.layers.exposure !== true) {
    stage.setLayer("exposure", true);
    mapUi();
  }
  const u = new URL(location.href);
  if (id) u.searchParams.set("node", id);
  else u.searchParams.delete("node");
  history.replaceState(null, "", u);
  stage.select(id, { focus });
  renderRight();
  if (id) sheet.open("half");
}

// ---------- the first half of the panel: the list of hacks, or the form of a tool ----------
function renderLeft() {
  const r = state.route;
  if (r === "detonate") return detonateControls();
  if (r === "footprint") return footprintForm();
  if (r === "live") return incidentList();
  left.replaceChildren();
}
const clock = (at) => new Date(at).toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit", hour12: false });
const updated = (at) => `Map updated ${date(at)}, ${clock(at)}`;
function incidentList() {
  const row = (i) => {
    const meta = incidentMeta(i.id) || i;
    const n = i.stats?.affected || 0;
    const ico = i.discovered ? "spark" : meta.icon || "cloud";
    const a = link(
      href("affected", i.id),
      span(`org-ico ${ico}`, icon(ico, 18)),
      span("case-copy", el("strong", "", i.organisation), span("muted", meta.title || i.title), span("case-meta", i.discovered ? chip("Found by the monitor", "tg") : span(`status ${meta.status}`, el("i"), meta.status), el("time", "", date(meta.updatedAt || i.updatedAt))), i.generatedAt ? el("small", "muted case-age", updated(i.generatedAt)) : null),
      span(`case-hit ${n ? "" : "muted"}`, n ? `${n} affected` : "None confirmed"),
    );
    a.className = "case";
    a.dataset.route = "affected";
    a.dataset.id = i.id;
    if (i.id === state.incidentId) a.setAttribute("aria-current", "true");
    return a;
  };
  const disc = (state.index?.discovered || []).filter((c) => c.status !== "investigated");
  left.replaceChildren(
    askHere(),
    div("brief-head hacks-head", el("h2", "", "Which hack do you want to follow?"), el("p", "lead", "Cascade shows who else gets hurt when one Australian company is hacked or knocked offline. Pick one to start.")),
    div("case-list", ...(state.index?.incidents || []).map(row)),
    disc.length
      ? section(
          "Discovered by the monitor",
          ...disc.slice(0, 6).map((c) =>
            div("case discovered", span("org-ico", icon("spark", 16)), span("case-copy", el("strong", "", c.organisation), span("muted", c.title), span("case-meta", chip("ASX notice"), el("time", "", date(c.start)))), c.notice?.url ? link(c.notice.url, icon("external", 13)) : null),
          ),
        )
      : div("discover-note", icon("spark", 15), el("small", "", `The monitor reads Australian cyber headlines, ${throughTelegraph() ? "through Telegraph" : "asked at the miner's own endpoint"}, and adds an incident when the company's own ASX notice confirms it.`)),
  );
}

// ---------- the second half of the panel: the step itself, or the company you selected ----------
// The ledger grows with the daily job, so it is read from the server; the baked copy is the fallback.
let ledgerRead;
// The day the daily job last could not open Woolworths' list of notices, or null.
let listMissed = null;
function readLedger() {
  return (ledgerRead ??= request("/api/signals", null, 12000)
    .then((r) => {
      listMissed = r.indexRead === false && r.lastRun ? r.lastRun : null;
      if (r.calibration) seed.calibration = r.calibration;
      if (["calibration", "replay", "providers"].includes(state.route)) renderRight();
    })
    .catch(() => (ledgerRead = null)));
}
// Only Woolworths' list is read this way, so only its pages can be short of a notice because of it.
// It fills itself in when the answer arrives, so nothing the reader has opened is rebuilt under them.
function listNote(g) {
  if (g.incidentId !== "au-woolworths-dc") return null;
  const note = el("p", "notice");
  note.hidden = true;
  readLedger().then(() => {
    if (!listMissed) return;
    note.textContent = `On ${date(listMissed, true)} the daily check could not open Woolworths' list of notices, so a newer notice from Woolworths may be missing here.`;
    note.hidden = false;
  });
  return note;
}
function renderRight() {
  const g = current();
  const r = state.route;
  if (["calibration", "replay", "providers"].includes(r)) readLedger();
  let body;
  if (r === "calibration") body = calibrationDoc();
  else if (r === "developers") body = developersDoc();
  else if (!g) body = div("loading", span("spinner"), el("p", "muted", "Loading the cascade…"));
  else if (state.selected && !mine() && g.nodes.some((n) => n.id === state.selected))
    body = nodeInspector(g, state.selected, { onPick: (id) => select(id), onClose: () => select(null) });
  else if (r === "detonate") body = simulating() ? detonateBrief(g) : div("brief");
  else if (r === "money") body = moneyBrief(g);
  else if (r === "footprint") body = footprintBrief(g);
  else if (r === "replay") body = replayBrief(g);
  else if (r === "providers") body = providersBrief(g);
  else body = affectedBrief(g);
  right.replaceChildren(body || el("p", "notice", "Nothing to show."));
  // The tools with a form show it above the result; the first step is the list alone, until a company is selected.
  $("#sheet").dataset.show = state.selected ? "right" : ["detonate", "footprint"].includes(r) ? "both" : r === "live" ? "left" : "right";
  // Go back to the top only when something else is shown, not when a choice redraws the same step.
  const now = [r, state.incidentId, state.selected].join("|");
  if (now !== shownNow) $("#scroll").scrollTop = 0;
  shownNow = now;
  drawStatus();
  renderFoot();
}
let shownNow = "";

// What is being waited for, or why it did not come, pinned to the top of the panel. On a phone the result is below the
// form and out of sight, so this is where the visitor learns that something is happening.
function drawStatus() {
  const a = state.footprint.about;
  const f = state.footprint;
  const d = state.detonate;
  const about = state.route === "footprint" && !state.selected;
  const sim = state.route === "detonate" && !state.selected;
  const wait =
    about && a.busy ? "Asking two AI services what this relies on. It can take up to 30 seconds."
    : about && f.checking ? "Tracing routes through every cascade\u2026"
    : sim && d.busy ? "Running the simulation\u2026"
    : null;
  const failed =
    about && a.error ? [a.error, a.final ? null : runAbout]
    : about && f.checkError ? [f.checkError.why, f.checkError.final ? null : runFootprint]
    : sim && d.error ? [d.error.why, d.error.final ? null : runDetonate]
    : null;
  const box = $("#ask-status");
  box.hidden = !wait && !failed;
  box.replaceChildren(...[
    wait ? div("row", span("spinner"), el("p", "", wait)) : null,
    failed ? el("p", "", failed[0]) : null,
    failed?.[1] ? btn("btn primary", "Try again", failed[1], "Try again") : null,
  ].filter(Boolean));
  left.querySelector(".about-go")?.toggleAttribute("disabled", !!a.busy);
  left.querySelector(".sim-go")?.toggleAttribute("disabled", !!d.busy);
}
// Why a request failed, in plain words. A refusal for a limit says its own reason, and trying again would not help.
const whyFailed = (e, other) =>
  e.limited || e.reason || (e.name === "TimeoutError" ? "This took too long, so it was stopped." : e instanceof TypeError ? "The request did not get through. Check your internet connection." : other);
// Closes the keyboard and raises the sheet, so the message at the top is in view.
function showWaiting() {
  if (phone.matches) document.activeElement?.blur?.();
  drawStatus();
  sheet.open("half");
}

// Handlers behind the "Could this reach you?" section on your own situation. All ripple state lives in
// state.footprint.about.ripple, in memory only; picking a route loads the saved incident through the cache.
function rippleCtx() {
  const a = state.footprint.about;
  const close = () => {
    a.ripple = null;
    stage.select(null);
    paint();
    renderRight();
  };
  const pick = async (route, model) => {
    a.cases = null;
    a.ripple = newRipple(route);
    const rip = a.ripple;
    state.footprint.route = null;
    stage.select(null);
    renderRight();
    try {
      // The path view opens only once the map it walks is in hand; the what-if model follows after.
      rip.g = route.incidentId === state.incidentId && state.cascade ? state.cascade : await loadCascade(route.incidentId);
    } catch {
      toast(`The saved map for ${route.origin || "that incident"} could not be loaded.`);
      if (a.ripple === rip && state.route === "footprint") close();
      return;
    }
    if (a.ripple !== rip || state.route !== "footprint") return;
    rip.model = model;
    paint();
    renderRight();
  };
  return {
    incidentId: state.incidentId,
    ripple: a.ripple,
    missed: a.result?.coverage?.missed || 0,
    incomplete: !!a.result?.coverage?.incomplete,
    pick: (route) => pick(route, false),
    model: (route) => pick(route, true),
    async viewMap(route) {
      const at = $("#scroll").scrollTop;
      const r = a.result;
      state.footprint.route = { incidentId: route.incidentId, via: route.node, viaName: route.name, route: "suggested", place: r.place, statement: `Possible connection via ${route.name}; not verified` };
      a.ripple = null;
      a.cases = null;
      if (route.incidentId !== state.incidentId) await openIncident(route.incidentId);
      paint();
      renderRight();
      stage.select("you");
      $("#scroll").scrollTop = at;
    },
    showPath() {
      if (!a.ripple) return;
      a.ripple.model = false;
      paint();
      renderRight();
    },
    changed() {
      paint({ fit: false });
    },
    close,
  };
}

function affectedBrief(g) {
  const meta = incidentMeta(g.incidentId) || {};
  const s = g.stats || cascadeStats(g);
  const checks = quoteCounts(g.findings || []).priceCrossChecks;
  const facts = div(
    "row wrap",
    meta.status ? span(`status ${meta.status}`, el("i"), meta.status) : null,
    meta.severity ? chip(`${meta.severity} priority`, meta.severity) : null,
    g.seed?.start || meta.reportedAt ? chip(`${meta.events?.length > 1 ? "First reported" : "Reported"} ${date(g.seed?.start || meta.reportedAt, true)}`) : null,
    g.generatedAt ? el("small", "muted map-age", updated(g.generatedAt)) : null,
  );
  const intro = affectedHead(g, meta);
  intro.append(facts);
  return div(
    "brief",
    intro,
    listNote(g),
    incidentsApart(g, meta),
    btn("btn outline", "How could this affect me?", async () => {
      // The note lands on the your-situation step.
      state.footprint.context = { id: g.incidentId, name: nameOf(g) };
      await go("footprint");
      left.querySelector("textarea")?.focus();
    }, icon("target", 15), "How could this affect me?"),
    ...affectedLists(g, (id) => select(id)),
    sinceLastVisit(g),
    reportPanel(g, throughTelegraph()),
    details(
      "How Cascade knows this",
      div("stats", stat("Quotes checked", String(s.verifiedQuotes ?? 0), "found again on the cited page"), stat("Amounts", String(s.quantified || 0), "with a source")),
      // Counted from the findings, not the saved totals: older maps counted a price that shares its feeds with the closes.
      checks ? el("small", "muted", `${checks} share price ${checks === 1 ? "cross-check is" : "cross-checks are"} counted separately from quotes.`) : null,
      statusBar(g),
      section("Strongest evidence", ...topFindings(g).map(findingCard)),
      stillUnknown(g),
      openQuestions(g),
      leftOutSection(g),
      gapsSection(),
    ),
  );
}
function providersBrief(g) {
  return div("brief", providersHead(g), weeklyCard(g, (id) => select(id)), furtherCards(g, (id) => select(id)), whatNext(g, seed.calibration?.ledger, scoresLink()), providerComparison(g, state.index?.capabilities), sharedServices(g, (id) => select(id)), providerRows(g, state.index?.capabilities), liveControls(g));
}
function scoresLink() {
  const a = routeLink("calibration", "See how every forecast has done");
  a.className = "inline-link";
  return a;
}
function noneAffected(s) {
  if (s.affected || !s.possible) return null;
  return el("p", "notice", `No source yet says another organisation was affected. The ${s.possible} shown faint and dashed are documented relationships only.`);
}
function statusBar(g) {
  const counts = Object.keys(STATUS)
    .map((k) => [k, g.nodes.filter((n) => n.status === k && n.depth !== 0 && n.standing !== "possible" && !regulator(n)).length])
    .filter(([, v]) => v);
  const total = counts.reduce((a, [, v]) => a + v, 0) || 1;
  return div(
    "status-bar",
    div("bar", ...counts.map(([k, v]) => {
      const i = el("i", `st-${k}`);
      i.style.flex = String(v / total);
      i.title = `${STATUS[k].label}: ${v}`;
      return i;
    })),
    div("bar-legend", ...counts.map(([k, v]) => span(`lg st-${k}`, el("i"), `${v} ${STATUS[k].label.toLowerCase()}`))),
  );
}
function topFindings(g) {
  const rank = { effect: 0, demand: 1, disclosure: 2, dependency: 3, market: 4, geography: 5, infrastructure: 6 };
  return g.findings
    .filter((f) => !["lead", "method"].includes(f.kind))
    .sort((a, b) => (STATUS[a.status]?.rank ?? 9) - (STATUS[b.status]?.rank ?? 9) || (rank[a.kind] ?? 9) - (rank[b.kind] ?? 9))
    .slice(0, 6);
}
function findingCard(f) {
  const node = current()?.nodes.find((n) => n.id === f.subject);
  return btn(
    "finding action",
    `Open ${node?.name || "finding"}`,
    () => node && select(node.id),
    div("row", badge(f.status), f.publishedAt ? el("time", "mono", date(f.publishedAt, true)) : null),
    el("p", "", f.statement.length > 220 ? f.statement.slice(0, 218) + "…" : f.statement),
    f.verification ? verificationLine(f.verification) : null,
  );
}
// The server works these out from the map. The saved copy used when it cannot be reached has none.
function stillUnknown(g) {
  if (!g.stillUnknown?.length) return null;
  return section("What we still don't know", ...g.stillUnknown.map((q) => div("unknown", icon("question", 14), span("", q))));
}
// What a run did not get to before its call, money or time limit.
function leftOutSection(g) {
  const out = g.questions.filter((q) => q.status === "deferred");
  if (!out.length) return null;
  return section(`Left out of the last run · ${out.length}`, el("p", "muted", "The run reached its limit first."), ...out.slice(0, 6).map((q) => div("unknown", icon("question", 14), span("", q.text))), out.length > 6 ? el("small", "muted", `${out.length - 6} more in the API`) : null);
}
function openQuestions(g) {
  const open = g.questions.filter((q) => q.status === "open");
  if (!open.length) return null;
  return section(`Open questions · ${open.length}`, ...open.slice(0, 6).map((q) => div("unknown", icon("question", 14), span("", q.text))), open.length > 6 ? el("small", "muted", `${open.length - 6} more in the API`) : null);
}
function gapsSection() {
  const gaps = state.index?.gaps || [];
  if (!gaps.length) return null;
  return details("Intelligence Cascade still needs", ...gaps.map((x) => div("gap", el("strong", "", x.capability), el("small", "", x.why), el("small", "muted", `Intent: ${x.intent}`))));
}
function sinceLastVisit(g) {
  const key = `cascade-seen:${g.incidentId}`;
  const prev = getStorage(key, null);
  const snap = { version: g.version, at: new Date().toISOString(), nodes: g.nodes.map((n) => [n.id, n.status, n.name]), findings: g.findings.map((f) => f.key) };
  addEventListener("pagehide", () => save(key, snap), { once: true });
  if (!prev || prev.version === g.version) {
    if (!prev) save(key, snap);
    return prev ? el("p", "since muted", `No change since your last visit (${date(prev.at, true)}).`) : null;
  }
  const d = diff({ version: prev.version, nodes: prev.nodes.map(([id, status, name]) => ({ id, status, name })), links: [], findings: prev.findings.map((k) => ({ key: k })) }, g);
  return section(
    `Since your last visit · ${date(prev.at, true)}`,
    d.addedNodes.length ? el("p", "", `${d.addedNodes.length} new: ${d.addedNodes.slice(0, 5).map((id) => g.nodes.find((n) => n.id === id)?.name).join(", ")}`) : null,
    ...d.statusChanges.slice(0, 5).map((c) => el("p", "", `${c.name}: ${STATUS[c.from]?.label || c.from} → ${STATUS[c.to]?.label || c.to}`)),
    d.newFindings.length ? el("small", "muted", `${d.newFindings.length} new findings`) : null,
  );
}

// Live outlook: confirmed facts never change; scenarios change which unconfirmed consequences are counted.
function scenarioPanel(g) {
  const rate = g.findings.find((f) => f.kind === "demand" && /per week|every week/i.test((f.evidence || [])[0]?.quote || "") && f.subject === g.origin);
  const weekly = rate ? (g.nodes.find((n) => n.id === g.origin)?.money || []).find((m) => m.findingId === rate.id) : null;
  const H = { best: { weeks: 1, label: "Best case" }, baseline: { weeks: 4, label: "Baseline" }, worst: { weeks: 13, label: "Worst case" } };
  const countFor = (k) => {
    const keep = scenarioKeep(g, k);
    return reached(g).filter((n) => !keep || keep.has(n.id)).length;
  };
  const counted = countFor(state.scenario);
  const same = Object.keys(H).filter((k) => k !== state.scenario && countFor(k) === counted);
  // What still differs when two scenarios count the same: the rule, how deep it reaches, and the weeks assumed.
  const consequences = reached(g);
  const have = (status) => consequences.filter((n) => n.status === status).length;
  const rules = {
    best: "Counts what a source confirms or states.",
    baseline: `Also counts named-source estimates: ${have("estimated") || "none"} on this map.`,
    worst: `Also counts news reports nobody has verified: ${have("reported") || "none"} on this map.`,
  };
  const deepest = (k) => {
    const keep = scenarioKeep(g, k);
    return Math.max(0, ...consequences.filter((n) => !keep || keep.has(n.id)).map((n) => n.depth));
  };
  // Why this count can differ from the Affected page's: what this case leaves out, or what only Worst takes in.
  const split = () => {
    const keep = scenarioKeep(g, state.scenario);
    const aside = consequences.filter((n) => (keep ? !keep.has(n.id) : n.status === "reported"));
    if (!aside.length) return null;
    const rest = consequences.filter((n) => !aside.includes(n));
    const [estimates, news] = ["estimated", "reported"].map((s) => aside.filter((n) => n.status === s).length);
    const on = estimates + news < aside.length ? null : !estimates ? "news reports" : news ? "estimates or news reports" : estimates === 1 ? "an estimate by a named source" : "estimates by a named source";
    const sourced = rest.length ? `${inWords(rest.length)} ${rest.length === 1 ? "is" : "are"} ${rest.some((n) => n.status === "estimated") ? "confirmed, named by a source or estimated by one" : "confirmed or named by a source"}. ` : "";
    const many = `${inWords(aside.length)}${rest.length ? " more" : ""}`;
    const them = aside.length === 1 ? "it" : "them";
    const why = on ? `${aside.length === 1 ? "rests" : "rest"} only on ${on}` : `${aside.length === 1 ? "is" : "are"} not confirmed or named by a source`;
    return el("p", "case-split", `${sourced}${many} ${why}, ${keep ? `so this case leaves ${them} out` : `and this case includes ${them}`}.`);
  };
  const seg = div(
    "segment",
    ...Object.entries(H).map(([k, v]) => {
      const b = btn("seg", v.label, () => {
        state.scenario = k;
        applyDim(current());
        drawScenario();
        tide.surge();
      }, v.label);
      b.setAttribute("aria-pressed", String(state.scenario === k));
      return b;
    }),
  );
  seg.style.setProperty("--i", String(["best", "baseline", "worst"].indexOf(state.scenario)));
  const h = H[state.scenario];
  return section(
    `If the trouble at ${nameOf(g)} goes on`,
    seg,
    weekly
      ? div("amount-card what-if", span("amount-big", audM(weekly.low * h.weeks)), el("p", "", `More lost sales if it lasts ${h.weeks} more week${h.weeks > 1 ? "s" : ""}, at ${audM(weekly.low)} a week.`))
      : el("p", "notice", "No source gives a weekly loss for this one, so there is no amount to show."),
    el("p", "", counted ? `${inWords(counted)} ${counted === 1 ? "company or group counts" : "companies or groups count"} as affected: ${{ best: "only those a source confirms or names", baseline: "those a source confirms or names, plus estimates by a named source", worst: "those a source confirms or names, plus estimates and news reports nobody has verified" }[state.scenario]}.` : "No one else is confirmed affected."),
    split(),
    details("What each case counts",
    same.length
      ? el("p", "muted", same.length === 2 ? `All three cases count the same here (${counted}).` : `${H[state.scenario].label} and ${H[same[0]].label} count the same here (${counted}).`)
      : null,
    ...(same.length
      ? Object.keys(H)
          .filter((k) => k === state.scenario || same.includes(k))
          .map((k) =>
            div(
              "differs",
              el("strong", "", H[k].label),
              el("small", "muted", `${rules[k]} ${deepest(k) ? `Reaches ${deepest(k)} step${deepest(k) > 1 ? "s" : ""} away.` : "Reaches nobody else."}${weekly ? ` ${H[k].weeks} more week${H[k].weeks > 1 ? "s" : ""}: ${audM(weekly.low * H[k].weeks)} more lost sales.` : ""}`),
            ),
          )
      : []),
    el(
      "small",
      "muted",
      weekly
        ? `Assumption, not a forecast: online services stay down ${h.weeks} more week${h.weeks > 1 ? "s" : ""}. The weekly rate is ${weekly.estimatedBy || "an analyst"}'s estimate (${weekly.evidence?.publisher || "source"}). This changes once the company says when services will be back. Nobody has worked out how likely it is.`
        : "The case changes which unconfirmed effects are counted. Confirmed facts stay the same. Nobody has worked out how likely each case is.",
    )),
    weekly ? el("small", "muted", "A what-if, not a forecast.") : null,
  );
}

// ---------- live investigation over server-sent events ----------
function liveControls(g) {
  const meta = incidentMeta(g.incidentId);
  const calls = g.calls || [];
  const running = state.live.running;
  const b = btn("btn primary", running ? "Investigating" : "Investigate now", runLive, icon(running ? "refresh" : "radio", 16), running ? "Investigating…" : throughTelegraph() ? "Investigate now through Telegraph" : "Investigate now", icon("arrow", 15));
  b.disabled = running || !meta;
  return section(
    "Ask them again",
    el("p", "muted", `${g.stats?.questions ?? g.questions.length} questions, ${routeSummary(calls)}. Last run ${date(g.generatedAt, true)} ${new Date(g.generatedAt).toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit" })}. Map version ${g.version}.`),
    state.live.notice && state.live.noticeFor === g.incidentId ? el("p", "notice run-notice", state.live.notice) : null,
    b,
    state.live.events.length ? streamFeed() : null,
    calls.length ? details(`All calls · ${calls.length}`, ...calls.slice(0, 100).map(callCard)) : null,
    details(`All questions · ${g.questions.length}`, ...g.questions.slice(0, 60).map((q) => questionRow(q, new Map(calls.map((c) => [c.id, c]))))),
  );
}
function streamFeed() {
  return div(
    "stream",
    ...state.live.events
      .slice(-40)
      .reverse()
      .map((e) => div(`ev ev-${e.type}`, span("mono", new Date(e.at).toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit", second: "2-digit" })), span("", e.text))),
  );
}
function runLive() {
  if (state.live.running || !state.incidentId) return;
  const id = state.incidentId;
  state.live = { running: true, events: [], source: null };
  const working = { ...state.cascade, nodes: [...state.cascade.nodes.filter((n) => n.depth === 0)], links: [], findings: [], questions: [], calls: [] };
  let timer = null;
  let done = false;
  // A repaint still waiting must not draw the half-built map over the result.
  const stop = () => {
    done = true;
    clearTimeout(timer);
  };
  const repaint = () => {
    if (done || timer) return;
    timer = setTimeout(() => {
      timer = null;
      if (state.incidentId !== id) return;
      // The map drawn during a run applies the same rule to what has arrived so far.
      const seen = applyStanding(working);
      state.cascade = companyNames({ ...working, ...seen, stats: cascadeStats({ ...seen, findings: working.findings }) });
      paint({ fit: false });
      if (!state.selected) renderRight();
    }, 260);
  };
  const log = (type, text) => {
    state.live.events.push({ type, at: new Date().toISOString(), text });
    const feed = right.querySelector(".stream");
    if (feed) feed.replaceWith(streamFeed());
  };
  renderRight();
  const es = new EventSource(`/api/cascade?id=${encodeURIComponent(id)}&live=1`);
  state.live.source = es;
  es.addEventListener("hello", (m) => log("hello", `Connected. Transport: ${JSON.parse(m.data).transport}`));
  es.addEventListener("question", (m) => {
    const { question } = JSON.parse(m.data);
    working.questions.push(question);
    log("question", question.text);
    stage.pulseNode(question.about);
  });
  es.addEventListener("call", (m) => {
    const { call } = JSON.parse(m.data);
    working.calls.push(call);
    log("call", `${call.miner?.slug || call.provider} · ${callRoute(call)[0]} · ${call.latencyMs} ms${call.ok ? "" : " · " + call.error}`);
  });
  es.addEventListener("node", (m) => {
    const { node } = JSON.parse(m.data);
    if (!working.nodes.some((n) => n.id === node.id)) working.nodes.push({ ...node, depth: node.depth ?? 1 });
    repaint();
  });
  es.addEventListener("node-update", (m) => {
    const { node } = JSON.parse(m.data);
    const i = working.nodes.findIndex((n) => n.id === node.id);
    if (i >= 0) working.nodes[i] = { ...working.nodes[i], ...node, depth: working.nodes[i].depth };
    repaint();
  });
  es.addEventListener("link", (m) => {
    const { link: l } = JSON.parse(m.data);
    working.links.push(l);
    const target = working.nodes.find((n) => n.id === l.to);
    const from = working.nodes.find((n) => n.id === l.from);
    if (target && from && (target.depth == null || target.depth > (from.depth ?? 0) + 1 || target.depth === 1)) target.depth = Math.min(target.depth ?? 99, (from.depth ?? 0) + 1);
    repaint();
  });
  es.addEventListener("finding", (m) => {
    const { finding } = JSON.parse(m.data);
    working.findings.push(finding);
    if (finding.kind !== "lead") log("finding", finding.statement.slice(0, 140));
  });
  es.addEventListener("result", (m) => {
    const result = JSON.parse(m.data);
    const { change, kept, limited } = result;
    // Without a map in the answer, the one already on screen stays.
    const graph = result.graph || cache.get(id);
    es.close();
    stop();
    state.live.running = false;
    if (kept || limited) {
      const shown = graph ? ` Showing the map saved on ${date(graph.generatedAt, true)}.` : "";
      state.live.notice = limited ? `${limited}${shown}` : `This run was not saved. ${kept}${shown}`;
      state.live.noticeFor = id;
      log("error", state.live.notice);
    }
    if (!graph) return renderRight();
    cache.set(id, graph);
    state.live.named = id;
    const row = state.index?.incidents.find((i) => i.id === id);
    if (row) Object.assign(row, { stats: graph.stats, version: graph.version, generatedAt: graph.generatedAt });
    if (state.incidentId === id) {
      state.cascade = graph;
      // The incident list, the timeline and every node were drawn from the old map or the partial one.
      if (state.route === "live") renderLeft();
      renderTimeline();
      paint({ fit: true, reveal: false, redraw: true });
      renderRight();
      const added = change?.addedNodes?.length || 0;
      toast(kept || limited ? state.live.notice : change?.first ? `Investigation complete: ${graph.stats.nodes} nodes` : `Investigation complete. ${added} new, ${change?.statusChanges?.length || 0} changed, ${change?.newFindings?.length || 0} new findings.`);
    }
  });
  es.onerror = () => {
    es.close();
    stop();
    if (state.live.running) {
      state.live.running = false;
      const map = cache.get(id);
      state.live.notice = `The run did not finish.${map ? ` Showing the map saved on ${date(map.generatedAt, true)}.` : " The last saved map is shown."}`;
      state.live.noticeFor = id;
      log("error", state.live.notice);
      if (state.incidentId === id) state.cascade = map || state.cascade;
      paint({ fit: false });
      renderRight();
    }
  };
}

// ---------- replay ----------
function replayBrief(g) {
  const meta = incidentMeta(g.incidentId) || {};
  const steps = (meta.replaySteps || []).filter((s) => !state.asOf || s.at <= state.asOf);
  const rows = forecastsAsOf((seed.calibration?.ledger || []).filter((r) => r.incidentId === g.incidentId), state.asOf);
  const ledger = rows.filter((r) => r.kind !== "asx-price");
  const shares = rows.filter((r) => r.kind === "asx-price");
  const lastIssue = ledger.at(-1)?.issuedAt;
  const s = g.stats || cascadeStats(g);
  return div(
    "brief",
    head(state.asOf ? `${nameOf(g)}, as known on ${date(state.asOf, true)}` : `Replay what happened at ${nameOf(g)}`, state.asOf ? "Only what was published by that day is shown. Drag the timeline under the map to move." : "Drag the timeline under the map to see what was known on each day."),
    div("stats", stat("Affected", String(s.affected ?? 0), s.affected ? `up to ${s.depth} ${s.depth === 1 ? "step" : "steps"} from the hack` : null), stat("Possibly exposed", String(s.possible ?? 0)), stat("Findings", String(s.findings)), stat("Quantified", String(s.quantified))),
    noneAffected(s),
    listNote(g),
    section("Published notices", ...steps.slice().reverse().map((x) => div("finding", div("row", el("strong", "", [incidentOn(incidentMeta(g.incidentId), x.at), x.delta].filter(Boolean).join(": ")), el("time", "mono", date(x.at, true))), el("p", "", x.known), x.predicted ? el("p", "muted", `Outlook then: ${x.predicted}`) : null, source(x.source)))),
    ledger.length
      ? section(
          `Regional forecast at ${date(lastIssue, true)}`,
          div("table", ...ledger.filter((r) => r.issuedAt === lastIssue).map((r) => div("trow", span("", r.region), span("mono", `${Math.round(r.probability * 100)}%`), span("muted", r.outcome == null ? "Pending" : r.outcome ? "Gap reported" : "No gap")))),
          el("small", "muted", "Share of earlier state bulletins reporting gaps, through that day. Scored on the next full bulletin."),
        )
      : null,
    shares.length ? section("Share price forecasts", ...shares.map(shareForecast)) : null,
  );
}
function timelineDates(g) {
  const start = g?.seed?.start;
  if (!start) return null;
  const end = new Date().toISOString().slice(0, 10);
  const ticks = [...new Set((g.findings || []).map((f) => f.publishedAt).filter((d) => d && d >= start && d <= end))].sort();
  return { start, end, ticks };
}
function renderTimeline() {
  const g = state.cascade;
  const show = state.route === "replay" && g;
  timeline.hidden = !show;
  if (simulating() && state.detonate.result.nodes.some((n) => n.exposedFromDay)) return detonateTimeline();
  if (!show) return timeline.replaceChildren();
  const t = timelineDates(g);
  if (!t) return timeline.replaceChildren();
  const span0 = Date.parse(t.start),
    total = Math.max(1, Date.parse(t.end) - span0);
  const days = Math.round(total / 86400e3);
  const value = state.asOf ? Math.round((Date.parse(state.asOf) - span0) / 86400e3) : days;
  const range = el("input");
  range.type = "range";
  range.min = "0";
  range.max = String(days);
  range.value = String(value);
  range.setAttribute("aria-label", "Cascade as of date");
  const at = (v) => new Date(span0 + v * 86400e3).toISOString().slice(0, 10);
  range.setAttribute("aria-valuetext", date(at(value), true));
  const label = el("output", "mono", state.asOf ? date(state.asOf, true) : "Now");
  const setDay = (v, { fit = false } = {}) => {
    state.asOf = v >= days ? null : at(v);
    label.textContent = state.asOf ? date(state.asOf, true) : "Now";
    range.value = String(v);
    range.setAttribute("aria-valuetext", label.textContent);
    paint({ fit, reveal: false });
    renderRight();
  };
  range.oninput = () => {
    stopPlay();
    setDay(+range.value);
  };
  const play = btn("tool icon-only play", state.playing ? "Pause replay" : "Play replay", () => {
    if (state.playing) return stopPlay();
    let v = +range.value >= days ? 0 : +range.value;
    play.replaceChildren(icon("pause", 14));
    state.playing = setInterval(() => {
      v += 1;
      setDay(v);
      if (v >= days) stopPlay();
    }, reduced() ? 400 : 700);
  }, icon(state.playing ? "pause" : "play", 14));
  const ticks = div(
    "ticks",
    ...t.ticks.map((d) => {
      const i = el("i");
      i.style.left = `${((Date.parse(d) - span0) / total) * 100}%`;
      i.title = date(d, true);
      return i;
    }),
  );
  timeline.replaceChildren(
    ...[
      play,
      div("track", ticks, range, div("track-labels mono", span("", date(t.start, true)), span("", "Today"))),
      label,
      state.asOf ? btn("tool", "Return to today", () => { stopPlay(); setDay(days); renderTimeline(); }, span("", "Today")) : null,
    ].filter(Boolean),
  );
}
function stopPlay() {
  clearInterval(state.playing);
  state.playing = null;
  const p = timeline.querySelector(".play");
  if (p) p.replaceChildren(icon("play", 14));
}

// ---------- detonate ----------
async function detonateControls() {
  if (!state.detonate.targets) {
    left.replaceChildren(div("loading", span("spinner")));
    try {
      state.detonate.targets = await request("/api/detonate", null, 12000);
    } catch {
      return left.replaceChildren(el("p", "notice", "Simulations are not available right now. Try again shortly."));
    }
  }
  const t = state.detonate.targets;
  const d = state.detonate;
  if (!d.target) d.target = t.targets[0]?.id;
  const groups = { provider: "Online services many organisations use", organisation: "Companies and agencies", infrastructure: "Power grids and ports" };
  const select = el("select");
  select.setAttribute("aria-label", "What fails");
  for (const [kind, label] of Object.entries(groups)) {
    const og = el("optgroup");
    og.label = label;
    for (const x of t.targets.filter((x) => x.kind === kind)) {
      const o = el("option", "", `${x.name}${x.organisations ? ` · used by ${x.organisations} on our maps` : ""}${x.evidence ? "" : " · nothing known yet"}`);
      o.value = x.id;
      og.append(o);
    }
    select.append(og);
  }
  select.value = d.target;
  const changed = () => {
    d.error = null;
    drawStatus();
    if (d.result) selfStarts() ? runDetonate() : toast("Press Run simulation to update the result.");
  };
  select.onchange = () => {
    d.target = select.value;
    showPower();
    explain();
    changed();
  };
  // Says what the chosen case means for what was picked, before anything is run.
  const meaning = el("small", "muted case-meaning");
  const explain = () => (meaning.textContent = t.targets.find((x) => x.id === d.target)?.rules?.[d.scenario] || "");
  const seg = (items, key, label) => {
    const s = div("segment", ...items.map(([v, text], i) => {
      const b = btn("seg", text, () => {
        d[key] = v;
        s.style.setProperty("--i", String(i));
        for (const x of s.children) x.setAttribute("aria-pressed", String(x === b));
        explain();
        changed();
      }, text);
      b.setAttribute("aria-pressed", String(d[key] === v));
      return b;
    }));
    s.setAttribute("aria-label", label);
    s.style.setProperty("--i", String(items.findIndex(([v]) => v === d[key])));
    return s;
  };
  // Power grid targets ask where you operate (the same states as My situation) and how long backup power lasts.
  const f = state.footprint.input;
  const power = div("grid-inputs");
  const cost = el("small", "muted");
  const showPower = () => {
    const codes = t.targets.find((x) => x.id === d.target)?.states;
    cost.textContent = codes ? "This one is free unless you paste a contract, because nobody has to be asked." : "It asks outside services, and each run is paid for in test money, not real money, so it does not start by itself.";
    power.hidden = !codes;
    if (!codes) return power.replaceChildren();
    const chips = div("chips", ...codes.map((s) => {
      const b = btn("chip toggle", s, () => {
        f.states = f.states.includes(s) ? f.states.filter((x) => x !== s) : [...f.states, s];
        b.setAttribute("aria-pressed", String(f.states.includes(s)));
        save("cascade-footprint-v3", f);
        changed();
      }, s);
      b.setAttribute("aria-pressed", String(f.states.includes(s)));
      return b;
    }));
    const hours = el("input");
    hours.type = "number";
    hours.min = "0";
    hours.max = "720";
    hours.step = "1";
    hours.placeholder = "0";
    hours.value = d.backup;
    hours.setAttribute("aria-label", "Hours of backup power");
    hours.onchange = () => {
      const next = hours.value === "" ? "" : String(Math.min(720, Math.max(0, Math.round(+hours.value) || 0)));
      hours.value = next;
      if (next === d.backup) return;
      d.backup = next;
      changed();
    };
    power.replaceChildren(el("div", "field", span("", "Where you operate"), chips), el("label", "field", span("", "Backup power at your sites (hours)"), hours));
  };
  showPower();
  explain();
  const contract = el("textarea");
  contract.rows = 3;
  contract.maxLength = 2000;
  contract.placeholder = "Paste the part about outages: the fee, any money back, limits, and when you can leave.";
  contract.value = d.contract;
  contract.setAttribute("aria-label", "Contract terms");
  contract.onchange = () => (d.contract = contract.value);
  // An example only fills in the choices. The visitor still presses Run.
  const examples = div("examples", el("small", "muted", "Or start from an example:"), ...SIM_EXAMPLES.filter((x) => t.targets.some((y) => y.id === x.target)).map((x) => btn("chip toggle", x.label, async () => {
    Object.assign(d, { target: x.target, hours: x.hours, scenario: x.scenario, error: null });
    await detonateControls();
    drawStatus();
    toast("Filled in. Press Run simulation.");
  }, x.label)));
  const terms = details("Have a contract? Check what you'd be owed (optional)", el("label", "field", span("", "Paste the part of your contract about outages"), contract));
  terms.classList.add("contract-terms");
  terms.open = !!d.contract;
  left.replaceChildren(...[
    head("What if it goes on, or something else fails?", "Try a what-if and see who would feel it. Nothing here changes the record of a real hack."),
    scenarioBox,
    el("h2", "sec-title", "If something else fails"),
    el("p", "muted", "Pick a company, an online service, a port or a power grid. Who relies on it comes from published records. How soon they feel it comes from past cases, where there are any."),
    examples,
    el("label", "field", span("", "What fails"), select),
    power,
    el("div", "field", span("", "For how long"), seg([[24, "24 hours"], [168, "7 days"], [720, "30 days"]], "hours", "Duration")),
    el("div", "field", span("", "How bad it gets"), seg([["best", "Best"], ["baseline", "Baseline"], ["worst", "Worst"]], "scenario", "How bad it gets"), meaning),
    terms,
    btn("btn primary sim-go", "Run simulation", runDetonate, icon("bolt", 16), "Run simulation", icon("arrow", 15)),
    selfStarts() ? null : cost,
  ].filter(Boolean));
  drawScenario();
}
// The scenarios of the real hack sit above the form, and step aside while a simulation is on the map.
const scenarioBox = div("scenario-box");
function drawScenario() {
  const g = state.cascade;
  scenarioBox.replaceChildren(...[
    state.route !== "detonate" || !g ? null : simulating()
      ? btn("btn outline", "Back to the real map", () => {
          state.detonate.result = null;
          state.detonate.day = null;
          select(null);
          drawScenario();
          renderTimeline();
          paint();
        }, icon("left", 15), `Back to the ${nameOf(g)} map`)
      : scenarioPanel(g),
  ].filter(Boolean));
}
// Calls through Telegraph are paid for, so a paying server simulates only when asked.
const selfStarts = () => state.index?.transport === "direct-endpoint";
let detSeq = 0;
async function runDetonate() {
  const d = state.detonate;
  const n = ++detSeq;
  right.setAttribute("aria-busy", "true");
  Object.assign(d, { busy: true, error: null });
  showWaiting();
  // The message takes room at the top of the guide, so the period buttons are brought to just under it, whole.
  const period = left.querySelector('[aria-label="Duration"]')?.closest(".field");
  if (phone.matches && period) $("#scroll").scrollTop += period.getBoundingClientRect().top - $("#scroll").getBoundingClientRect().top - 4;
  try {
    const { result } = await request("/api/detonate", { target: d.target, durationHours: d.hours, scenario: d.scenario, contract: d.contract || "", ...(d.targets?.targets.find((x) => x.id === d.target)?.states ? { states: state.footprint.input.states, backupHours: +d.backup || 0 } : {}) }, 60000);
    if (n !== detSeq) return;
    d.busy = false;
    d.result = { ...result, incidentId: "sim:" + result.target.id, seed: { name: result.target.name } };
    d.day = result.nodes.some((x) => x.exposedFromDay) ? result.horizonDays : null;
    state.selected = null;
    renderTimeline();
    drawScenario();
    paint();
    renderRight();
    tide.surge();
    right.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
    sheet.open("half");
  } catch (e) {
    if (n !== detSeq) return;
    Object.assign(d, { busy: false, error: { why: whyFailed(e, "The simulation could not be run."), final: !!(e.limited || e.final) } });
    drawStatus();
    sheet.open("half");
  } finally {
    right.removeAttribute("aria-busy");
  }
}
function detonateTimeline() {
  const d = state.detonate;
  const max = Math.max(d.result.horizonDays, ...d.result.nodes.map((n) => n.exposedFromDay || 0));
  const r = el("input");
  r.type = "range";
  r.min = "0";
  r.max = String(Math.min(30, max));
  r.value = String(d.day ?? d.result.horizonDays);
  r.setAttribute("aria-label", "Day of the simulated disruption");
  const out = el("output", "mono", `Day ${r.value}`);
  r.oninput = () => {
    d.day = +r.value;
    out.textContent = `Day ${r.value}`;
    applyDim(d.result);
  };
  timeline.hidden = false;
  timeline.replaceChildren(span("tl-label", icon("bolt", 14), "Simulated day"), div("track", r), out);
}
// A published agreement, with what it owes at each of the three lengths.
function termCard(t) {
  return div(
    "finding",
    div("row", el("strong", "", t.covers)),
    el("p", "", `At this length: ${t.owed}.`),
    el("p", "muted", Object.entries(t.byLength).map(([length, share]) => `${length}: ${share}`).join(" · ")),
    el("small", "muted", `Public internet records show it used by ${t.seen.join(", ")}.`),
    evidenceItem({ quote: t.quote, url: t.url, publisher: t.title, publishedAt: t.updated, sourceType: `read ${date(t.readOn, true)}` }),
  );
}
// Cases that hit as many as this one, and what still differs between them.
function sameCount(g) {
  const mine = g.compare?.find((c) => c.scenario === g.scenario);
  const twins = mine ? g.compare.filter((c) => c !== mine && c.exposed === mine.exposed) : [];
  // With tenants listed, "come to 0" would read as nobody again.
  if (!twins.length || (!mine.exposed && tenantsOf(g))) return null;
  const rows = [mine, ...twins];
  const timing = (c) => (c.firstDay ? (c.firstDay === c.lastDay ? `Felt from about day ${c.firstDay}.` : `Felt between about day ${c.firstDay} and day ${c.lastDay}.`) : c.exposed && g.target?.id.startsWith("grid:") ? "Felt from the first hour." : c.exposed ? "Nothing says how soon it would be felt." : "Nobody is counted as hit.");
  const labels = rows.map((c) => c.label);
  return details(
    `Why ${labels.length > 2 ? "all three cases" : labels.join(" and ")} come to ${mine.exposed}`,
    el("p", "muted", "They count the same number, but not on the same terms."),
    ...rows.map((c) => {
      const only = c.names.filter((n) => !mine.names.includes(n));
      return div(
        "finding",
        div("row", el("strong", "", c.label)),
        el("p", "", c.rule),
        el("small", "muted", timing(c)),
        only.length ? el("small", "muted", `Not hit in ${mine.label}: ${only.slice(0, 8).join(", ")}.`) : null,
      );
    }),
  );
}
// How long the outage might last, from Backcast. Read when shown, once per service.
const recoveries = new Map();
function recoveryCard(id, hours) {
  const body = div("recovery", el("p", "muted", "Asking Backcast how long outages like this last…"));
  if (!recoveries.has(id))
    recoveries.set(id, request(`/api/detonate?recovery=${encodeURIComponent(id)}`, null, 25000).then((d) => d.recovery).catch(() => {
      recoveries.delete(id);
      return null;
    }));
  recoveries.get(id).then((r) => {
    if (!r) return body.replaceChildren(el("p", "muted", "Backcast could not be read just now, so there is no figure for how long it might last."));
    const w = recoveryWords(r, hours, id);
    body.replaceChildren(...[
      div("stats three", ...w.chances.map((c) => stat(c.label, c.value, null))),
      el("p", "", w.picked),
      el("p", "muted", w.basis),
      el("p", "muted", w.limit),
      w.test ? el("p", "muted", w.test) : null,
      r.companies.length ? details(`${r.companies.length} listed companies that use ${r.service}`, el("p", "muted", "Found by Backcast among the ASX companies it follows. They are not counted above."), ...r.companies.map((c) => div("trow", span("", c.name), span("muted", c.use)))) : null,
      link(r.source.url, icon("external", 13), `From ${r.source.name} by ${r.source.by}`),
    ].filter(Boolean));
  });
  return section("How long it might last", body);
}
const readAt = (x) => `Read ${x.readAt.slice(11, 16)} UTC, ${date(x.readAt)}.`;
function detonateBrief(g) {
  const d = state.detonate;
  const s = g.stats || {};
  const { hit, listed, unclear, later, unsure } = groups(g);
  const listedRow = (n) => btn("finding action", `Open ${n.name}`, () => select(n.id), div("row", el("strong", "", n.name)), el("small", "muted", n.relation || ""));
  const person = (n) => btn("finding action", `Open ${n.name}`, () => select(n.id), div("row", el("strong", "", n.name), n.exposedFromDay ? chip(`about day ${n.exposedFromDay}`, "mono") : null), el("small", "muted", n.relation || [...new Set((n.services || []).map((x) => x.service))].join(", ") || ""));
  const [assumed, ...worked] = g.assumptions;
  return div(
    "brief sim",
    div("brief-head", el("h2", "", `If ${g.target.name} fails`), el("p", "sim-setup muted", `Simulation · ${lengthOf(d.hours)} · ${g.scenarioLabel}`), ...answer(g).map((line) => el("p", "lead", line)), el("p", "muted", "This is a what-if. It has not happened, and nobody has worked out how likely it is to happen.")),
    needsSites(g) ? btn("btn outline", "Choose where you operate", () => left.querySelector(".grid-inputs")?.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" }), icon("pin", 15), "Choose where you operate") : !hit.length && tenantsOf(g) ? null : div("stats three", stat("Would feel it", String(s.exposed ?? hit.length), g.durationMatters === false ? "however long it lasts" : `within ${g.horizonDays} day${g.horizonDays > 1 ? "s" : ""}`), stat("Later or not certain", String(later.length + unsure.length)), stat("Steps away", String(s.depth ?? 0), s.depth ? "the furthest one hit" : null)),
    g.nodes.some((n) => n.offMap) ? section("Not on the map: location not known", el("p", "muted", g.nodes.filter((n) => n.offMap).map((n) => n.name).join(", "))) : null,
    assumed ? section(`What ${g.scenarioLabel} means here`, el("p", "", assumed)) : null,
    d.targets?.targets.find((x) => x.id === g.target.id)?.recovery ? recoveryCard(g.target.id, d.hours) : null,
    hit.length ? section("Who would feel it", ...hit.slice(0, 14).map(person), hit.length > 14 ? details(`${hit.length - 14} more`, ...hit.slice(14).map(person)) : null) : null,
    later.length ? section("Who could feel it if it went on", ...later.slice(0, 20).map(person)) : null,
    unsure.length ? section("Shown, but not counted", el("p", "muted", "Nothing found shows that these would be hit."), ...unsure.slice(0, 20).map((n) => div("unknown", icon("clock", 14), span("", `${n.name}${n.userStated ? ` · ${n.relation}` : n.assumed ? " · relies on one that is hit" : n.exposedFromDay ? " · may rely on it" : " · no sign that it uses this"}`)))) : null,
    listed.length ? section("On record as using it", el("p", "muted", "From published contracts and lists. Nothing says how soon they would feel it, so they are not counted."), ...listed.slice(0, 40).map(listedRow)) : null,
    unclear.length ? section("Listed as a tenant, use not clear", ...unclear.slice(0, 40).map(listedRow)) : null,
    g.terms?.length ? section("What customers would be owed", ...g.terms.map(termCard)) : null,
    g.contract ? section("What your contract says you are owed", el("p", "", g.contract.summary), ...(g.contract.totals || []).map((t) => div("trow", span("", t.length), span("mono", (t.owed || []).map((o) => `${o.currency || ""} ${o.amount ?? ""}`).join(", ") || "–"), span("muted", (t.can_terminate || []).length ? "you could end the contract" : ""))), g.contract.reporting ? el("small", "muted", g.contract.reporting) : null) : null,
    g.observed ? section("A real loss of power, for scale", el("p", "", g.observed.statement), el("q", "", g.observed.evidence[0].quote), div("row", ...g.observed.evidence.map((v) => link(v.url, icon("external", 13), `AEMO notice ${v.noticeId}`)))) : null,
    g.now?.price || g.now?.storm ? section("Latest price and storm risk",
      g.now.price ? el("p", "", `Wholesale electricity cost ${g.now.price.audPerMwh < 0 ? "−" : ""}$${Math.abs(g.now.price.audPerMwh).toLocaleString("en-AU", { maximumFractionDigits: 2 })} (AUD) per MWh, in the five minutes from ${g.now.price.at.slice(11, 16)} UTC on ${date(g.now.price.at)}.`, el("small", "muted", ` ${readAt(g.now.price)}`)) : null,
      g.now.storm ? el("p", "", `At ${g.now.storm.readAt.slice(11, 16)} UTC on ${date(g.now.storm.readAt)}, storm risk in ${g.now.city} for the next 48 hours was ${g.now.storm.level.toLowerCase()}, with gusts up to about ${g.now.storm.gustKmh} km/h${g.now.storm.estimated ? " (estimated)" : ""}.`) : null,
      el("small", "muted", g.now.note)) : null,
    worked.length ? section("How this was worked out", ...worked.map((a) => el("p", "assume", a))) : null,
    sameCount(g),
    g.wouldChange?.length ? details("What would change this", ...g.wouldChange.map((x) => el("p", "", x))) : null,
    g.openQuestions?.length ? section("What nobody could tell us", ...g.openQuestions.map((x) => div("unknown", icon("question", 14), span("", x)))) : null,
    g.calls.length ? details(`Who was asked · ${g.calls.length}`, ...g.calls.map(callCard)) : null,
  );
}

// ---------- money ----------
function moneyBrief(g) {
  return div(
    "brief",
    moneyHead(g, incidentMeta(g.incidentId)),
    ...amountCards(g, (id) => select(id)),
    moneyLedger(g, (id) => select(id)),
  );
}

// ---------- footprint ----------
function footprintForm() {
  const f = state.footprint.input;
  const field = (key, label, placeholder, list = false) => {
    const i = el("input");
    i.type = "text";
    i.placeholder = placeholder;
    i.value = list ? (f[key] || []).join(", ") : f[key] || "";
    i.maxLength = list ? 400 : 120;
    i.setAttribute("aria-label", label);
    i.onchange = () => {
      f[key] = list ? i.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 20) : i.value.trim();
      save("cascade-footprint-v3", f);
    };
    return el("label", "field", span("", label), i);
  };
  const sectors = div("chips", ...SOCI_CHOICES.map(([id, name]) => {
    const b = btn("chip toggle", name, () => {
      f.sociSectors = f.sociSectors.includes(id) ? f.sociSectors.filter((x) => x !== id) : [...f.sociSectors, id];
      b.setAttribute("aria-pressed", String(f.sociSectors.includes(id)));
      save("cascade-footprint-v3", f);
    }, name);
    b.setAttribute("aria-pressed", String(f.sociSectors.includes(id)));
    return b;
  }));
  const states = div("chips", ...["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"].map((s) => {
    const b = btn("chip toggle", s, () => {
      f.states = f.states.includes(s) ? f.states.filter((x) => x !== s) : [...f.states, s];
      b.setAttribute("aria-pressed", String(f.states.includes(s)));
      save("cascade-footprint-v3", f);
    }, s);
    b.setAttribute("aria-pressed", String(f.states.includes(s)));
    return b;
  }));
  const day = el("input");
  day.type = "date";
  day.value = f.gridDate || "";
  day.max = new Date(Date.now() + 10 * 3600e3).toISOString().slice(0, 10);
  day.setAttribute("aria-label", "Power grid day");
  day.onchange = () => {
    f.gridDate = day.value;
    save("cascade-footprint-v3", f);
  };
  const known = details(
    "I already know who I buy from and sell to",
    el("p", "muted", "Name them and Cascade looks for every path from a hacked company to yours."),
    field("orgName", "Organisation", "Your organisation (stays on this device)"),
    field("domain", "Website domain", "example.com.au"),
    field("suppliers", "Suppliers and providers", "Comma separated, e.g. Telstra, Inghams", true),
    field("customers", "Major customers", "Comma separated, e.g. Coles", true),
    el("div", "field", span("", "Where you operate"), states),
    el("div", "field", span("", "Critical infrastructure sector (SOCI Act)"), sectors),
    el("small", "muted", "Sector names are from section 8D of the Security of Critical Infrastructure Act 2018. This is not legal advice."),
    link(SOCI_URL, icon("external", 13), "Read the Act"),
    el("label", "field", span("", "Power grid day (empty for the last 24 hours)"), day),
    field("industries", "Industries", "e.g. Food, Beverage & Tobacco", true),
    btn("btn primary", "Find my exposure", runFootprint, icon("target", 16), "Find my exposure", icon("arrow", 15)),
    el("small", "muted", "Only the domain, names, states, sectors and grid day are sent to the exposure service. The organisation name stays in this browser."),
  );
  known.classList.add("known");
  // Someone who filled this in before finds it open.
  known.open = !!(state.footprint.result || f.domain || f.suppliers.length || f.customers.length);
  // Handed straight to the page, an absent note would be printed as the word "null".
  left.replaceChildren(...[head("What does your day depend on?", "Say what you do, in your own words. Cascade works out what you rely on, who relies on you, and what has already happened to any of them."), state.footprint.context ? el("p", "muted", `You came here from the ${state.footprint.context.name} incident.`) : null, ...aboutForm(), known].filter(Boolean));
}

// ---------- your own situation ----------
const PRIVACY = `Your words go to two outside AI services, so leave out names and anything private. It's free for you, up to ${VISITOR_SITUATIONS} times a day. All visitors share a daily total, so it can run out.`;
// At least two letters in any language: punctuation, emoji and numbers alone cannot say what someone does.
const hasWords = (text) => (String(text || "").match(/\p{L}/gu) || []).length >= 2;
const EXAMPLES = [
  "I sell strawberries at a roadside stand in Western Australia",
  "I run a hair salon in Adelaide and most people pay by card",
  "I deliver parcels around Geelong in my own van",
];
// The box on the home page. Pressing the button opens My situation and asks there.
function askHere() {
  const a = state.footprint.about;
  const box = el("textarea");
  box.rows = 2;
  box.maxLength = 300;
  box.value = a.text;
  box.placeholder = "For example: I run a small cafe in Hobart";
  box.setAttribute("aria-label", "Tell us what you do");
  // On a phone the sheet opens low. Tapping the box raises it, so the button and where the words go are in view.
  box.onfocus = () => sheet.snap === "peek" && sheet.open("half");
  box.oninput = () => {
    a.text = box.value;
    form.classList.toggle("typed", !!box.value.trim());
    renderFoot();
  };
  let sending = false;
  const ask = async () => {
    if (sending) return;
    const text = box.value.trim();
    if (text.length < 5) return box.focus(), toast("Write a few words about what you do.");
    if (text.length > 300) return box.focus(), toast("Keep it to 300 characters or fewer.");
    if (!hasWords(text)) return box.focus(), toast("Write a few words about what you do.");
    if (text !== a.result?.about) a.answers = {};
    // Nothing the visitor cannot see on this page is sent with their words.
    Object.assign(a, { text, domain: "" });
    sending = true;
    try {
      await go("footprint");
      runAbout();
    } finally {
      sending = false;
    }
  };
  box.onkeydown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.preventDefault(), ask();
  };
  const form = div(
    "ask-home",
    head("Tell us what you do and see what could affect you"),
    el("label", "field", box),
    btn("btn primary", "See what could affect me", ask, icon("target", 16), "See what could affect me", icon("arrow", 15)),
    el("small", "muted", PRIVACY),
  );
  form.classList.toggle("typed", !!box.value.trim());
  return form;
}
const DOMAIN_RE = /^(?=.{4,120}$)([a-z0-9-]+\.)+[a-z]{2,}$/i;
const cleanDomainInput = (raw) => String(raw || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/:\d+$/, "");
function aboutForm() {
  const a = state.footprint.about;
  const box = el("textarea");
  box.rows = 3;
  box.maxLength = 300;
  box.value = a.text;
  box.placeholder = "What you do, where, and who for. A sentence is enough.";
  box.setAttribute("aria-label", "What you do");
  box.oninput = () => (a.text = box.value);
  const dom = el("input");
  dom.type = "text";
  dom.maxLength = 120;
  dom.value = a.domain;
  dom.placeholder = "example.com.au (optional)";
  dom.setAttribute("aria-label", "Your website domain (optional)");
  dom.oninput = () => (a.domain = dom.value);
  const go = () => {
    const words = a.text.trim();
    if (words.length < 5) return box.focus(), toast("Write a few words about what you do.");
    if (words.length > 300) return box.focus(), toast("Keep it to 300 characters or fewer.");
    if (!hasWords(words)) return box.focus(), toast("Write a few words about what you do.");
    const rawDom = a.domain.trim();
    if (rawDom && !DOMAIN_RE.test(cleanDomainInput(rawDom))) return dom.focus(), toast("Enter a website domain like example.com.au, or leave it blank.");
    // New words are a new situation, so earlier answers no longer apply.
    if (a.text.trim() !== a.result?.about) a.answers = {};
    runAbout();
  };
  box.onkeydown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.preventDefault(), go();
  };
  dom.onkeydown = (e) => {
    if (e.key === "Enter") e.preventDefault(), go();
  };
  // An example only fills the box. The visitor still presses the button, and it is asked like any other words.
  const examples = div("examples", el("small", "muted", "Or start from an example:"), ...EXAMPLES.map((x) => btn("chip toggle", x, () => {
    box.value = a.text = x;
    box.focus();
  }, x)));
  return [
    el("label", "field", span("", "What do you do?"), box),
    examples,
    el("label", "field", span("", "Website domain (optional)"), dom),
    btn("btn primary about-go", "Show what I depend on", go, icon("target", 16), "Show what I depend on", icon("arrow", 15)),
    el("small", "muted", PRIVACY),
    details(
      "How this works",
      el("p", "muted", "Two miners from different builders are asked the same question through Telegraph. Their answers come from general knowledge, with no source."),
      el("p", "muted", "If you add a website, public DNS and web services are also checked (#6763, #6769). The website is not sent to those two miners."),
      el("p", "muted", "If you name a carrier, host or supplier that is not in Cascade's saved maps, recent outage and cyber incident news is checked (#6762)."),
      el("p", "muted", `Each run may cost this site up to 0.06 in test money, not real money (0.08 with a website). Answering a follow-up question does not use up one of your ${VISITOR_SITUATIONS}. The same question asked again within 3 hours gets the saved answer.`),
    ),
  ];
}
async function runAbout() {
  const a = state.footprint.about;
  const run = ++a.run;
  a.busy = true;
  a.error = null;
  a.opened.clear();
  a.final = false;
  a.cases = null;
  a.ripple = null;
  Object.assign(state.footprint, { route: null, checking: false, checkError: null });
  if (state.selected) select(null);
  paint({ fit: false });
  renderRight();
  showWaiting();
  renderFoot();
  try {
    const clean = cleanDomainInput(a.domain);
    const payload = { text: a.text.trim(), answers: Object.entries(a.answers).map(([q, x]) => ({ q, a: x })), ...(clean ? { domain: clean } : {}) };
    const r = await request("/api/situation", payload, 45000);
    if (run !== a.run) return;
    a.result = r;
  } catch (e) {
    if (run !== a.run) return;
    a.result = null;
    a.error = whyFailed(e, "Neither AI service gave an answer that could be read.");
    a.final = !!(e.limited || e.final);
  }
  a.busy = false;
  if (state.route !== "footprint") return;
  // So the state that was read from the words is marked as soon as there is an answer.
  paint({ fit: false });
  renderRight();
  if (a.error) sheet.open("half");
  else right.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
}
const listOf = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
// On a result, the two that answered are the first and second AI service. Their names and numbers are under
// "How this works" and "Calls".
function aboutBrief() {
  const a = state.footprint.about;
  // The message at the top of the panel says both, so nothing older is left under it.
  if (a.busy || a.error) return div("brief");
  const r = a.result;
  if (!r) return null;
  const heard = r.heard.filter((h) => h.usable);
  const onMap = async (x, need, name) => {
    const at = $("#scroll").scrollTop;
    a.cases = null;
    a.ripple = null;
    state.footprint.route = { incidentId: x.incidentId, via: x.node, viaName: name, route: "suggested", place: r.place, statement: saidBy(name) ? `You named ${name}` : `An AI service suggested that you may rely on ${name} for ${need.said[0].what}. Nobody has checked it` };
    if (x.incidentId !== state.incidentId) await openIncident(x.incidentId);
    paint();
    renderRight();
    $("#scroll").scrollTop = at; // the card just pressed stays where it was
    stage.select("you");
  };
  const onDnsMap = async (x) => {
    const at = $("#scroll").scrollTop;
    a.cases = null;
    state.footprint.route = { ...x, place: r.place };
    if (x.incidentId !== state.incidentId) await openIncident(x.incidentId);
    paint();
    renderRight();
    $("#scroll").scrollTop = at;
    if (x.via) stage.select("you");
  };
  // Incidents on record that involve an organisation the miners named, one card each. An organisation that is only
  // linked to incidents says so once, and stays out of "What has happened".
  const named = new Map();
  for (const need of [...r.needs, ...r.serves]) for (const n of need.names) if (n.record.length && !named.has(n.name)) named.set(n.name, { need, n });
  const words = (s) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  const own = words([r.about, ...r.answers.map((x) => x.a)].join(" "));
  const saidBy = (name) => own.includes(words(name));
  const recordCard = ({ need, n }) => {
    const hit = n.record.filter((x) => x.standing !== "possible");
    const x = hit[0] || n.record[0];
    const others = listOf(n.record.map((y) => y.origin));
    const b = btn(
      "route action",
      `Show ${n.name} on the ${x.origin} map`,
      () => onMap(x, need, n.name),
      div("row", chip(n.name), hit.length && x.start ? span("muted mono", date(x.start, true)) : null),
      el("p", "", hit.length ? `${incidentMeta(x.incidentId)?.title || "Incident"} at ${x.origin}. ${x.says}.` : `Linked to the ${n.record.length > 1 ? "incidents" : "incident"} at ${others}. No source says ${n.record.length > 1 ? "any of them" : "it"} reached ${n.name}.`),
      el("small", "muted", `You would meet it through ${need.label.toLowerCase()}. ${saidBy(n.name) ? `You named ${n.name} yourself.` : `That you use ${n.name} is suggested by AI, not checked.`}`),
    );
    if (state.footprint.route?.via === x.node && state.footprint.route.incidentId === x.incidentId) b.setAttribute("aria-current", "true");
    return b;
  };
  const reached = [...named.values()].filter(({ n }) => n.record.some((x) => x.standing !== "possible")).map(recordCard);
  const linked = [...named.values()].filter(({ n }) => n.record.every((x) => x.standing === "possible")).map(recordCard);
  // Shown openly: both services gave the name, Cascade has its own record of it, or the visitor typed it. An answer
  // saved before names were marked is judged the same way from what it holds.
  const open = (n) => n.open ?? (n.by.length > 1 || n.record.length > 0);
  const unsure = [...r.needs, ...r.serves].map((need) => ({ label: need.label, names: need.names.filter((n) => !open(n) && !saidBy(n.name)).map((n) => n.name) })).filter((x) => x.names.length);
  const suggested = (need) => need.names.filter((n) => open(n) && !saidBy(n.name)).map((n) => n.name);
  const typed = (need) => need.names.filter((n) => saidBy(n.name)).map((n) => n.name);
  const strand = (need, down = false) =>
    div(
      "strand",
      div("row", el("strong", "", need.label), need.agreed == null ? null : chip(need.agreed ? "Both AI services" : "One AI service", need.agreed ? "agreed" : "")),
      ...need.said.map((s) =>
        div(
          "said",
          need.said.length > 1 ? el("small", "muted", aiName(r, s.miner)) : null,
          el("p", "", s.what),
          s.behind ? el("p", "behind", span("muted", down === true ? "Further on: " : "Behind that: "), s.behind) : null,
          s.ifLost ? el("p", "behind", span("muted", down === true ? "AI suggests, if you stopped: " : "AI suggests, if it stopped: "), s.ifLost) : null,
        ),
      ),
      typed(need).length ? el("small", "muted", `You named: ${listOf(typed(need))}`) : null,
      suggested(need).length ? el("small", "muted", `Suggested by AI, not checked: ${listOf(suggested(need))}`) : null,
      down === true ? null : whatIf(need),
      ...need.alike.map((x) => btn("textlink", `Open the ${x.origin} incident`, () => go("affected", { id: x.incidentId }), `It has happened in this industry: ${x.origin}${x.start ? `, ${date(x.start, true)}` : ""}`)),
    );
  const metaLine = [...r.answers.map((x) => x.a), ...(r.domain ? [r.domain] : [])];
  return div(
    "brief about",
    div("brief-head", el("h2", "", "Your situation in short"), el("p", "about-words", r.about), r.place?.closest ? el("p", "muted", capitalNote(r.place.closest, r.states[0], ownWords(r))) : null, metaLine.length ? el("p", "muted", metaLine.join(" · ")) : null),
    // With one answer there is nothing to compare it with, and the reader is told before the list, not after it.
    heard.length === 1 ? el("p", "notice", "Only one of the two AI services gave an answer that could be read, so nothing here has a second opinion.") : null,
    a.cases ? caseSection(r) : null,
    shortAnswer(r),
    el("p", "muted short-more", "The full answer is below. Tap a heading to open it."),
    fold(section(
      "What you rely on",
      el("p", "muted", "If one of these stopped, it could stop you too. Suggested by AI from general knowledge, with no source."),
      ...(r.needs.length ? r.needs.map((x) => strand(x)) : [el("p", "muted", "Neither answer listed anything you rely on.")]),
      unsure.length
        ? details(
            "Other names, suggested by one AI and not checked",
            el("p", "muted", "Only one of the two gave each of these, and Cascade has no record of it. Check that it exists before you act on it."),
            ...unsure.map((x) => el("p", "", el("strong", "", `${x.label}: `), listOf(x.names))),
          )
        : null,
    )),
    ...r.heard
      .filter((h) => h.partialNeeds?.length)
      .map((h) =>
        details(
          `Other things to check: ${aiName(r, h.miner)}, partial reply`,
          el("p", "muted", "Only part of this answer was readable. These suggestions do not count as a second opinion and did not add names or links to the map."),
          ...h.partialNeeds.map((n) => div("strand", el("strong", "", n.label), el("p", "", n.what))),
        ),
      ),
    fold(furtherSection(r, saidBy)),
    fold(section("Who relies on you", ...(r.serves.length ? r.serves.map((x) => strand(x, true)) : [el("p", "muted", "Neither answer said who relies on you.")]))),
    r.ask.length ? fold(askMore(r)) : null,
    fold(section(
      "What has happened",
      ...(reached.length ? reached : [el("p", "muted", "Cascade has no incident on record that reached an organisation the AI services named. It tracks a limited number of incidents, so this is not an all-clear.")]),
      ...(r.gridRoutes || []).map(gridRoute),
    )),
    fold(dnsSection(r.dns, r.dnsRoutes, onDnsMap)),
    fold(newsSection(r.news)),
    fold(gridSection(r.grid)),
    linked.length ? fold(section("Linked to an incident, not known to be hit", ...linked)) : null,
    fold(ripplePanel(r, rippleCtx()), "reach"),
    fold(nextSection(r)),
    fold(section(
      "How this was asked",
      r.reusedAt ? el("p", "muted", `This is the answer saved at ${r.reusedAt.slice(11, 16)} UTC for the same question. Nobody was asked or paid again.`) : null,
      el("p", "", heard.length > 1 ? `Two AI services were asked the same question separately. They agreed on ${r.agreed} of ${r.needs.length + r.serves.length} kinds of thing.` : "Only one AI service gave an answer that could be read, so nothing here has a second opinion."),
      ...r.heard.filter((h) => !h.usable).map((h) => el("p", "muted", `${aiName(r, h.miner)}: ${h.why.charAt(0).toLowerCase()}${h.why.slice(1)}.`)),
      el("small", "muted", "Agreement means two models think alike. It is not proof, and none of this is medical, safety or financial advice."),
      details(
        "How this works",
        ...r.heard.map((h) => el("p", "muted", `${aiName(r, h.miner)}: ${h.miner}${h.id ? `, miner #${h.id}` : ""} on Telegraph.`)),
        el("p", "muted", "Each is asked the same question and answers from general knowledge, with no source."),
      ),
      r.calls.length ? details(`Calls · ${r.calls.length}`, ...r.calls.map(callCard)) : null,
    )),
  );
}
// ---------- what to watch and do next, for your own situation ----------
/** Everything the person wrote: their words and their answers to the follow-up questions. */
const ownWords = (r) => [r.about, ...(r.answers || []).map((x) => x.a)].join(". ");
const nearbyNow = new Map();
// The short answer at the top and the section below share one reading, so it is asked for once.
function readNear(r) {
  const state = r.states[0];
  // Only the state and the town go into the address. What the person wrote stays out of it.
  const town = r.town || "";
  const key = `${state} ${town}`;
  if (!nearbyNow.has(key))
    nearbyNow.set(key, request(`/api/situation?near=${state}&place=${encodeURIComponent(town)}`, null, 30000).then((d) => d.now).catch(() => {
      nearbyNow.delete(key);
      return null;
    }));
  return nearbyNow.get(key);
}
// The first thing a visitor reads: three short answers, all from what the page already holds.
function shortAnswer(r) {
  const x = inShort(r);
  const state = r.states[0];
  const near = div("short-near");
  const doFirst = div("short-do");
  const step = () => el("p", "", x?.do || "Add a few more words about what you do, and ask again.");
  doFirst.append(step());
  const show = (now) => {
    const n = nearShort(state, now, r.grid);
    near.replaceChildren(
      ...[
        ...n.lines.map((t, i) => el("p", n.act && !i ? "notice" : "", t)),
        n.read ? el("small", "muted", n.read) : null,
        !state && r.ask.length ? btn("btn outline", "Choose your state", askState, icon("pin", 15), "Choose your state") : null,
      ].filter(Boolean),
    );
    doFirst.replaceChildren(
      ...(n.act
        ? [el("p", "", "Check the Bureau's warnings before you travel or open."), link("https://www.bom.gov.au/australia/", icon("external", 13), "Bureau of Meteorology")]
        : [step()]),
    );
  };
  if (state) {
    near.append(el("p", "muted", "Checking near you…"));
    readNear(r).then(show);
  } else show(null);
  // The question is asked further down, and answering it does not use up a run.
  function askState() {
    const d = [...right.querySelectorAll(".fold")].find((x) => x.querySelector(".chip.toggle"));
    if (!d) return;
    d.open = true;
    d.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
    d.querySelector(".chip.toggle").focus({ preventScroll: true });
  }
  const part = (title, ...kids) => div("short-part", el("h3", "", title), ...kids);
  return div(
    "short",
    part(
      "What could stop you first",
      ...(x
        ? [
            // The thing as the AI named it, with its group small beside it.
            x.what ? el("p", "short-main", span("short-what", x.what), " ", el("small", "muted short-group", x.label)) : el("p", "short-main", x.label),
            x.loss ? el("p", "", span("muted", "If it stopped: "), `${x.loss}.`) : null,
            el("small", "muted", `Suggested by AI, not checked.${x.why ? ` ${x.why}` : ""}`),
          ]
        : [el("p", "", "Neither answer listed anything you rely on, so we can't say.")]),
    ),
    part("What's happening near you now", near),
    part("One thing to do first", doFirst),
  );
}
// Everything under the short answer starts folded. What was opened stays open when the page is drawn again.
function fold(sec, name) {
  if (!sec) return null;
  const title = sec.querySelector(".sec-title");
  const opened = state.footprint.about.opened;
  // A part whose heading changes as it is used goes by one name throughout.
  const key = name || title.textContent;
  const d = el("details", "fold", el("summary", "", title), ...sec.childNodes);
  d.open = opened.has(key);
  d.ontoggle = () => opened[d.open ? "add" : "delete"](key);
  sec.replaceChildren(d);
  return sec;
}
function watchCard(r) {
  if (!r.states[0]) return el("p", "muted", "Say which state or territory you are in, above, to see the storm risk near you.");
  const body = div("watch", el("p", "muted", "Reading the storm risk near you…"));
  readNear(r).then((now) => {
    const w = watchWords(now, ownWords(r));
    body.replaceChildren(...[
      w.storm ? el("p", w.storm.act ? "notice" : "", w.storm.text, w.storm.act ? " Check the Bureau's warnings before you travel or open." : null) : null,
      w.price ? el("p", "", w.price.text, el("small", "muted", ` ${w.price.read}`)) : null,
      w.note ? el("p", "muted", w.note) : null,
      now?.calls?.length ? details(`Calls · ${now.calls.length}`, ...now.calls.map(callCard)) : null,
    ].filter(Boolean));
  });
  return body;
}
function nextSection(r) {
  const reach = tell(r);
  return section(
    "What to watch and do next",
    watchCard(r),
    ...nextSteps(r).map((s) => div("next-step", el("strong", "", s.label), el("p", "", s.do), el("small", "muted", s.why))),
    reach ? div("next-step", el("strong", "", "The people who rely on you"), el("p", "", reach)) : null,
    el("small", "muted", "These steps are Cascade's own suggestions, chosen from the list above. They are ordinary preparation, not a sign that anything is about to fail."),
    el("p", "", el("strong", "", "Official pages to follow")),
    ...follow(r).map((f) => div("row wrap", link(f.url, icon("external", 13), f.name), el("small", "muted", f.for))),
  );
}
// One or two questions whose answers change the list. Nothing is sent until the button is pressed.
// ---------- further along the chain: what the companies you may rely on rely on themselves ----------
function furtherSection(r, saidBy) {
  const names = [...new Map(r.needs.flatMap((need) => need.names.filter((n) => n.relies?.length).map((n) => [n.org, { need, n }]))).values()];
  if (!names.length) return null;
  const from = (x) => {
    const s = x.source;
    const when = s.publishedAt ? `, ${date(s.publishedAt, true)}` : "";
    return s.url ? link(s.url, `${s.publisher || "Source"}${when}`) : span("muted", `${s.publisher || "Source"}${when}`);
  };
  const row = (x) => div("hop", el("p", "", `${x.says}.`), el("small", "", from(x)), ...hops(x.then, x.name));
  // Providers seen only in public records are one line, after what a document says.
  function hops(list, whose) {
    const web = list.filter((x) => x.how !== "document");
    return [
      ...list.filter((x) => x.how === "document").map(row),
      web.length ? div("hop", el("p", "", `${whose}${whose.endsWith("s") ? "'" : "'s"} website or email uses ${listOf(web.map((x) => x.name))}.`), el("small", "", from(web[0]))) : null,
    ].filter(Boolean);
  }
  return section(
    "Further along the chain",
    el("p", "muted", "What the companies on your list depend on themselves. Each line comes from a published document or a public record. It shows who relies on whom, not that anything has failed."),
    ...(r.shared || []).slice(0, 2).map((x) => el("p", "", el("strong", "", x.name), ` is used by ${listOf(x.under)}, so one failure there could touch ${x.under.length === 2 ? "both" : "all of them"}.`)),
    ...names.map(({ need, n }) => {
      const d = details(`${n.name} · ${n.relies.length}`, el("p", "muted", `You would meet it through ${need.label.toLowerCase()}. ${saidBy(n.name) ? `You named ${n.name} yourself.` : `That you use ${n.name} is suggested by AI, not checked.`}`), ...hops(n.relies, n.name));
      d.classList.add("further");
      return d;
    }),
    el("small", "muted", "Only companies on Cascade's saved maps can be followed this way, and these lists are not complete."),
  );
}
// ---------- best, baseline and worst case for your own situation ----------
const daysOf = (n) => `${n} ${n === 1 ? "day" : "days"}`;
const dollars = (n) => `A$${n.toLocaleString("en-AU")}`;
function whatIf(need) {
  const b = btn("textlink", "What if this failed?", () => openCase(need.kind), "What if this failed?");
  b.setAttribute("aria-label", `What if this failed? ${need.label}`);
  return b;
}
function openCase(kind) {
  const a = state.footprint.about;
  // Figures already typed stay when another thing is tried.
  a.ripple = null;
  const delay = a.result?.delays?.[kind] || null;
  const fresh = startCase(kind, delay);
  const prev = a.cases || a.lastCases;
  // Personal figures (cover, share, takings) carry over when switching what fails; starting days reflect any sourced delay for the picked item.
  const keepDays = prev && prev.thing === kind;
  a.cases = prev
    ? { ...prev, thing: kind, days: keepDays ? prev.days : fresh.days, sourced: keepDays ? prev.sourced || fresh.sourced : fresh.sourced }
    : fresh;
  a.lastCases = a.cases;
  state.footprint.route = null;
  state.selected = null;
  stage.select(null);
  paint();
  renderRight();
  sheet.open("half");
  right.querySelector(".mine")?.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
}
function caseSection(r) {
  const a = state.footprint.about;
  const c = a.cases;
  const out = div("case-out");
  const redraw = () => {
    a.lastCases = c;
    out.replaceChildren(...caseOutcome(r, c));
    paint({ fit: false });
  };
  const pick = (items, at, label, set) => {
    const s = div("segment", ...items.map(([v, text], i) => {
      const b = btn("seg", text, () => {
        set(v);
        s.style.setProperty("--i", String(i));
        for (const x of s.children) x.setAttribute("aria-pressed", String(x === b));
        redraw();
      }, text);
      b.setAttribute("aria-pressed", String(v === at));
      return b;
    }));
    s.setAttribute("aria-label", label);
    s.style.setProperty("--i", String(items.findIndex(([v]) => v === at)));
    return s;
  };
  const number = (label, value, set, more = {}) => {
    const i = el("input");
    Object.assign(i, { type: "number", min: "0", step: "1", inputMode: "numeric", value: value ?? "", ...more });
    i.setAttribute("aria-label", label);
    i.oninput = () => {
      set(i.value);
      redraw();
    };
    return i;
  };
  const field = (label, ...x) => div("field", span("", label), ...x);
  const back = furtherBack(r.needs);
  const thing = [...r.needs, ...back].find((n) => n.kind === c.thing);
  const which = el("select");
  const group = (label, list) => {
    const g = el("optgroup");
    g.label = label;
    g.append(...list.map((n) => {
      const o = el("option", "", n.label);
      o.value = n.kind;
      return o;
    }));
    return g;
  };
  which.append(...[group("What you rely on", r.needs), back.length ? group("Further back", back) : null].filter(Boolean));
  which.value = c.thing;
  which.setAttribute("aria-label", "What fails");
  which.onchange = () => openCase(which.value);
  const s = section(
    `If this failed: ${thing.label.toLowerCase()}`,
    field("What fails", which),
    pick(Object.entries(CASES), c.case, "Case", (v) => (c.case = v)),
    out,
    details(
      "Change the assumptions",
      field("How long it lasts, in days", div("trio", ...Object.entries(CASES).map(([k, name]) => el("label", "", span("muted", name), number(`${name}, days`, c.days[k], (v) => (c.days = { ...c.days, [k]: v })))))),
      field("Days you could carry on without it", number("Days you could carry on without it", c.cover, (v) => (c.cover = v))),
      field("How much of your work it would stop", pick([[0.25, "A quarter"], [0.5, "Half"], [1, "All of it"]], c.share, "How much of your work it would stop", (v) => (c.share = v))),
      field("What you take on a normal day, in A$ (optional)", number("What you take on a normal day", c.takings, (v) => (c.takings = v))),
      el("small", "muted", "The figure stays in this page and is not sent anywhere."),
    ),
    btn("btn outline", "Close this and go back to the incident map", () => {
      a.cases = null;
      stage.select(null);
      paint();
      renderRight();
    }, icon("map", 15), "Back to the incident map"),
  );
  s.classList.add("mine");
  s.querySelector("details").open = true;
  out.replaceChildren(...caseOutcome(r, c));
  return s;
}
function caseOutcome(r, c) {
  const x = workOut(r, c);
  const rows = allCases(r, c);
  const t = tidy(c);
  const muddled = t.days.best > t.days.baseline || t.days.baseline > t.days.worst;
  const part = { 0.25: "A quarter of your work", 0.5: "Half of your work" }[x.share] || "Your work";
  const delay = r.delays?.[c.thing] || null;
  const sourced = (c.sourced || []).filter((k) => CASES[k]);
  const delayNote =
    delay?.status === "checked" && sourced.length
      ? div(
          "said",
          el(
            "p",
            "",
            span("muted", `Starting ${listOf(sourced.map((k) => CASES[k].toLowerCase()))}${delay.kind ? ` (${delay.kind})` : ""} from a live reading: `),
            delay.summary,
            delay.source ? ` Source: ${delay.source}${delay.asOf ? ` (${date(delay.asOf, true)})` : ""}.` : "",
          ),
          delay.url ? link(delay.url, icon("external", 13), delay.source || "Source") : null,
          delay.caveat ? el("small", "muted", delay.caveat) : null,
        )
      : delay?.status === "not-checked"
        ? el("p", "muted", `Delay figure: not checked (${delay.reason}). Starting days use Cascade's editable defaults.`)
        : null;
  const footnote =
    delay?.status === "checked" && sourced.length === 3
      ? "A simulation, not a forecast. Starting days come from the source above, and you can change any of them. What relies on what is read from the AI services' words. On the map only you have a real position, and only when you gave one state."
      : delay?.status === "checked" && sourced.length
        ? `A simulation, not a forecast. The ${listOf(sourced.map((k) => CASES[k].toLowerCase()))} day starts from the source above; other days start at Cascade's editable defaults, so put in your own. What relies on what is read from the AI services' words. On the map only you have a real position, and only when you gave one state.`
        : "A simulation, not a forecast. The days start at figures Cascade picked, with no evidence behind them, so put in your own. What relies on what is read from the AI services' words. On the map only you have a real position, and only when you gave one state.";
  return [
    el("p", "", `${x.says} It lasts ${daysOf(x.lasts)}.`),
    el("p", "case-line", x.stopped ? `${part} stops for ${daysOf(x.stopped)}${x.cover ? `, from day ${x.cover + 1}` : ""}.` : x.lasts ? "You carry on: what you have in hand lasts longer than the stoppage." : "Nothing stops at 0 days."),
    x.lost == null || !x.stopped ? null : el("p", "", `${dollars(x.lost)} in takings at risk, from your own figure and before anything you catch up later.`),
    delayNote,
    ...x.also.map((n) => el("p", "", span("muted", "Also fails: "), `${n.label}. ${aiName(r, n.miner)} said it relies on "${n.words}".`)),
    x.case !== "best" && !x.also.length ? el("p", "muted", "The AI services did not name anything else of yours that relies on this, so the chain ends here.") : null,
    x.notice.length ? el("p", "", span("muted", "Who would notice: "), `${listOf(x.notice.map((n) => `${n.label.toLowerCase()} (${n.said[0].what})`))}.`) : null,
    div("case-table", ...rows.map((y) => {
      const d = div("", el("strong", "", CASES[y.case]), span("", y.stopped ? `Stopped ${daysOf(y.stopped)}` : "You carry on"), y.lost == null ? null : span("", dollars(y.lost)), span("muted", y.also.length ? `${y.also.length + 1} things fail` : "1 thing fails"));
      if (y.case === x.case) d.setAttribute("aria-current", "true");
      return d;
    })),
    muddled ? el("p", "notice", "Your best case lasts longer than a worse one. Check the days below.") : null,
    el("small", "muted", footnote),
  ].filter(Boolean);
}
function askMore(r) {
  const a = state.footprint.about;
  const again = btn("btn outline", "Update with my answers", () => runAbout(), "Update with my answers", icon("arrow", 15));
  again.disabled = !r.ask.some((x) => a.answers[x.q]);
  return section(
    "To get closer to your situation",
    ...r.ask.map((x) =>
      div(
        "field",
        span("", x.q),
        div("chips", ...x.options.map((o) => {
          const b = btn("chip toggle", o, () => {
            if (a.answers[x.q] === o) delete a.answers[x.q];
            else a.answers[x.q] = o;
            for (const c of b.parentNode.children) c.setAttribute("aria-pressed", String(a.answers[x.q] === c.textContent));
            again.disabled = !r.ask.some((y) => a.answers[y.q]);
          }, o);
          b.setAttribute("aria-pressed", String(a.answers[x.q] === o));
          return b;
        })),
      ),
    ),
    again,
  );
}
async function runFootprint() {
  const f = state.footprint.input;
  // The panel shows one result at a time: the last one asked for.
  Object.assign(state.footprint.about, { result: null, error: null, busy: false, run: state.footprint.about.run + 1, ripple: null });
  Object.assign(state.footprint, { result: null, checking: true, checkError: null });
  right.replaceChildren();
  showWaiting();
  try {
    const { orgName, ...rest } = f;
    const r = await request("/api/footprint", { ...rest, orgName: "Your organisation" }, 45000);
    r.self.name = orgName || "Your organisation";
    Object.assign(state.footprint, { result: r, checking: false });
    state.footprint.route = r.routes.find((x) => x.via) || null;
    if (state.footprint.route && state.footprint.route.incidentId !== state.incidentId) await openIncident(state.footprint.route.incidentId);
    paint();
    renderRight();
    if (state.footprint.route) stage.select("you");
    right.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
  } catch (e) {
    Object.assign(state.footprint, { checking: false, checkError: { why: whyFailed(e, "The exposure check could not be run."), final: !!(e.limited || e.final) } });
    drawStatus();
    sheet.open("half");
  }
}
// Your side of a shared provider is read now; the other organisation's side is what its saved map recorded.
const routeDates = (x) => [x.checkedAt ? `Checked live ${date(x.checkedAt, true)}` : "Live check date not given", x.mapDate ? `map saved ${date(x.mapDate, true)}` : "map date not given"].join(" · ");
function footprintBrief(g) {
  const about = aboutBrief();
  const r = state.footprint.result;
  if (about) return about;
  if (!r) return div("brief");
  if (state.footprint.checking) return div("brief");
  const pick = async (x) => {
    state.footprint.route = x;
    if (x.incidentId !== state.incidentId) await openIncident(x.incidentId);
    paint();
    renderRight();
    if (x.via) stage.select("you");
  };
  return div(
    "brief",
    div("brief-head", el("h2", "", r.self.name), el("p", "muted", r.note)),
    div("stats three", stat("Direct routes", String(r.direct), "named suppliers or customers"), stat("Indirect routes", String(r.indirect), "shared providers, power grid, regions, industries"), stat("Your providers", String(r.self.providers?.length || 0), (r.self.providers || []).slice(0, 3).join(", ") || "add a domain")),
    r.sharedCheck && !r.sharedCheck.answered ? el("p", "notice", "The SaaS and CDN check did not answer, so shared providers come from the public DNS comparison alone.") : null,
    section(
      "Routes",
      ...(r.routes.length
        ? r.routes.slice(0, 30).map((x) => {
            if (x.route === "grid") return gridRoute(x);
            const b = btn("route action", `Show route via ${x.viaName || x.route}`, () => pick(x), div("row", chip(x.route), badge(x.status), span("muted mono", x.origin)), el("p", "", x.statement), x.route === "shared provider" ? el("small", "muted", routeDates(x)) : null);
            if (state.footprint.route === x) b.setAttribute("aria-current", "true");
            return b;
          })
        : [el("p", "muted", "No route found. Add suppliers, customers or a domain.")]),
    ),
    dnsCrossCheckSection(r.dnsCheck),
    gridSection(r.grid),
    sociSection(r.soci),
    section("How this was asked", r.calls?.length ? details(`Calls · ${r.calls.length}`, ...r.calls.map(callCard)) : el("small", "muted", "No outside service was asked: these routes come from saved maps.")),
  );
}
function dnsSection(dns, routes = [], onPick) {
  if (!dns) return null;
  const checked = dns.status === "checked";
  const matched = (routes || []).slice(0, 12).map((x) => {
    const b = btn(
      "route action",
      `Show ${x.viaName} on the ${x.origin} map`,
      () => onPick(x),
      div("row", chip(x.provider || "shared provider"), badge(x.status || "observed"), span("muted mono", x.origin)),
      el("p", "", x.statement),
      el("small", "muted", routeDates(x)),
    );
    if (state.footprint.route?.via === x.via && state.footprint.route.incidentId === x.incidentId && state.footprint.route.provider === x.provider) b.setAttribute("aria-current", "true");
    return b;
  });
  return section(
    "Public DNS and web check",
    div("row wrap", chip(dns.domain, "mono"), badge(checked ? "observed" : "unknown", checked ? "Checked live" : "Not checked"), dns.checkedAt ? span("muted mono", date(dns.checkedAt, true)) : null),
    checked && dns.providers?.length ? div("row wrap", ...dns.providers.map((p) => chip(p))) : null,
    checked && dns.hosts?.length ? el("small", "muted mono", `NS: ${dns.hosts.join(", ")}${dns.resolver ? ` · ${dns.resolver}` : ""}`) : null,
    ...(dns.checks || []).map((c) =>
      div(
        "row wrap",
        badge(c.status === "checked" ? "observed" : "unknown", c.status === "checked" ? "Checked" : "Not checked"),
        el("small", "muted", c.status === "checked" ? `${c.source}${c.providers?.length ? `: ${c.providers.join(", ")}` : ": no tracked provider matched"}` : `${c.source}: not checked (${c.reason})`),
      ),
    ),
    dns.crossCheck ? el("small", "muted", dns.crossCheck.result) : null,
    ...(matched.length
      ? matched
      : [el("p", "muted", checked && dns.providers?.length ? "None of Cascade's tracked incidents share these providers. Cascade tracks a limited number of incidents, so this is not an all-clear." : dns.note)]),
    checked && dns.providers?.length ? el("small", "muted", dns.note) : null,
  );
}
function newsSection(news) {
  if (!news) return null;
  const checked = news.status === "checked";
  const count = news.items?.length || 0;
  return section(
    "Live news check outside saved maps",
    div(
      "row wrap",
      chip(news.organisation),
      badge(
        checked ? (count ? "reported" : "unknown") : "unknown",
        checked ? (count ? `${count} news ${count === 1 ? "report" : "reports"}` : "No reports found") : "Not checked",
      ),
      news.checkedAt ? span("muted mono", date(news.checkedAt, true)) : null,
    ),
    ...(checked && count
      ? news.items.map((item) =>
          div(
            "finding",
            link(item.url, icon("external", 13), item.title),
            el("small", "muted", [item.publisher, item.publishedAt ? date(item.publishedAt, true) : null].filter(Boolean).join(" · ")),
          ),
        )
      : [checked ? null : el("p", "muted", "News could not be checked just now.")]),
    // Who was asked, and why it failed, are under Calls.
    el("small", "muted", checked ? `${news.note} Checked via ${news.miner}.` : "This is not an all-clear."),
  );
}
function dnsCrossCheckSection(d) {
  if (!d) return null;
  const statusBadge =
    d.status === "agreed"
      ? badge("confirmed", "Agreed")
      : d.status === "disagreed"
        ? badge("reported", "Disagreed, both kept")
        : badge("unknown", "Not checked");
  return section(
    "Independent DNS check",
    div("row wrap", chip(d.domain, "mono"), statusBadge, d.checkedAt ? span("muted mono", date(d.checkedAt, true)) : null),
    el("p", "", d.result),
    d.status === "disagreed"
      ? div(
          "said",
          el("small", "muted", `Osuwon Footing (#7039): ${(d.footing || []).join(", ") || "none"}${d.footingHosts?.length ? ` (${d.footingHosts.slice(0, 3).join(", ")})` : ""}`),
          el("small", "muted", `SkyClaim DNS (#6769): ${(d.dnsCheck || []).join(", ") || "none"}${d.dnsHosts?.length ? ` (${d.dnsHosts.slice(0, 3).join(", ")})` : ""}`),
        )
      : d.dnsHosts?.length
        ? el("small", "muted mono", `NS: ${d.dnsHosts.slice(0, 4).join(", ")}${d.resolver ? ` · ${d.resolver}` : ""}`)
        : null,
    el("small", "muted", "Independent NS check via SkyClaim DNS (#6769) alongside Osuwon Footing (#7039)."),
  );
}
function sociSection(s) {
  if (!s) return null;
  return section(
    "Critical infrastructure (SOCI Act)",
    div("row wrap", ...s.sectors.map((name) => chip(name))),
    el("p", "", s.duties),
    s.sameSector.length ? el("p", "muted", `Cascade's case files put these incidents in the same sector: ${s.sameSector.map((i) => i.organisation).join(", ")}. That alone does not show they reach you.`) : null,
    el("small", "muted", s.disclaimer),
    link(s.act.url, icon("external", 13), `${s.act.name}, ${s.act.section}`),
  );
}
// A grid event belongs to a region, not to an incident on the map, so its card opens AEMO's notices instead of a cascade.
function gridRoute(x) {
  const utc = (s) => `${date(s, true)}, ${s.slice(11, 16)} UTC`;
  return div(
    "route",
    div("row", chip("power grid"), x.supplyLost === true ? badge("confirmed", "Loss of supply reported by AEMO") : badge(x.supplyLost === false ? "unaffected" : "unknown", x.supplyLost === false ? "No loss of supply reported" : "Not settled"), span("muted mono", x.region)),
    el("p", "", x.statement),
    ...x.events.slice(0, 5).map((e) =>
      div(
        "grid-event",
        el("small", "mono muted", e.at ? utc(e.at) : "Time not stated"),
        e.evidence[0]?.quote ? el("q", "", e.evidence[0].quote) : null,
        el("small", "muted", e.supplyLost !== true ? "" : e.outageHours != null ? `Supply back after ${e.outageHours} h, by AEMO's notice.` : "AEMO has not stated when supply came back."),
        div("row", ...e.evidence.filter((v) => v.url).map((v) => link(v.url, icon("external", 13), `AEMO notice ${v.noticeId || ""}${v.publishedAt ? `, ${date(v.publishedAt, true)}` : ""}`))),
      ),
    ),
  );
}
function gridSection(grid) {
  if (!grid) return null;
  const quiet = grid.regions.filter((x) => !x.events.length);
  return section(
    "Power grid",
    grid.window ? el("p", "muted", grid.window.date ? `AEMO notices for ${date(grid.window.date, true)} (AEST).` : "AEMO notices for the last 24 hours.") : null,
    ...quiet.map((x) => div("row", badge(x.supplyLost === false ? "unaffected" : "unknown", x.supplyLost === false ? "No loss of supply reported" : "Unknown"), el("small", "", x.supplyLost === false ? x.name : `${x.name}. ${x.reason}`))),
    ...grid.notCovered.map((s) => div("row", badge("unknown", "Not covered"), el("small", "", `${s === "WA" ? "Western Australia" : "Northern Territory"} is outside the National Electricity Market.`))),
    grid.note ? el("small", "muted", grid.note) : null,
    grid.attribution ? el("small", "muted", grid.attribution) : null,
  );
}

// ---------- calibration & developers ----------
const percent = (p) => (p === 0 || p > 0 ? `${Math.round(p * 100)}%` : "–");
const squared = (p, outcome) => (outcome == null || p == null ? "–" : ((p - outcome) ** 2).toFixed(2));
function shareForecast(r) {
  return div(
    "finding",
    el("p", "", `${r.statement}.`),
    el("small", "muted", `Recorded ${date(r.issuedAt, true)}. Estimate ${percent(r.probability)}; same as last time ${percent(r.baseline)}. ${r.outcome == null ? `Open until after ${date(r.by, true)}.` : r.outcome ? "It did." : "It did not."}`),
  );
}
function calibrationDoc() {
  const { metrics = {}, ledger = [] } = seed.calibration || {};
  return div(
    "doc",
    div("brief-head", el("h1", "", "How good are Cascade's forecasts?"), el("p", "lead", "Cascade says how likely something is before it happens, then checks what did happen. This page shows how that has gone.")),
    current() ? div("for-hack", el("h2", "", `For ${nameOf(current())}`), whatNext(current(), ledger)) : null,
    section("How to read the scores", el("p", "", "A Brier score measures how far the forecasts were from what happened. 0 is perfect, and 0.25 is what you get by always saying 50%. Lower is better."), el("p", "muted", "Each forecast keeps its issue date, inputs and outcome. Forecasts still waiting for an answer are not scored.")),
    ...(metrics.groups || []).map((g) =>
      section(
        g.label,
        div(
          "stats",
          stat("Our Brier score", g.brierScore != null ? g.brierScore.toFixed(4) : "–", "lower is better"),
          stat("Same as last time", g.baselineBrierScore != null ? g.baselineBrierScore.toFixed(4) : "–", "the simple baseline"),
          stat("Coin flip", "0.2500", "always 50%"),
          stat("Resolved", String(g.resolvedCount), `${g.unresolvedCount} open`),
        ),
        g.brierScore != null && g.baselineBrierScore != null
          ? el("p", "muted", g.brierScore < g.baselineBrierScore ? "Our estimates beat the simple baseline here." : g.brierScore > g.baselineBrierScore ? "The simple baseline beats our estimates here." : "Our estimates and the simple baseline score the same here.")
          : el("p", "muted", "Nothing is scored yet."),
      ),
    ),
    section("What is forecast", el("p", "", "Whether each state reports grocery gaps in the next Woolworths state bulletin: the estimate is the share of earlier bulletins reporting gaps there, and a later bulletin settles it. This part is a reconstruction from earlier bulletins."), el("p", "", "Whether each listed company among the incidents closes above its last price by a set day: the estimate is the share of past stretches of the same length in which it did. Each was recorded before the next trading day and is settled by Hindcast (#7082, by NFT KING) once the day has passed."), el("small", "muted", "Neither is a model of the incident, and neither has been calibrated.")),
    ledger.some((r) => r.kind === "asx-price") ? section("Share price forecasts", ...ledger.filter((r) => r.kind === "asx-price").map(shareForecast)) : null,
    section(
      "Ledger",
      div(
        "table ledger-table",
        div("trow th", span("", "Issued"), span("", "For"), span("", "Ours"), span("", "Last time"), span("", "Outcome"), span("", "Error² ours / last")),
        ...ledger.map((r) => div("trow", el("time", "mono", date(r.issuedAt)), span("", r.region), span("mono", percent(r.probability)), span("mono", percent(r.baseline)), span(r.outcome == null ? "muted" : "", r.outcome == null ? "Open" : r.kind === "asx-price" ? (r.outcome ? "Above" : "Not above") : r.outcome ? "Gap" : "No gap"), span("mono", `${squared(r.probability, r.outcome)} / ${squared(r.baseline, r.outcome)}`))),
      ),
    ),
  );
}
function developersDoc() {
  const base = location.origin;
  const examples = [
    ["List incidents and versions", `curl -s ${base}/api/cascade`],
    ["A cascade as of a date", `curl -s "${base}/api/cascade?id=au-woolworths-dc&as_of=2026-12-15"`],
    ["Trace the chain to a node", `curl -s "${base}/api/cascade?id=au-woolworths-dc&trace=org:inghams"`],
    ["Run the investigation, streamed", `curl -N "${base}/api/cascade?id=au-woolworths-dc&live=1"`],
    ["Detonate", `curl -s ${base}/api/detonate -H 'content-type: application/json' -d '{"target":"Telstra","durationHours":168,"scenario":"worst"}'`],
    ["My footprint", `curl -s ${base}/api/footprint -H 'content-type: application/json' -d '{"domain":"example.com.au","suppliers":["Inghams"],"states":["QLD"]}'`],
    ["MCP tools", `curl -s ${base}/api/mcp -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`],
  ];
  const out = div("console-out");
  const caps = state.index?.capabilities || [];
  return div(
    "doc",
    div("brief-head", el("h1", "", "Use Cascade from your own code"), el("p", "lead", "REST, server-sent events, MCP and signed webhooks. Everything the map shows comes from these endpoints.")),
    section("Try it", ...examples.map(([t, c]) => div("example", el("strong", "", t), el("pre", "", c)))),
    section(
      "Run an MCP call here",
      btn("btn outline", "cascade_get_cascade", async () => {
        out.replaceChildren(span("spinner"));
        try {
          const r = await request("/api/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "cascade_get_cascade", arguments: { incidentId: state.incidentId || "au-woolworths-dc" } } }, 20000);
          out.replaceChildren(json(JSON.parse(r.result.content[0].text).stats));
        } catch {
          out.replaceChildren(el("p", "notice", "No response."));
        }
      }, icon("command", 15), "Call cascade_get_cascade"),
      out,
      el("small", "muted", 'MCP client config: {"mcpServers":{"telegraph-cascade":{"url":"' + base + '/api/mcp"}}}'),
    ),
    section("Webhooks", el("p", "", "Each scheduled cycle sends a cascade.changed event listing what changed per incident (new organisations, status changes, new findings) to CASCADE_WEBHOOK_URL. The notice monitor sends cascade.incident.material_delta. GET /api/webhooks shows a sample of each."), el("pre", "", "X-Cascade-Signature-256: sha256=HMAC_SHA256(CASCADE_WEBHOOK_SECRET, raw body)")),
    caps.length ? section("Telegraph miners in this product", ...caps.map((m) => div("cap", div("row", el("strong", "", m.name), chip(m.id ? `#${m.id}` : "not registered yet", "mono")), el("small", "", m.role), el("small", "muted", `${m.intent ? `${m.intent} · ` : ""}built by ${m.builder}`), m.docs ? link(m.docs, icon("external", 13), "Source") : m.docsOffline ? el("small", "muted", `Source page offline: ${m.docsOffline}`) : null))) : null,
    gapsSection(),
  );
}

// ---------- command palette ----------
function palette() {
  const d = $("#palette");
  const input = el("input");
  input.type = "search";
  input.placeholder = "Ask in your own words, or type a name";
  input.setAttribute("aria-label", "Search");
  const list = div("pal-list");
  const g = current();
  const incidents = state.index?.incidents || [];
  // Every saved map is read, so a company in a hack that is not open can be found too.
  const maps = new Map(g && g !== BLANK && !mine() ? [[g.incidentId, g]] : []);
  const open = ({ route, id, node, description }) => async () => {
    // A personal description fills the situation form fresh: old answers, results and models would not fit it.
    if (description && description !== state.footprint.about.text) {
      const f = state.footprint, a = f.about;
      Object.assign(a, { text: description, domain: "", answers: {}, result: null, busy: false, error: null, cases: null, lastCases: null, ripple: null, run: a.run + 1 });
      f.route = null;
      f.result = null;
    }
    await go(route, { id });
    if (node) select(node);
    if (description) $('[aria-label="What you do"]')?.focus(); // words stay editable; nothing is sent yet
  };
  const fill = (q) => () => {
    input.value = q;
    input.oninput();
    input.focus();
  };
  let note = null;
  const items = () => {
    note = null;
    const q = input.value.toLowerCase().trim();
    if (!q) return examples(incidents, state.incidentId).map((x) => ({ label: x, hint: "Example", stay: true, run: fill(x) }));
    const acts = [
      ...Object.entries(ROUTES).map(([k, r]) => ({ label: `Go to ${r.title}`, hint: "Page", run: () => go(k) })),
      { label: stage.layout === "geo" ? "Arrange by order (rings)" : "Arrange by location (map)", hint: "Layout", run: () => (stage.setLayout(stage.layout === "geo" ? "rings" : "geo"), mapUi()) },
      { label: throughTelegraph() ? "Investigate now through Telegraph" : "Investigate now", hint: "Action", run: async () => {
        if (state.route !== "providers") await go("providers");
        runLive();
      } },
    ].filter((x) => `${x.label} ${x.hint}`.toLowerCase().includes(q));
    const answers = find(input.value, { maps: [...maps.values()], incidents, openId: state.incidentId });
    // "Nobody was affected" is said only once every saved map has been read.
    if (!reading && incidents.every((i) => maps.has(i.id))) note = answers.note || null;
    const found = answers.map((x) => ({ ...x, run: open(x) }));
    return [...found, ...acts].slice(0, 12);
  };
  let active = 0;
  let reading = true;
  const draw = () => {
    const xs = items();
    active = Math.min(active, Math.max(0, xs.length - 1));
    if (!xs.length) return list.replaceChildren(el("p", "pal-none", reading ? "Looking through the saved maps…" : "Nothing in the saved maps matches that. Try a company, an incident or an industry."));
    list.replaceChildren(
      ...(note ? [el("p", "pal-note", note)] : []),
      ...xs.map((x, i) => {
        const b = btn("pal-item", x.label, () => {
          if (!x.stay) d.close();
          x.run();
        }, span("", x.label), el("small", "muted", x.hint));
        if (i === active) b.setAttribute("aria-selected", "true");
        return b;
      }),
    );
  };
  input.oninput = () => {
    active = 0;
    draw();
  };
  input.onkeydown = (e) => {
    const xs = items();
    if (e.key === "ArrowDown") active = Math.min(xs.length - 1, active + 1);
    else if (e.key === "ArrowUp") active = Math.max(0, active - 1);
    else if (e.key === "Enter" && xs[active]) {
      e.preventDefault();
      if (!xs[active].stay) d.close();
      return xs[active].run();
    } else return;
    e.preventDefault();
    draw();
  };
  $("#palette-body").replaceChildren(el("label", "pal-input", icon("search", 16), input, el("kbd", "", "Esc")), list);
  draw();
  d.showModal();
  input.focus();
  Promise.allSettled(incidents.filter((i) => !maps.has(i.id)).map(async (i) => maps.set(i.id, await loadCascade(i.id)))).then(() => {
    reading = false;
    if (d.open && input.isConnected && input.value.trim()) draw();
  });
}
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    palette();
  } else if (e.key === "/" && !e.target.closest("input,textarea,select") && !$("#palette").open) {
    e.preventDefault();
    palette();
  } else if (e.key === "Escape" && closePopups()) {
    e.preventDefault();
  } else if (e.key === "Escape" && state.selected && !$("#palette").open && !$("#modal").open) select(null);
});
for (const d of [$("#palette"), $("#modal")]) d.addEventListener("click", (e) => e.target === d && d.close());

// The map boxes and the phone menu close when you press anywhere outside them, or Escape.
function closePopups(target) {
  let closed = false;
  for (const box of document.querySelectorAll("#map-ui details[open]"))
    if (!target || !box.contains(target)) {
      if (box.contains(document.activeElement)) box.querySelector("summary").focus();
      box.open = false;
      closed = true;
    }
  if (document.body.classList.contains("menu-open") && !target?.closest(".rail-tools, #menu-btn")) {
    setMenu(false);
    closed = true;
  }
  return closed;
}
// On the finished click, not the press: closing one box moves the button of the other.
document.addEventListener("click", (e) => closePopups(e.target), true);

// ---------- boot ----------
async function openIncident(id) {
  state.incidentId = id;
  // The "you came from this incident" note belongs to that incident only.
  if (state.footprint.context && state.footprint.context.id !== id) state.footprint.context = null;
  state.cascade = null;
  renderRight();
  try {
    state.cascade = await loadCascade(id);
  } catch {
    right.replaceChildren(el("p", "notice", "This cascade could not be loaded. Check the connection and reload."));
  }
}
async function boot({ keepCascade = false } = {}) {
  stopPlay();
  state.route = routeFromPath();
  const params = new URLSearchParams(location.search);
  await loadIndex();
  const ids = state.index.incidents.map((i) => i.id);
  const id = ids.includes(params.get("id")) ? params.get("id") : state.incidentId || ids[0];
  if (params.has("id") && !ids.includes(params.get("id"))) toast("Incident not found. Showing the first one.");
  else if (params.has("id") && state.route === "live") {
    state.route = "affected";
    history.replaceState(null, "", `/affected${location.search}`);
  }
  if (state.route !== "replay") state.asOf = null;
  // Coming back to the own-situation page must not resurrect a stale model or a context from another incident.
  if (state.route !== "footprint" && state.footprint.about) {
    state.footprint.about.ripple = null;
    state.footprint.context = null;
  }
  if (stepOf(state.route) >= 0) state.step = state.route;
  // Set the incident before drawing links, so copied and new-tab links keep the incident id.
  const changed = id !== state.incidentId || !state.cascade;
  state.incidentId = id;
  updateRail();
  renderFoot();
  tide.surge();
  if (!keepCascade || changed) await openIncident(id);
  state.selected = params.get("node") || null;
  if (state.route === "replay" && !state.asOf && state.cascade) {
    const t = timelineDates(state.cascade);
    state.asOf = t?.ticks.find((d) => d > t.start) || t?.start || null;
  }
  renderLeft();
  renderTimeline();
  paint({ fit: true });
  renderRight();
  // My situation is a form over a blank map, so on a phone its sheet starts higher.
  if (state.route === "footprint" && sheet.snap === "peek") sheet.open("half");
  // My situation is the visitor's own, so no company is named beside it.
  const about = state.route === "footprint" ? "" : ` · ${incidentMeta(id)?.organisation || "Cascade"}`;
  document.title = `${ROUTES[state.route].title}${about} | Telegraph Cascade`;
}

buildRail();
netStatus();
mapUi();
boot().catch((e) => {
  console.error(e);
  right.replaceChildren(el("h1", "", "Cascade unavailable"), el("p", "notice", "The desk could not start."), btn("btn outline", "Reload", () => location.reload()));
});
request("/api/live-feed", null, 12000)
  .then((feed) => {
    feedEpoch = feed?.telegraph?.epoch ?? null;
    netStatus();
  })
  .catch(() => {});
