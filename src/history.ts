// A bike's history: parts fitted and taken off, and services logged, with what each cost, and what
// the bike has cost per kilometre ridden. Pure.
//
// Prices are a part's `price:`. Service costs live in the part note's "Service log" lines, which the
// service dialog writes as `- 2026-12-06 — bled · £12.50`; hand-written lines are read too, with or
// without a cost.

import type { Part } from "./types";

export interface ServiceEntry {
  date: string;
  what: string;
  cost: number | null;
}

const LINE = /^\s*[-*]\s+(\d{4}-\d{2}-\d{2})\s*(?:[—–:-]\s*)?(.*)$/;
const COST = /\s*(?:·|\(|,|-|—)?\s*[£$€]\s?(\d+(?:[.,]\d{1,2})?)\)?\s*$/;

/** The dated lines under a note's "## Service log" heading. */
export function parseServiceLog(text: string): ServiceEntry[] {
  const out: ServiceEntry[] = [];
  const head = /^##\s+Service log\s*$/m.exec(text);
  if (!head) return out;
  for (const line of text.slice(head.index + head[0].length).split("\n")) {
    if (/^#{1,6}\s/.test(line)) break;
    const m = LINE.exec(line);
    if (!m) continue;
    let what = m[2].trim();
    let cost: number | null = null;
    const c = COST.exec(what);
    if (c) {
      cost = Number(c[1].replace(",", "."));
      what = what.slice(0, c.index).trim();
    }
    out.push({ date: m[1], what: what || "serviced", cost });
  }
  return out;
}

export type HistoryKind = "fitted" | "removed" | "service";

export interface HistoryEvent {
  date: string;
  kind: HistoryKind;
  part: Part;
  /** The service done, for a service. */
  what: string | null;
  /** The part's price when fitted, the service's cost; null when not recorded. */
  cost: number | null;
}

/** Whether a part is, or was, on this bike. */
export const belongsTo = (part: Part, bike: string): boolean => part.fittedTo === bike || (!part.fittedTo && part.removedFrom === bike);

/** Everything that happened on a bike, newest first. `logs` maps a part's path to its service log. */
export function bikeHistory(bike: string, parts: Part[], logs: Map<string, ServiceEntry[]>): HistoryEvent[] {
  const out: HistoryEvent[] = [];
  for (const part of parts) {
    if (!belongsTo(part, bike)) continue;
    if (part.fittedOn) out.push({ date: part.fittedOn, kind: "fitted", part, what: null, cost: part.price });
    if (!part.fittedTo && part.removedOn) out.push({ date: part.removedOn, kind: "removed", part, what: null, cost: null });
    for (const s of logs.get(part.path) ?? []) {
      // A part that moved bikes: only what was done while it was on this one.
      if (part.fittedOn && s.date < part.fittedOn) continue;
      if (!part.fittedTo && part.removedOn && s.date > part.removedOn) continue;
      out.push({ date: s.date, kind: "service", part, what: s.what, cost: s.cost });
    }
  }
  // Newest first, and within a day in reverse of the order things happen: the old part off, the new
  // one on, then anything done to it.
  const order: Record<HistoryKind, number> = { service: 0, fitted: 1, removed: 2 };
  return out.sort((a, b) => b.date.localeCompare(a.date) || order[a.kind] - order[b.kind] || a.part.title.localeCompare(b.part.title));
}

export interface CostSummary {
  /** Prices of the parts on it, or that were. */
  parts: number;
  /** Logged service costs. */
  service: number;
  total: number;
  /** Total over the distance ridden; null with no distance. */
  perKm: number | null;
  /** Parts on it (or that were) with no price recorded. */
  unpriced: number;
}

export function costSummary(bike: string, parts: Part[], events: HistoryEvent[], km: number): CostSummary {
  const mine = parts.filter((p) => belongsTo(p, bike));
  const partsCost = mine.reduce((s, p) => s + (p.price ?? 0), 0);
  const service = events.filter((e) => e.kind === "service").reduce((s, e) => s + (e.cost ?? 0), 0);
  const total = partsCost + service;
  return { parts: partsCost, service, total, perKm: km > 0 && total > 0 ? total / km : null, unpriced: mine.filter((p) => p.price === null).length };
}

/** A part's own cost per km: its price over what it has been ridden. */
export const partPerKm = (part: Part, ridden: number | null): number | null =>
  part.price !== null && ridden !== null && ridden > 0 ? part.price / ridden : null;

export function moneyText(n: number, cur: string): string {
  return `${cur}${n.toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** Pence where it's under a pound: "£0.12/km" reads as "12p a km". */
export function perKmText(n: number, cur: string): string {
  return cur === "£" && n < 1 ? `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}p/km` : `${cur}${n.toFixed(2)}/km`;
}
