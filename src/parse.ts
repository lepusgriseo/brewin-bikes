// Frontmatter in, model out. No Obsidian imports — the store hands us plain objects.
//
// The guiding rule is that a note written by hand should work. Field names are matched loosely
// (`interval_km`, `intervalKm`, `service_interval_km` all mean the same), and anything unparseable
// becomes null rather than throwing, because a half-filled note is the normal state of a note.

import { Bike, BikeStatus, Part, PartStatus, Ride, TyreSetup } from "./types";
import { bikeTypeFromText, slotsFromText } from "./slots";

export interface NoteInput {
  path: string;
  basename: string;
  frontmatter: Record<string, unknown>;
}

/** First of these keys that is actually present, whatever its value. */
export function pick(fm: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (key in fm && fm[key] !== null && fm[key] !== "") return fm[key];
    // Tolerate the spelling drift that creeps into hand-written notes.
    const alt = Object.keys(fm).find((k) => k.toLowerCase().replace(/[\s_-]/g, "") === key.toLowerCase().replace(/[\s_-]/g, ""));
    if (alt && fm[alt] !== null && fm[alt] !== "") return fm[alt];
  }
  return undefined;
}

export function str(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text === "" ? null : text;
}

/** Numbers survive `1580`, `"1580"`, `"1,580 km"` and `"1580km"`. */
export function num(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = str(value);
  if (text === null) return null;
  const match = text.replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

/** `"[[Arkose]]"` / `"[[Bikes/Arkose|Arkose]]"` / `"Arkose"` all give `Arkose`. */
export function linkTarget(value: unknown): string | null {
  const text = str(value);
  if (text === null) return null;
  const match = text.match(/\[\[([^\]]+)\]\]/);
  const inner = match ? match[1] : text;
  const [target] = inner.split("|");
  const trimmed = target.trim();
  // A path link points at a file; only the basename identifies the note.
  const base = trimmed.includes("/") ? trimmed.slice(trimmed.lastIndexOf("/") + 1) : trimmed;
  return base.replace(/\.md$/i, "").trim() || null;
}

