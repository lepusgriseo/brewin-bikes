import { App, PluginSettingTab, SettingDefinitionItem } from "obsidian";
import { Defs, grouped, heading, note, settingRow } from "./settingDefs";
import type BrewinBikesPlugin from "./main";

export type { BrewinBikesSettings } from "./settingsData";
export { DEFAULT_SETTINGS, migrateSettings, SETTINGS_VERSION } from "./settingsData";

export class BrewinBikesSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: BrewinBikesPlugin) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const defs: Defs = [];

    defs.push(heading("Notes"));

    defs.push(settingRow("Bike tag", "A note with this tag is a bicycle. Nested tags count.", (s) => s.addText((text) =>
        text.setValue(this.plugin.settings.bikeTag).onChange(async (value) => {
          this.plugin.settings.bikeTag = value;
          await this.plugin.saveSettings();
          this.plugin.refreshViews();
        })
      )));

    defs.push(settingRow("Part tag", "A note with this tag is a component.", (s) => s.addText((text) =>
        text.setValue(this.plugin.settings.partTag).onChange(async (value) => {
          this.plugin.settings.partTag = value;
          await this.plugin.saveSettings();
          this.plugin.refreshViews();
        })
      )));

    defs.push(settingRow("Bikes folder", "Where “New bike” writes.", (s) => s.addText((text) =>
        text.setValue(this.plugin.settings.bikesFolder).onChange(async (value) => {
          this.plugin.settings.bikesFolder = value;
          await this.plugin.saveSettings();
        })
      )));

    defs.push(settingRow("Parts folder", "Where “New part” writes.", (s) => s.addText((text) =>
        text.setValue(this.plugin.settings.partsFolder).onChange(async (value) => {
          this.plugin.settings.partsFolder = value;
          await this.plugin.saveSettings();
        })
      )));

    defs.push(settingRow("Hub note", "What new bikes and parts point up: at.", (s) => s.addText((text) =>
        text.setValue(this.plugin.settings.hubNote).onChange(async (value) => {
          this.plugin.settings.hubNote = value;
          await this.plugin.saveSettings();
        })
      )));

    defs.push(heading("Mileage"));

    defs.push(settingRow("Activities folder", "Where garmin-sync writes activity notes. Read only — rides are never rewritten, only tagged with a bike.", (s) => s.addText((text) =>
        text.setValue(this.plugin.settings.activitiesFolder).onChange(async (value) => {
          this.plugin.settings.activitiesFolder = value;
          await this.plugin.saveSettings();
          this.plugin.refreshViews();
        })
      )));

    defs.push(settingRow("Default bike", "Offered first when claiming rides. Rides are still only ever claimed deliberately.", (s) => s.addDropdown((drop) => {
        drop.addOption("", "— none —");
        for (const bike of this.plugin.store.getBikes()) drop.addOption(bike.title, bike.title);
        drop.setValue(this.plugin.settings.defaultBike);
        drop.onChange(async (value) => {
          this.plugin.settings.defaultBike = value;
          await this.plugin.saveSettings();
        });
      })));

    defs.push(heading("Workshop"));

    defs.push(settingRow("Low stock at", "At or below this many spares of a consumable, the stock tab says to reorder.", (s) => s.addSlider((slider) =>
        slider
          .setLimits(0, 5, 1)
          .setValue(this.plugin.settings.lowStock)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.lowStock = value;
            await this.plugin.saveSettings();
            this.plugin.refreshViews();
          })
      )));

    defs.push(settingRow("Include retired", "Show retired bikes and parts in the diagram, lists and due checks.", (s) => s.addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.includeRetired).onChange(async (value) => {
          this.plugin.settings.includeRetired = value;
          await this.plugin.saveSettings();
          this.plugin.refreshViews();
        })
      )));
    return grouped(defs);
  }
}
