// The bicycle itself: which parts a bike has, where each one sits on the drawing, and the service
// interval a component of that kind usually wants.
//
// Everything here is pure geometry and data so it can be unit-tested and so the drawing has exactly
// one definition. The canvas is a drive-side view — front wheel to the right, cassette and chain
// visible — because that is how a bike is photographed and how a mechanic looks at one.

export type SlotId =
  | "frame"
  | "fork"
  | "headset"
  | "stem"
  | "handlebar"
  | "bar-tape"
  | "shifters"
  | "saddle"
  | "seatpost"
  | "crankset"
  | "bottom-bracket"
  | "pedals"
  | "chain"
  | "cassette"
  | "cog"
  | "front-derailleur"
  | "rear-derailleur"
  | "front-wheel"
  | "rear-wheel"
  | "front-hub"
  | "rear-hub"
  | "front-tyre"
  | "rear-tyre"
  | "front-brake"
  | "rear-brake";

export type SlotGroup = "frameset" | "cockpit" | "drivetrain" | "wheels" | "braking";

/**
 * What kind of drivetrain the bike has.
 *
 * This is not cosmetic. A fixed-wheel bike has no derailleurs, no shifters and no cassette, and
 * offering those slots would invite a build that describes a bicycle that does not exist. The type
 * decides both which pins are drawn and which slots can be filled.
 */
export type BikeType = "geared" | "fixed" | "singlespeed";

export interface BikeTypeDef {
  id: BikeType;
  label: string;
  description: string;
  /** Slots this kind of bike does not have. */
  excludes: SlotId[];
}

export const BIKE_TYPES: BikeTypeDef[] = [
  {
    id: "geared",
    label: "Geared",
    description: "Derailleur gears — cassette, mechs and shifters.",
    excludes: ["cog"],
  },
  {
    id: "fixed",
    label: "Fixed wheel",
    description: "Fixed sprocket, no freewheel. No gears, no mechs, no shifters — and the drivetrain is itself a brake.",
    excludes: ["cassette", "front-derailleur", "rear-derailleur", "shifters"],
  },
  {
    id: "singlespeed",
    label: "Singlespeed",
    description: "One gear with a freewheel — coasts, so it needs both brakes.",
    excludes: ["cassette", "front-derailleur", "rear-derailleur", "shifters"],
  },
];

export const BIKE_TYPE_BY_ID = new Map<BikeType, BikeTypeDef>(BIKE_TYPES.map((t) => [t.id, t]));

export function bikeTypeFromText(raw: unknown): BikeType {
  if (typeof raw !== "string") return "geared";
  const key = raw.toLowerCase().replace(/[\s_-]+/g, "");
  if (/^(fixed|fixedwheel|fixedgear|fixie|track)$/.test(key)) return "fixed";
  if (/^(singlespeed|single|ss|freewheel)$/.test(key)) return "singlespeed";
  return "geared";
}

/**
 * Slots that come in twos.
 *
 * A wheelset is one purchase and one job — fitting a pair of tyres is a single act, and being made
 * to record it twice is how a maintenance log stops being kept. `key` names the pair so a note can
 * say `slot: tyres` and fill both positions at once.
 */
export interface SlotPair {
  key: PairKey;
  side: "front" | "rear";
  other: SlotId;
}

export type PairKey = "tyre" | "wheel" | "hub" | "brake";

export interface SlotDef {
  id: SlotId;
  label: string;
  group: SlotGroup;
  /** Set on slots that have an opposite number. */
  pair?: SlotPair;
  /** Where the clickable pin sits on the canvas. */
  pin: { x: number; y: number };
  /** Optional line from the pin to the component it names, for the ones sitting in clear space. */
  leader?: { x: number; y: number };
  /**
   * What a part of this kind usually lasts. Only ever a *default* offered in the part dialog —
   * the note always wins, because a chain on a gravel bike in a Welsh winter is not a chain on a
   * summer road bike and only the rider knows which this is.
   */
  defaultIntervalKm?: number;
  defaultIntervalMonths?: number;
  /** True for things that wear out and get replaced rather than serviced. Drives the stock tab. */
  consumable?: boolean;
  /** Extra spellings accepted from `slot:` in frontmatter. */
  aliases?: string[];
}

