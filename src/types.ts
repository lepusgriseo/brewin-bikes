// Pure data model — no Obsidian imports, so everything here stays unit-testable.
//
// The vault is the source of truth: a bike is a note, a part is a note, and a ride is an existing
// Garmin activity note that has been claimed by a bike. This file describes what the parser makes
// of their frontmatter. The plugin keeps no copy of the garage.

import type { BikeType, SlotId } from "./slots";

/**
 * Where a part is in its life.
 *
 * `fitted` and `spare` are the two that matter day to day; `worn` is the shelf of things kept
 * because they still have a ride left in an emergency, and `retired` is gone.
 */
export type PartStatus = "fitted" | "spare" | "worn" | "retired";

export type BikeStatus = "active" | "project" | "loaned" | "retired";

/**
 * How a tyre holds its air: on an inner tube, or sealed to the rim with sealant. Recorded on the
 * tyre (or, when no tyre note exists, the wheel) — it decides what goes in the saddle bag and
 * whether there is sealant to top up.
 */
export type TyreSetup = "tubeless" | "tubes";

/** A bicycle. */
export interface Bike {
  path: string;
  /** Note basename — what `fitted_to: "[[…]]"` on a part has to match. */
  title: string;
  make: string | null;
  model: string | null;
  year: number | null;
  size: string | null;
  /** `700c`, `650b`, `29"` — free text, only ever displayed. */
  wheelSize: string | null;
  /** Decides which slots exist and how the drivetrain is drawn. Defaults to geared. */
  type: BikeType;
  status: BikeStatus;
  /**
   * Distance ridden *before* any ride note was claimed by this bike. The live odometer is this
   * plus every claimed ride, so starting to track mid-life doesn't lose the history.
   */
  baseKm: number;
  /** From `weight_kg:`, for the tyre-pressure helper. */
  weightKg: number | null;
  /** The last pre-ride check, from `last_check:`. */
  lastCheck: string | null;
  notes: string | null;
}

/** A component. Anything that can be bolted on, worn out, or kept on the shelf. */
export interface Part {
  path: string;
  title: string;
  /**
   * Which hotspots on the diagram this occupies. Usually one; two for a pair, where a single note
   * is the wheelset or the pair of tyres that was bought and fitted as one thing. Empty when the
   * note names a slot we don't know.
   */
  slots: SlotId[];
  /** Kept verbatim when `slots` is empty, so a typo is visible rather than silently dropped. */
  rawSlot: string | null;
  make: string | null;
  model: string | null;
  /** "11-speed, 116 links", "42mm, tubeless" — whatever identifies this exact thing. */
  spec: string | null;
  /** Tyres and wheels only: tubeless or inner tubes, from `setup:`. Null when not recorded. */
  setup: TyreSetup | null;
  status: PartStatus;
  /** Basename of the bike this is on, from `fitted_to: "[[Arkose]]"`. Null for shelf stock. */
  fittedTo: string | null;
  /** ISO date. */
  fittedOn: string | null;
  /** The bike's odometer when this went on — the zero point for wear. */
  fittedAtKm: number | null;
  removedOn: string | null;
  /** Replace after this many ridden kilometres. */
  intervalKm: number | null;
  /** Or after this many months, whichever comes first. */
  intervalMonths: number | null;
  /** Last time this specific part was serviced (bled, greased, trued), not replaced. */
  lastService: string | null;
  purchased: string | null;
  /** What it cost, from `price:`. Null when not recorded. */
  price: number | null;
  /** The bike it last came off, from `removed_from:`, so a bike's history keeps it. */
  removedFrom: string | null;
  /** The Brewin Planner task made when it fell due, from `planner_task:`. */
  plannerTask: string | null;
  /** Shelf stock only: how many of this identical thing are in the box. */
  quantity: number;
  notes: string | null;
}

/** A ride claimed by a bike — read from the existing Garmin activity notes, never written by us. */
export interface Ride {
  path: string;
  date: string;
  km: number;
  /** Bike basename from `bike: "[[Arkose]]"`, or null for an unclaimed ride. */
  bike: string | null;
  /** What Garmin called it — "Lewisham Cycling". The rest is shown when deciding which bike it was. */
  title?: string | null;
  /** "12:37", local start time. */
  start?: string | null;
  durationMin?: number | null;
  speedKmh?: number | null;
  climbM?: number | null;
}

/** How close a fitted part is to needing attention. */
export type WearLevel = "fresh" | "worn" | "due" | "overdue" | "unknown";

/**
 * What the wear engine works out about one fitted part.
 *
 * Both clocks are reported even when only one is set, because "due in 400 km or 2 months" is the
 * sentence a person actually wants, and which one bites first is not always the one they set.
 */
export interface Wear {
  part: Part;
  level: WearLevel;
  /** Kilometres ridden on this part since it was fitted, or null if we can't tell. */
  ridden: number | null;
  /** Kilometres left before the km interval is up. Negative once overdue. */
  kmLeft: number | null;
  /** Days left before the month interval is up. Negative once overdue. */
  daysLeft: number | null;
  /** 0–1 against whichever clock is furthest along. Null when neither interval is set. */
  fraction: number | null;
  /** The short sentence the UI shows: "820 km left", "overdue by 3 weeks", "no interval set". */
  summary: string;
}

/** One bike with everything currently bolted to it. */
export interface Build {
  bike: Bike;
  /** Live odometer: `bike.baseKm` plus every claimed ride. */
  km: number;
  /** Rides claimed by this bike, newest first. */
  rides: Ride[];
  /** Fitted parts by slot. A slot can hold more than one note (two tyres of the same model). */
  bySlot: Map<SlotId, Part[]>;
  /** Fitted parts whose `slot:` we didn't recognise — surfaced rather than hidden. */
  unplaced: Part[];
  /**
   * Fitted parts in a slot this kind of bike does not have — a cassette on a fixed wheel, say.
   * Surfaced rather than dropped, because it means either the part or the bike type is wrong and
   * silently hiding it would leave the contradiction in the vault unnoticed.
   */
  offType: Part[];
  wear: Wear[];
}

/** The whole garage, assembled once per render. */
export interface Garage {
  bikes: Bike[];
  parts: Part[];
  rides: Ride[];
  builds: Build[];
  byPath: Map<string, Bike | Part>;
  /** Shelf stock: everything not fitted to anything and not retired. */
  stock: Part[];
  /** Rides with no `bike:` — the nag that keeps the odometers honest. */
  unclaimedRides: Ride[];
  /** The newest `garmin_synced:` stamp in the activities folder, any activity: when Garmin last synced. */
  lastSync: string | null;
}
