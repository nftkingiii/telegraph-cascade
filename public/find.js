// SPDX-License-Identifier: Apache-2.0
// Added in the community continuation, December 2026. See CHANGES.md.
// Search in plain words. A question is read for two things: what it is about (which page answers it) and which
// companies, hacks or industries it names. Names come only from the saved maps, so nothing here is made up,
// and no miner is asked.

// The words that point to each page. The first page listed wins a tie.
const TOPICS = [
  ["footprint", /\b(my|our|me|we|us|i)\b.*\b(business|company|shop|store|stand|farm|cafe|work|suppliers?|customers?|affected|exposed|reach|hit|sell|buy|run|own)\b|\b(reach|affect|hit) (me|us)\b/],
  ["detonate", /\bwhat if\b|\bwhat (would )?happens? (if|when)\b|\bsimulat|\bgoes? down\b|\bwent down\b|\bscenario/],
  ["money", /\bcosts?\b|\bmoney\b|\bloss(es)?\b|\blos[et]\b|\blosing\b|\bhow much\b|\brevenue\b|\bdollars?\b|\bprofit|\bgained?\b|\bexpensive\b|\bshare price\b/],
  ["providers", /\bnext\b|\bwatch\b|\bmonitor\b|\bget worse\b|\bcould (still )?happen\b|\bfurther\b|\bproviders?\b|\bcheck(ed)?\b|\bminers?\b/],
  ["replay", /\bwhen\b|\btimeline\b|\bhistory\b|\bday by day\b|\breplay\b/],
  ["calibration", /\baccura|\bforecasts?\b|\bpredict|\bhow good\b|\btrack record\b/],
  ["affected", /\bwho\b|\baffected\b|\bhit by\b|\bconnected\b|\bdepends?\b|\bsuppl(y|ies|iers?)\b|\bcustomers?\b|\bimpact/],
  ["live", /\bcurrent\b|\blatest\b|\bhappening\b|\bhappened\b|\brecent\b|\bnew hacks?\b|\bhacks\b|\btoday\b/],
];
// Everyday words for the industry names used in the maps.
const ALSO = {
  shops: "retail", shop: "retail", stores: "retail", store: "retail", retailers: "retail",
  supermarket: "staples", supermarkets: "staples", grocery: "staples", groceries: "staples", grocer: "staples",
  farm: "food", farms: "food", farmers: "food", phone: "telecommunication", internet: "telecommunication", telco: "telecommunication",
  post: "postal", mail: "postal", parcels: "postal", delivery: "transportation", freight: "transportation", transport: "transportation",
  bank: "banks", banking: "banks", finance: "financial", mortgage: "financial",
};
const COMMON = new Set("a an and any are as at be been by can could did do does for from get goes had has hack hacked hacks happen happened happens have how i if in into is it its latest many me money much my new of on or our out should so some something tell than that the their them there these they this to today up us was watch we were what when where which who whose why will with would you your affected after attack attacked breach company companies cost costs cyber down hit incident incidents lose loss losses lost next group limited ltd pty australia australian services service".split(" "));

