import { strict as assert } from "node:assert";
import { test } from "node:test";
import { allDue, buildGarage, candidatesFor, odometer, slotCoverage } from "../src/garage";
import { bike, part, ride } from "./fixtures";

const TODAY = "2026-09-30";

test("the odometer is the baseline plus every claimed ride", () => {
  const b = bike({ baseKm: 1000 });
  assert.equal(odometer(b, [ride({ km: 13.1 }), ride({ km: 20 })]), 1033.1);
  assert.equal(odometer(b, []), 1000);
});

test("rides only count toward the bike that claimed them", () => {
  const g = buildGarage(
    [bike({ title: "Arkose", path: "a.md" }), bike({ title: "Tempest", path: "t.md", baseKm: 0 })],
    [],
    [ride({ km: 10, bike: "Arkose" }), ride({ km: 30, bike: "Tempest" }), ride({ km: 99, bike: null })],
    TODAY
  );
  assert.equal(g.builds.find((b) => b.bike.title === "Arkose")!.km, 10);
  assert.equal(g.builds.find((b) => b.bike.title === "Tempest")!.km, 30);
  assert.equal(g.unclaimedRides.length, 1);
});

test("bike matching is case-insensitive, because note titles drift", () => {
  const g = buildGarage([bike({ title: "Arkose" })], [part({ fittedTo: "arkose" })], [ride({ bike: "ARKOSE", km: 25 })], TODAY);
  const build = g.builds[0];
  assert.equal(build.km, 25);
  assert.equal(build.bySlot.get("chain")!.length, 1);
});

test("a fitted part with an unknown slot is surfaced, not dropped", () => {
  const g = buildGarage([bike()], [part({ slots: [], rawSlot: "flux capacitor" })], [], TODAY);
  assert.equal(g.builds[0].unplaced.length, 1);
  assert.equal(g.builds[0].bySlot.size, 0);
});

test("a slot can hold more than one part", () => {
  const g = buildGarage(
    [bike()],
    [part({ path: "p1.md", title: "Tyre A", slots: ["front-tyre"] }), part({ path: "p2.md", title: "Tyre B", slots: ["front-tyre"] })],
    [],
    TODAY
  );
  assert.equal(g.builds[0].bySlot.get("front-tyre")!.length, 2);
});

test("stock is what is not fitted and not retired", () => {
  const g = buildGarage(
    [bike()],
    [
      part({ path: "a.md", status: "fitted" }),
      part({ path: "b.md", status: "spare", fittedTo: null }),
      part({ path: "c.md", status: "worn", fittedTo: null }),
      part({ path: "d.md", status: "retired", fittedTo: null }),
    ],
    [],
    TODAY
  );
  assert.deepEqual(g.stock.map((p) => p.status).sort(), ["spare", "worn"]);
});

test("candidates exclude what is already in that slot on this bike", () => {
  const onBike = part({ path: "on.md", title: "Fitted chain", status: "fitted", fittedTo: "Arkose" });
  const shelf = part({ path: "shelf.md", title: "Spare chain", status: "spare", fittedTo: null });
  const otherBike = part({ path: "other.md", title: "Tempest chain", status: "fitted", fittedTo: "Tempest" });
  const dead = part({ path: "dead.md", title: "Dead chain", status: "retired", fittedTo: null });

  const g = buildGarage([bike()], [onBike, shelf, otherBike, dead], [], TODAY);
  const names = candidatesFor(g, "chain", "Arkose").map((p) => p.title);

  assert.ok(!names.includes("Fitted chain"), "already on this bike");
  assert.ok(!names.includes("Dead chain"), "retired");
  assert.ok(names.includes("Spare chain"));
  assert.ok(names.includes("Tempest chain"), "moving a part between bikes is normal");
  assert.equal(names[0], "Spare chain", "shelf stock is offered first");
});

test("allDue gathers every bike, worst first, and skips retired bikes", () => {
  const g = buildGarage(
    [bike({ title: "Arkose", path: "a.md", baseKm: 5000 }), bike({ title: "Old", path: "o.md", status: "retired", baseKm: 99999 })],
    [
      part({ path: "chain.md", title: "Chain", fittedTo: "Arkose", fittedAtKm: 0, intervalKm: 3000 }),
      part({ path: "tyre.md", title: "Tyre", slots: ["rear-tyre"], fittedTo: "Arkose", fittedAtKm: 4000, intervalKm: 4000 }),
      part({ path: "old.md", title: "Ancient", fittedTo: "Old", fittedAtKm: 0, intervalKm: 10 }),
    ],
    [],
    TODAY
  );
  const due = allDue(g);
  assert.equal(due.length, 1, "only the overdue chain; the tyre has room and the retired bike is out");
  assert.equal(due[0].wear.part.title, "Chain");
  assert.equal(due[0].wear.level, "overdue");
});

test("slotCoverage counts slots, and a hub covered by its wheel isn't missing", () => {
  const wheels = part({ path: "w.md", title: "Wheelset", slots: ["front-wheel", "rear-wheel"] });
  const chain = part({ path: "c.md", title: "Chain", slots: ["chain"] });
  let build = buildGarage([bike()], [wheels, chain], [], TODAY).builds[0];
  // 24 geared slots; both hubs are covered by the wheelset, so 22 are expected.
  assert.deepEqual(slotCoverage(build), { filled: 3, total: 22 });
  const hub = part({ path: "h.md", title: "Rear hub", slots: ["rear-hub"] });
  build = buildGarage([bike()], [wheels, chain, hub], [], TODAY).builds[0];
  assert.deepEqual(slotCoverage(build), { filled: 4, total: 23 });
  build = buildGarage([bike()], [chain], [], TODAY).builds[0];
  assert.deepEqual(slotCoverage(build), { filled: 1, total: 24 }, "no wheels recorded: the hubs are missing too");
});
