import { test } from "node:test";
import assert from "node:assert/strict";
import { bertoPsi, pressurePlan, tyreWidthMm } from "../src/pressure.ts";

test("tyre widths as they're written", () => {
  assert.equal(tyreWidthMm("700x25c rigid clincher — front and rear"), 25);
  assert.equal(tyreWidthMm("650x", "WTB Riddler 45c"), 45);
  assert.equal(tyreWidthMm("28 mm"), 28);
  assert.equal(tyreWidthMm("700 × 32"), 32);
  assert.equal(tyreWidthMm('29 x 2.25"'), 57);
  assert.equal(tyreWidthMm("650b", "Novatec 32H"), null);
});

test("Berto's 15% drop, 40/60", () => {
  // ~112 lb on a 25 mm rear: about 100 psi on Berto's chart.
  assert.equal(Math.round(bertoPsi(51, 25)), 102);
  const p = pressurePlan({ riderKg: 75, bikeKg: 10, frontMm: 25, rearMm: 25, setup: "tubes" });
  assert.deepEqual([p.front?.psi, p.rear?.psi, p.front?.bar, p.rear?.loadKg], [66, 102, 4.6, 51]);
  assert.ok(p.notes.some((n) => n.includes("pinch")));
  const g = pressurePlan({ riderKg: 75, bikeKg: 11, frontMm: 45, rearMm: 45, setup: "tubeless" });
  assert.deepEqual([g.front?.psi, g.rear?.psi], [31, 42]);
  assert.ok(g.notes[0].includes("rough"));
  assert.equal(pressurePlan({ riderKg: 75, bikeKg: 10, frontMm: null, rearMm: 30, setup: null }).front, null);
});
