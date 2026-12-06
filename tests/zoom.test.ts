import { test } from "node:test";
import assert from "node:assert/strict";
import { clampBox, nearestPin, panBy, zoomAt } from "../src/zoom.ts";

const full = { x: 0, y: 0, w: 960, h: 560 };
test("zoom keeps the point under the fingers", () => {
  const b = zoomAt(null, full, 2, 480, 280)!;
  assert.deepEqual(b, { x: 240, y: 140, w: 480, h: 280 });
  const c = zoomAt(null, full, 2, 0, 0)!;
  assert.deepEqual([c.x, c.y], [0, 0]);
  assert.equal(zoomAt(b, full, 0.4, 480, 280), null, "back past 1× is no zoom");
  assert.equal(zoomAt(null, full, 10, 480, 280)!.w, 240, "at most 4×");
});
test("pan stays inside the drawing", () => {
  const b = zoomAt(null, full, 2, 480, 280)!;
  assert.deepEqual(panBy(b, full, 1000, 1000), { x: 0, y: 0, w: 480, h: 280 });
  assert.deepEqual(panBy(b, full, -1000, 0)!.x, 480);
  assert.equal(panBy(null, full, 10, 10), null);
  assert.equal(clampBox(full, full), null);
});
test("tap finds the nearest pin", () => {
  const pins = [{ id: "stem", pin: { x: 664, y: 168 } }, { id: "bar", pin: { x: 716, y: 158 } }];
  assert.equal(nearestPin(pins, 700, 160, 60)?.id, "bar");
  assert.equal(nearestPin(pins, 670, 175, 60)?.id, "stem");
  assert.equal(nearestPin(pins, 100, 100, 60), null);
});
