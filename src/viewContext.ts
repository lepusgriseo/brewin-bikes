import { App } from "obsidian";
import { BikeStore } from "./bikeStore";
import { BrewinBikesSettings } from "./settingsData";
import { Garage } from "./types";

/** What every tab gets. Assembled once per render so the tabs cannot disagree about the garage. */
export interface ViewContext {
  app: App;
  store: BikeStore;
  settings: BrewinBikesSettings;
  garage: Garage;
  /** Basename of the bike currently being looked at, or null when there are none. */
  bike: string | null;
  open(path: string): void;
  refresh(): void;
  /** Saves the plugin's settings (and redraws). */
  saveSettings(): Promise<void>;
  selectBike(title: string): void;
  /** Jump to the diagram with a slot already open — used by the parts and service tabs. */
  focusSlot(bike: string, slot: string): void;
  /** Go to the Service tab. */
  showService(): void;
  /** Scroll the open slot into view after the next redraw — for a pin tapped on the drawing. */
  revealSlot(): void;
}

/** `1,580 km`. Distances are always whole kilometres; nobody services to the metre. */
export function km(value: number): string {
  return `${Math.round(value).toLocaleString("en-GB")} km`;
}

/** `20 May 2025` — a date as people say it, for buttons and notices. */
export function day(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
