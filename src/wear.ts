// When does this part need attention?
//
// Two independent clocks run on every fitted part — kilometres ridden and months elapsed — and
// whichever is further along wins. That matters: a chain on a bike ridden 40 km a month is killed
// by rust and neglect long before it is killed by mileage, and a bike that lives outdoors needs its
// headset greased on a calendar regardless of use.
//
// Pure. No Obsidian, no clock of its own — `today` is always passed in, so the tests are stable.

import { Part, Wear, WearLevel } from "./types";

/**
 * A bike's distance with the rides behind it — enough to count a part's wear by date rather than
 * by a snapshot of the odometer.
 */
export interface Odometer {
  /** Live odometer: everything before tracking plus every claimed ride. */
  km: number;
  /** Distance before any ride was claimed. */
  baseKm: number;
  /** The claimed rides. Only their date and distance are read. */
  rides: { date: string; km: number }[];
}

/** Why a part has no clock running — each has its own fix. Null when at least one clock runs. */
export type ClockGap = "schedule" | "start" | "date";

export function clockGap(part: Part): ClockGap | null {
  const byKm = part.intervalKm !== null && part.intervalKm > 0;
  const byMonths = part.intervalMonths !== null && part.intervalMonths > 0;
  if (!byKm && !byMonths) return "schedule";
  if ((byKm && part.fittedAtKm !== null) || (byMonths && (part.lastService ?? part.fittedOn))) return null;
  return byKm && part.fittedAtKm === null ? "start" : "date";
}

/**
 * Kilometres ridden on a part since it went on.
 *
 * Counted by date where the date is known. The odometer stamped at fitting goes stale the moment an
 * older ride is claimed: that ride raises today's reading and would be counted against a chain that
 * was not on the bike yet — and catching up on last month's rides after fitting a part is exactly
 * how claiming happens. A part fitted before tracking began, or on an unknown date, still uses the
 * stamp; it is all there is. No stamp at all is still no clock: never assume it went on at zero.
 */
export function riddenOn(part: Part, odo: number | Odometer | null): number | null {
  if (odo === null || part.fittedAtKm === null) return null;
  if (typeof odo === "number") return Math.max(0, odo - part.fittedAtKm);
  const since = part.fittedOn;
  if (since && part.fittedAtKm >= odo.baseKm) {
    return odo.rides.reduce((n, r) => (r.date >= since ? n + r.km : n), 0);
  }
  return Math.max(0, odo.km - part.fittedAtKm);
}

/** Above this fraction of an interval a part is worth looking at; at 1.0 it is out of time. */
export const WORN_AT = 0.7;
export const DUE_AT = 0.9;

export function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(fromIso + "T00:00:00Z");
  const to = Date.parse(toIso + "T00:00:00Z");
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

/** Calendar-correct: 31 Jan plus one month is 28/29 Feb, not 3 March. */
export function addMonths(iso: string, months: number): string {
  const date = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(date.getTime())) return iso;
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}

function levelFor(fraction: number): WearLevel {
  if (fraction >= 1) return "overdue";
  if (fraction >= DUE_AT) return "due";
  if (fraction >= WORN_AT) return "worn";
  return "fresh";
}

/** "3 weeks", "4 months", "2 days" — one unit, because two is more precision than anyone wants. */
export function humanDays(days: number): string {
  const n = Math.abs(days);
  if (n < 14) return `${n} day${n === 1 ? "" : "s"}`;
  if (n < 70) {
    const weeks = Math.round(n / 7);
    return `${weeks} week${weeks === 1 ? "" : "s"}`;
  }
  const months = Math.round(n / 30.44);
  if (months < 24) return `${months} month${months === 1 ? "" : "s"}`;
  return `${Math.round(months / 12)} years`;
}

export function humanKm(km: number): string {
  const n = Math.abs(Math.round(km));
  return `${n.toLocaleString("en-GB")} km`;
}

/**
 * Works out both clocks for one fitted part.
 *
 * `bikeKm` is the bike's live odometer. A part with no `fitted_at_km` has no km clock at all — we
 * refuse to assume it went on at zero, because that would invent thousands of kilometres of wear
 * and send someone out to buy a chain they do not need.
 */
export function wearOf(part: Part, bikeKm: number | Odometer | null, today: string): Wear {
  const ridden = riddenOn(part, bikeKm);

  let kmLeft: number | null = null;
  let kmFraction: number | null = null;
  if (part.intervalKm !== null && part.intervalKm > 0 && ridden !== null) {
    kmLeft = part.intervalKm - ridden;
    kmFraction = ridden / part.intervalKm;
  }

  // The month clock runs from the last service if there was one, otherwise from fitting.
  const since = part.lastService ?? part.fittedOn;
  let daysLeft: number | null = null;
  let monthFraction: number | null = null;
  if (part.intervalMonths !== null && part.intervalMonths > 0 && since) {
    const dueOn = addMonths(since, part.intervalMonths);
    daysLeft = daysBetween(today, dueOn);
    const total = daysBetween(since, dueOn);
    monthFraction = total > 0 ? (total - daysLeft) / total : null;
  }

  const fractions = [kmFraction, monthFraction].filter((f): f is number => f !== null);
  const fraction = fractions.length ? Math.max(...fractions) : null;
  const level: WearLevel = fraction === null ? "unknown" : levelFor(fraction);

  return { part, level, ridden, kmLeft, daysLeft, fraction, summary: summarise(part, ridden, kmLeft, daysLeft, level) };
}

