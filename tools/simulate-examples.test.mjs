// SPDX-License-Identifier: Apache-2.0
// Added in the community continuation, December 2026. See CHANGES.md.
// The examples on Simulate are the first thing a newcomer presses, so each has to give a real answer.
import test from "node:test";
import assert from "node:assert/strict";
import { detonate } from "../api/_lib/detonate.js";
import { SIM_EXAMPLES, answer, groups } from "../public/simulate.js";

for (const { label, target, hours: durationHours, scenario } of SIM_EXAMPLES)
  test(label, async () => {
    const r = await detonate({ target, durationHours, scenario, env: {} });
    assert.ok(groups(r).hit.length >= 3, `only ${groups(r).hit.length} would feel it`);
    assert.match(answer(r)[0], /would feel it/);
  });
