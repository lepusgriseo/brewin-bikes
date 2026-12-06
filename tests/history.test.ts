import { test } from "node:test";
import assert from "node:assert/strict";
import { part } from "./fixtures.ts";
import { bikeHistory, costSummary, parseServiceLog, partPerKm, perKmText } from "../src/history.ts";
import { money } from "../src/parse.ts";

test("service log lines, with or without a cost", () => {
  const text = "# Chain\n\n## Service log\n- 2026-11-02 — cleaned and lubed\n- 2026-10-01 — bled · £12.50\n- 2026-09-01: new pads (£30)\n* 2026-08-01 - trued £15\nnot a line\n\n## Notes\n- 2026-01-01 — not in the log\n";
  assert.deepEqual(parseServiceLog(text), [
    { date: "2026-11-02", what: "cleaned and lubed", cost: null },
    { date: "2026-10-01", what: "bled", cost: 12.5 },
    { date: "2026-09-01", what: "new pads", cost: 30 },
    { date: "2026-08-01", what: "trued", cost: 15 },
  ]);
  assert.deepEqual(parseServiceLog("no log here"), []);
  assert.equal(money("£24.99"), 24.99);
  assert.equal(money("about 20"), null);
});

test("a bike's history and its cost per km", () => {
  const chain = part({ path: "P/Chain.md", title: "Chain", fittedTo: "Arkose", fittedOn: "2026-06-01", price: 30 });
  const old = part({ path: "P/Old chain.md", title: "Old chain", fittedTo: null, removedFrom: "Arkose", fittedOn: "2025-01-01", removedOn: "2026-06-01", price: 25, status: "worn" });
  const brakes = part({ path: "P/Brakes.md", title: "Brakes", fittedTo: "Arkose", fittedOn: "2025-01-01" });
  const other = part({ path: "P/Saddle.md", title: "Saddle", fittedTo: "Tempest", fittedOn: "2025-01-01", price: 60 });
  const logs = new Map([
    ["P/Brakes.md", [{ date: "2026-10-01", what: "bled", cost: 12.5 }]],
    ["P/Old chain.md", [{ date: "2026-07-01", what: "after it came off", cost: 99 }, { date: "2025-06-01", what: "lubed", cost: null }]],
  ]);
  const h = bikeHistory("Arkose", [chain, old, brakes, other], logs);
  assert.deepEqual(h.map((e) => [e.date, e.kind, e.part.title, e.cost]), [
    ["2026-10-01", "service", "Brakes", 12.5],
    ["2026-06-01", "fitted", "Chain", 30],
    ["2026-06-01", "removed", "Old chain", null],
    ["2025-06-01", "service", "Old chain", null],
    ["2025-01-01", "fitted", "Brakes", null],
    ["2025-01-01", "fitted", "Old chain", 25],
  ]);
  const c = costSummary("Arkose", [chain, old, brakes, other], h, 1000);
  assert.deepEqual(c, { parts: 55, service: 12.5, total: 67.5, perKm: 0.0675, unpriced: 1 });
  assert.equal(perKmText(0.0675, "£"), "6.8p/km");
  assert.equal(perKmText(0.25, "£"), "25p/km");
  assert.equal(partPerKm(chain, 600), 0.05);
  assert.equal(partPerKm(brakes, 600), null);
});

import { wantsTask, wearTask } from "../src/wearTask.ts";
import { bike as aBike } from "./fixtures.ts";
test("wear tasks", () => {
  const p = part({ title: "KMC X11", slots: ["chain"], intervalKm: 3000 });
  const w = { part: p, level: "due" as const, ridden: 2800, kmLeft: 200, daysLeft: 10, fraction: 0.93, summary: "200 km left" };
  const t = wearTask({ bike: aBike({ title: "Arkose" }) } as never, w, "2026-12-06");
  assert.deepEqual([t.title, t.scheduled, t.due], ["Check or replace KMC X11 (Arkose)", "2026-12-06", "2026-12-16"]);
  assert.ok(t.body.includes("[[KMC X11]]"));
  assert.equal(wantsTask(w, false), true);
  assert.equal(wantsTask(w, true), false);
  assert.equal(wantsTask({ ...w, level: "worn" }, false), false);
});

import { explainWear, wearOf } from "../src/wear.ts";
test("the wear meter in words", () => {
  const chain = part({ intervalKm: 3000, intervalMonths: null, fittedAtKm: 1000, fittedOn: "2026-06-01" });
  const lines = explainWear(wearOf(chain, 3700, "2026-12-06"));
  assert.match(lines[0], /^Distance, every 3,000 km: 2,700 km ridden since it went on \(2026-06-01\), 90%\. Only fitting a new one/);
  assert.match(lines[1], /due at 90%/);
  const tape = part({ intervalKm: null, intervalMonths: 6, fittedOn: "2026-01-01", lastService: "2026-10-01" });
  assert.match(explainWear(wearOf(tape, null, "2026-12-06"))[0], /counted from its last service \(2026-10-01\), 4 months left\. Logging a service starts this again/);
  assert.match(explainWear(wearOf(part({ intervalKm: null, intervalMonths: null }), null, "2026-12-06"))[0], /^No meter/);
  assert.match(explainWear(wearOf(part({ fittedAtKm: null }), 500, "2026-12-06"))[0], /not running yet/);
});

import { agoText, syncLine } from "../src/sync.ts";
test("the last Garmin sync", () => {
  assert.equal(agoText(0), "today");
  assert.equal(agoText(1), "yesterday");
  assert.equal(agoText(55), "8 weeks ago");
  assert.deepEqual(syncLine(null, "2026-12-06").stale, true);
  assert.equal(syncLine("2026-12-01T07:00:00+00:00", "2026-12-06").stale, false);
  assert.equal(syncLine("2026-10-12T07:02:52+01:00", "2026-12-06").stale, true);
});

import { migrateSettings, FEATURES } from "../src/settingsData.ts";
test("feature switches default on; junk is put right", () => {
  const s = migrateSettings({ shelfOn: false, ridesOn: "yes", riderKg: -3, autoTasks: 1 });
  assert.equal(s.shelfOn, false);
  assert.equal(s.ridesOn, true);
  assert.equal(s.riderKg, null);
  assert.equal(s.autoTasks, false);
  assert.ok(FEATURES.every((k) => typeof s[k] === "boolean"));
});