export const words = (s) =>
  String(s || "").toLowerCase().replace(/['’]s\b/g, "").replace(/[^a-z0-9&]+/g, " ").trim().split(" ").filter(Boolean);
const telling = (xs) => xs.filter((w) => w.length > 1 && !COMMON.has(w));

// A first-person description of what the person does ("I run ...", "We use ...", "Our ...") goes to the
// own-situation page. A question like "what should I watch next" does not match.
const description = (text) => /^(?:i(?:['’]m| am)?|we(?:['’]re| are)?|my|our)\s+\S/i.test(String(text).trim());

/** The page a question asks for, or null when it only names something. */
export function topicOf(text) {
  if (description(text)) return "footprint";
  const t = ` ${words(text).join(" ")} `;
  return TOPICS.find(([, r]) => r.test(t))?.[0] || null;
}

// How much of `name` the question gives, from 0 to 1. The last word may still be being typed.
function named(name, asked) {
  const own = telling(words(name));
  if (!own.length || !asked.length) return 0;
  const last = asked[asked.length - 1];
  const hit = own.filter((w) => asked.includes(w) || (last.length > 2 && w.startsWith(last)));
  return hit.length ? 0.5 + hit.length / own.length / 2 : 0;
}

const SAYS = {
  affected: (x) => `Who was affected by the ${x} incident`,
  money: (x) => `What the ${x} incident has cost so far`,
  providers: (x) => `What to watch next after the ${x} incident`,
  replay: (x) => `The ${x} incident day by day`,
  detonate: () => "Simulate an outage and see who it reaches",
  footprint: () => "Check whether a hack could reach your company",
  calibration: () => "How Cascade's forecasts have scored",
  live: () => "All current incidents",
};
const ANY = new Set(["detonate", "footprint", "calibration", "live"]);
const where = (n) => (n.depth === 0 ? "Where it began" : n.standing === "possible" ? "Possible exposure" : n.kind === "regulator" ? "A report may be due" : n.depth != null ? "Affected" : "Provider");

// Affected means a map records a consequence for it. Possible exposure is never that.
const wasHit = (n) => n.standing === "consequence";

/**
 * What a question leads to, best first: [{ label, hint, route, id, node }]. The list carries a `note` when the
 * question asks who in an industry was affected and the maps record nobody.
 * `maps` are the saved maps read so far, `incidents` the full list of hacks, `openId` the hack on screen.
 */
export function find(text, { maps = [], incidents = [], openId = null, limit = 10 } = {}) {
  const topic = topicOf(text);
  const asked = telling(words(text));
  const out = [];
  const add = (score, x) => out.push({ score: score + (x.id && x.id === openId ? 0.3 : 0), ...x });

  const about = new Set();
  for (const i of incidents) {
    const s = named(i.organisation, asked);
    if (!s) continue;
    about.add(i.id);
    const page = topic && !ANY.has(topic) ? topic : "affected";
    add(s + 2, { label: SAYS[page](i.organisation), hint: i.title || "Incident", route: page, id: i.id });
  }
  for (const g of maps)
    for (const n of g.nodes || []) {
      if (n.id === g.origin && about.has(g.incidentId) && topic) continue;
      const s = named(n.name, asked);
      if (s) add(s + (topic ? 1.4 : 2.4) - (n.kind === "organisation" ? 0 : 0.6), { label: n.name, hint: `${where(n)} · ${g.seed.name} incident`, route: "affected", id: g.incidentId, node: n.id });
    }
  // An industry, in everyday words: "which banks were affected".
  const kinds = asked.map((w) => ALSO[w] || w).filter((w) => w.length > 3);
  const matched = new Set(); // the question's own words that named an industry
  let anyHit = false,
    anyListed = false;
  if (kinds.length)
    for (const g of maps)
      for (const n of g.nodes || [])
        if (n.industry && n.kind === "organisation" && words(n.industry).some((w) => kinds.includes(w))) {
          for (const w of asked) if (words(n.industry).includes(ALSO[w] || w)) matched.add(w);
          anyListed = true;
          anyHit ||= wasHit(n);
          // Those recorded as affected come first, ahead even of possible exposure on the hack on screen.
          if (!out.some((x) => x.node === n.id && x.id === g.incidentId))
            add(wasHit(n) ? 1.5 : 1, { label: n.name, hint: `${n.industry} · ${where(n).toLowerCase()} · ${g.seed.name} incident`, route: "affected", id: g.incidentId, node: n.id });
        }
  // A first-person description of a business is a personal check, not a lookup.
  if (description(text))
    add(10, { label: "Check how this could affect me", hint: "Review your words before sending", route: "footprint", id: openId, description: String(text).trim().slice(0, 300) });
  // The page itself, when the question does not name a hack.
  else if (topic && !about.size) {
    const open = incidents.find((i) => i.id === openId);
    if (ANY.has(topic)) add(3.5, { label: SAYS[topic](), hint: "Page", route: topic, id: openId });
    else if (!asked.length && open) add(3.5, { label: SAYS[topic](open.organisation), hint: "The incident on screen", route: topic, id: open.id });
  }
  const list = out.sort((a, b) => b.score - a.score).slice(0, limit);
  if (anyListed && !anyHit && !about.size && /\b(affected|hit|hacked|breached|impacted)\b/i.test(text))
    list.note = `Nothing on the saved maps says any company matching “${[...matched].join(" ")}” was affected. Below is possible exposure only.`;
  return list;
}

/** Questions to press, written from the hacks that are on the list now. */
export function examples(incidents = [], openId = null) {
  const open = incidents.find((i) => i.id === openId) || incidents[0];
  const other = incidents.find((i) => i.id !== open?.id);
  return [
    ...(open ? [`Who was affected by the ${open.organisation} incident?`, `How much has the ${open.organisation} incident cost?`] : []),
    ...(other ? [`What should I watch next after the ${other.organisation} incident?`] : []),
    "Could a hack reach my business?",
    "What happens if a big company goes down?",
  ];
}
