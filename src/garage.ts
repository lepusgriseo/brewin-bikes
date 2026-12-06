// Assembles the whole garage from the three note kinds. Pure, rebuilt on every render — there is
// no cached copy of the garage anywhere, so the view can never show something the notes no longer
// say.

import { hasSlot, SlotId, slotsFor } from "./slots";
import { Bike, Build, Garage, Part, Ride, Wear } from "./types";
import { byUrgency, Odometer, wearOf } from "./wear";

/** Note basenames differ only by case far too easily to match on the raw string. */
const key = (name: string): string => name.trim().toLowerCase();

/**
 * Live odometer for one bike: the distance recorded before tracking began, plus every ride that
 * has claimed it.
 */
export function odometer(bike: Bike, rides: Ride[]): number {
  return rides.reduce((total, ride) => total + ride.km, bike.baseKm);
}

/**
 * The odometer on the morning of `date`: everything before tracking plus the rides before that day.
 * What a part fitted that day should be stamped with.
 */
export function odometerOn(bike: Bike, rides: Ride[], date: string): number {
  return rides.reduce((total, ride) => (ride.date < date ? total + ride.km : total), bike.baseKm);
}

/** A build's odometer with the rides behind it, for counting wear by date. */
export function odoOf(build: Pick<Build, "km" | "bike" | "rides">): Odometer {
  return { km: build.km, baseKm: build.bike.baseKm, rides: build.rides };
}

export function buildGarage(bikes: Bike[], parts: Part[], allRides: Ride[], today: string): Garage {
  const ridesByBike = new Map<string, Ride[]>();
  const unclaimedRides: Ride[] = [];
  for (const ride of allRides) {
    if (!ride.bike) {
      unclaimedRides.push(ride);
      continue;
    }
    const k = key(ride.bike);
    ridesByBike.set(k, [...(ridesByBike.get(k) ?? []), ride]);
  }

  const fittedByBike = new Map<string, Part[]>();
  for (const part of parts) {
    if (part.status !== "fitted" || !part.fittedTo) continue;
    const k = key(part.fittedTo);
    fittedByBike.set(k, [...(fittedByBike.get(k) ?? []), part]);
  }

  const builds: Build[] = bikes.map((bike) => {
    const rides = (ridesByBike.get(key(bike.title)) ?? []).sort((a, b) => b.date.localeCompare(a.date));
    const km = odometer(bike, rides);
    const fitted = fittedByBike.get(key(bike.title)) ?? [];

    const bySlot = new Map<SlotId, Part[]>();
    const unplaced: Part[] = [];
    const offType: Part[] = [];
    for (const part of fitted) {
      if (!part.slots.length) {
        unplaced.push(part);
        continue;
      }
      // A derailleur on a fixed wheel means something is wrong. Say so rather than dropping it.
      const usable = part.slots.filter((slot) => hasSlot(bike.type, slot));
      if (!usable.length) {
        offType.push(part);
        continue;
      }
      // A pair appears under both of its slots — the same note, listed twice, deliberately.
      for (const slot of usable) bySlot.set(slot, [...(bySlot.get(slot) ?? []), part]);
    }

    const odo: Odometer = { km, baseKm: bike.baseKm, rides };
    const wear: Wear[] = fitted.map((part) => wearOf(part, odo, today)).sort(byUrgency);
    return { bike, km, rides, bySlot, unplaced, offType, wear };
  });

  const byPath = new Map<string, Bike | Part>();
  for (const bike of bikes) byPath.set(bike.path, bike);
  for (const part of parts) byPath.set(part.path, part);

  // The shelf: anything not currently bolted to something and not thrown away.
  const stock = parts.filter((p) => p.status === "spare" || p.status === "worn").sort((a, b) => a.title.localeCompare(b.title));

  return {
    bikes,
    parts,
    rides: allRides,
    builds,
    byPath,
    stock,
    unclaimedRides: unclaimedRides.sort((a, b) => b.date.localeCompare(a.date)),
    lastSync: null,
  };
}

/**
 * Fitted parts that would answer "what is on this bike right now", flattened and slot-ordered.
 * A pair is listed once, at the first of its slots, rather than twice.
 */
export function fittedParts(build: Build, order: SlotId[]): Part[] {
  const out: Part[] = [];
  const seen = new Set<string>();
  for (const slot of order) {
    for (const part of build.bySlot.get(slot) ?? []) {
      if (seen.has(part.path)) continue;
      seen.add(part.path);
      out.push(part);
    }
  }
  out.push(...build.unplaced);
  return out;
}

/**
 * Candidate parts for a slot when picking one to fit.
 *
 * Anything already on *this* bike in this slot is excluded — it is the thing being replaced. Parts
 * fitted to another bike are still offered, because moving a wheelset between bikes is a normal
 * thing to do and the fit will simply reassign it.
 */
export function candidatesFor(garage: Garage, slot: SlotId, bikeTitle: string): Part[] {
  return garage.parts
    .filter((part) => {
      if (!part.slots.includes(slot)) return false;
      if (part.status === "retired") return false;
      if (part.status === "fitted" && part.fittedTo && key(part.fittedTo) === key(bikeTitle)) return false;
      return true;
    })
    .sort((a, b) => {
      // Shelf stock first — that is nearly always what is being reached for.
      const rank = (p: Part) => (p.status === "spare" ? 0 : p.status === "worn" ? 1 : 2);
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return a.title.localeCompare(b.title);
    });
}

/**
 * How much of the bike is recorded: slots with something in them, out of the slots this kind of
 * bike has. A hub is optional — most wheelsets are recorded as one note with the hubs inside — so
 * an empty hub slot on a side whose wheel is recorded counts as covered by the wheel, not missing.
 */
export function slotCoverage(build: Build): { filled: number; total: number } {
  const filledSlot = (s: SlotId) => (build.bySlot.get(s)?.length ?? 0) > 0;
  let filled = 0;
  let total = 0;
  for (const def of slotsFor(build.bike.type)) {
    if (filledSlot(def.id)) {
      filled++;
      total++;
      continue;
    }
    const wheelSide = def.id === "front-hub" ? "front-wheel" : def.id === "rear-hub" ? "rear-wheel" : null;
    if (wheelSide && filledSlot(wheelSide)) continue;
    total++;
  }
  return { filled, total };
}

export function buildFor(garage: Garage, bikeTitle: string | null): Build | null {
  if (!bikeTitle) return null;
  return garage.builds.find((b) => key(b.bike.title) === key(bikeTitle)) ?? null;
}

/** Everything due or overdue across every bike, worst first — what the Service tab opens on. */
export function allDue(garage: Garage): { build: Build; wear: Wear }[] {
  const out: { build: Build; wear: Wear }[] = [];
  for (const build of garage.builds) {
    if (build.bike.status === "retired") continue;
    for (const wear of build.wear) {
      if (wear.level === "due" || wear.level === "overdue") out.push({ build, wear });
    }
  }
  return out.sort((a, b) => byUrgency(a.wear, b.wear));
}
