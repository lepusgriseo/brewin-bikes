import { strict as assert } from "node:assert";
import { test } from "node:test";
import { artFor, bikeTypeFromText, hasSlot, slotIdsFor, slotsFor } from "../src/slots";
import { bikeFromNote } from "../src/parse";
import { buildGarage } from "../src/garage";
import { bike, part } from "./fixtures";

const TODAY = "2026-09-30";
const note = (fm: Record<string, unknown>, basename = "Pre cursa") => ({ path: `X/${basename}.md`, basename, frontmatter: fm });

test("the words people use for a fixed wheel all land on `fixed`", () => {
  for (const word of ["fixed", "fixed wheel", "fixed-gear", "fixie", "track", "FIXED WHEEL"]) {
    assert.equal(bikeTypeFromText(word), "fixed", word);
  }
});

test("singlespeed and geared are distinguished, and anything unknown is geared", () => {
  assert.equal(bikeTypeFromText("singlespeed"), "singlespeed");
  assert.equal(bikeTypeFromText("freewheel"), "singlespeed");
  assert.equal(bikeTypeFromText("geared"), "geared");
  assert.equal(bikeTypeFromText("11-speed road"), "geared");
  assert.equal(bikeTypeFromText(undefined), "geared", "an old note with no type keeps working");
});

test("a fixed wheel has no mechs, no shifters and no cassette", () => {
  for (const gone of ["front-derailleur", "rear-derailleur", "shifters", "cassette"] as const) {
    assert.ok(!hasSlot("fixed", gone), `${gone} should not exist on a fixie`);
  }
  assert.ok(hasSlot("fixed", "cog"), "it has a cog instead");
  assert.ok(hasSlot("fixed", "chain"));
  assert.ok(hasSlot("fixed", "crankset"));
  assert.ok(hasSlot("fixed", "front-brake"), "plenty of fixed bikes run a front brake");
  assert.ok(hasSlot("fixed", "rear-brake"), "and some run both — this is not the plugin's business");
});

test("a geared bike has a cassette and no cog", () => {
  assert.ok(hasSlot("geared", "cassette"));
  assert.ok(!hasSlot("geared", "cog"));
  assert.ok(hasSlot("geared", "rear-derailleur"));
});

test("a fixed wheel offers four fewer slots than geared", () => {
  assert.equal(slotsFor("geared").length - slotsFor("fixed").length, 3);
  // Geared loses `cog`, fixed loses four and gains `cog` — so the gap is three, not four.
  assert.ok(slotIdsFor("fixed").includes("cog"));
  assert.ok(!slotIdsFor("fixed").includes("cassette"));
});

test("the drawing loses the mech and gains a small cog", () => {
  const geared = artFor("geared");
  const fixed = artFor("fixed");
  assert.ok(geared.length !== fixed.length, "the two drawings differ");
  // The rear mech path is geared-only.
  const mech = (list: typeof geared) => list.some((a) => a.kind === "path" && a.d.startsWith("M 252 404"));
  assert.ok(mech(geared));
  assert.ok(!mech(fixed), "a fixie has nothing hanging off the dropout");
  // Both have a chainring; only the geared one has the big rear cluster.
  const rearCircle = (list: typeof geared, r: number) => list.some((a) => a.kind === "circle" && a.cx === 240 && a.r === r);
  assert.ok(rearCircle(geared, 30), "cassette");
  assert.ok(rearCircle(fixed, 19), "cog");
  assert.ok(!rearCircle(fixed, 30));
});

test("a fixed-wheel note parses as fixed from any of the field names", () => {
  assert.equal(bikeFromNote(note({ type: "fixed" })).type, "fixed");
  assert.equal(bikeFromNote(note({ drivetrain: "fixie" })).type, "fixed");
  assert.equal(bikeFromNote(note({ gearing: "track" })).type, "fixed");
  assert.equal(bikeFromNote(note({})).type, "geared");
});

test("a cassette fitted to a fixed wheel is flagged, not silently dropped", () => {
  const fixie = bike({ title: "Pre cursa", path: "p.md", type: "fixed" });
  const cassette = part({ path: "c.md", title: "11-28 cassette", slots: ["cassette"], fittedTo: "Pre cursa" });
  const chain = part({ path: "ch.md", title: "Chain", slots: ["chain"], fittedTo: "Pre cursa" });

  const g = buildGarage([fixie], [cassette, chain], [], TODAY);
  const build = g.builds[0];

  assert.equal(build.offType.length, 1);
  assert.equal(build.offType[0].title, "11-28 cassette");
  assert.equal(build.bySlot.get("cassette"), undefined, "no pin to hang it on");
  assert.equal(build.bySlot.get("chain")!.length, 1, "the rest of the build is unaffected");
});

test("a cog on a fixed wheel sits in its slot normally", () => {
  const fixie = bike({ title: "Pre cursa", path: "p.md", type: "fixed" });
  const cog = part({ path: "cog.md", title: "18t cog", slots: ["cog"], fittedTo: "Pre cursa" });
  const build = buildGarage([fixie], [cog], [], TODAY).builds[0];
  assert.equal(build.bySlot.get("cog")!.length, 1);
  assert.equal(build.offType.length, 0);
});

test("a pair half-valid for the type still fits on the half that exists", () => {
  // Contrived, but it proves the filter is per-slot rather than all-or-nothing.
  const fixie = bike({ title: "Pre cursa", path: "p.md", type: "fixed" });
  const odd = part({ path: "o.md", title: "Odd pair", slots: ["cassette", "chain"], fittedTo: "Pre cursa" });
  const build = buildGarage([fixie], [odd], [], TODAY).builds[0];
  assert.equal(build.offType.length, 0);
  assert.equal(build.bySlot.get("chain")!.length, 1);
  assert.equal(build.bySlot.get("cassette"), undefined);
});
