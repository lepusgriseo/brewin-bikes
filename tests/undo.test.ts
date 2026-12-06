import { test } from "node:test";
import assert from "node:assert/strict";
import { UndoStack, stepLabel, undoAction } from "../src/undo.ts";

test("a swap is one step, named by what went on", () => {
  const u = new UndoStack();
  u.record({ path: "Old.md", before: "a", after: "b", label: "Old chain to the shelf" }, 1000);
  u.record({ path: "New.md", before: "c", after: "d", label: "fit New chain" }, 1500);
  u.record({ path: "New.md", before: "d", after: "e", label: "fit New chain" }, 1600);
  assert.equal(u.size, 1);
  assert.equal(stepLabel(u.peek()!), "fit New chain, and 1 more");
  assert.deepEqual(u.peek()!.entries[1], { path: "New.md", before: "c", after: "e", label: "fit New chain" });
  u.record({ path: "X.md", before: "x", after: "y", label: "service X" }, 9000);
  assert.equal(u.size, 2);
});

test("never over a hand edit; made notes go to the trash", () => {
  assert.deepEqual(undoAction({ path: "a", before: "1", after: "2", label: "" }, "2"), { kind: "restore", text: "1" });
  assert.equal(undoAction({ path: "a", before: "1", after: "2", label: "" }, "3").kind, "skip");
  assert.equal(undoAction({ path: "a", before: null, after: "2", label: "" }, "2").kind, "trash");
});