/** ISO date if we can get one, else null. Accepts Date objects, which is what YAML gives us. */
export function isoDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const text = str(value);
  if (text === null) return null;
  const match = text.match(/\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

/** Case- and `#`-insensitive, and a nested tag counts for its parent. */
export function hasTag(tags: string[], wanted: string): boolean {
  const want = wanted.replace(/^#/, "").toLowerCase();
  return tags.some((raw) => {
    const tag = raw.replace(/^#/, "").toLowerCase();
    return tag === want || tag.startsWith(want + "/");
  });
}

/**
 * `setup: tubeless` / `setup: tubes`, and the other ways people write it — "inner tubes", "tubed",
 * a bare `tubeless: true`. Anything else is null: a guess here would put the wrong spare in the bag.
 */
export function tyreSetup(value: unknown, tubelessFlag?: unknown): TyreSetup | null {
  const text = str(value)?.toLowerCase().replace(/[\s_-]+/g, " ").trim();
  if (text) {
    if (/^(tubeless|tl|tlr|tubeless ready|sealant)$/.test(text)) return "tubeless";
    if (/^(tubes?|tubed|inner tubes?|innertubes?|with tubes?|clincher with tubes?)$/.test(text)) return "tubes";
  }
  if (tubelessFlag === true || str(tubelessFlag)?.toLowerCase() === "true" || str(tubelessFlag)?.toLowerCase() === "yes") return "tubeless";
  if (tubelessFlag === false || str(tubelessFlag)?.toLowerCase() === "false" || str(tubelessFlag)?.toLowerCase() === "no") return "tubes";
  return null;
}

const PART_STATUSES: PartStatus[] = ["fitted", "spare", "worn", "retired"];
const BIKE_STATUSES: BikeStatus[] = ["active", "project", "loaned", "retired"];

function partStatus(value: unknown, fittedTo: string | null): PartStatus {
  const text = str(value)?.toLowerCase();
  if (text) {
    const found = PART_STATUSES.find((s) => s === text);
    if (found) return found;
    // Words people actually write.
    if (/^(on|installed|in use|current)$/.test(text)) return "fitted";
    if (/^(shelf|stock|new|boxed)$/.test(text)) return "spare";
    if (/^(dead|binned|scrapped|sold)$/.test(text)) return "retired";
  }
  // No status written: being bolted to a bike is itself the statement.
  return fittedTo ? "fitted" : "spare";
}

/** "£24.99", "24.99", 25 → a number; anything else → null. */
export function money(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== "string") return null;
  const s = v.replace(/[£$€,\s]/g, "");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

export function bikeFromNote(input: NoteInput): Bike {
  const fm = input.frontmatter;
  const statusText = str(pick(fm, "status"))?.toLowerCase();
  return {
    path: input.path,
    title: input.basename,
    make: str(pick(fm, "make", "brand", "manufacturer")),
    model: str(pick(fm, "model")),
    year: num(pick(fm, "year")),
    size: str(pick(fm, "size", "frame_size")),
    wheelSize: str(pick(fm, "wheel_size", "wheels")),
    type: bikeTypeFromText(pick(fm, "type", "drivetrain", "gearing")),
    status: BIKE_STATUSES.find((s) => s === statusText) ?? "active",
    baseKm: num(pick(fm, "odometer_base_km", "base_km", "odometer_km", "odometer")) ?? 0,
    weightKg: num(pick(fm, "weight_kg", "weight")),
    lastCheck: isoDate(pick(fm, "last_check")),
    notes: str(pick(fm, "notes", "note")),
  };
}

export function partFromNote(input: NoteInput): Part {
  const fm = input.frontmatter;
  const rawSlot = str(pick(fm, "slot", "position", "component"));
  const fittedTo = linkTarget(pick(fm, "fitted_to", "bike", "fitted"));
  const quantity = num(pick(fm, "quantity", "qty", "count"));
  return {
    path: input.path,
    title: input.basename,
    slots: slotsFromText(rawSlot),
    rawSlot,
    make: str(pick(fm, "make", "brand", "manufacturer")),
    model: str(pick(fm, "model")),
    spec: str(pick(fm, "spec", "size", "detail")),
    setup: tyreSetup(pick(fm, "setup", "tyre_setup", "tire_setup"), pick(fm, "tubeless")),
    status: partStatus(pick(fm, "status"), fittedTo),
    fittedTo,
    fittedOn: isoDate(pick(fm, "fitted_on", "fitted_date", "installed")),
    fittedAtKm: num(pick(fm, "fitted_at_km", "fitted_km", "odometer_at_fit")),
    removedOn: isoDate(pick(fm, "removed_on", "removed")),
    intervalKm: num(pick(fm, "service_interval_km", "interval_km", "replace_at_km", "life_km")),
    intervalMonths: num(pick(fm, "service_interval_months", "interval_months", "replace_after_months")),
    lastService: isoDate(pick(fm, "last_service", "serviced", "last_serviced")),
    purchased: isoDate(pick(fm, "purchased", "bought")),
    price: money(pick(fm, "price", "cost", "bought_price")),
    removedFrom: linkTarget(pick(fm, "removed_from")),
    plannerTask: linkTarget(pick(fm, "planner_task")),
    quantity: quantity !== null && quantity > 0 ? Math.round(quantity) : 1,
    notes: str(pick(fm, "notes", "note")),
  };
}

/**
 * A Garmin activity note, read only.
 *
 * `bike:` is ours — garmin-sync writes a fixed set of keys and never touches this one, so claiming
 * a ride cannot be undone by a re-sync.
 */
export function rideFromNote(input: NoteInput): Ride | null {
  const fm = input.frontmatter;
  const km = num(pick(fm, "distance_km", "distance"));
  const date = isoDate(pick(fm, "date", "start_time"));
  if (km === null || date === null) return null;
  const startText = str(pick(fm, "start_time"));
  return {
    path: input.path,
    date,
    km,
    bike: linkTarget(pick(fm, "bike", "bicycle")),
    title: str(pick(fm, "title", "activity_name")),
    start: startText?.match(/\b(\d{1,2}:\d{2})/)?.[1] ?? null,
    durationMin: num(pick(fm, "duration_min")),
    speedKmh: num(pick(fm, "avg_speed_kmh")),
    climbM: num(pick(fm, "elevation_gain_m")),
  };
}

/** Does this activity note describe a ride rather than a run or a swim? */
export function isRide(fm: Record<string, unknown>): boolean {
  const label = str(pick(fm, "activity_label"))?.toLowerCase() ?? "";
  const type = str(pick(fm, "activity_type"))?.toLowerCase() ?? "";
  return /cycl|bik|ride|gravel|mtb/.test(label) || /cycl|bik|ride|gravel|mtb/.test(type);
}
