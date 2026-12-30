// SPDX-License-Identifier: Apache-2.0
// Changed in the community continuation, December 2026. See CHANGES.md.
// My Footprint: how consequences could reach an organisation that has no relationship with the original incident.
// Four routes, each with its evidence: a named supplier or customer appears in a cascade; the organisation's domain
// shares a provider with organisations in a cascade (public DNS, through Telegraph); it operates in a region or
// industry that a cascade's evidence names; or AEMO reported a grid event in a region where it operates. A route is exposure to investigate, never a finding of compromise.
import { ask } from "./telegraph.js";
import { MINERS, readInfrastructure, readEnrichment, readGridEvents, readDnsCheck, compareDnsProviders, keyOf } from "./capabilities.js";
import { GRID_REGIONS, GRID_NAMES } from "./grid.js";
import { listed } from "./entities.js";
import { loadCascades } from "./detonate.js";
import { sociView } from "./soci.js";
import { pathTo } from "../../public/core.js";

const plain = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const DOMAIN = /^(?=.{4,120}$)([a-z0-9-]+\.)+[a-z]{2,}$/i;
export function cleanDomain(raw) {
  const d = typeof raw === "string" ? raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/:\d+$/, "") : "";
  return DOMAIN.test(d) ? d : null;
}
// The day of a date as given, or nothing: a missing date stays missing.
const dayOf = (s) => (/^\d{4}-\d{2}-\d{2}/.test(s || "") ? String(s).slice(0, 10) : null);

const HOUR = 3_600_000;

// One market day (midnight to midnight AEST, the grid's own clock) when a date is given, otherwise the last 24 hours.
export function gridWindow(date, now = Date.now()) {
  const chosen = /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? Date.parse(`${date}T00:00:00+10:00`) : NaN;
  const valid = Number.isFinite(chosen) && chosen < now;
  const start = valid ? chosen : Math.floor(now / HOUR) * HOUR - 24 * HOUR;
  return { start: new Date(start).toISOString().replace(".000Z", "Z"), hours: 24, date: valid ? date : null };
}

