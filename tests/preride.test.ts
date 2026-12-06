import { test } from "node:test";
import assert from "node:assert/strict";
import { bike, part } from "./fixtures.ts";
import { buildGarage } from "../src/garage.ts";
import { ownChecks, preRideChecks } from "../src/preride.ts";

test("the checklist follows the bike", () => {
  const b = bike({ title: "Track", type: "fixed" });
  const tyres = part({ title: "Tyres", slots: ["front-tyre", "rear-tyre"], fittedTo: "Track", setup: "tubeless" });
  const brake = part({ title: "Caliper", slots: ["front-brake"], fittedTo: "Track" });
  const g = buildGarage([b], [tyres, brake], [], "2026-12-06");
  const checks = preRideChecks(g.builds[0], { front: 66, rear: 102 }, ownChecks("Bell; Pump on the frame"));
  const ids = checks.map((c) => c.id);
  assert.deepEqual(ids, ["tyres", "sealant", "wheels", "brakes", "chain", "cockpit", "headset", "kit", "own:0", "own:1"]);
  assert.equal(checks[0].hint, "About 66 psi front, 102 psi rear.");
  assert.ok(checks[3].text.includes("(front)") && checks[3].hint?.includes("fixed wheel"));
  assert.ok(checks[4].text.includes("tension"));
  assert.deepEqual(ownChecks(["Bell", " ", "Pump"]), ["Bell", "Pump"]);
});
