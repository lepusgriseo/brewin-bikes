import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isWheelsetSlot, pairOf, PAIR_SLOT, slotsFromText, slotsToText, WHEELSET_SLOTS } from "../src/slots";
import { partFromNote } from "../src/parse";
import { buildGarage, candidatesFor, fittedParts } from "../src/garage";
import { bike, part } from "./fixtures";
import { SLOTS } from "../src/slots";

const TODAY = "2026-09-30";
const ORDER = SLOTS.map((s) => s.id);
const note = (fm: Record<string, unknown>, basename = "Thing") => ({ path: `X/${basename}.md`, basename, frontmatter: fm });

test("a pair alias fills both sides", () => {
  assert.deepEqual(slotsFromText("tyres"), ["front-tyre", "rear-tyre"]);
  assert.deepEqual(slotsFromText("wheelset"), ["front-wheel", "rear-wheel"]);
  assert.deepEqual(slotsFromText("brakes"), ["front-brake", "rear-brake"]);
  // Spelling drift still resolves.
  assert.deepEqual(slotsFromText("Tyre Pair"), ["front-tyre", "rear-tyre"]);
  assert.deepEqual(slotsFromText("both wheels"), ["front-wheel", "rear-wheel"]);
});

test("a single side is still a single side", () => {
  assert.deepEqual(slotsFromText("rear-tyre"), ["rear-tyre"]);
  assert.deepEqual(slotsFromText("front wheel"), ["front-wheel"]);
  assert.deepEqual(slotsFromText("chain"), ["chain"]);
  assert.deepEqual(slotsFromText("flux capacitor"), []);
});

test("slots round-trip back to the alias people wrote", () => {
  assert.equal(slotsToText(["front-tyre", "rear-tyre"]), "tyres");
  assert.equal(slotsToText(["rear-tyre", "front-tyre"]), "tyres", "order does not matter");
  assert.equal(slotsToText(["front-wheel", "rear-wheel"]), "wheelset");
  assert.equal(slotsToText(["chain"]), "chain");
  assert.equal(slotsToText([]), null);
});

test("pair metadata points at the opposite side", () => {
  assert.equal(pairOf("front-tyre")!.other, "rear-tyre");
  assert.equal(pairOf("rear-brake")!.other, "front-brake");
  assert.equal(pairOf("front-tyre")!.side, "front");
  assert.equal(pairOf("chain"), null, "a chain has no opposite number");
});

test("the wheels page covers both wheels, both hubs and both tyres", () => {
  assert.deepEqual(WHEELSET_SLOTS.slice().sort(), ["front-hub", "front-tyre", "front-wheel", "rear-hub", "rear-tyre", "rear-wheel"]);
  for (const slot of WHEELSET_SLOTS) assert.ok(isWheelsetSlot(slot));
  assert.ok(!isWheelsetSlot("chain"));
  assert.ok(!isWheelsetSlot("front-brake"), "brakes pair, but they are not the wheels page");
});

test("a note saying `slot: tyres` parses as one part on both sides", () => {
  const p = partFromNote(note({ slot: "tyres", fitted_to: "[[Arkose]]", fitted_at_km: 100 }));
  assert.deepEqual(p.slots, ["front-tyre", "rear-tyre"]);
  assert.equal(p.status, "fitted");
});

test("one pair note occupies both slots on the bike", () => {
  const tyres = part({ path: "tyres.md", title: "G-One 42c pair", slots: ["front-tyre", "rear-tyre"] });
  const g = buildGarage([bike()], [tyres], [], TODAY);
  const build = g.builds[0];
  assert.equal(build.bySlot.get("front-tyre")!.length, 1);
  assert.equal(build.bySlot.get("rear-tyre")!.length, 1);
  assert.equal(build.bySlot.get("front-tyre")![0].path, build.bySlot.get("rear-tyre")![0].path, "the same note, both sides");
});

test("a pair is one entry in the parts list and one clock, not two", () => {
  const tyres = part({ path: "tyres.md", title: "G-One 42c pair", slots: ["front-tyre", "rear-tyre"], intervalKm: 4000, fittedAtKm: 0 });
  const g = buildGarage([bike({ baseKm: 1000 })], [tyres], [], TODAY);
  const build = g.builds[0];
  assert.equal(fittedParts(build, ORDER).length, 1, "listed once, not once per side");
  assert.equal(build.wear.length, 1, "one wear clock — this is what saves entering it twice");
  assert.equal(build.wear[0].ridden, 1000);
});

test("a pair is offered as a candidate for either of its sides", () => {
  const spare = part({ path: "s.md", title: "Spare tyre pair", slots: ["front-tyre", "rear-tyre"], status: "spare", fittedTo: null });
  const g = buildGarage([bike()], [spare], [], TODAY);
  assert.equal(candidatesFor(g, "front-tyre", "Arkose").length, 1);
  assert.equal(candidatesFor(g, "rear-tyre", "Arkose").length, 1);
  assert.equal(candidatesFor(g, "chain", "Arkose").length, 0);
});

test("splitting a pair leaves it on one side, keeping its history", () => {
  // What splitPair does to the model: the note keeps fitted_on and fitted_at_km, loses a slot.
  const before = part({ path: "t.md", slots: ["front-tyre", "rear-tyre"], fittedAtKm: 500, fittedOn: "2026-03-01", intervalKm: 4000 });
  const after = { ...before, slots: ["front-tyre" as const] };

  const g = buildGarage([bike({ baseKm: 2000 })], [after], [], TODAY);
  const build = g.builds[0];
  assert.equal(build.bySlot.get("front-tyre")!.length, 1);
  assert.equal(build.bySlot.get("rear-tyre"), undefined, "the rear is now free for a new tyre");
  assert.equal(build.wear[0].ridden, 1500, "mileage since fitting survives the split");
  assert.equal(build.wear[0].part.fittedOn, "2026-03-01");
});

test("the pair labels are the ones written back to notes", () => {
  assert.equal(PAIR_SLOT.tyre.id, "tyres");
  assert.equal(PAIR_SLOT.wheel.id, "wheelset");
  assert.deepEqual(slotsFromText(PAIR_SLOT.wheel.id), PAIR_SLOT.wheel.slots);
});

test("hubs pair like wheels and tyres", () => {
  assert.deepEqual(slotsFromText("hubs"), ["front-hub", "rear-hub"]);
  assert.deepEqual(slotsFromText("Hub set"), ["front-hub", "rear-hub"]);
  assert.deepEqual(slotsFromText("rear hub"), ["rear-hub"]);
  assert.deepEqual(slotsFromText("freehub"), ["rear-hub"]);
  assert.equal(slotsToText(["rear-hub", "front-hub"]), "hubs");
  assert.equal(pairOf("front-hub")!.other, "rear-hub");
  assert.equal(PAIR_SLOT.hub.label, "Hubs (pair)");
});

test("hub pins don't overlap their neighbours' tap targets", () => {
  // Each pin has a 26px invisible hit disc; two discs must not overlap.
  const pin = (id: string) => SLOTS.find((s) => s.id === id)!.pin;
  for (const [a, b] of [["rear-hub", "cassette"], ["rear-hub", "rear-wheel"], ["front-hub", "front-brake"], ["front-hub", "front-wheel"]]) {
    const pa = pin(a), pb = pin(b);
    assert.ok(Math.hypot(pa.x - pb.x, pa.y - pb.y) >= 52, `${a} and ${b} overlap`);
  }
});
