// SPDX-License-Identifier: Apache-2.0
// The guided walk through one hack: what happened, who it reached, what it cost, who says so and what could follow.
// Every sentence is built from the saved map. Where the map has no figure, the step says so.
import { el, div, span, btn, icon, link, date, details } from "./ui.js";
import { KINDS, audM, range, beneficiary, gained, conditional, leftOut, periodOf, regulator } from "./core.js";
import { badge, chip, section, verificationLine } from "./panels.js";
import { answersBy, unanswered, testWords, isPublicData, sourceName, noReceiptsNote, providerTitle } from "./answers.js";

export const STEPS = [
  { route: "live", title: "Current hacks", icon: "shield", next: "See who it reached" },
  { route: "affected", title: "Affected companies", icon: "graph", next: "See what it has cost" },
  { route: "money", title: "Loss so far", icon: "coin", next: "See who says so" },
  { route: "providers", title: "Providers and further loss", icon: "list", next: "Try a scenario" },
  { route: "detonate", title: "Simulate", icon: "filter", next: "Follow another hack" },
];
export const stepOf = (route) => STEPS.findIndex((s) => s.route === route);

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
export const inWords = (n) => WORDS[n] || String(n);
const count = (n, one, many = `${one}s`) => `${inWords(n)} ${n === 1 ? one : many}`;

export function head(title, lead, ...more) {
  return div("brief-head", el("h1", "", title), lead ? el("p", "lead", lead) : null, ...more);
}
export const nameOf = (g) => g?.seed?.name || g?.nodes?.find((n) => n.depth === 0)?.name || "this organisation";
export const reached = (g) => g.nodes.filter((n) => n.depth > 0 && n.standing !== "possible" && !["market", "provider", "regulator"].includes(n.kind));
export const possible = (g) => g.nodes.filter((n) => n.standing === "possible");

function relationOf(g, n) {
  const l = g.links.find((x) => x.to === n.id && x.kind !== "infrastructure") || g.links.find((x) => x.from === n.id && x.kind !== "infrastructure");
  const text = l?.relation || "";
  // Links found inside a notice are saved as "A → B"; say that in words.
  if (/→/.test(text)) return `Linked through ${text.split("→")[0].trim()}`;
  return text || KINDS[n.kind] || "";
}
// A company that gained is said to have gained, with the published figure.
const gainedLine = (n) => {
  const m = n.standing !== "possible" && gained(n);
  return m ? `Gained ${range(m)}: ${(m.measure || "extra sales").replace(/^./, (c) => c.toLowerCase())}` : null;
};
const place = (g, onPick) => (n) =>
  btn(`company ${n.standing === "possible" ? "maybe" : ""}`, `Open ${n.name}`, () => onPick(n.id), span("company-copy", el("strong", "", n.name), el("small", "", gainedLine(n) || relationOf(g, n)), n.standing === "possible" ? null : badge(n.status)), icon("right", 14));