export const BIKE_VIEWBOX = "0 0 960 560";

/** Frame geometry, shared by the art and the pins so they cannot drift apart. */
const P = {
  bb: { x: 420, y: 380 },
  seatCluster: { x: 350, y: 208 },
  headTop: { x: 638, y: 192 },
  headBottom: { x: 662, y: 254 },
  rearAxle: { x: 240, y: 380 },
  frontAxle: { x: 740, y: 380 },
  saddleTip: { x: 286, y: 130 },
  saddleTail: { x: 356, y: 126 },
  seatpostTop: { x: 330, y: 138 },
  stemEnd: { x: 694, y: 178 },
};

export const WHEEL_RADIUS = 140;
export const TYRE_RADIUS = 150;

/** `types` limits a stroke to certain drivetrains; omitted means every bike has it. */
export type Art = { types?: BikeType[] } & (
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; w: number; role: ArtRole }
  | { kind: "circle"; cx: number; cy: number; r: number; w: number; role: ArtRole; fill?: boolean }
  | { kind: "path"; d: string; w: number; role: ArtRole }
);

export type ArtRole = "tube" | "wheel" | "tyre" | "drive" | "detail";

/**
 * The drawing. Deliberately a line sketch rather than anything ornamental: it has to stay legible
 * at sidebar width and read equally well on a dark theme, and a silhouette would fight the pins.
 */
