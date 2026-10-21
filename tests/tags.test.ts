import { strict as assert } from "node:assert";
import { test } from "node:test";
import { hasTag } from "../src/parse";
import { DEFAULT_SETTINGS, migrateSettings } from "../src/settingsData";

// These exist because of a real bug: the defaults shipped as `Bike` and `Bike/Part`, and because
// tag matching counts nested tags, all fourteen components of a bicycle read as fourteen bicycles
// — in this plugin's bike list and in any Dataview `FROM #Bike` alike.

test("a nested tag matches its parent — the trap that caused this", () => {
  assert.equal(hasTag(["Bike/Part"], "Bike"), true);
  assert.equal(hasTag(["Bike"], "Bike/Part"), false, "and it only goes one way, which hid it");
});

test("the shipped tags are siblings, so neither matches the other", () => {
  const { bikeTag, partTag } = DEFAULT_SETTINGS;
  assert.equal(hasTag([partTag], bikeTag), false, "a part must never read as a bike");
  assert.equal(hasTag([bikeTag], partTag), false, "nor the reverse");
  assert.equal(hasTag([bikeTag], bikeTag), true);
  assert.equal(hasTag([partTag], partTag), true);
});

test("neither default tag is a prefix of the other", () => {
  const { bikeTag, partTag } = DEFAULT_SETTINGS;
  assert.ok(!partTag.startsWith(bikeTag + "/"), `${partTag} must not nest under ${bikeTag}`);
  assert.ok(!bikeTag.startsWith(partTag + "/"));
});

test("both still share a namespace, so the roll-up tag works", () => {
  const { bikeTag, partTag } = DEFAULT_SETTINGS;
  const namespace = bikeTag.split("/")[0];
  assert.equal(partTag.split("/")[0], namespace);
  assert.ok(hasTag([bikeTag], namespace) && hasTag([partTag], namespace));
});

test("v1 settings with the old nested pair are moved to the siblings", () => {
  const migrated = migrateSettings({ settingsVersion: 1, bikeTag: "Bike", partTag: "Bike/Part" });
  assert.equal(migrated.bikeTag, DEFAULT_SETTINGS.bikeTag);
  assert.equal(migrated.partTag, DEFAULT_SETTINGS.partTag);
  assert.equal(migrated.settingsVersion, 2);
});

test("tags someone chose by hand are left alone", () => {
  const migrated = migrateSettings({ settingsVersion: 1, bikeTag: "MyBikes", partTag: "MyParts" });
  assert.equal(migrated.bikeTag, "MyBikes");
  assert.equal(migrated.partTag, "MyParts");
});

test("settings with nothing saved come up on the defaults", () => {
  const migrated = migrateSettings(undefined);
  assert.equal(migrated.bikeTag, DEFAULT_SETTINGS.bikeTag);
  assert.equal(migrated.partTag, DEFAULT_SETTINGS.partTag);
});