export async function gridExposure({ states, gridDate, env }) {
  const wanted = [...new Set(states.map((s) => String(s).toUpperCase()))];
  const regions = [...new Set(wanted.map((s) => GRID_REGIONS[s]).filter(Boolean))];
  const notCovered = wanted.filter((s) => s === "WA" || s === "NT");
  if (!regions.length) return { grid: notCovered.length ? { window: null, regions: [], notCovered } : null, routes: [], call: null };
  const window = gridWindow(gridDate);
  const r = await ask(
    MINERS.grid,
    { node_or_zone: regions.join(","), interval_start: window.start, window_hours: window.hours },
    { question: `Did AEMO report loss of supply in ${regions.join(", ")} in the 24 hours from ${window.start}?`, env, timeout: 38_000, keep: (data) => regions.every((g) => readGridEvents(data).some((x) => x.region === g)) },
  );
  const read = new Map((r.ok ? readGridEvents(r.data) : []).map((x) => [x.region, x]));
  const out = regions.map((region) => {
    const x = read.get(region);
    return {
      region,
      name: GRID_NAMES[region],
      states: wanted.filter((s) => GRID_REGIONS[s] === region),
      supplyLost: x ? x.supplyLost : null,
      events: x?.events || [],
      noticesChecked: x?.noticesChecked ?? null,
      reason:
        x && x.supplyLost !== null
          ? x.reason
          : x?.noticesUnread
            ? `${x.noticesUnread} of AEMO's notices for this window could not be read just now, so this is unknown, not a sign that supply held.`
            : x?.events.length
              ? "AEMO reported a grid event but its notices do not say whether supply was lost."
              : r.ok && !x
                ? "The grid answer for this region was incomplete, so this is unknown, not a sign that supply held."
                : "AEMO's notices could not be read just now, so this is unknown, not a sign that supply held.",
    };
  });
  const routes = out
    .filter((x) => x.events.length)
    .map((x) => {
      const lost = x.events.filter((e) => e.supplyLost === true);
      const size = lost.map((e) => (e.loadMw ? `${e.loadMw} MW${e.loadPctOfRegion ? ` (${e.loadPctOfRegion}% of the region's demand)` : ""}` : "an unstated amount")).join(" and ");
      return {
        route: "grid",
        status: "stated",
        depth: 1,
        region: x.region,
        viaName: `${x.name} power grid`,
        supplyLost: x.supplyLost,
        events: x.events,
        statement: lost.length
          ? `AEMO reported loss of supply in ${x.name} (${x.region}): ${size}. This is a region-wide figure. It matters to you only if one of your sites there was affected.`
          : `AEMO reported ${x.events.length} grid event${x.events.length > 1 ? "s" : ""} in ${x.name} (${x.region})${x.supplyLost === false ? " and no loss of supply" : "; whether supply was lost is not settled by its notices"}.`,
        callId: r.provenance.id,
      };
    });
  return {
    grid: {
      window: { start: window.start, hours: window.hours, date: window.date },
      regions: out,
      notCovered,
      note: "Region-wide AEMO notices. AEMO does not say which sites lost power, so read an event as \"if this site was affected\", never as \"this site lost power\". Local faults in one suburb are not included.",
      attribution: "Source: Australian Energy Market Operator (AEMO), market notices.",
    },
    routes,
    call: r.provenance,
  };
}

function matchProviderRoutes({ cascades, domain, byName, seenShared, checkedAt, callId, directStatement, sharedStatement }) {
  const routes = [];
  for (const g of cascades) {
    const nodes = new Map(g.nodes.map((n) => [n.id, n]));
    const originNode = nodes.get(g.origin);
    const directProv = originNode ? byName.get(plain(originNode.name)) : null;
    if (originNode && directProv) {
      const dedup = `${g.incidentId}|${originNode.id}|${plain(directProv.provider)}`;
      if (!seenShared.has(dedup)) {
        seenShared.add(dedup);
        routes.push({
          incidentId: g.incidentId,
          origin: g.seed.name,
          via: originNode.id,
          viaName: originNode.name,
          route: "shared provider",
          provider: directProv.provider,
          status: "observed",
          checkedAt,
          mapDate: dayOf(g.generatedAt),
          depth: 2,
          statement: directStatement({ domain, prov: directProv, originNode, cascade: g }),
          callId,
        });
      }
    }
    for (const l of g.links || []) {
      if (l.kind !== "infrastructure") continue;
      const orgNode = nodes.get(l.from);
      const provNode = nodes.get(l.to);
      if (!orgNode || orgNode.kind !== "organisation" || !provNode || provNode.kind !== "provider") continue;
      if (orgNode.domain && orgNode.domain.toLowerCase() === domain) continue;
      if ((orgNode.depth ?? orgNode.linkSteps ?? 99) > 1) continue;
      // Skip links whose only saved note is domain verification with no active service.
      if (/\(domain verification\)\s*$/i.test(l.relation || "") && !/:\s*[^,]+,/.test(l.relation || "")) continue;
      const hit = byName.get(plain(provNode.name));
      if (!hit) continue;
      const dedup = `${g.incidentId}|${orgNode.id}|${plain(hit.provider)}`;
      if (seenShared.has(dedup)) continue;
      seenShared.add(dedup);
      routes.push({
        incidentId: g.incidentId,
        origin: g.seed.name,
        via: orgNode.id,
        viaName: orgNode.name,
        route: "shared provider",
        provider: hit.provider,
        status: "observed",
        checkedAt,
        mapDate: dayOf(g.generatedAt),
        depth: (orgNode.depth ?? orgNode.linkSteps ?? 0) + 2,
        statement: sharedStatement({ domain, prov: hit, orgNode, cascade: g }),
        callId,
      });
    }
  }
  return routes;
}

/**
 * Live domain check for My situation: reuses Countersign Enrich (#6763) for SaaS, CDN, cloud and email providers
 * alongside SkyClaim DNS (#6769) for independent public NS records. Both are optional and report "not-checked"
 * if a miner does not answer; disagreements on NS providers are shown with both sides kept.
 */
export async function domainExposure({ domain, cascades = loadCascades(), env = process.env } = {}) {
  const clean = cleanDomain(domain);
  if (!clean) return { dns: null, routes: [], calls: [] };
  const [enrich, dnsRes] = await Promise.all([
    ask(MINERS.enrichment, { company: clean }, { question: `Which SaaS, CDN, cloud and email providers are observable on ${clean}?`, env, timeout: 8_000 }),
    ask(MINERS.dnsCheck, { name: clean, record_type: "NS" }, { question: `Which DNS name servers and providers are observable on ${clean}?`, env, timeout: 8_000 }),
  ]);
  enrich.provenance.optional = true;
  dnsRes.provenance.optional = true;
  const calls = [enrich.provenance, dnsRes.provenance];
  const seenShared = new Set();
  const routes = [];
  const allProviders = new Set();

  // 1. Countersign Enrich (#6763): SaaS, CDN, cloud and email providers from DNS and HTTP headers.
  let enrichSummary = {
    miner: `${MINERS.enrichment.name} (#${MINERS.enrichment.id})`,
    source: "Public DNS and HTTP headers",
    status: "not-checked",
    checkedAt: null,
    providers: [],
    reason: enrich.ok ? "its answer could not be read" : enrich.provenance?.error || "it did not answer",
  };
  const enrichNsProviders = [];
  const enrichNsHosts = [];
  try {
    if (enrich.ok) {
      const read = readEnrichment(enrich.data);
      const observed = read.providers.filter((p) => p.strength === "in use now");
      for (const p of observed) {
        allProviders.add(p.provider);
        for (const ev of p.evidence || []) {
          const m = ev.match(/^DNS record:\s*NS\s+(\S+)/i);
          if (m) {
            enrichNsProviders.push(p.provider);
            enrichNsHosts.push(m[1]);
          }
        }
      }
      enrichSummary = {
        miner: `${MINERS.enrichment.name} (#${MINERS.enrichment.id})`,
        source: "Public DNS and HTTP headers",
        status: "checked",
        checkedAt: read.checkedAt,
        providers: observed.map((p) => p.provider),
        reason: null,
      };
      const byName = new Map(observed.map((p) => [plain(p.provider), p]));
      routes.push(
        ...matchProviderRoutes({
          cascades,
          domain: clean,
          byName,
          seenShared,
          checkedAt: read.checkedAt,
          callId: enrich.provenance.id,
          directStatement: ({ prov, cascade }) =>
            `Public DNS or HTTP headers on ${clean} (read by a website check) show ${prov.provider} (${prov.categories.join(", ")}), which is the origin of the ${cascade.seed.name} cascade. A shared provider is exposure, not evidence of a common attack.`,
          sharedStatement: ({ prov, orgNode }) =>
            `Public DNS or HTTP headers on ${clean} (${prov.categories.join(", ")}), read by a website check, and ${orgNode.name} (${orgNode.depth === 0 ? "origin" : orgNode.standing === "possible" ? "possible exposure" : "step " + orgNode.depth}) both use ${prov.provider}. A shared provider is exposure, not evidence of a common attack.`,
        }),
      );
    }
  } catch {
    enrichSummary = { ...enrichSummary, status: "not-checked", reason: "its answer could not be read" };
  }

  // 2. SkyClaim DNS (#6769): independent DNS-over-HTTPS NS lookup.
  let dnsSummary = {
    miner: `${MINERS.dnsCheck.name} (#${MINERS.dnsCheck.id})`,
    source: "DNS-over-HTTPS (NS)",
    status: "not-checked",
    checkedAt: null,
    resolver: null,
    providers: [],
    hosts: [],
    reason: dnsRes.ok ? "no usable NS records returned" : dnsRes.provenance?.error || "it did not answer",
  };
  let crossCheck = null;
  try {
    if (dnsRes.ok) {
      const parsed = readDnsCheck(dnsRes.data);
      const badDns = (parsed.dnsStatus !== null && parsed.dnsStatus !== 0) || (!parsed.hasRecord && !parsed.hosts.length);
      if (badDns) {
        dnsSummary = {
          ...dnsSummary,
          resolver: parsed.resolver,
          source: parsed.resolver ? `DNS-over-HTTPS (${parsed.resolver}, NS)` : "DNS-over-HTTPS (NS)",
          reason: parsed.dnsStatus !== null && parsed.dnsStatus !== 0 ? `DNS status ${parsed.dnsStatus}` : "no usable NS records returned",
        };
      } else {
        const checkedAt = new Date().toISOString().slice(0, 10);
        for (const p of parsed.providers) allProviders.add(p);
        dnsSummary = {
          miner: `${MINERS.dnsCheck.name} (#${MINERS.dnsCheck.id})`,
          source: parsed.resolver ? `DNS-over-HTTPS (${parsed.resolver}, NS)` : "DNS-over-HTTPS (NS)",
          status: "checked",
          checkedAt,
          resolver: parsed.resolver,
          providers: parsed.providers,
          hosts: parsed.hosts.slice(0, 6),
          reason: null,
        };
        if (enrichNsProviders.length || enrichNsHosts.length) {
          const cmp = compareDnsProviders({ domain: clean, recordType: "NS", footingProviders: enrichNsProviders, footingHosts: enrichNsHosts, dns: parsed });
          crossCheck = {
            status: cmp.status,
            disagreed: cmp.disagreed,
            result: cmp.result.replace(/Osuwon Footing \(#7039\)/g, "the website check").replace(/Footing \(#7039\)/g, "the website check"),
          };
        }
        const byName = new Map(parsed.providers.map((provider) => [plain(provider), { provider }]));
        routes.push(
          ...matchProviderRoutes({
            cascades,
            domain: clean,
            byName,
            seenShared,
            checkedAt,
            callId: dnsRes.provenance.id,
            directStatement: ({ prov, cascade }) =>
              `Public DNS (NS) on ${clean} (a DNS lookup) shows ${prov.provider}, which is the origin of the ${cascade.seed.name} cascade. A shared provider is exposure, not evidence of a common attack.`,
            sharedStatement: ({ prov, orgNode }) =>
              `Public DNS (NS) on ${clean} (a DNS lookup) and ${orgNode.name} (${orgNode.depth === 0 ? "origin" : orgNode.standing === "possible" ? "possible exposure" : "step " + orgNode.depth}) both use ${prov.provider}. A shared provider is exposure, not evidence of a common attack.`,
          }),
        );
      }
    }
  } catch {
    dnsSummary = { ...dnsSummary, status: "not-checked", reason: "its answer could not be read" };
  }

  const anyChecked = enrichSummary.status === "checked" || dnsSummary.status === "checked";
  const providers = [...allProviders];
  const checkedAt = dnsSummary.checkedAt || enrichSummary.checkedAt || null;
  const note = !anyChecked
    ? "Neither domain check answered just now, so public DNS and service exposure is not checked, not an all-clear."
    : providers.length
      ? "Checked live with two outside lookups. A shared provider is exposure to check, not evidence of a common attack."
      : "Checked live in public DNS. No tracked provider on Cascade's saved maps matched; that is not an all-clear.";

  return {
    dns: {
      domain: clean,
      recordType: "NS",
      status: anyChecked ? "checked" : "not-checked",
      checkedAt,
      resolver: dnsSummary.resolver,
      providers,
      hosts: dnsSummary.hosts,
      checks: [dnsSummary, enrichSummary],
      crossCheck,
      note,
    },
    routes,
    calls,
  };
}

export async function footprint({ orgName = "", domain = "", suppliers = [], customers = [], states = [], industries = [], gridDate = "", sociSectors = [], env = process.env } = {}) {
  const cascades = loadCascades();
  const names = [...suppliers, ...customers].filter((x) => typeof x === "string").map((x) => x.trim().slice(0, 80)).filter(Boolean).slice(0, 20);
  const routes = [];
  const calls = [];
  const self = { id: "you", name: String(orgName || "Your organisation").slice(0, 80), domain: cleanDomain(domain) };
  // Whether the SaaS and CDN check answered, when a domain was given.
  let sharedCheck = null;
  // Independent NS cross-check via SkyClaim DNS (#6769), when a domain was given.
  let dnsCheck = null;

  // Asked alongside the other routes, because reading a day of notices can take most of the time allowed.
  const power = gridExposure({ states, gridDate, env });

  for (const g of cascades) {
    // 1. Named counterparties that appear in the cascade.
    for (const name of names) {
      const asx = listed(name);
      const hit = g.nodes.find((n) => n.kind !== "provider" && (plain(n.name) === plain(name) || (asx && n.ticker === asx.code) || n.id === keyOf(name)));
      if (!hit) continue;
      const chain = pathTo(g, hit.id);
      routes.push({
        incidentId: g.incidentId,
        origin: g.seed.name,
        via: hit.id,
        viaName: hit.name,
        route: suppliers.includes(name) ? "supplier" : "customer",
        status: hit.status,
        depth: (hit.depth ?? hit.linkSteps ?? 0) + 1,
        chain: (chain || []).map((l) => ({ from: l.from, to: l.to, relation: l.relation, status: l.status })),
        statement: hit.kind === "regulator" ? `${hit.name}, which you named as a ${suppliers.includes(name) ? "supplier" : "customer"}, may be owed a report about the ${g.seed.name} incident, if conditions are met. Nothing says it was affected.` : `${hit.name}, which you named as a ${suppliers.includes(name) ? "supplier" : "customer"}, is ${hit.depth === 0 ? "the origin of" : hit.standing === "possible" ? "only possibly exposed (no source says the incident reached it) in" : `${hit.depth} step(s) from the origin of`} the ${g.seed.name} cascade (${hit.status}).`,
      });
    }
  }
  // 2. Shared providers in public DNS and HTTP: your domain next to the cascades' organisations.
  // Osuwon Footing (#7039) compares public DNS with up to 10 peer domains live; Countersign Enrich (#6763)
  // reads SaaS, CDN, cloud and email providers for your domain in one call and matches them against every
  // saved cascade's infrastructure layer; SkyClaim DNS (#6769) independently cross-checks NS records.
  if (self.domain) {
    const peers = [];
    for (const g of cascades)
      for (const n of g.nodes)
        if (n.kind === "organisation" && n.domain && (n.depth ?? n.linkSteps ?? 99) <= 1 && !peers.some((p) => p.domain === n.domain))
          peers.push({ domain: n.domain, node: n, incidentId: g.incidentId, origin: g.seed.name, mapDate: dayOf(g.generatedAt) });
    const picked = peers.slice(0, 10);
    const batches = [picked.slice(0, 5), picked.slice(5, 10)].filter((b) => b.length);
    const [results, enrich, dnsRes] = await Promise.all([
      Promise.all(
        batches.map((b) =>
          ask(MINERS.dependencies, { domains: [self.domain, ...b.map((x) => x.domain)].join(",") }, { question: `Which providers does ${self.domain} share with ${b.map((x) => x.domain).join(", ")}?`, env }),
        ),
      ),
      ask(MINERS.enrichment, { company: self.domain }, { question: `Which SaaS, CDN, cloud and email providers are observable on ${self.domain}?`, env }),
      ask(MINERS.dnsCheck, { name: self.domain, record_type: "NS" }, { question: `Does an independent NS lookup (#6769) agree with Osuwon Footing (#7039) on ${self.domain}?`, env, timeout: 8_000 }),
    ]);
    const seenShared = new Set();
    const footingNsProviders = new Set();
    const footingNsHosts = new Set();
    for (const r of results) {
      calls.push(r.provenance);
      if (!r.ok) continue;
      const inf = readInfrastructure(r.data);
      const mine = new Set();
      for (const u of inf.usage) {
        if (u.domain !== self.domain || u.strength !== "in use now") continue;
        mine.add(u.provider);
        const hasNs = (u.recordTypes || []).includes("NS") || (!(u.recordTypes || []).length && (u.services || []).some((s) => /\bdns\b/i.test(s)));
        if (hasNs) {
          footingNsProviders.add(u.provider);
          for (const h of u.nsRecords || []) footingNsHosts.add(h);
        }
      }
      self.providers = [...new Set([...(self.providers || []), ...mine])];
      for (const u of inf.usage.filter((x) => x.domain !== self.domain && x.strength === "in use now" && mine.has(x.provider))) {
        const peer = picked.find((p) => p.domain === u.domain);
        if (!peer) continue;
        const dedup = `${peer.incidentId}|${peer.node.id}|${plain(u.provider)}`;
        if (seenShared.has(dedup)) continue;
        seenShared.add(dedup);
        routes.push({
          incidentId: peer.incidentId,
          origin: peer.origin,
          via: peer.node.id,
          viaName: peer.node.name,
          route: "shared provider",
          provider: u.provider,
          status: "observed",
          checkedAt: dayOf(u.readAt),
          mapDate: peer.mapDate,
          depth: (peer.node.depth ?? peer.node.linkSteps ?? 0) + 2,
          statement: `You and ${peer.node.name} (${peer.node.depth === 0 ? "origin" : peer.node.standing === "possible" ? "possible exposure" : "step " + peer.node.depth}) both use ${u.provider} for ${u.services.join(", ")}. A shared provider is exposure, not evidence of a common attack.`,
          callId: r.provenance.id,
        });
      }
    }
    calls.push(enrich.provenance);
    sharedCheck = { answered: false };
    try {
      if (enrich.ok) {
        const read = readEnrichment(enrich.data);
        sharedCheck = { answered: true };
        const observed = read.providers.filter((p) => p.strength === "in use now");
        self.providers = [...new Set([...(self.providers || []), ...observed.map((p) => p.provider)])];
        const byName = new Map(observed.map((p) => [plain(p.provider), p]));
        routes.push(
          ...matchProviderRoutes({
            cascades,
            domain: self.domain,
            byName,
            seenShared,
            checkedAt: read.checkedAt,
            callId: enrich.provenance.id,
            directStatement: ({ domain: d, prov, cascade }) =>
              `Public DNS or HTTP headers on ${d} show ${prov.provider} (${prov.categories.join(", ")}), which is the origin of the ${cascade.seed.name} cascade. A shared provider is exposure, not evidence of a common attack.`,
            sharedStatement: ({ prov, orgNode }) =>
              `You (${prov.categories.join(", ")}) and ${orgNode.name} (${orgNode.depth === 0 ? "origin" : orgNode.standing === "possible" ? "possible exposure" : "step " + orgNode.depth}) both use ${prov.provider}. A shared provider is exposure, not evidence of a common attack.`,
          }),
        );
      }
    } catch {
      // An answer in a shape that cannot be read counts as no answer; what was already found stays.
      sharedCheck = { answered: false };
    }
    // Independent NS cross-check via SkyClaim DNS (#6769): shows agreement or keeps both sides on disagreement.
    dnsRes.provenance.optional = true;
    calls.push(dnsRes.provenance);
    try {
      if (!dnsRes.ok) {
        dnsCheck = {
          domain: self.domain,
          recordType: "NS",
          status: "not-checked",
          matched: null,
          disagreed: false,
          footing: [...footingNsProviders].sort(),
          dnsCheck: [],
          footingHosts: [...footingNsHosts].sort(),
          dnsHosts: [],
          agreed: [],
          onlyFooting: [],
          onlyDns: [],
          resolver: null,
          checkedAt: null,
          result: `Not checked: the DNS lookup for ${self.domain} (${dnsRes.provenance?.error || "lookup failed"}).`,
          callId: dnsRes.provenance.id,
        };
      } else {
        const parsed = readDnsCheck(dnsRes.data);
        const cmp = compareDnsProviders({
          domain: self.domain,
          recordType: "NS",
          footingProviders: [...footingNsProviders],
          footingHosts: [...footingNsHosts],
          dns: parsed,
        });
        const checkedAt = cmp.status === "not-checked" && !parsed.hosts.length ? null : new Date().toISOString().slice(0, 10);
        dnsCheck = {
          ...cmp,
          resolver: parsed.resolver,
          checkedAt,
          callId: dnsRes.provenance.id,
        };
        const extraProviders = cmp.disagreed ? cmp.onlyDns : footingNsProviders.size === 0 ? parsed.providers : [];
        if (extraProviders.length) {
          self.providers = [...new Set([...(self.providers || []), ...extraProviders])];
          const byName = new Map(extraProviders.map((provider) => [plain(provider), { provider }]));
          const noteDisagree = cmp.disagreed ? " (disagreeing with the website check; both kept for review)" : "";
          routes.push(
            ...matchProviderRoutes({
              cascades,
              domain: self.domain,
              byName,
              seenShared,
              checkedAt,
              callId: dnsRes.provenance.id,
              directStatement: ({ domain: d, prov, cascade }) =>
                `Public DNS (NS) on ${d} (a DNS lookup)${noteDisagree} shows ${prov.provider}, which is the origin of the ${cascade.seed.name} cascade. A shared provider is exposure, not evidence of a common attack.`,
              sharedStatement: ({ prov, orgNode }) =>
                `Public DNS (NS) on ${self.domain} (a DNS lookup)${noteDisagree} and ${orgNode.name} (${orgNode.depth === 0 ? "origin" : orgNode.standing === "possible" ? "possible exposure" : "step " + orgNode.depth}) both use ${prov.provider}. A shared provider is exposure, not evidence of a common attack.`,
            }),
          );
        }
      }
    } catch {
      dnsCheck = {
        domain: self.domain,
        recordType: "NS",
        status: "not-checked",
        matched: null,
        disagreed: false,
        footing: [...footingNsProviders].sort(),
        dnsCheck: [],
        footingHosts: [...footingNsHosts].sort(),
        dnsHosts: [],
        agreed: [],
        onlyFooting: [],
        onlyDns: [],
        resolver: null,
        checkedAt: null,
        result: `Not checked: the DNS lookup returned an unreadable answer for ${self.domain}.`,
        callId: dnsRes.provenance.id,
      };
    }
  }
  // 3. Regions and industries named by a cascade's evidence.
  const wantedStates = new Set(states.map((s) => String(s).toUpperCase()));
  const wantedInd = new Set(industries.map((s) => plain(s)));
  for (const g of cascades) {
    const regions = new Set(g.findings.filter((f) => f.kind === "geography").flatMap((f) => f.regions || []));
    const overlap = [...wantedStates].filter((s) => regions.has(s) || (s === "QLD" && regions.has("SEQ")));
    if (overlap.length)
      routes.push({ incidentId: g.incidentId, origin: g.seed.name, route: "region", status: "confirmed", depth: 1, regions: overlap, statement: `${g.seed.name} named ${overlap.join(", ")} among affected areas in its own notices.` });
    const inds = [...new Set(g.nodes.filter((n) => n.industry && (n.depth ?? n.linkSteps) != null).map((n) => n.industry))].filter((i) => wantedInd.has(plain(i)));
    if (inds.length)
      routes.push({ incidentId: g.incidentId, origin: g.seed.name, route: "industry", status: "documented", depth: 2, industries: inds, statement: `Organisations in ${inds.join(", ")} appear in the ${g.seed.name} cascade.` });
  }
  // 4. Grid events AEMO reported in the regions where you operate.
  const { grid, routes: gridRoutes, call } = await power;
  routes.push(...gridRoutes);
  if (call) calls.push(call);
  const rank = { supplier: 0, customer: 0, "shared provider": 1, grid: 2, region: 2, industry: 3 };
  routes.sort((a, b) => rank[a.route] - rank[b.route] || a.depth - b.depth);
  return {
    self,
    routes,
    grid,
    sharedCheck,
    dnsCheck,
    soci: sociView(sociSectors),
    direct: routes.filter((r) => ["supplier", "customer"].includes(r.route)).length,
    indirect: routes.filter((r) => !["supplier", "customer"].includes(r.route)).length,
    calls,
    note: "Routes show possible exposure with the evidence for each step. They do not show that you are affected.",
  };
}
