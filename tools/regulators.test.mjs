// SPDX-License-Identifier: Apache-2.0
// New in the community continuation, December 2026. See CHANGES.md.
// A regulator that may be owed a report was not affected (found by Go Hard Sensei). Offline: no miner is asked.
import test from "node:test";
import assert from "node:assert/strict";
import { settle } from "../public/core.js";
import { reached, affectedHead, affectedLists } from "../public/steps.js";
import { save, snapshot } from "../api/_lib/store.js";
import cascadeApi from "../api/cascade.js";
import mcp from "../api/mcp.js";

process.env.BLOB_READ_WRITE_TOKEN = "";
const REGULATORS = [["reg:asd", "Australian Signals Directorate", "Cyber security incident report (SOCI Act)"], ["reg:oaic", "Office of the Australian Information Commissioner", "Data breach statement (Privacy Act)"]];

// A committed map with the two regulators the live one holds, built as the investigation builds them.
function withRegulators(id) {
  const g = structuredClone(snapshot(id));
  for (const [reg, name, relation] of REGULATORS) {
    const f = `f_${reg}`;
    g.findings.push({ id: f, key: f, kind: "obligation", subject: reg, object: g.origin, status: "conditional", statement: `${relation}, if it applies.`, publishedAt: g.seed.start, evidence: [] });
    g.nodes.push({ id: reg, name, kind: "regulator", status: "conditional", depth: 1, firstSeen: g.seed.start, money: [], tags: [], open: [], timeline: [] });
    g.links.push({ id: `l_${reg}`, from: g.origin, to: reg, kind: "obligation", status: "conditional", relation, firstSeen: g.seed.start, findingIds: [f], evidence: [] });
  }
  return g;
}

// Just enough of a page to read what the list says.
const element = (tag) => ({ tag, children: [], className: "", dataset: {}, style: { setProperty() {} }, append(...k) { this.children.push(...k); }, setAttribute() {}, addEventListener() {}, get textContent() { return this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join(" "); }, set textContent(v) { this.children = [String(v)]; } });
globalThis.document = { createElement: element, createElementNS: (_, tag) => element(tag) };
const words = (nodes) => nodes.filter(Boolean).map((n) => n.textContent.replace(/\s+/g, " ").trim());

const CASES = [
  ["au-home-affairs", 0, /^No one else is confirmed affected by what happened at /],
  ["au-yotpo-retail", 23, /^23 others were affected after /],
];

for (const [id, count, headline] of CASES)
  test(`${id}: regulators are not counted as affected, and are listed as reports that may be due`, () => {
    const g = settle(withRegulators(id));
    assert.equal(g.stats.affected, count);
    assert.equal(reached(g).length, count);
    assert.ok(reached(g).every((n) => n.kind !== "regulator"));
    assert.match(affectedHead(g, {}).textContent, headline);
    const lists = words(affectedLists(g, () => {}));
    const due = lists.filter((t) => t.startsWith("Reports that may be due"));
    assert.equal(due.length, 1);
    assert.match(due[0], /Applies if conditions are met/);
    for (const [, name] of REGULATORS) assert.ok(due[0].includes(name), name);
    for (const t of lists.filter((t) => t !== due[0])) for (const [, name] of REGULATORS) assert.ok(!t.includes(name), `${name} in: ${t.slice(0, 60)}`);
    assert.equal(lists.some((t) => t.startsWith("Who was affected")), count > 0);
  });

const call = async (handler, url, body) => {
  let out;
  const stream = async function* () { if (body) yield JSON.stringify(body); };
  await handler({ url, method: body ? "POST" : "GET", headers: {}, [Symbol.asyncIterator]: stream }, { setHeader() {}, end: (x) => (out = JSON.parse(x)) });
  return out;
};

test("the API and MCP give a regulator no order number and leave it out of every count", async () => {
  for (const [id, count] of CASES) {
    await save({ ...settle(withRegulators(id)), version: "0123456789ab", generatedAt: new Date().toISOString() });
    const rest = await call(cascadeApi, `/api/cascade?id=${id}`);
    const rpc = await call(mcp, "/api/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "cascade_get_cascade", arguments: { incidentId: id } } });
    assert.equal(rpc.error, undefined, JSON.stringify(rpc.error));
    for (const g of [rest, JSON.parse(rpc.result.content[0].text)]) {
      assert.equal(g.stats.affected, count, id);
      const regulators = g.nodes.filter((n) => n.kind === "regulator");
      assert.equal(regulators.length, 2, id);
      assert.ok(regulators.every((n) => n.depth == null && n.standing !== "consequence" && n.status === "conditional"), id);
      assert.equal(g.nodes.filter((n) => n.depth > 0 && !["market", "provider"].includes(n.kind)).length, count, id);
    }
  }
});
