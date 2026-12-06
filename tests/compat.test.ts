import { test } from "node:test";
import assert from "node:assert/strict";
import { bike, part as fixture } from "./fixtures.ts";
import type { Part } from "../src/types.ts";

// Blank words, so only what each test writes is read.
const part = (o: Partial<Part>) => fixture({ make: "", model: "", spec: "", ...o });
import { buildGarage } from "../src/garage.ts";
import { axleMm, bbStandard, brakeKind, compatHints, rimSize, speeds } from "../src/compat.ts";

test("reading the words", () => {
  assert.equal(speeds(part({ title: "KMC X11" })), 11);
  assert.equal(speeds(part({ title: "SRAM Rival 1 11 speed Shifter" })), 11);
  assert.equal(speeds(part({ title: "Cassette", spec: "10-speed 11-36" })), 10);
  assert.equal(speeds(part({ title: "KMC Z1EHX chain" })), null);
  assert.equal(rimSize(part({ title: "WTB Riddler 45c", spec: "650x" })), "584");
  assert.equal(rimSize(part({ title: "Continental", spec: "700x25c" })), "622");
  assert.equal(rimSize(part({ title: "WTB 650b" })), "584");
  assert.equal(brakeKind(part({ title: "Hydraulic disc" })), "disc");
  assert.equal(axleMm(part({ spec: "4 sealed bearing 12 x 142mm" })), 142);
  assert.equal(bbStandard(part({ title: "SRAM GXP BSA thread" })), "bsa");
});

test("hints from a build", () => {
  const b = bike({ title: "G", type: "geared" });
  const parts = [
    part({ title: "Chain", spec: "11-speed", slots: ["chain"], fittedTo: "G" }),
    part({ title: "Cassette", spec: "10-speed", slots: ["cassette"], fittedTo: "G" }),
    part({ title: "Wheels", spec: "650b", slots: ["front-wheel", "rear-wheel"], fittedTo: "G" }),
    part({ title: "Tyres", spec: "700x32c", slots: ["front-tyre", "rear-tyre"], fittedTo: "G" }),
    part({ title: "Frame", spec: "135mm rear, max 160mm rotor, PF30", slots: ["frame"], fittedTo: "G" }),
    part({ title: "Hub", spec: "12 x 142mm", slots: ["rear-hub"], fittedTo: "G" }),
    part({ title: "Brake", spec: "flat mount disc, 180mm rotor", slots: ["rear-brake"], fittedTo: "G" }),
    part({ title: "BB", spec: "BSA thread", slots: ["bottom-bracket"], fittedTo: "G" }),
  ];
  const hints = compatHints(buildGarage([b], parts, [], "2026-12-06").builds[0]);
  assert.deepEqual(hints.map((h) => h.text), [
    "Speeds don't agree: Chain 11-speed, Cassette 10-speed.",
    "Tyres reads as a 700c (622) tyre, but Wheels as 650b (584) wheels.",
    "Brake has a 180 mm rotor; Frame says 160 mm at most.",
    "Hub is 142 mm at the rear axle; Frame says 135 mm.",
    "BB is BSA; Frame says PF30.",
  ]);
  const ok = compatHints(buildGarage([b], [parts[0]], [], "2026-12-06").builds[0]);
  assert.deepEqual(ok, []);
});
