import { strict as assert } from "node:assert";
import { test } from "node:test";
import { addMonths, byUrgency, daysBetween, humanDays, wearOf } from "../src/wear";
import { part } from "./fixtures";

test("addMonths clamps to the end of a short month", () => {
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(addMonths("2026-03-14", 12), "2027-03-14");
});

test("daysBetween is signed and inclusive of direction", () => {
  assert.equal(daysBetween("2026-01-01", "2026-01-11"), 10);
  assert.equal(daysBetween("2026-01-11", "2026-01-01"), -10);
});

test("a fresh chain reports the distance left", () => {
  const w = wearOf(part({ fittedAtKm: 0, intervalKm: 3000 }), 500, "2026-02-01");
  assert.equal(w.level, "fresh");
  assert.equal(w.ridden, 500);
  assert.equal(w.kmLeft, 2500);
  assert.match(w.summary, /2,500 km left/);
});

test("wear crosses worn, due and overdue at the right points", () => {
  const p = part({ fittedAtKm: 0, intervalKm: 1000 });
  assert.equal(wearOf(p, 500, "2026-02-01").level, "fresh");
  assert.equal(wearOf(p, 700, "2026-02-01").level, "worn");
  assert.equal(wearOf(p, 900, "2026-02-01").level, "due");
  assert.equal(wearOf(p, 1000, "2026-02-01").level, "overdue");
  assert.equal(wearOf(p, 1400, "2026-02-01").level, "overdue");
});

test("overdue reports how far past, not a negative 'left'", () => {
  const w = wearOf(part({ fittedAtKm: 0, intervalKm: 1000 }), 1200, "2026-02-01");
  assert.equal(w.kmLeft, -200);
  assert.match(w.summary, /^Overdue/);
  assert.match(w.summary, /200 km over/);
});

test("a part with no fitted_at_km gets no distance clock at all", () => {
  // The dangerous alternative would be assuming it went on at zero and inventing wear.
  const w = wearOf(part({ fittedAtKm: null, intervalKm: 3000 }), 5000, "2026-02-01");
  assert.equal(w.level, "unknown");
  assert.equal(w.ridden, null);
  assert.equal(w.kmLeft, null);
  assert.match(w.summary, /start date needed/);
});

test("a part with no intervals says so plainly", () => {
  const w = wearOf(part({ intervalKm: null, intervalMonths: null }), 500, "2026-02-01");
  assert.equal(w.level, "unknown");
  assert.equal(w.summary, "no service schedule");
});

test("the months clock runs from the last service, not from fitting", () => {
  const p = part({ intervalKm: null, intervalMonths: 12, fittedOn: "2024-01-01", lastService: "2026-01-01" });
  const w = wearOf(p, 1000, "2026-07-01");
  assert.equal(w.level, "fresh");
  // Due 2027-01-01, so about half a year left rather than long overdue from the 2024 fitting.
  assert.ok(w.daysLeft !== null && w.daysLeft > 150);
});

test("whichever clock is further along decides the level", () => {
  // Barely any distance, but two years past a twelve-month service.
  const p = part({ fittedAtKm: 0, intervalKm: 10000, intervalMonths: 12, fittedOn: "2024-01-01" });
  const w = wearOf(p, 100, "2026-09-30");
  assert.equal(w.level, "overdue");
  assert.ok(w.kmLeft !== null && w.kmLeft > 0, "distance clock still has room");
  assert.ok(w.daysLeft !== null && w.daysLeft < 0, "calendar clock is the one that bit");
});

test("byUrgency puts overdue first and unknown last", () => {
  const overdue = wearOf(part({ fittedAtKm: 0, intervalKm: 100 }), 500, "2026-02-01");
  const fresh = wearOf(part({ fittedAtKm: 0, intervalKm: 10000 }), 100, "2026-02-01");
  const unknown = wearOf(part({ intervalKm: null, intervalMonths: null }), 100, "2026-02-01");
  const sorted = [unknown, fresh, overdue].sort(byUrgency);
  assert.deepEqual(
    sorted.map((w) => w.level),
    ["overdue", "fresh", "unknown"]
  );
});

test("humanDays picks one unit", () => {
  assert.equal(humanDays(1), "1 day");
  assert.equal(humanDays(21), "3 weeks");
  assert.equal(humanDays(180), "6 months");
});

// ── Counting wear by date ────────────────────────────────────────────────────
import { clockGap, riddenOn } from "../src/wear";
import { odometerOn } from "../src/garage";
import { bike, ride } from "./fixtures";

const odo = (baseKm: number, rides: { date: string; km: number }[]) => ({ baseKm, rides, km: rides.reduce((n, r) => n + r.km, baseKm) });

test("a ride claimed late, from before the fitting, is not wear on the new part", () => {
  // Chain fitted on 1 Sep, stamped at the odometer then (0 km: nothing claimed yet). August's rides
  // are claimed afterwards: the old snapshot sum would count them all against the new chain.
  const chain = part({ fittedOn: "2026-09-01", fittedAtKm: 0 });
  const rides = [{ date: "2026-08-20", km: 40 }, { date: "2026-08-27", km: 35 }, { date: "2026-09-06", km: 13 }];
  assert.equal(riddenOn(chain, odo(0, rides)), 13);
  assert.equal(riddenOn(chain, 88), 88, "a bare odometer still means the snapshot");
});

test("a part fitted before tracking began keeps its stamp, and no stamp is still no clock", () => {
  const old = part({ fittedOn: "2024-03-01", fittedAtKm: 1200 });
  assert.equal(riddenOn(old, odo(5000, [{ date: "2026-09-06", km: 13 }])), 3813, "3,800 km before tracking plus the ride");
  assert.equal(riddenOn(part({ fittedAtKm: null }), odo(0, [{ date: "2026-09-06", km: 13 }])), null);
});

test("the odometer on a date counts only the rides before it", () => {
  const rides = [ride({ date: "2026-08-26", km: 14.42 }), ride({ date: "2026-09-06", km: 13.1 })];
  assert.equal(odometerOn(bike({ baseKm: 100 }), rides, "2026-09-06"), 114.42);
  assert.equal(odometerOn(bike({ baseKm: 100 }), rides, "2025-05-20"), 100);
});

test("a clock gap says what is missing", () => {
  assert.equal(clockGap(part({ intervalKm: null, intervalMonths: null })), "schedule");
  assert.equal(clockGap(part({ intervalKm: 3000, fittedAtKm: null })), "start");
  assert.equal(clockGap(part({ intervalKm: null, intervalMonths: 12, fittedOn: null })), "date");
  assert.equal(clockGap(part({ intervalKm: null, intervalMonths: 12, fittedOn: "2025-05-20" })), null);
  assert.equal(clockGap(part({ intervalKm: 3000, fittedAtKm: 0 })), null);
});

test("a part with no schedule is steady, not a question", async () => {
  const { shade } = await import("../src/wear");
  assert.equal(shade(wearOf(part({ intervalKm: null, intervalMonths: null }), 100, "2026-10-12")), "steady");
  assert.equal(shade(wearOf(part({ intervalKm: 3000, fittedAtKm: null }), 100, "2026-10-12")), "unknown", "waiting for a start date");
  assert.equal(shade(wearOf(part({ intervalKm: 3000, fittedAtKm: 0 }), 100, "2026-10-12")), "fresh");
});
