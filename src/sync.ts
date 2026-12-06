// When garmin-sync last ran, in words. Pure.

import { day } from "./viewContext";
import { daysBetween, humanDays } from "./wear";

/** Days after which the last sync reads as stale. */
export const STALE_DAYS = 14;

/** "today", "yesterday", "3 weeks ago". */
export function agoText(days: number): string {
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${humanDays(days)} ago`;
}

export function syncLine(lastSync: string | null, today: string): { text: string; stale: boolean } {
  if (!lastSync) return { text: "No rides synced from Garmin yet.", stale: true };
  const date = lastSync.slice(0, 10);
  const days = daysBetween(date, today);
  return { text: `Garmin last synced ${day(date)} (${agoText(days)}).`, stale: days > STALE_DAYS };
}