export const BIKE_ART: Art[] = [
  // Wheels — tyre first so the rim draws over it.
  { kind: "circle", cx: P.rearAxle.x, cy: P.rearAxle.y, r: TYRE_RADIUS, w: 13, role: "tyre" },
  { kind: "circle", cx: P.frontAxle.x, cy: P.frontAxle.y, r: TYRE_RADIUS, w: 13, role: "tyre" },
  { kind: "circle", cx: P.rearAxle.x, cy: P.rearAxle.y, r: WHEEL_RADIUS, w: 3, role: "wheel" },
  { kind: "circle", cx: P.frontAxle.x, cy: P.frontAxle.y, r: WHEEL_RADIUS, w: 3, role: "wheel" },
  { kind: "circle", cx: P.rearAxle.x, cy: P.rearAxle.y, r: 13, w: 3, role: "wheel" },
  { kind: "circle", cx: P.frontAxle.x, cy: P.frontAxle.y, r: 13, w: 3, role: "wheel" },

  // Frame triangles.
  { kind: "line", x1: P.bb.x, y1: P.bb.y, x2: P.seatCluster.x, y2: P.seatCluster.y, w: 9, role: "tube" },
  { kind: "line", x1: P.bb.x, y1: P.bb.y, x2: P.headBottom.x, y2: P.headBottom.y, w: 9, role: "tube" },
  { kind: "line", x1: P.seatCluster.x, y1: P.seatCluster.y, x2: P.headTop.x, y2: P.headTop.y, w: 9, role: "tube" },
  { kind: "line", x1: P.headTop.x, y1: P.headTop.y, x2: P.headBottom.x, y2: P.headBottom.y, w: 11, role: "tube" },
  { kind: "line", x1: P.bb.x, y1: P.bb.y, x2: P.rearAxle.x, y2: P.rearAxle.y, w: 7, role: "tube" },
  { kind: "line", x1: P.seatCluster.x, y1: P.seatCluster.y, x2: P.rearAxle.x, y2: P.rearAxle.y, w: 7, role: "tube" },

  // Fork, with a little rake so it doesn't read as a straight stick.
  { kind: "path", d: `M ${P.headBottom.x} ${P.headBottom.y} Q 706 300 ${P.frontAxle.x} ${P.frontAxle.y}`, w: 8, role: "tube" },

  // Seatpost and saddle.
  { kind: "line", x1: P.seatCluster.x, y1: P.seatCluster.y, x2: P.seatpostTop.x, y2: P.seatpostTop.y, w: 7, role: "detail" },
  { kind: "path", d: `M ${P.saddleTip.x} ${P.saddleTip.y} Q 322 112 ${P.saddleTail.x} ${P.saddleTail.y}`, w: 9, role: "detail" },

  // Stem and bars — a drop bar, since both gravel bikes wear one.
  { kind: "line", x1: P.headTop.x, y1: P.headTop.y, x2: P.stemEnd.x, y2: P.stemEnd.y, w: 8, role: "detail" },
  { kind: "path", d: "M 694 178 q 34 -10 44 10 q 10 28 -12 44 q -20 12 -30 -2", w: 8, role: "detail" },

  // Drivetrain — chainring and crank are common to every bike.
  { kind: "circle", cx: P.bb.x, cy: P.bb.y, r: 44, w: 3, role: "drive" },
  { kind: "line", x1: P.bb.x, y1: P.bb.y, x2: 446, y2: 438, w: 7, role: "drive" },
  { kind: "line", x1: 430, y1: 446, x2: 466, y2: 440, w: 7, role: "drive" },

  // Geared: a cassette, a slack chain run, and a mech hanging off the dropout.
  { kind: "circle", cx: P.rearAxle.x, cy: P.rearAxle.y, r: 30, w: 3, role: "drive", types: ["geared"] },
  { kind: "line", x1: 240, y1: 350, x2: 420, y2: 336, w: 3, role: "drive", types: ["geared"] },
  { kind: "line", x1: 250, y1: 408, x2: 400, y2: 420, w: 3, role: "drive", types: ["geared"] },
  { kind: "path", d: "M 252 404 l 12 34 l -16 16", w: 5, role: "drive", types: ["geared"] },

  // Fixed and singlespeed: one small cog, and a taut chain with nothing tensioning it.
  { kind: "circle", cx: P.rearAxle.x, cy: P.rearAxle.y, r: 19, w: 3, role: "drive", types: ["fixed", "singlespeed"] },
  { kind: "line", x1: 240, y1: 361, x2: 420, y2: 336, w: 3, role: "drive", types: ["fixed", "singlespeed"] },
  { kind: "line", x1: 240, y1: 399, x2: 420, y2: 424, w: 3, role: "drive", types: ["fixed", "singlespeed"] },

  // Disc rotors — both bikes are hydraulic, per the standing bleed task.
  { kind: "circle", cx: P.frontAxle.x, cy: P.frontAxle.y, r: 58, w: 2, role: "detail" },
  { kind: "circle", cx: P.rearAxle.x, cy: P.rearAxle.y, r: 58, w: 2, role: "detail" },
];

