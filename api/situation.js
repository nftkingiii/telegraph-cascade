// SPDX-License-Identifier: Apache-2.0
// Added in the community continuation, December 2026. See CHANGES.md.
// POST /api/situation { text: "I sell strawberries at a roadside stand", answers?: [{ q, a }], domain?: "example.com.au" }
// What the person relies on and who relies on them, asked live of two miners, beside what is on record, sourced delays and public DNS.
import { withDeadline } from "./_lib/telegraph.js";
import { hasWords, situation, statesIn } from "./_lib/situation.js";
import { cleanDomain } from "./_lib/footprint.js";
import { input, send } from "./_lib/io.js";
import { COST, VISITOR_SITUATIONS, WRITES, withBudget } from "./_lib/budget.js";
import { nearby, townIn } from "./_lib/conditions.js";
import { visitorOf } from "./_lib/limits.js";
import { answeredBefore, idOf, recall, remember } from "./_lib/saved-answers.js";

export const config = { maxDuration: 45 };

// The same question sent again while it is still being answered waits for that answer and is not paid for twice.
const asking = new Map();

/** Asks, within one sum set aside: the two miners, and the storm risk and price the page will read next. */
async function paidFor(req, asked) {
  const { text, answers, domain } = asked;
  const said = [text, ...answers.map((a) => a.a)];
  const states = statesIn(said.join(". "));
  const cost = (domain ? COST.situationDns : COST.situation) + (states.length ? COST.conditions : 0);
  const visitor = visitorOf(req, new Date().toISOString().slice(0, 10), process.env);
  // Answers to the follow-ups on words already answered do not use one of the visitor's runs. The money still counts.
  const first = { text, answers: [], domain };
  const followUp = answers.length && (await answeredBefore(first)) ? idOf(first) : null;
  return withBudget(
    cost,
    async () => {
      const [found] = await Promise.all([
        situation(asked),
        states.length ? nearby(states[0], townIn(states[0], said.join(" ")) || "", process.env, { within: true }).catch(() => null) : null,
      ]);
      if (found.ok) await remember(asked, found);
      return found;
    },
    process.env,
    { visitor, followUp, writes: WRITES.situation, unanswered: (found) => !found.ok },
  );
}

async function handle(req, res) {
  const query = new URL(req.url, "http://x").searchParams;
  // GET ?near=SA&place=Mount%20Gambier : what to watch there now. Kept for hours and shared, so it is rarely paid for.
  // `place` is a town from a fixed list. What the person wrote is never put in an address, where it could be logged.
  if (req.method === "GET" && query.has("near")) {
    const now = await nearby(query.get("near").toUpperCase(), (query.get("place") || "").slice(0, 40));
    return now ? send(res, { ok: true, now }) : send(res, { ok: false, error: "Give an Australian state or territory, such as SA." }, 400);
  }
  if (req.method !== "POST") return send(res, { ok: true, usage: `POST { text: what you do, in your own words (5 to 300 characters), answers?: [{ q, a }], domain?: website domain }. Asks two miners, AEMO notices and port wait where relevant, recent incident news (#6762) for a named carrier, host or supplier outside saved maps, and optional domain checks via Countersign Enrich (#6763) and SkyClaim DNS (#6769): up to 0.06 test USDC (0.08 with a domain). Up to ${VISITOR_SITUATIONS} new questions a day for each visitor; the same question within three hours is answered from what was saved.` });
  let b;
  try {
    b = await input(req);
  } catch {
    return send(res, { ok: false, error: "Invalid request" }, 400);
  }
  const text = typeof b.text === "string" ? b.text.trim() : "";
  if (text.length < 5 || text.length > 300) return send(res, { ok: false, error: "Describe what you do in 5 to 300 characters." }, 400);
  // Words that describe nothing are said to be so. Asking again would not help, so this reads like a limit, with no retry.
  const vague = "Cascade could not tell what you do from those words. Say it in a few plain ones, such as: I run a small cafe in Hobart.";
  // Punctuation, emoji and numbers alone cannot describe a situation. Refuse them before any AI service is asked or paid.
  if (!hasWords(text)) return send(res, { ok: false, limited: vague, error: vague }, 422);
  const rawDomain = typeof b.domain === "string" ? b.domain.trim() : "";
  if (b.domain != null && typeof b.domain !== "string") return send(res, { ok: false, error: "Enter a website domain like example.com.au, or leave it blank." }, 400);
  const domain = rawDomain ? cleanDomain(rawDomain) : "";
  if (rawDomain && !domain) return send(res, { ok: false, error: "Enter a website domain like example.com.au, or leave it blank." }, 400);
  const answers = (Array.isArray(b.answers) ? b.answers.filter((a) => a && typeof a.q === "string" && typeof a.a === "string").slice(0, 4) : []).map((a) => ({ q: a.q.slice(0, 120), a: a.a.slice(0, 80) }));
  const asked = { text, answers, domain };
  // A question already answered in the last few hours is shown again: nothing is paid and no run is used.
  const kept = await recall(asked);
  if (kept) return send(res, { ok: true, ...kept });
  const id = idOf(asked);
  if (!asking.has(id)) asking.set(id, paidFor(req, asked).finally(() => asking.delete(id)));
  const done = await asking.get(id);
  if (!done.ran) return send(res, { ok: false, limited: done.message, error: done.message }, 429);
  const { ok, unclear, ...rest } = done.value;
  if (unclear) return send(res, { ok: false, limited: vague, error: vague }, 422);
  send(res, ok ? { ok, ...rest } : { ok, error: "Neither AI service gave an answer that could be read. Try again in a minute.", ...rest }, ok ? 200 : 502);
}
export default (req, res) => withDeadline(38_000, () => handle(req, res));
