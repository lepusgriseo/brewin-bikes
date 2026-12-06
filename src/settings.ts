import { App, PluginSettingTab, SettingDefinition, SettingDefinitionItem, SettingDefinitionPage } from "obsidian";
import { Defs, group, grouped, Heading, note, settingRow } from "./settingDefs";
import { FeatureKey } from "./settingsData";
import type BrewinBikesPlugin from "./main";

export type { BrewinBikesSettings } from "./settingsData";
export { DEFAULT_SETTINGS, migrateSettings, SETTINGS_VERSION } from "./settingsData";

export class BrewinBikesSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: BrewinBikesPlugin) {
    super(app, plugin);
  }

  private text(name: string, desc: string, key: "bikeTag" | "partTag" | "bikesFolder" | "partsFolder" | "hubNote" | "activitiesFolder" | "currency", placeholder = ""): SettingDefinition {
    const s = this.plugin.settings;
    return settingRow(name, desc, (row) =>
      row.addText((t) =>
        t.setPlaceholder(placeholder).setValue(s[key]).onChange(async (v) => {
          s[key] = v;
          await this.plugin.saveSettings();
        })
      )
    );
  }

  private toggle(name: string, desc: string, key: "includeRetired" | "autoTasks"): SettingDefinition {
    const s = this.plugin.settings;
    return settingRow(name, desc, (row) =>
      row.addToggle((t) =>
        t.setValue(s[key]).onChange(async (v) => {
          s[key] = v;
          await this.plugin.saveSettings();
        })
      )
    );
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const s = this.plugin.settings;
    const page = (name: string, desc: string, items: Defs, displayValue?: () => string): SettingDefinitionPage => ({
      type: "page",
      name,
      desc,
      ...(displayValue ? { displayValue } : {}),
      items: grouped(items),
    });
    // A row's own condition (if it has one) still applies on top of its feature's switch.
    const onlyWhen = (items: Defs, on: () => boolean): Defs =>
      items.map((d) => {
        if (d instanceof Heading) return d;
        const own = d.visible;
        return { ...d, visible: typeof own === "function" ? () => on() && own() : on };
      });
    // A feature's page: its switch on top, its settings below, shown only while it's on.
    const feature = (key: FeatureKey, title: string, desc: string, switchDesc: string, rest: Defs = []): SettingDefinitionPage => {
      const on = () => s[key];
      const sw = settingRow(title.replace(/^\S+\s/, ""), switchDesc, (row) =>
        row.addToggle((t) =>
          t.setValue(s[key]).onChange(async (v) => {
            s[key] = v;
            await this.plugin.saveSettings();
            this.update();
          })
        )
      );
      return page(title, desc, [sw, ...onlyWhen(rest, on)], () => (on() ? "On" : "Off"));
    };

    const general = [
      page("🏷️ Notes", "The tags and folders that make a note a bike or a part.", [
        note("Each bike and part is a note: the plugin reads its properties and writes them back. Nothing is kept anywhere else."),
        this.text("Bike tag", "A note with this tag is a bicycle. Nested tags count.", "bikeTag", "Cycling/Bike"),
        this.text("Part tag", "A note with this tag is a component. Keep it beside the bike tag, never under it.", "partTag", "Cycling/Part"),
        this.text("Bikes folder", "Where New bike writes.", "bikesFolder", "Bicycles/Bikes"),
        this.text("Parts folder", "Where New part writes.", "partsFolder", "Bicycles/Parts"),
        this.text("Hub note", "What new bikes and parts point up: at.", "hubNote", "Bicycles"),
        this.toggle("Include retired", "Show retired bikes and parts in the drawing, lists and due checks.", "includeRetired"),
      ], () => s.bikesFolder),
      page("💷 Money", "How prices and costs are shown.", [this.text("Currency symbol", "Put in front of every price and cost.", "currency", "£")], () => s.currency),
    ];

    const features = [
      feature("ridesOn", "🚵 Rides", "Kilometres from garmin-sync's activity notes.", "The Assign rides window, the rides-not-on-a-bike prompt and the Garmin sync line. Off, rides already assigned still count.", [
        this.text("Activities folder", "Where garmin-sync writes activity notes. Read only: a ride only ever gets a bike: added.", "activitiesFolder", "Fitness/Activities"),
        settingRow("Default bike", "Offered first when assigning rides. A ride is still only ever assigned by you.", (row) =>
          row.addDropdown((drop) => {
            drop.addOption("", "— none —");
            for (const bike of this.plugin.store.getBikes()) drop.addOption(bike.title, bike.title);
            drop.setValue(s.defaultBike).onChange(async (v) => {
              s.defaultBike = v;
              await this.plugin.saveSettings();
            });
          })
        ),
      ]),
      feature("shelfOn", "📦 Shelf", "Spares, and when to reorder.", "The Shelf tab.", [
        settingRow("Low stock at", "At or below this many spares of a consumable, the Shelf says to reorder.", (row) =>
          row.addSlider((sl) =>
            sl.setLimits(0, 5, 1).setValue(s.lowStock).onChange(async (v) => {
              s.lowStock = v;
              await this.plugin.saveSettings();
            })
          )
        ),
      ]),
      feature("wheelsetsOn", "🛞 Wheelsets", "Wheels, hubs and tyres as one page.", "The wheels page and New wheelset. Off, each wheel, hub and tyre is its own slot on the drawing."),
      feature("costsOn", "🧾 History and costs", "What's been done to each bike and what it cost.", "History & costs under the drawing, prices on parts, and the cost when logging a service."),
      feature("pressureOn", "💨 Tyre pressure", "A starting pressure per wheel.", "The helper on the wheels page (or the tyre's slot). Your weight is kept in this plugin's settings, on this device."),
      feature("preRideOn", "✅ Pre-ride check", "A short list before riding.", "The Pre-ride check button by the odometer. Add your own checks to a bike note as checks: (a list)."),
      feature("hintsOn", "🔗 Compatibility hints", "Speeds, wheel sizes, brakes and rotors that disagree.", "Hints under the drawing, read from the parts' titles and specs."),
      feature("plannerOn", "📋 Planner tasks", "Parts that are due, as Brewin Planner tasks.", "→ Planner task on the Service tab. Needs Brewin Planner. Logging a service ticks the task off.", [
        this.toggle("Make them by themselves", "When a part falls due, make its task without asking.", "autoTasks"),
      ]),
    ];
    return [group("General", general), group("Features", features)];
  }
}