export const SLOTS: SlotDef[] = [
  // ── Frameset ──────────────────────────────────────────────────────────────────
  { id: "frame", label: "Frame", group: "frameset", pin: { x: 500, y: 292 }, aliases: ["frameset"] },
  { id: "fork", label: "Fork", group: "frameset", pin: { x: 676, y: 322 }, defaultIntervalMonths: 24 },
  {
    id: "headset",
    label: "Headset",
    group: "frameset",
    pin: { x: 652, y: 232 },
    defaultIntervalMonths: 12,
    aliases: ["head set", "headset bearings"],
  },

  // ── Cockpit ───────────────────────────────────────────────────────────────────
  { id: "stem", label: "Stem", group: "cockpit", pin: { x: 664, y: 168 }, leader: { x: 666, y: 185 } },
  { id: "handlebar", label: "Handlebar", group: "cockpit", pin: { x: 716, y: 158 }, leader: { x: 710, y: 180 }, aliases: ["bar", "bars", "handlebars"] },
  {
    id: "bar-tape",
    label: "Bar tape",
    group: "cockpit",
    pin: { x: 762, y: 186 },
    leader: { x: 734, y: 196 },
    defaultIntervalMonths: 12,
    consumable: true,
    aliases: ["tape", "bartape", "handlebar tape", "grips"],
  },
  { id: "shifters", label: "Shifters", group: "cockpit", pin: { x: 752, y: 122 }, leader: { x: 728, y: 168 }, aliases: ["levers", "brifters", "sti"] },
  { id: "saddle", label: "Saddle", group: "cockpit", pin: { x: 316, y: 112 }, leader: { x: 322, y: 126 }, aliases: ["seat"] },
  { id: "seatpost", label: "Seatpost", group: "cockpit", pin: { x: 344, y: 172 }, aliases: ["seat post"] },

  // ── Drivetrain ────────────────────────────────────────────────────────────────
  { id: "crankset", label: "Crankset", group: "drivetrain", pin: { x: 420, y: 380 }, defaultIntervalKm: 15000, aliases: ["cranks", "chainset", "chainring", "chainrings"] },
  {
    id: "bottom-bracket",
    label: "Bottom bracket",
    group: "drivetrain",
    pin: { x: 384, y: 424 },
    leader: { x: 412, y: 396 },
    defaultIntervalKm: 10000,
    aliases: ["bb"],
  },
  { id: "pedals", label: "Pedals", group: "drivetrain", pin: { x: 456, y: 456 }, leader: { x: 450, y: 442 }, defaultIntervalMonths: 24 },
  {
    id: "chain",
    label: "Chain",
    group: "drivetrain",
    pin: { x: 330, y: 356 },
    leader: { x: 332, y: 342 },
    defaultIntervalKm: 3000,
    consumable: true,
  },
  { id: "cassette", label: "Cassette", group: "drivetrain", pin: { x: 240, y: 380 }, defaultIntervalKm: 9000, consumable: true, aliases: ["freewheel", "sprockets"] },
  {
    // Same pin as the cassette: a bike has one or the other, never both.
    id: "cog",
    label: "Rear cog",
    group: "drivetrain",
    pin: { x: 240, y: 380 },
    // A straight chainline with no shifting under load — cogs outlast cassettes by a long way.
    defaultIntervalKm: 12000,
    consumable: true,
    aliases: ["sprocket", "rear sprocket", "fixed cog", "fixed sprocket", "track cog", "lockring"],
  },
  {
    id: "front-derailleur",
    label: "Front derailleur",
    group: "drivetrain",
    pin: { x: 404, y: 318 },
    leader: { x: 412, y: 344 },
    aliases: ["fd", "front mech"],
  },
  {
    id: "rear-derailleur",
    label: "Rear derailleur",
    group: "drivetrain",
    pin: { x: 268, y: 456 },
    leader: { x: 258, y: 436 },
    aliases: ["rd", "rear mech", "mech"],
  },

  // ── Wheels ────────────────────────────────────────────────────────────────────
  {
    id: "rear-wheel",
    label: "Rear wheel",
    group: "wheels",
    pair: { key: "wheel", side: "rear", other: "front-wheel" },
    pin: { x: 186, y: 300 },
    leader: { x: 208, y: 316 },
    defaultIntervalMonths: 12,
    aliases: ["rear rim", "back wheel"],
  },
  {
    id: "front-wheel",
    label: "Front wheel",
    group: "wheels",
    pair: { key: "wheel", side: "front", other: "rear-wheel" },
    pin: { x: 800, y: 300 },
    leader: { x: 778, y: 316 },
    defaultIntervalMonths: 12,
    aliases: ["front rim"],
  },
  {
    // Hubs are recorded on their own when it matters — bearings are serviced (and hubs rebuilt into
    // new rims) on a different clock from the rim and the tyre. The pins sit beside the axles,
    // clear of the cassette pin and the front brake pin.
    id: "rear-hub",
    label: "Rear hub",
    group: "wheels",
    pair: { key: "hub", side: "rear", other: "front-hub" },
    pin: { x: 190, y: 360 },
    leader: { x: 226, y: 376 },
    defaultIntervalMonths: 12,
    aliases: ["back hub", "freehub", "rear hub bearings"],
  },
  {
    id: "front-hub",
    label: "Front hub",
    group: "wheels",
    pair: { key: "hub", side: "front", other: "rear-hub" },
    pin: { x: 764, y: 356 },
    leader: { x: 752, y: 374 },
    defaultIntervalMonths: 12,
    aliases: ["front hub bearings", "dynamo hub"],
  },
  {
    id: "rear-tyre",
    label: "Rear tyre",
    group: "wheels",
    pair: { key: "tyre", side: "rear", other: "front-tyre" },
    pin: { x: 106, y: 372 },
    leader: { x: 92, y: 380 },
    defaultIntervalKm: 4000,
    consumable: true,
    aliases: ["rear tire"],
  },
  {
    id: "front-tyre",
    label: "Front tyre",
    group: "wheels",
    pair: { key: "tyre", side: "front", other: "rear-tyre" },
    pin: { x: 874, y: 372 },
    leader: { x: 888, y: 380 },
    defaultIntervalKm: 5000,
    consumable: true,
    aliases: ["front tire"],
  },

  // ── Braking ───────────────────────────────────────────────────────────────────
  {
    id: "front-brake",
    label: "Front brake",
    group: "braking",
    pair: { key: "brake", side: "front", other: "rear-brake" },
    pin: { x: 712, y: 384 },
    leader: { x: 726, y: 366 },
    defaultIntervalKm: 2000,
    defaultIntervalMonths: 12,
    consumable: true,
    aliases: ["front caliper", "front pads", "front rotor"],
  },
  {
    id: "rear-brake",
    label: "Rear brake",
    group: "braking",
    pair: { key: "brake", side: "rear", other: "front-brake" },
    pin: { x: 300, y: 288 },
    leader: { x: 288, y: 312 },
    defaultIntervalKm: 2500,
    defaultIntervalMonths: 12,
    consumable: true,
    aliases: ["rear caliper", "rear pads", "rear rotor"],
  },
];

