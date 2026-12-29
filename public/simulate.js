// SPDX-License-Identifier: Apache-2.0
// Added in the community continuation, December 2026. See CHANGES.md.
// What a simulation came to, in sentences anyone can read. Every number is taken from the simulated map.
const list = (names, max = 3) => {
  const shown = names.slice(0, max);
  const more = names.length - shown.length;
  if (more) return `${shown.join(", ")} and ${more} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}` : shown[0] || "";
};
const days = (n) => `${n} day${n === 1 ? "" : "s"}`;
const LENGTH = { 24: "24 hours", 168: "7 days", 720: "30 days" };
export const lengthOf = (hours) => LENGTH[hours] || `${hours} hours`;

// The examples on Simulate. tools/simulate-examples.test.mjs checks that each gives a real answer.
export const SIM_EXAMPLES = [
  { label: "Telstra goes down badly for a week", target: "org:telstra", hours: 168, scenario: "worst" },
  { label: "AWS Sydney fails for a week", target: "provider:aws-sydney", hours: 168, scenario: "worst" },
  { label: "Microsoft has a very bad day", target: "provider:microsoft", hours: 24, scenario: "worst" },
  { label: "Australia Post stops for a week", target: "org:australia post", hours: 168, scenario: "baseline" },
  { label: "Port of Melbourne closes for a month", target: "infra:port-of-melbourne", hours: 720, scenario: "worst" },
];

/** Who is hit, who would be hit only if it went on, and who is shown without being counted. */
export function groups(g) {
  const others = g.nodes.filter((n) => n.depth > 0);
  const hit = others.filter((n) => n.status === "simulated");
  const listed = others.filter((n) => n.status === "documented" && !n.unclear);
  const unclear = others.filter((n) => n.unclear);
  const rest = others.filter((n) => n.status !== "simulated" && n.status !== "documented" && !n.unclear);
  const later = rest.filter((n) => !n.userStated && n.exposedFromDay > g.horizonDays);
  return { hit, listed, unclear, later, unsure: rest.filter((n) => !later.includes(n)) };
}

/** A power cut with none of the visitor's own sites in it: there is nothing to show until they say where they are. */
export const needsSites = (g) => String(g.target?.id || "").startsWith("grid:") && !g.nodes.some((n) => n.userStated);

/** The answer first, in one to three sentences. */
export function answer(g) {
  const { hit, listed, later, unsure } = groups(g);
  const name = g.target.name;
  const mine = [...hit, ...unsure].filter((n) => n.userStated);
  if (mine.length) return mine.map((n) => `${n.name}: ${n.relation}`);
  if (needsSites(g)) return ["Choose where you operate to see your own sites.", `No published list says which organisations have sites on the ${name}, so no others are shown.`];
  const out = [];
  const first = (xs) => Math.min(...xs.map((n) => n.exposedFromDay));
  if (hit.length) {
    const timed = hit.filter((n) => n.exposedFromDay);
    const when = !timed.length ? "" : new Set(timed.map((n) => n.exposedFromDay)).size === 1 && timed.length === hit.length ? `, from about day ${first(timed)}` : `, the first from about day ${first(timed)}`;
    out.push(`${list(hit.map((n) => n.name))} would feel it${when}.`);
  } else if (later.length) out.push(`Nobody Cascade knows of would feel it within ${days(g.horizonDays)}.`);
  if (later.length) out.push(`If it went on, ${list(later.map((n) => n.name))} could feel it from about day ${first(later)}.`);
  if (!hit.length && !later.length)
    out.push(
      listed.length
        ? `${list(listed.map((n) => n.name))} ${listed.length === 1 ? "uses" : "use"} ${name}, going by published contracts and lists. Nothing says how soon they would feel it.`
        : unsure.length
          ? "Nobody is counted as hit in this case. The names below may rely on it, but nothing shows that they do."
          : `Nothing published was found that says who relies on ${name}, so nobody is shown.`,
    );
  return out;
}

const percent = (p) => (p > 0 && p < 0.01 ? "under 1%" : p < 1 && p > 0.99 ? "over 99%" : `${Math.round(p * 100)}%`);
/** Backcast's chances of a fix, what they rest on and how they have done, in plain words. */
export function recoveryWords(r, hours, target = "") {
  const day = r.chances.at(-1);
  const left = percent(1 - day.chance);
  const picked = `You picked ${lengthOf(hours)}. `;
  // Backcast adds one to each side of the count, so a perfect record still falls short of 100%.
  const room = day.fixed === day.outages && day.chance < 1 ? ` Backcast leaves some room for a surprise, so it says ${percent(day.chance)}, not 100%.` : "";
  return {
    chances: r.chances.map((c) => ({ label: `Fixed within ${c.hours} hour${c.hours === 1 ? "" : "s"}`, value: percent(c.chance) })),
    picked: picked + (hours > 24 ? `By these chances, about ${left} of outages would last even longer than 24 hours.` : `By these chances, about ${left} of outages would last longer than that.`),
    basis: (day.own
      ? `This rests on ${day.outages} past outages of ${r.service} that were like this one. ${day.fixed} of them were fixed within 24 hours.`
      : `There is too little history for ${r.service} itself, so this rests on ${day.outages} past outages across the services Backcast follows. ${day.fixed} of them were fixed within 24 hours.`) + room,
    limit: `${target === "provider:aws-sydney" ? "They cover all of Amazon Web Services, not only Sydney. " : ""}These were ordinary outages, not hacks. A hack can take longer to fix.`,
    test: [
      r.test ? `In Backcast's own test on ${r.test.outages} past outages, its chances scored ${r.test.score.toFixed(3)} against ${r.test.baseline.toFixed(3)} for simply using the average. ${r.test.score < r.test.baseline ? "Lower is better, so they did better than the average." : "Lower is better, so they did no better than the average."}` : null,
      r.liveScored === 0 ? "None of its live calls has been scored yet." : r.liveScored ? `${r.liveScored} of its live calls have been scored so far.` : null,
    ].filter(Boolean).join(" "),
  };
}
