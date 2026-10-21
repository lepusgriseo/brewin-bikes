import { strict as assert } from "node:assert";
import { test } from "node:test";
import { bikeFromNote, hasTag, isoDate, isRide, linkTarget, num, partFromNote, rideFromNote, tyreSetup } from "../src/parse";
import { slotFromText } from "../src/slots";

const note = (frontmatter: Record<string, unknown>, basename = "Thing") => ({ path: `X/${basename}.md`, basename, frontmatter });

test("linkTarget unwraps every shape of wikilink", () => {
  assert.equal(linkTarget('"[[Arkose]]"'), "Arkose");
  assert.equal(linkTarget("[[Bikes/Arkose|Arkose]]"), "Arkose");
  assert.equal(linkTarget("[[Bikes/Arkose]]"), "Arkose");
  assert.equal(linkTarget("Arkose"), "Arkose");
  assert.equal(linkTarget(""), null);
  assert.equal(linkTarget(undefined), null);
});

test("num survives the ways people write distances", () => {
  assert.equal(num(1580), 1580);
  assert.equal(num("1580"), 1580);
  assert.equal(num("1,580 km"), 1580);
  assert.equal(num("13.1"), 13.1);
  assert.equal(num("nonsense"), null);
});

test("isoDate accepts Date objects, which is what YAML hands us", () => {
  assert.equal(isoDate(new Date("2026-03-14T00:00:00Z")), "2026-03-14");
  assert.equal(isoDate("2026-03-14"), "2026-03-14");
  assert.equal(isoDate("2026-09-06 12:37:53"), "2026-09-06");
  assert.equal(isoDate(""), null);
});

test("hasTag matches nested tags and ignores the hash", () => {
  assert.ok(hasTag(["#Bike/Part"], "Bike/Part"));
  assert.ok(hasTag(["Bike/Part/Drivetrain"], "Bike/Part"));
  assert.ok(hasTag(["bike"], "Bike"));
  assert.ok(!hasTag(["Biker"], "Bike"));
});

test("slot names are resolved from aliases and spelling drift", () => {
  assert.equal(slotFromText("chain"), "chain");
  assert.equal(slotFromText("Rear Derailleur"), "rear-derailleur");
  assert.equal(slotFromText("rear mech"), "rear-derailleur");
  assert.equal(slotFromText("bb"), "bottom-bracket");
  assert.equal(slotFromText("front tire"), "front-tyre");
  assert.equal(slotFromText("bar_tape"), "bar-tape");
});

test("an unknown slot stays visible rather than being guessed at", () => {
  const p = partFromNote(note({ slot: "flux capacitor", fitted_to: "[[Arkose]]" }));
  assert.deepEqual(p.slots, []);
  assert.equal(p.rawSlot, "flux capacitor");
});

test("a part with a bike but no status counts as fitted", () => {
  const p = partFromNote(note({ slot: "chain", fitted_to: "[[Arkose]]" }));
  assert.equal(p.status, "fitted");
  assert.equal(p.fittedTo, "Arkose");
});

test("a part with neither status nor bike is shelf stock", () => {
  assert.equal(partFromNote(note({ slot: "chain" })).status, "spare");
});

test("field-name drift is tolerated", () => {
  const p = partFromNote(note({ slot: "chain", bike: "[[Arkose]]", interval_km: 2500, fitted_km: 400 }));
  assert.equal(p.fittedTo, "Arkose");
  assert.equal(p.intervalKm, 2500);
  assert.equal(p.fittedAtKm, 400);
});

test("bike odometer baseline reads from any of its spellings", () => {
  assert.equal(bikeFromNote(note({ odometer_base_km: 1580 })).baseKm, 1580);
  assert.equal(bikeFromNote(note({ odometer_km: 900 })).baseKm, 900);
  assert.equal(bikeFromNote(note({})).baseKm, 0);
});

test("a real garmin-sync ride note parses, claimed or not", () => {
  const fm = {
    tags: ["garmin-activity"],
    date: "2026-09-06",
    activity_type: "cycling",
    activity_label: "Ride",
    distance_km: 13.1,
  };
  assert.ok(isRide(fm));
  const r = rideFromNote(note(fm, "2026-09-06 Ride 13.1km"));
  assert.ok(r);
  assert.equal(r!.km, 13.1);
  assert.equal(r!.bike, null);

  const claimed = rideFromNote(note({ ...fm, bike: '"[[Arkose]]"' }));
  assert.equal(claimed!.bike, "Arkose");
});

test("a run is not a ride", () => {
  assert.ok(!isRide({ activity_type: "running", activity_label: "Run" }));
  assert.equal(rideFromNote(note({ activity_label: "Run", date: "2026-09-06" })), null);
});

test("a ride carries what you need to tell bikes apart", () => {
  const r = rideFromNote({
    path: "A/2026-09-06 Ride 13.1km.md",
    frontmatter: { date: "2026-09-06", distance_km: 13.1, title: "Lewisham Cycling", start_time: "2026-09-06 12:37:53", duration_min: 57.3, avg_speed_kmh: 13.7, elevation_gain_m: 90 },
  } as never);
  assert.deepEqual([r?.title, r?.start, r?.durationMin, r?.speedKmh, r?.climbM], ["Lewisham Cycling", "12:37", 57.3, 13.7, 90]);
});

test("tyreSetup reads the ways people write tubeless and inner tubes", () => {
  for (const v of ["tubeless", "Tubeless", "TLR", "tubeless-ready", "tubeless_ready"]) assert.equal(tyreSetup(v), "tubeless", v);
  for (const v of ["tubes", "tube", "Inner tubes", "inner-tube", "tubed", "with tubes"]) assert.equal(tyreSetup(v), "tubes", v);
  assert.equal(tyreSetup(undefined, true), "tubeless");
  assert.equal(tyreSetup(undefined, false), "tubes");
  assert.equal(tyreSetup("yes"), null, "a word that isn't a setup is not guessed");
  assert.equal(tyreSetup(null), null);
});

test("a tyre note's setup comes through partFromNote", () => {
  assert.equal(partFromNote(note({ slot: "tyres", setup: "tubeless" })).setup, "tubeless");
  assert.equal(partFromNote(note({ slot: "tyres", tubeless: false })).setup, "tubes");
  assert.equal(partFromNote(note({ slot: "chain" })).setup, null);
});