const ORDINALS = ["First", "Second", "Third", "Fourth"];
/** "Second incident" for a date one of them began on, when the organisation reported more than one. */
export const incidentOn = (meta, day) => {
  const i = meta?.events?.length > 1 ? meta.events.findIndex((e) => e.at === day) : -1;
  return i < 0 ? null : `${ORDINALS[i] || `Number ${i + 1}`} incident`;
};
/** When one organisation reported more than one incident, each is shown apart, with its own date and notice. */
export function incidentsApart(g, meta) {
  const events = meta?.events || [];
  if (events.length < 2) return null;
  return section(
    `${inWords(events.length)} separate incidents`,
    el("p", "muted", `${nameOf(g)} reported these one after the other. This map covers ${events.length === 2 ? "both" : "all of them"}.`),
    ...events.map((e) => div("finding", div("row", el("strong", "", `${incidentOn(meta, e.at)}: ${e.title}`), el("time", "mono", date(e.at, true))), el("p", "", e.text), ...[e.source, e.also].filter(Boolean).map((s) => link(s.url, icon("external", 13), `${s.label}, ${date(s.at)}`)))),
  );
}
export function affectedHead(g, meta) {
  const hit = reached(g).length,
    maybe = possible(g).length;
  const title = hit ? `${count(hit, "other was", "others were")} affected after ${nameOf(g)} was hit` : `No one else is confirmed affected by what happened at ${nameOf(g)}`;
  const press = reached(g).filter((n) => n.status === "reported").length;
  const caution = press ? el("p", "muted", `${press === hit ? "All of them rest" : `${inWords(press)} of them ${press === 1 ? "rests" : "rest"}`} on news reports that nobody has confirmed.`) : null;
  return head(title, meta.summary || (maybe ? "Its suppliers and partners are on the map, faint, because no source says they were hurt." : "Cascade has found no link to another company yet."), caution);
}
export function affectedLists(g, onPick) {
  const row = place(g, onPick);
  const hit = reached(g).sort((a, b) => a.depth - b.depth);
  const named = possible(g).map((n) => ({ n, said: leftOut(g, n) })).filter((x) => x.said);
  const maybe = possible(g).filter((n) => !beneficiary(n) && !named.some((x) => x.n === n));
  const winners = possible(g).filter(beneficiary);
  const due = g.nodes.filter(regulator);
  return [
    hit.length ? section("Who was affected", el("p", "muted", "Select a name to see how it is connected and who said so."), div("companies", ...hit.map(row))) : null,
    due.length ? section("Reports that may be due", el("p", "muted", "Applies if conditions are met."), div("companies", ...due.map((n) => btn("company", `Open ${n.name}`, () => onPick(n.id), span("company-copy", el("strong", "", n.name), el("small", "", relationOf(g, n))), icon("right", 14))))) : null,
    named.length
      ? section(
          `${inWords(named.length)} named, but not counted`,
          el("p", "muted", "Possible exposure. What was said about them does not say that it happened."),
          ...named.map(({ n, said }) =>
            div(
              "left-out",
              btn("company maybe", `Open ${n.name}`, () => onPick(n.id), span("company-copy", el("strong", "", n.name), el("small", "", said.why)), icon("right", 14)),
              el("q", "", said.quote),
              /^https:\/\//.test(said.url || "") ? link(said.url, icon("external", 13), `${said.publisher || "Source"}${said.publishedAt ? `, ${date(said.publishedAt)}` : ""}`) : null,
            ),
          ),
        )
      : null,
    maybe.length
      ? section(
          `${inWords(maybe.length)} ${hit.length ? "more " : ""}could be exposed`,
          el("p", "muted", "They are linked to it, but no source says that this hack affected them. They are not counted."),
          details("Show them", div("companies", ...maybe.map(row))),
        )
      : null,
    winners.length
      ? section(
          `${inWords(winners.length)} may have gained`,
          el("p", "muted", "A source names them as where business may move. No figure has been published, so they are not counted as affected."),
          details("Show them", div("companies", ...winners.map(row))),
        )
      : null,
  ];
}

// Amounts so far. One that applies only if something happens is shown apart, as further loss.
export const amounts = (g, sign) => g.nodes.flatMap((n) => (n.money || []).filter((m) => m.low != null && m.sign === sign && !conditional(m)).map((m) => ({ n, m })));
const isWeekly = (m) => /(per|a|each|every) week|weekly/i.test(m.measure || "");
const surest = (a, b) => (b.m.basis === "confirmed") - (a.m.basis === "confirmed") || (a.n.depth ?? 9) - (b.n.depth ?? 9) || b.m.high - a.m.high;
export const weeklyLoss = (g) => amounts(g, -1).find(({ n, m }) => n.depth === 0 && isWeekly(m)) || null;

