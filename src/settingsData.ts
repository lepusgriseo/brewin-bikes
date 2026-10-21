// Settings data and migration, kept apart from the settings *tab* because that imports Obsidian
// and so cannot be loaded in a unit test.

export interface BrewinBikesSettings {
  /** Tag marking a note as a bicycle. A nested tag counts too. */
  bikeTag: string;
  /** Tag marking a note as a component. */
  partTag: string;
  bikesFolder: string;
  partsFolder: string;
  /** The note new bikes and parts point `up:` at. */
  hubNote: string;
  /** Where garmin-sync writes activity notes. Rides are read from here and never written to. */
  activitiesFolder: string;
  /**
   * Bike offered first when claiming rides. Not an automatic assignment — a ride is only ever
   * attributed once someone says so, because a silently wrong odometer is worse than no odometer.
   */
  defaultBike: string;
  /** At or below this many spares of a consumable kind, the stock tab says to reorder. */
  lowStock: number;
  /** Retired bikes and parts stay out of the diagram and the due list unless this is on. */
  includeRetired: boolean;
  settingsVersion: number;
}

export const SETTINGS_VERSION = 2;

export const DEFAULT_SETTINGS: BrewinBikesSettings = {
  // Siblings under a namespace, deliberately — never parent and child. Tag matching counts nested
  // tags, so a part tag *under* the bike tag makes every component read as a bicycle, in Dataview
  // as much as in this plugin. `Network/Device` and `Network/VLAN` follow the same shape.
  bikeTag: "Cycling/Bike",
  partTag: "Cycling/Part",
  bikesFolder: "04_Areas/Bicycles/Bikes",
  partsFolder: "04_Areas/Bicycles/Parts",
  hubNote: "Bicycles",
  activitiesFolder: "00_Systems/Fitness/Activities",
  defaultBike: "",
  lowStock: 1,
  includeRetired: false,
  settingsVersion: SETTINGS_VERSION,
};

/** Merges saved settings over the defaults, so a new field never arrives undefined. */
export function migrateSettings(saved: unknown): BrewinBikesSettings {
  const data = (saved ?? {}) as Partial<BrewinBikesSettings>;
  const merged: BrewinBikesSettings = { ...DEFAULT_SETTINGS, ...data };

  // v1 shipped `Bike` + `Bike/Part`, where the part tag nested under the bike tag and every
  // component therefore also matched as a bicycle. Anyone who saved those exact values gets moved
  // to the sibling pair; anything hand-picked is left alone, since it was a deliberate choice.
  if ((data.settingsVersion ?? 1) < 2 && merged.bikeTag === "Bike" && merged.partTag === "Bike/Part") {
    merged.bikeTag = DEFAULT_SETTINGS.bikeTag;
    merged.partTag = DEFAULT_SETTINGS.partTag;
  }
  // A blank folder would make the store adopt the whole vault; a blank tag would match nothing.
  if (!merged.bikeTag.trim()) merged.bikeTag = DEFAULT_SETTINGS.bikeTag;
  if (!merged.partTag.trim()) merged.partTag = DEFAULT_SETTINGS.partTag;
  if (!merged.bikesFolder.trim()) merged.bikesFolder = DEFAULT_SETTINGS.bikesFolder;
  if (!merged.partsFolder.trim()) merged.partsFolder = DEFAULT_SETTINGS.partsFolder;
  if (!Number.isFinite(merged.lowStock) || merged.lowStock < 0) merged.lowStock = DEFAULT_SETTINGS.lowStock;
  merged.settingsVersion = SETTINGS_VERSION;
  return merged;
}