export const SLOT_BY_ID = new Map<SlotId, SlotDef>(SLOTS.map((s) => [s.id, s]));

export const GROUP_LABELS: Record<SlotGroup, string> = {
  frameset: "Frameset",
  cockpit: "Cockpit",
  drivetrain: "Drivetrain",
  wheels: "Wheels",
  braking: "Braking",
};

const norm = (s: string) => s.toLowerCase().replace(/[\s_]+/g, "-").replace(/-+/g, "-").trim();

const LOOKUP = ((): Map<string, SlotId> => {
  const map = new Map<string, SlotId>();
  for (const slot of SLOTS) {
    map.set(norm(slot.id), slot.id);
    map.set(norm(slot.label), slot.id);
    for (const alias of slot.aliases ?? []) map.set(norm(alias), slot.id);
  }
  return map;
})();

/** The canonical way to write "both of them" in `slot:`, and everything else people type for it. */
export const PAIR_SLOT: Record<PairKey, { id: string; label: string; slots: [SlotId, SlotId] }> = {
  tyre: { id: "tyres", label: "Tyres (pair)", slots: ["front-tyre", "rear-tyre"] },
  wheel: { id: "wheelset", label: "Wheelset", slots: ["front-wheel", "rear-wheel"] },
  hub: { id: "hubs", label: "Hubs (pair)", slots: ["front-hub", "rear-hub"] },
  brake: { id: "brakes", label: "Brakes (pair)", slots: ["front-brake", "rear-brake"] },
};