export function moneyHead(g, meta) {
  const [top] = amounts(g, -1).filter(({ m }) => !isWeekly(m)).sort(surest);
  if (!top) return head(`No one has published a loss for ${nameOf(g)} yet`, "Cascade shows an amount only when a source states it, so it does not guess one here. That does not mean that nothing was lost.");
  const what = /sales/i.test(top.m.measure) ? "lost sales" : /earnings|ebit|profit/i.test(top.m.measure) ? "lost earnings" : "losses";
  const title = top.m.basis === "confirmed" ? `${top.n.name} has reported ${range(top.m)} in ${what}` : `${top.n.name} may have ${range(top.m)} in ${what}`;
  const days = periodOf(g, top.n, top.m), weekly = weeklyLoss(g);
  const only = days ? `This covers ${days} only. Anything lost after that is not in it.${weekly?.n === top.n && weekly.m.estimatedBy ? ` ${weekly.m.publishedAt ? `On ${date(weekly.m.publishedAt)}, ` : ""}${weekly.m.estimatedBy}, put it at about ${range(weekly.m)} for each week it lasts.` : ""}` : "This is what has been published, and it may not be the total.";
  const from = top.n.depth === 0 && meta?.events?.length > 1 && meta.events.find((e) => e.loss);
  return head(title, only, el("p", "muted", "Each loss and gain below was published by a company or a named analyst. All amounts are in Australian dollars."), from ? el("p", "muted", `The lost sales are from the ${incidentOn(meta, from.at).toLowerCase()} only, which began on ${date(from.at)}.`) : null);
}
function amountCard({ n, m }, onPick, g) {
  const e = m.evidence || {};
  const days = g && periodOf(g, n, m);
  const what = `${m.measure || "financial effect"}${days && !(m.measure || "").includes(days) ? `, ${days}` : ""}`;
  const who = m.estimatedBy ? `Estimated by ${m.estimatedBy.replace(/ itself$/, "")}.` : m.basis === "confirmed" ? "Reported by the company." : "";
  return div(
    `amount-card ${m.sign > 0 ? "gain" : "loss"}`,
    div("amount-top", span("amount-big", (m.sign > 0 ? "+" : "−") + range(m)), conditional(m) ? badge("conditional", "possible") : badge(m.basis === "confirmed" ? "confirmed" : "estimated", m.basis)),
    el("p", "", btn("inline-link", n.name, () => onPick(n.id)), `: ${what}. ${who}`),
    /^https:\/\//.test(e.url || "") ? link(e.url, icon("external", 13), `${e.publisher || "Source"}${e.publishedAt ? `, ${date(e.publishedAt)}` : ""}`) : null,
  );
}
export function amountCards(g, onPick) {
  const lost = amounts(g, -1).filter(({ m }) => !isWeekly(m)).sort(surest);
  const won = amounts(g, 1).sort(surest);
  return [
    ...lost.map((x) => amountCard(x, onPick, g)),
    won.length ? section("Who gained", ...won.map((x) => amountCard(x, onPick, g))) : null,
    lost.length + won.length > 1 ? el("small", "muted", "Sales and earnings are different measures, so these are not added together.") : null,
  ];
}

export const furtherAmounts = (g) => g.nodes.flatMap((n) => (n.money || []).filter((m) => m.low != null && conditional(m)).map((m) => ({ n, m })));
export function furtherCards(g, onPick) {
  const later = furtherAmounts(g);
  return later.length ? section("Possible further loss", el("p", "muted", "These apply only if what each one names happens. They are not losses so far."), ...later.map((x) => amountCard(x, onPick))) : null;
}

