// SPDX-License-Identifier: Apache-2.0
// Changed in the community continuation, December 2026. See CHANGES.md.
// Panel content: incident brief, node inspector, money ledger, verification trail. Pure DOM builders.
import { el, div, span, btn, icon, link, date, details, json } from "./ui.js";
import { placeFor } from "./places.js";
import { STATUS, KINDS, pathTo, audM, range, revenueCounts, conditional, marketGroups, leftOut, beneficiary, namedBy, ownerOf, regulator } from "./core.js";
import { receiptSummary, receiptIntentNote } from "./answers.js";

export const badge = (status, text) => span(`badge st-${status}`, text || STATUS[status]?.label || status);
export const chip = (text, cls = "") => span(`chip ${cls}`, text);
const order = (d) => (d === 0 ? "Origin" : d == null ? "Infrastructure" : d === 1 ? "1 step from the hack" : `${d} steps from the hack`);
const host = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
const safeUrl = (u) => (/^https:\/\//.test(u || "") ? u : null);

export function stat(label, value, sub, cls = "") {
  return div(`stat ${cls}`, el("small", "", label), span("value", value), sub ? el("small", "sub", sub) : null);
}

export function evidenceItem(e, { verification } = {}) {
  if (!e) return null;
  const url = safeUrl(e.url);
  return div(
    "evidence",
    e.quote ? el("blockquote", "", `“${e.quote}”`) : null,
    e.record ? el("p", "record", `Register record, not a quote. ${e.record}`) : null,
    div(
      "row ev-meta",
      url ? link(url, icon("external", 13), e.publisher || host(url)) : span("muted", e.publisher || "Source"),
      e.publishedAt ? el("time", "mono", date(e.publishedAt, true)) : null,
      e.sourceType ? span("muted", e.sourceType) : null,
    ),
    e.reread ? rereadLine(e.reread) : null,
    verification ? verificationLine(verification) : null,
  );
}

// What a page reader found when it read the cited page again.
function rereadLine(r) {
  const ok = r.result === "re-read and matched";
  const who = r.by === "zk-docgraph" ? "First reader" : "Second reader";
  const said = r.result === "read again by the same reader"
    ? "Read again by the same reader, so not counted"
    : `${who}: ${ok ? "quote re-read and matched" : r.result === "not found" ? "quote not found" : "page not readable"}`;
  return div(`verify ${ok ? "ok" : r.result === "not found" ? "miss" : ""}`, icon(ok ? "shield" : "info", 14), span("", `${said}, ${date(r.at)}${r.why ? `. ${r.why}` : ""}`), span("mono muted", r.by));
}

export function verificationLine(v) {
  if (!v) return null;
  // The price miner's median takes in the same feeds as the closes, so older maps' matches are not shown as checks.
  const ok = v.matched === true && v.by !== "truvian-asx-price" && !v.sameReader;
  const answer = v.sameReader ? "Read again by the same reader, so not counted" : v.result || v.method;
  const said = v.readOn ? `${answer}, read on ${date(v.readOn, true)}` : answer;
  return div(`verify ${ok ? "ok" : v.matched === false ? "miss" : ""}`, icon(ok ? "shield" : "info", 14), span("", said), v.by ? span("mono muted", v.by) : null);
}

/** One Telegraph call: who answered, how it travelled, how long it took. */
// Says plainly whether a call went through Telegraph.
export function callRoute(c) {
  if (c.transport === "public-data") return ["Public data, not through Telegraph", "warn"];
  if (c.transport === "none") return ["Not sent", "warn"];
  if (!c.transport?.startsWith("telegraph")) return ["Direct to the miner, not through Telegraph", "warn"];
  if (!c.routedThroughTelegraph) return ["Not sent through Telegraph", "warn"];
  return c.ok === false ? ["Sent to Telegraph, failed", "warn"] : ["Through Telegraph", "tg"];
}
export function routeSummary(all) {
  // Answers kept from an earlier run are counted apart from the calls this map made.
  const calls = all.filter((c) => !c.reused);
  const kept = all.length - calls.length;
  const through = calls.filter((c) => callRoute(c)[1] === "tg").length;
  const tried = calls.filter((c) => c.transport?.startsWith("telegraph")).length - through;
  const rest = calls.length - through - tried;
  return [
    `${calls.length} call${calls.length === 1 ? "" : "s"}`,
    through ? `${through} through Telegraph` : "none through Telegraph",
    tried ? `${tried} tried through Telegraph without an answer` : null,
    through && rest ? `${rest} not through Telegraph` : null,
    kept ? `${kept} kept from an earlier read` : null,
  ]
    .filter(Boolean)
    .join(", ");
}

export function callCard(c) {
  if (!c) return null;
  const via = chip(...callRoute(c));
  const receipt = safeUrl(c.receiptUrl);
  const summary = receipt ? receiptSummary(c) : "";
  const intentNote = receipt ? receiptIntentNote(c.intent, c.question) : null;
  const title = c.miner?.name || c.miner?.slug || c.provider || "Data source";
  return div(
    "call",
    div("row", el("strong", "", title), via),
    c.question ? el("p", "q", c.question) : null,
    div(
      "call-meta mono",
      c.miner?.slug && c.miner.slug !== title ? span("", c.miner.slug) : null,
      c.miner?.id ? span("", `#${c.miner.id}`) : null,
      c.intent ? span("", c.intent) : null,
      c.registration?.activation ? span("", `registration ${c.registration.activation}${c.registration.routable === false ? " · not routable yet" : ""}`) : null,
      c.telegraphEpoch ? span("", `epoch ${c.telegraphEpoch}`) : null,
      c.latencyMs != null ? span("", `${c.latencyMs} ms`) : null,
      c.costUsd ? span("", `${c.costUsd} USDC`) : null,
      c.cached ? span("", "reused, not charged again") : null,
      c.readOn ? span("", `read on ${date(c.readOn, true)}, not asked again`) : null,
      c.ok === false ? span("bad", c.error || "failed") : null,
    ),
    c.miner?.builder ? el("small", "", `Built by ${c.miner.builder}`) : null,
    c.fallbackReason
      ? el("small", "warn", `${c.transport === "public-data" ? "Used because the miner gave no usable answer" : "Tried Telegraph first, then asked the miner directly"}: ${c.fallbackReason}`)
      : null,
    receipt
      ? div(
          "row wrap",
          summary ? el("small", "muted", `${summary} ·`) : null,
          link(receipt, icon("external", 13), "Open the raw proof"),
          el("small", "muted", "Its public page is ready within about 3 hours of the call."),
        )
      : null,
    intentNote ? el("small", "muted", intentNote) : null,
    c.receipt ? details("Receipt details", json(c.receipt)) : null,
    !c.receipt && callRoute(c)[1] === "tg" ? el("small", "muted", "No receipt came back with this call.") : null,
  );
}

export function chain(graph, id, onPick) {
  const p = pathTo(graph, id);
  if (!p?.length) return null;
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  let at = graph.nodes.find((n) => n.depth === 0)?.id;
  const steps = [];
  for (const l of p) {
    const next = l.from === at ? l.to : l.from;
    steps.push({ from: byId.get(at), to: byId.get(next), link: l });
    at = next;
  }
  return div(
    "chain",
    ...steps.map((s, i) =>
      btn(
        `chain-step o-${Math.min(4, i + 1)}`,
        `Open ${s.to?.name}`,
        () => onPick(s.to.id),
        span("step mono", String(i + 1).padStart(2, "0")),
        span("", el("strong", "", s.to?.name), el("small", "", s.link.relation || KINDS[s.link.kind]), badge(s.link.status)),
        icon("right", 14),
      ),
    ),
  );
}

export function nodeInspector(graph, id, { onPick, onClose }) {
  const n = graph.nodes.find((x) => x.id === id);
  if (!n) return el("p", "notice", "This node is not in the selected view.");
  const findings = graph.findings.filter((f) => f.subject === id || f.object === id).filter((f) => f.kind !== "lead" || f.subject === id);
  const qs = graph.questions.filter((q) => q.about === id || (n.questionIds || []).includes(q.id));
  const callsBy = new Map(graph.calls.map((c) => [c.id, c]));
  const money = (n.money || []).filter((m) => m.low != null || m.measure);
  const head = div(
    "insp-head",
    div("row", el("h1", "", n.name), btn("icon-btn", "Close", onClose, icon("x", 18))),
    el("small", "muted", regulator(n) ? "Regulator · A report may be due" : `${KINDS[n.kind] || n.kind} · ${n.standing === "possible" ? "Possible exposure" : order(n.depth)}`),
    div("row wrap", n.standing === "possible" ? chip("Possible exposure") : badge(n.status), n.ticker ? chip(`ASX: ${n.ticker}`) : null, n.industry ? chip(n.industry) : null),
    el("p", "muted", n.standing === "possible" ? whyPossible(graph, n) : STATUS[n.status]?.label ? explain(n) : ""),
  );
  const place = placeFor(n);
  const where = place
    ? el("small", "muted", `${[place.city, place.country].filter(Boolean).join(", ") || "Location not recorded"} · ${place.basis || "Headquarters"}`)
    : el("small", "muted", "Location not known. It is drawn near the organisation that links it and marked with a question mark, so its place on the map means nothing.");
  return div(
    "inspector",
    head,
    where,
    money.length
      ? section(
          "Money",
          ...money.map((m) =>
            div(
              `money-row ${m.sign > 0 ? "gain" : "loss"}`,
              span("amount", m.low != null ? (m.sign > 0 ? "+" : "−") + range(m).replace("$", "A$") : "Not quantified"),
              span("", el("strong", "", m.measure || "Financial effect"), el("small", "", `${conditional(m) ? "possible, not a loss so far · " : ""}${m.basis}${m.estimatedBy ? " · estimate by " + m.estimatedBy : ""}`)),
              m.evidence?.url ? link(m.evidence.url, icon("external", 13)) : null,
            ),
          ),
          el("small", "muted", "A loss at one organisation is never counted as a gain at another."),
        )
      : null,
    n.market ? marketCard(n) : null,
    graph.nodes.find((x) => x.depth === 0)?.id !== id ? section("How it connects to the origin", chain(graph, id, onPick)) : null,
    // Component findings ("part of" a bigger figure): shown as already inside the total, never added to it.
    findings.some((f) => f.component && !f.verification?.failed && f.amount?.low != null)
      ? section(
          "Included in the total",
          ...findings.filter((f) => f.component && !f.verification?.failed && f.amount?.low != null).map((f) =>
            details(`A${range(f.amount)} already included`, el("p", "", f.statement), ...(f.evidence || []).map((e) => evidenceItem(e)), verificationLine(f.verification))),
      )
      : null,
    findings.length
      ? section(
          `Evidence · ${findings.length}`,
          ...findings.slice(0, 12).map((f) =>
            div(
              "finding",
              div("row", badge(f.status), f.publishedAt ? el("time", "mono", date(f.publishedAt, true)) : null),
              el("p", "", f.statement),
              ...(f.evidence || []).slice(0, 2).map((e) => evidenceItem(e)),
              verificationLine(f.verification),
              f.callId && callsBy.get(f.callId) ? details("Answered by", callCard(callsBy.get(f.callId))) : null,
            ),
          ),
        )
      : null,
    qs.length ? section(`Questions investigated · ${qs.length}`, ...qs.map((q) => questionRow(q, callsBy))) : null,
    n.open?.length ? section("Unknowns", ...n.open.map((o) => div("unknown", icon("question", 14), span("", o)))) : null,
  );
}

function whyPossible(graph, n) {
  const said = leftOut(graph, n);
  if (said) return `${said.why}, so it is not counted as affected.`;
  if ((n.tags || []).includes("possible beneficiary")) return "Named as a possible beneficiary. No figure has been published, so it is not counted as affected.";
  const link = graph.links.find((l) => (l.from === n.id || l.to === n.id) && l.kind !== "infrastructure");
  return `${link ? link.relation.replace(/\.$/, "") + ". " : ""}${link?.note || "No source says this incident reached it."}`;
}

function explain(n) {
  const s = n.status;
  if (s === "origin") return "The organisation that reported the incident.";
  if (s === "documented") return "A public document records this relationship. No source states an effect yet.";
  if (s === "stated") return "Named as affected in a company's own disclosure. The size of the effect is not stated.";
  if (s === "observed") return n.kind === "market" ? "Market data. A price move shows correlation, not cause." : "Seen in public DNS when read. Shared infrastructure is exposure, not evidence of compromise.";
  if (s === "estimated") return "A named source estimated this effect. It is not a reported result.";
  if (s === "confirmed") return "The organisation itself, or the origin, published this effect.";
  if (s === "simulated") return "Part of a labelled simulation.";
  return STATUS[s]?.label || "";
}

export function questionRow(q, callsBy) {
  const calls = (q.callIds || []).map((c) => callsBy.get(c)).filter(Boolean);
  return details(
    `${q.status === "open" ? "Open · " : ""}${q.text}`,
    el("p", "muted", q.reason || ""),
    div("row wrap", chip(q.status, `q-${q.status}`), q.capability && q.capability !== "unassigned" ? chip(q.capability) : null),
    q.answer ? el("p", "", q.answer) : null,
    ...calls.map(callCard),
  );
}

export function marketCard(n) {
  const m = n.market;
  const series = m.series || [];
  const w = 260,
    h = 54;
  const vals = series.map((x) => x[1]);
  const lo = Math.min(...vals),
    hi = Math.max(...vals);
  const pts = series.map((x, i) => `${((i / Math.max(1, series.length - 1)) * w).toFixed(1)},${(h - ((x[1] - lo) / (hi - lo || 1)) * (h - 6) - 3).toFixed(1)}`).join(" ");
  const ns = "http://www.w3.org/2000/svg";
  const spark = document.createElementNS(ns, "svg");
  spark.setAttribute("viewBox", `0 0 ${w} ${h}`);
  spark.setAttribute("class", "spark");
  spark.setAttribute("aria-hidden", "true");
  const line = document.createElementNS(ns, "polyline");
  line.setAttribute("points", pts);
  spark.append(line);
  return section(
    "Investor reaction",
    div("stats three", stat(`${n.ticker} shares`, `${m.stockPct > 0 ? "+" : ""}${m.stockPct}%`), stat("S&P/ASX 200", `${m.marketPct > 0 ? "+" : ""}${m.marketPct}%`), stat("Difference", `${m.abnormalPct > 0 ? "+" : ""}${m.abnormalPct} pts`, null, m.abnormalPct < 0 ? "neg" : "pos")),
    spark,
    el("small", "muted", `${date(m.base.date, true)} close to ${date(m.latest.date, true)} close, ${m.sessions} sessions. ${m.method}`),
    n.price ? el("small", "muted", `Cross-check: ${n.price.answer}`) : null,
  );
}

export function section(title, ...kids) {
  const items = kids.flat().filter(Boolean);
  if (!items.length) return null;
  return el("section", "sec", el("h2", "sec-title", title), ...items);
}

// The published amounts are shown as cards above this (steps.js); here is what else moved.
export function moneyLedger(graph, onPick) {
  const { shown, aside } = marketGroups(graph);
  const pct = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;
  const marketRows = (list) =>
    [...list]
      .sort((a, b) => a.market.abnormalPct - b.market.abnormalPct)
      .map((n) => {
        const { base, latest, stockPct, marketPct } = n.market, owner = ownerOf(graph, n);
        return btn(
          `ledger-row ${stockPct < 0 ? "loss" : "gain"}`,
          `Open ${n.name}`,
          () => onPick(n.id),
          span("amount mono", pct(stockPct)),
          span("", el("strong", "", owner ? `${owner.name} shares` : n.name), el("small", "", `${date(base.date)} to ${date(latest.date)}. The market as a whole: ${pct(marketPct)}`)),
        );
      });
  const may = graph.nodes.filter((n) => beneficiary(n) && !(n.money || []).some((m) => m.low != null));
  // Names from one report are listed together, with that report linked once.
  const reports = new Map();
  for (const n of may) {
    const url = namedBy(graph, n)?.url || "";
    reports.set(url, [...(reports.get(url) || []), n]);
  }
  return div(
    "ledger",
    may.length
      ? section(
          "Who else may gain",
          el("p", "muted", "Named as places where shoppers may go instead. No one has published an amount for them."),
          ...[...reports].map(([url, names]) => {
            const e = namedBy(graph, names[0]);
            return div("may-gain", div("row", ...names.map((n) => btn("chip pick", `Open ${n.name}`, () => onPick(n.id), n.name))), url ? link(url, icon("external", 13), `${e.publisher || host(url)}${e.publishedAt ? `, ${date(e.publishedAt)}` : ""}`) : null);
          }),
        )
      : null,
    shown.length
      ? section(
          "What share prices did",
          ...marketRows(shown),
          el("small", "muted", "A price can move for many reasons, so this does not show that the hack caused it. The market as a whole is the S&P/ASX 200. These are not added to the amounts above."),
        )
      : null,
    aside.length
      ? section(
          "Possible exposure only",
          el("p", "muted", "Nothing links their share price to this hack."),
          details("Show their prices", ...marketRows(aside)),
        )
      : null,
    revenueAtStake(graph, onPick),
  );
}

// Reported annual revenue as a day rate, at the three outage lengths the scenarios use. A modelled upper bound
// (every sale stopped), never a loss: it is not added to the losses above.
const STAKE_DAYS = [1, 7, 30];
function revenueAtStake(graph, onPick) {
  const rows = graph.nodes.filter(revenueCounts).sort((a, b) => b.revenue.aud - a.revenue.aud);
  if (!rows.length) return null;
  return section(
    "The most that could be at stake",
    el("p", "muted", "What each company would take in on an average day, week and month. It would lose this much only if every sale stopped."),
    ...rows.map((n) => {
      const v = n.revenue;
      const at = STAKE_DAYS.map((d) => `${audM((v.aud * d) / 365 / 1e6)} in ${d} ${d === 1 ? "day" : "days"}`).join(", ");
      return btn(
        "ledger-row muted-row",
        `Open ${n.name}`,
        () => onPick(n.id),
        span("amount mono", audM(v.aud / 1e6)),
        span("", el("strong", "", n.name), el("small", "", `Revenue in the year to ${date(v.yearEnd, true)}`), el("small", "", at)),
      );
    }),
    el("small", "muted", "Cascade's own sum, not a published loss: the yearly revenue in the ASX's key statistics (read through asx-company-facts #7055), divided by 365. It is not added to the amounts above."),
  );
}

export const fmtMoney = audM;