const PAIR_LOOKUP = ((): Map<string, [SlotId, SlotId]> => {
  const map = new Map<string, [SlotId, SlotId]>();
  const add = (names: string[], slots: [SlotId, SlotId]) => names.forEach((n) => map.set(norm(n), slots));
  add(["tyres", "tires", "tyre-pair", "tyre-set", "pair-of-tyres", "both-tyres"], PAIR_SLOT.tyre.slots);
  add(["wheelset", "wheels", "wheel-set", "both-wheels"], PAIR_SLOT.wheel.slots);
  add(["hubs", "hub-pair", "hubset", "hub-set", "both-hubs"], PAIR_SLOT.hub.slots);
  add(["brakes", "brake-pads", "pads", "both-brakes", "rotors"], PAIR_SLOT.brake.slots);
  return map;
})();

/**
 * Resolves whatever was typed in `slot:` to the slots it occupies.
 *
 * Returns an empty array rather than guessing: an unrecognised slot shows up in the UI as
 * "unplaced", which is recoverable, where a wrong guess would quietly hang a part off the wrong
 * end of the bike.
 */
export function slotsFromText(raw: unknown): SlotId[] {
  if (typeof raw !== "string") return [];
  const key = norm(raw);
  const pair = PAIR_LOOKUP.get(key);
  if (pair) return [...pair];
  const single = LOOKUP.get(key);
  return single ? [single] : [];
}

/** Single-slot resolution, for the places that genuinely only want one (jump-to-slot links). */
export function slotFromText(raw: unknown): SlotId | null {
  return slotsFromText(raw)[0] ?? null;
}

/** How to write these slots back into `slot:` — the pair alias when it is exactly a pair. */
export function slotsToText(slots: SlotId[]): string | null {
  if (!slots.length) return null;
  if (slots.length === 1) return slots[0];
  for (const key of Object.keys(PAIR_SLOT) as PairKey[]) {
    const [a, b] = PAIR_SLOT[key].slots;
    if (slots.length === 2 && slots.includes(a) && slots.includes(b)) return PAIR_SLOT[key].id;
  }
  return slots.join(", ");
}

/**
 * The service intervals to offer for a part filling `slots`. For a pair, the shorter of the two
 * sides: a pair is one note with one clock, and it is due when the first half wears out — a rear
 * tyre's 4,000 km, not the front's 5,000.
 */
export function defaultIntervals(slots: SlotId[]): { km: number | null; months: number | null } {
  const defs = slots.map((s) => SLOT_BY_ID.get(s)).filter((d): d is SlotDef => !!d);
  const least = (xs: (number | undefined)[]) => {
    const set = xs.filter((x): x is number => typeof x === "number");
    return set.length ? Math.min(...set) : null;
  };
  return { km: least(defs.map((d) => d.defaultIntervalKm)), months: least(defs.map((d) => d.defaultIntervalMonths)) };
}

export function pairOf(slot: SlotId): SlotPair | null {
  return SLOT_BY_ID.get(slot)?.pair ?? null;
}

/**
 * The wheels page.
 *
 * Clicking either wheel, hub or tyre opens all six of these together, because a wheelset is the
 * unit people actually buy, fit and think about — the front and rear of a bike are not two
 * unrelated places, and a hub laced into a rim is not somewhere else on the bike.
 */
export const WHEELSET_SLOTS: SlotId[] = ["front-wheel", "front-hub", "front-tyre", "rear-wheel", "rear-hub", "rear-tyre"];

export function isWheelsetSlot(slot: SlotId): boolean {
  return WHEELSET_SLOTS.includes(slot);
}

/** The slots a bike of this kind actually has. */
export function slotsFor(type: BikeType): SlotDef[] {
  const excluded = new Set(BIKE_TYPE_BY_ID.get(type)?.excludes ?? []);
  return SLOTS.filter((s) => !excluded.has(s.id));
}

export function slotIdsFor(type: BikeType): SlotId[] {
  return slotsFor(type).map((s) => s.id);
}

export function hasSlot(type: BikeType, slot: SlotId): boolean {
  return !(BIKE_TYPE_BY_ID.get(type)?.excludes ?? []).includes(slot);
}

/** The strokes to draw for this kind of bike. */
export function artFor(type: BikeType): Art[] {
  return BIKE_ART.filter((a) => !a.types || a.types.includes(type));
}