export function providersHead(g) {
  const w = weeklyLoss(g);
  return w
    ? head(`About ${range(w.m)} more for each week it lasts`, `That is an estimate${w.m.estimatedBy ? ` by ${w.m.estimatedBy}` : ""}. Below is everyone who supplied a fact on this map.`)
    : head(`Who supplied the facts about ${nameOf(g)}`, "No source gives a weekly loss, so Cascade does not state one. Below is everyone it asked.");
}
export const weeklyCard = (g, onPick) => {
  const w = weeklyLoss(g);
  return w ? amountCard(w, onPick) : null;
};
// A public data source, such as Yahoo Finance's daily closes, is read directly. It is not a provider and is not counted.
/** One row for each provider that was asked, with what it does and how many of its calls answered. */
export function providerRows(g, capabilities = []) {
  const open = [...new Set((g.calls || []).filter(isPublicData).map(sourceName))];
  const also = open.length ? el("p", "muted public-data", `Also read directly, as public data and not from a provider: ${open.join(", ")}.`) : null;
  const rows = answersBy(g);
  if (!rows.length) return div("", el("p", "muted", "No provider has been asked about this one yet."), also);
  const left = unanswered(g);
  const missingReceipts = noReceiptsNote(g);
  return section(
    "Who answered what",
    el("p", "muted", "Open a provider to see what it was asked, what it said and what stands behind it."),
    missingReceipts ? el("p", "muted", missingReceipts) : null,
    div(
      "companies",
      ...rows.map((p) => {
        const cap = capabilities.find((x) => (p.id && x.id === p.id) || (p.name && x.slug === p.name));
        const role = cap?.role;
        const title = providerTitle(p, capabilities);
        const meta = [p.name && p.name !== title ? p.name : null, p.id ? `miner #${p.id}` : null, p.builder ? `Built by ${p.builder}` : null].filter(Boolean).join(" · ");
        const box = el(
          "details",
          "answers",
          el(
            "summary",
            "company provider",
            span("company-copy", el("strong", "", title), role ? el("small", "", role) : null, meta ? el("small", "muted", meta) : null),
            span("tally", el("strong", "", String(p.ok)), el("small", "", p.ok === p.calls ? (p.calls === 1 ? "answer" : "answers") : `of ${p.calls} answered`)),
          ),
        );
        // Filled when opened, so a long map does not build every answer at once.
        box.ontoggle = () => {
          if (box.open && box.children.length === 1) box.append(...providerAnswers(p));
        };
        return box;
      }),
    ),
    left.length ? details(`Nobody could answer · ${left.length}`, el("ul", "plain", ...left.slice(0, 40).map((q) => el("li", "", q)))) : null,
    also,
  );
}
function providerAnswers(p) {
  const test = el("p", "muted", "Reading its test results from Telegraph…");
  if (p.id) telegraphTest(p).then((lines) => (test.textContent = lines.join(" ")));
  else test.textContent = "This provider has no Telegraph number on this map, so there is no test to show.";
  return [
    div("answer-test", el("strong", "", "How it is scored"), test, el("small", "muted", "That is Telegraph's test of the provider, not a mark for the answers below. Each fact below says how it was checked.")),
    ...p.asked.map((a) =>
      div(
        "answer",
        el("p", "q", a.question),
        a.ok ? (a.answer ? el("p", "", a.answer) : null) : el("p", "bad", `No answer: ${a.error}`),
        a.receiptUrl
          ? div(
              "row wrap",
              a.receiptSummary ? el("small", "muted", `${a.receiptSummary} ·`) : null,
              link(a.receiptUrl, icon("external", 13), "Open the raw proof"),
            )
          : null,
        a.intentNote ? el("small", "muted", a.intentNote) : null,
        a.ok && !a.facts.length ? el("small", "muted", "Nothing from this answer was added to the map.") : null,
        a.facts.length
          ? details(
              `${a.facts.length} ${a.facts.length === 1 ? "fact" : "facts"} on the map`,
              ...a.facts.map((f) => div("fact", div("row", badge(f.status)), el("p", "", f.statement), f.evidence ? link(f.evidence.url, f.evidence.publisher || "Source") : el("small", "muted", "No source page was given."), f.check && (f.check.result || f.check.method) !== f.evidence?.publisher ? verificationLine(f.check) : null)),
            )
          : null,
      ),
    ),
  ];
}
// Read from Telegraph's public record, once per provider.
const tests = new Map();
function telegraphTest(p) {
  if (!tests.has(p.id))
    tests.set(
      p.id,
      fetch(`https://devnode.telegraphprotocol.com/api/miners/${encodeURIComponent(p.id)}`, { signal: AbortSignal.timeout(12000) })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => testWords(d.miner, p.intents))
        .catch(() => {
          tests.delete(p.id);
          return ["Telegraph's test results could not be read just now."];
        }),
    );
  return tests.get(p.id);
}
/** Online services that two or more companies on the map both use: one failure there would reach them all. */
export function sharedServices(g, onPick) {
  const orgs = new Map(g.nodes.filter((n) => n.kind === "organisation").map((n) => [n.id, n.name]));
  const rows = g.nodes
    .filter((n) => n.kind === "provider")
    .map((n) => ({ n, users: [...new Set(g.links.filter((l) => l.from === n.id || l.to === n.id).map((l) => orgs.get(l.from === n.id ? l.to : l.from)).filter(Boolean))] }))
    .filter((x) => x.users.length > 1)
    .sort((a, b) => b.users.length - a.users.length);
  if (!rows.length) return null;
  return section(
    "Services they share",
    el("p", "muted", "If one of these failed, it could reach every company listed beside it."),
    div("companies", ...rows.map(({ n, users }) => btn("company", `Open ${n.name}`, () => onPick(n.id), span("company-copy", el("strong", "", n.name), el("small", "", users.join(", "))), chip(`${users.length}`, "mono"), icon("right", 14)))),
  );
}