function summarise(part: Part, ridden: number | null, kmLeft: number | null, daysLeft: number | null, level: WearLevel): string {
  if (level === "unknown") {
    // Be specific about *why* nothing is known — the fix differs.
    const gap = clockGap(part);
    if (gap === "schedule") return "no service schedule";
    if (gap === "start") return "start date needed";
    return "fitting date needed";
  }

  // The clock that has run out comes first: "8,950 km left" is no way to start an overdue line.
  const parts: string[] = [];
  if (kmLeft !== null) parts.push(kmLeft >= 0 ? `${humanKm(kmLeft)} left` : `${humanKm(kmLeft)} over`);
  if (daysLeft !== null) parts.push(daysLeft >= 0 ? `${humanDays(daysLeft)} left` : `${humanDays(daysLeft)} over`);

  if (kmLeft !== null && kmLeft >= 0 && daysLeft !== null && daysLeft < 0) parts.reverse();
  const body = parts.join(" · ");
  if (level === "overdue") return `Overdue: ${body}`;
  if (ridden !== null && kmLeft === null && daysLeft !== null) return `${body} (${humanKm(ridden)} ridden)`;
  return body;
}

const ORDER: Record<WearLevel, number> = { overdue: 0, due: 1, worn: 2, fresh: 3, unknown: 4 };

/** Worst first, and within a level the one furthest through its interval. */
export function byUrgency(a: Wear, b: Wear): number {
  if (ORDER[a.level] !== ORDER[b.level]) return ORDER[a.level] - ORDER[b.level];
  return (b.fraction ?? 0) - (a.fraction ?? 0);
}

/**
 * How a wear state is coloured. A part with no schedule at all — a frame, a stem — is "steady":
 * nothing to warn about, unlike a part whose schedule cannot start for want of a date.
 */
export function shade(wear: Wear): WearLevel | "steady" {
  return wear.level === "unknown" && clockGap(wear.part) === "schedule" ? "steady" : wear.level;
}

export function needsAttention(wear: Wear): boolean {
  return wear.level === "due" || wear.level === "overdue";
}

/**
 * The meter in words: which clock it runs on, how far along each is, and what starts each again.
 * The distance clock runs from fitting and only a new part resets it (a chain doesn't un-stretch
 * when cleaned); the month clock runs from the last service, so logging one starts it again.
 */
export function explainWear(w: Wear, dateText: (iso: string) => string = (d) => d): string[] {
  const p = w.part;
  const out: string[] = [];
  const pct = (f: number) => `${Math.round(f * 100)}%`;
  const byKm = p.intervalKm !== null && p.intervalKm > 0;
  const byMonths = p.intervalMonths !== null && p.intervalMonths > 0;
  if (!byKm && !byMonths) {
    out.push("No meter: this part has no service interval. Set one in distance or months to start it.");
    return out;
  }
  if (byKm) {
    if (w.ridden === null) out.push(`Distance, every ${humanKm(p.intervalKm!)}: not running yet. It needs the odometer when the part went on.`);
    else out.push(`Distance, every ${humanKm(p.intervalKm!)}: ${humanKm(w.ridden)} ridden since it went on${p.fittedOn ? ` (${dateText(p.fittedOn)})` : ""}, ${pct(w.ridden / p.intervalKm!)}. Only fitting a new one starts this again: a service doesn't.`);
  }
  if (byMonths) {
    const since = p.lastService ?? p.fittedOn;
    if (!since || w.daysLeft === null) out.push(`Time, every ${p.intervalMonths} month${p.intervalMonths === 1 ? "" : "s"}: not running yet. It needs the date it went on.`);
    else {
      const from = p.lastService ? `its last service (${dateText(p.lastService)})` : `the day it went on (${dateText(since)})`;
      const left = w.daysLeft >= 0 ? `${humanDays(w.daysLeft)} left` : `${humanDays(w.daysLeft)} over`;
      out.push(`Time, every ${p.intervalMonths} month${p.intervalMonths === 1 ? "" : "s"}: counted from ${from}, ${left}. Logging a service starts this again.`);
    }
  }
  if (w.fraction !== null) {
    const both = byKm && byMonths && w.ridden !== null && w.daysLeft !== null;
    out.push(`${both ? "The bar shows whichever clock is further along. " : ""}It turns amber at ${pct(WORN_AT)}, due at ${pct(DUE_AT)} and overdue at 100%.`);
  }
  return out;
}
