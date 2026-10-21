import { strict as assert } from "node:assert";
import { test } from "node:test";
import { bikeSetup, displacedBy, emptyComponent, planWheelset, setupLabel, sideSetup, WheelsetInput } from "../src/wheelset";
import { defaultIntervals } from "../src/slots";
import { buildGarage } from "../src/garage";
import { bike, part } from "./fixtures";

const TODAY = "2026-10-18";

function input(over: Partial<WheelsetInput> = {}): WheelsetInput {
  return { wheel: emptyComponent(true), hub: emptyComponent(false), tyre: emptyComponent(true), setup: null, ...over };
}

test("a pair of wheels and a pair of tyres make two notes, setup on the tyres", () => {
  const i = input({ setup: "tubeless" });
  i.wheel.name = "Hunt 4 Season";
  i.tyre.name = "WTB Byway 47c";
  const { parts, problems } = planWheelset(i);
  assert.deepEqual(problems, []);
  assert.deepEqual(parts.map((p) => [p.title, p.slots, p.setup]), [
    ["Hunt 4 Season", ["front-wheel", "rear-wheel"], null],
    ["WTB Byway 47c", ["front-tyre", "rear-tyre"], "tubeless"],
  ]);
});

test("hubs, wheels and tyres can each be separate notes, front and rear", () => {
  const i = input({ setup: "tubes" });
  i.wheel = { ...i.wheel, pair: false, name: "Mavic Aksium" };
  i.hub = { ...emptyComponent(true), pair: false, frontName: "Shimano HB-RS400", rearName: "Shimano FH-RS400" };
  i.tyre = { ...i.tyre, pair: false, frontName: "GP5000 25c", rearName: "GP5000 28c", rearSpec: "700×28c" };
  const { parts, problems } = planWheelset(i);
  assert.deepEqual(problems, []);
  assert.deepEqual(
    parts.map((p) => [p.title, p.slots[0], p.setup]),
    [
      ["Mavic Aksium front", "front-wheel", null],
      ["Mavic Aksium rear", "rear-wheel", null],
      ["Shimano HB-RS400", "front-hub", null],
      ["Shimano FH-RS400", "rear-hub", null],
      ["GP5000 25c", "front-tyre", "tubes"],
      ["GP5000 28c", "rear-tyre", "tubes"],
    ]
  );
  assert.equal(parts[5].spec, "700×28c");
});

test("with no tyres the setup is recorded on the wheels, and never on hubs", () => {
  const i = input({ setup: "tubeless", tyre: emptyComponent(false) });
  i.wheel.name = "Hunt 4 Season";
  i.hub = { ...emptyComponent(true), name: "DT 350 hubs" };
  const { parts } = planWheelset(i);
  assert.deepEqual(parts.map((p) => [p.title, p.setup]), [
    ["Hunt 4 Season", "tubeless"],
    ["DT 350 hubs", null],
  ]);
});

test("nothing is created when something is missing", () => {
  assert.deepEqual(planWheelset(input({ wheel: emptyComponent(false), tyre: emptyComponent(false) })).problems, [
    "Choose at least one of wheels, hubs or tyres.",
  ]);
  const unnamed = planWheelset(input());
  assert.equal(unnamed.problems.length, 2, "both the wheels and the tyres need a name");
  const i = input({ tyre: emptyComponent(false) });
  i.wheel = { ...i.wheel, pair: false, frontName: "Same", rearName: "same" };
  assert.ok(planWheelset(i).problems.some((p) => p.includes("both be called")));
});

test("a pair note's interval is the shorter side's — it is due when the first half wears out", () => {
  assert.deepEqual(defaultIntervals(["front-tyre", "rear-tyre"]), { km: 4000, months: null });
  assert.deepEqual(defaultIntervals(["front-hub"]), { km: null, months: 12 });
  const i = input({ wheel: emptyComponent(false) });
  i.tyre.name = "Tyres";
  assert.equal(planWheelset(i).parts[0].intervalKm, 4000);
});

const wheelset = part({ path: "w.md", title: "Gipiemme Pista wheelset", slots: ["front-wheel", "rear-wheel"], intervalKm: null, intervalMonths: 12 });
const tyres = part({ path: "t.md", title: "Ultra Sport III", slots: ["front-tyre", "rear-tyre"], intervalKm: 4000 });
const chain = part({ path: "c.md", title: "Chain", slots: ["chain"] });

test("a new wheelset displaces only what it replaces", () => {
  const build = buildGarage([bike()], [wheelset, tyres, chain], [], TODAY).builds[0];
  const tyresOnly = input({ wheel: emptyComponent(false) });
  tyresOnly.tyre.name = "New tyres";
  assert.deepEqual(displacedBy(build, planWheelset(tyresOnly).parts).map((p) => p.title), ["Ultra Sport III"]);
  const full = input();
  full.wheel.name = "W";
  full.tyre.name = "T";
  full.hub = { ...emptyComponent(true), name: "H" };
  assert.deepEqual(displacedBy(build, planWheelset(full).parts).map((p) => p.title).sort(), ["Gipiemme Pista wheelset", "Ultra Sport III"]);
});

test("a side's setup comes from its tyre, else its wheel; disagreement is shown, not guessed", () => {
  const tubedTyres = { ...tyres, setup: "tubes" as const };
  const tlWheels = { ...wheelset, setup: "tubeless" as const };
  let build = buildGarage([bike()], [tubedTyres, tlWheels], [], TODAY).builds[0];
  assert.equal(sideSetup(build, "front"), "tubes", "the tyre wins over the wheel");
  build = buildGarage([bike()], [tlWheels], [], TODAY).builds[0];
  assert.deepEqual(bikeSetup(build), { front: "tubeless", rear: "tubeless", same: true });
  const front = part({ path: "f.md", title: "Front", slots: ["front-tyre"], setup: "tubeless" });
  const rear = part({ path: "r.md", title: "Rear", slots: ["rear-tyre"], setup: "tubes" });
  build = buildGarage([bike()], [front, rear], [], TODAY).builds[0];
  assert.deepEqual(bikeSetup(build), { front: "tubeless", rear: "tubes", same: false });
  const second = part({ path: "f2.md", title: "Front 2", slots: ["front-tyre"], setup: "tubes" });
  build = buildGarage([bike()], [front, second], [], TODAY).builds[0];
  assert.equal(sideSetup(build, "front"), "mixed");
  assert.equal(setupLabel(null), "Setup not recorded");
  build = buildGarage([bike()], [chain], [], TODAY).builds[0];
  assert.equal(sideSetup(build, "rear"), null);
});
