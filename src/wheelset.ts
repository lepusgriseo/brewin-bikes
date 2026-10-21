// The "new wheelset" builder's logic: what notes a wheelset turns into, and how a bike's wheels
// are set up (tubeless or inner tubes). Pure — no Obsidian imports — so it can be tested.
//
// A wheelset can be recorded as coarsely or as finely as the rider cares to: one note for the pair
// of wheels, or wheels, hubs and tyres as separate notes, each either one note for both sides or a
// note per side. Hubs earn their own notes when their bearings are serviced on a different clock
// from the rims, or when they will outlive the rims they are laced into.

import { defaultIntervals, PAIR_SLOT, SlotId } from "./slots";
import { Build, Part, TyreSetup } from "./types";

export type WheelComponent = "wheel" | "hub" | "tyre";

export const COMPONENTS: { id: WheelComponent; label: string; front: SlotId; rear: SlotId }[] = [
  { id: "wheel", label: "Wheels", front: "front-wheel", rear: "rear-wheel" },
  { id: "hub", label: "Hubs", front: "front-hub", rear: "rear-hub" },
  { id: "tyre", label: "Tyres", front: "front-tyre", rear: "rear-tyre" },
];

/** What the builder collects for one component. */
export interface ComponentInput {
  include: boolean;
  /** One note covering both sides, or a note per side. */
  pair: boolean;
  make: string;
  model: string;
  /** Pair: the note's name and spec. */
  name: string;
  spec: string;
  /** Separate: each side's name and spec. A blank side name is made from the pair name. */
  frontName: string;
  frontSpec: string;
  rearName: string;
  rearSpec: string;
}

export interface WheelsetInput {
  wheel: ComponentInput;
  hub: ComponentInput;
  tyre: ComponentInput;
  setup: TyreSetup | null;
}

/** One note the builder will create. */
export interface PlannedPart {
  component: WheelComponent;
  slots: SlotId[];
  title: string;
  make: string;
  model: string;
  spec: string;
  setup: TyreSetup | null;
  intervalKm: number | null;
  intervalMonths: number | null;
}

export function emptyComponent(include: boolean): ComponentInput {
  return { include, pair: true, make: "", model: "", name: "", spec: "", frontName: "", frontSpec: "", rearName: "", rearSpec: "" };
}

/**
 * Turn the builder's answers into notes. `problems` lists what has to be fixed before anything is
 * created — nothing is half-built.
 *
 * The setup goes on the tyres, which are what hold the tube or the sealant. With no tyres in this
 * wheelset it goes on the wheels instead, so the bike still says how it is set up. Never on hubs.
 */
export function planWheelset(input: WheelsetInput): { parts: PlannedPart[]; problems: string[] } {
  const parts: PlannedPart[] = [];
  const problems: string[] = [];
  const included = COMPONENTS.filter((c) => input[c.id].include);
  if (!included.length) problems.push("Choose at least one of wheels, hubs or tyres.");
  const setupOn: WheelComponent | null = input.tyre.include ? "tyre" : input.wheel.include ? "wheel" : null;

  for (const c of included) {
    const field = input[c.id];
    const setup = c.id === setupOn ? input.setup : null;
    const common = { component: c.id, make: field.make.trim(), model: field.model.trim(), setup };
    if (field.pair) {
      const title = field.name.trim();
      if (!title) problems.push(`${c.label}: give the pair a name.`);
      const slots = [...PAIR_SLOT[c.id].slots];
      const iv = defaultIntervals(slots);
      parts.push({ ...common, slots, title, spec: field.spec.trim(), intervalKm: iv.km, intervalMonths: iv.months });
      continue;
    }
    const base = field.name.trim();
    for (const side of ["front", "rear"] as const) {
      const own = (side === "front" ? field.frontName : field.rearName).trim();
      const title = own || (base ? `${base} ${side}` : "");
      if (!title) problems.push(`${c.label}: name the ${side} one (or give a shared name).`);
      const slot = side === "front" ? c.front : c.rear;
      const iv = defaultIntervals([slot]);
      const spec = (side === "front" ? field.frontSpec : field.rearSpec).trim() || field.spec.trim();
      parts.push({ ...common, slots: [slot], title, spec, intervalKm: iv.km, intervalMonths: iv.months });
    }
  }

  // Two notes can't share a name; the store would quietly number the second, which is confusing
  // when they are the front and rear of the same thing.
  const seen = new Set<string>();
  for (const p of parts) {
    const key = p.title.toLowerCase();
    if (p.title && seen.has(key)) problems.push(`Two notes would both be called “${p.title}”.`);
    seen.add(key);
  }
  return { parts, problems };
}

/**
 * Parts on the bike that a new wheelset would replace: anything fitted in a slot one of the new
 * notes will fill. A tyre-only wheelset leaves the wheels and hubs where they are.
 */
export function displacedBy(build: Build, planned: PlannedPart[]): Part[] {
  const filling = new Set(planned.flatMap((p) => p.slots));
  const seen = new Set<string>();
  const out: Part[] = [];
  for (const slot of filling) {
    for (const part of build.bySlot.get(slot) ?? []) {
      if (seen.has(part.path)) continue;
      seen.add(part.path);
      out.push(part);
    }
  }
  return out;
}

/**
 * How one side of a bike is set up: what its tyre says, else what its wheel says. `mixed` when the
 * notes on that side disagree (two tyres recorded, one tubed and one not) — shown rather than
 * guessed. Null when nothing on that side records it.
 */
export function sideSetup(build: Build, side: "front" | "rear"): TyreSetup | "mixed" | null {
  const from = (slot: SlotId) => {
    const values = new Set((build.bySlot.get(slot) ?? []).map((p) => p.setup).filter((v): v is TyreSetup => v !== null));
    return values.size > 1 ? "mixed" : values.size === 1 ? [...values][0] : null;
  };
  return from(side === "front" ? "front-tyre" : "rear-tyre") ?? from(side === "front" ? "front-wheel" : "rear-wheel");
}

/** The bike as a whole: one value when both sides agree, otherwise per side. */
export function bikeSetup(build: Build): { front: TyreSetup | "mixed" | null; rear: TyreSetup | "mixed" | null; same: boolean } {
  const front = sideSetup(build, "front");
  const rear = sideSetup(build, "rear");
  return { front, rear, same: front === rear };
}

export function setupLabel(setup: TyreSetup | "mixed" | null): string {
  if (setup === "tubeless") return "Tubeless";
  if (setup === "tubes") return "Inner tubes";
  if (setup === "mixed") return "Mixed setup";
  return "Setup not recorded";
}
