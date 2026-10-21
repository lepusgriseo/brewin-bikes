import { App, PluginSettingTab, Setting } from "obsidian";
import type BrewinBikesPlugin from "./main";

export type { BrewinBikesSettings } from "./settingsData";
export { DEFAULT_SETTINGS, migrateSettings, SETTINGS_VERSION } from "./settingsData";

export class BrewinBikesSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: BrewinBikesPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("Notes").setHeading();

    new Setting(containerEl)
      .setName("Bike tag")
      .setDesc("A note with this tag is a bicycle. Nested tags count.")
      .addText((text) =>
        text.setValue(this.plugin.settings.bikeTag).onChange(async (value) => {
          this.plugin.settings.bikeTag = value;
          await this.plugin.saveSettings();
          this.plugin.refreshViews();
        })
      );

    new Setting(containerEl)
      .setName("Part tag")
      .setDesc("A note with this tag is a component.")
      .addText((text) =>
        text.setValue(this.plugin.settings.partTag).onChange(async (value) => {
          this.plugin.settings.partTag = value;
          await this.plugin.saveSettings();
          this.plugin.refreshViews();
        })
      );

    new Setting(containerEl)
      .setName("Bikes folder")
      .setDesc("Where “New bike” writes.")
      .addText((text) =>
        text.setValue(this.plugin.settings.bikesFolder).onChange(async (value) => {
          this.plugin.settings.bikesFolder = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Parts folder")
      .setDesc("Where “New part” writes.")
      .addText((text) =>
        text.setValue(this.plugin.settings.partsFolder).onChange(async (value) => {
          this.plugin.settings.partsFolder = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Hub note")
      .setDesc("What new bikes and parts point up: at.")
      .addText((text) =>
        text.setValue(this.plugin.settings.hubNote).onChange(async (value) => {
          this.plugin.settings.hubNote = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl).setName("Mileage").setHeading();

    new Setting(containerEl)
      .setName("Activities folder")
      .setDesc("Where garmin-sync writes activity notes. Read only — rides are never rewritten, only tagged with a bike.")
      .addText((text) =>
        text.setValue(this.plugin.settings.activitiesFolder).onChange(async (value) => {
          this.plugin.settings.activitiesFolder = value;
          await this.plugin.saveSettings();
          this.plugin.refreshViews();
        })
      );

    new Setting(containerEl)
      .setName("Default bike")
      .setDesc("Offered first when claiming rides. Rides are still only ever claimed deliberately.")
      .addDropdown((drop) => {
        drop.addOption("", "— none —");
        for (const bike of this.plugin.store.getBikes()) drop.addOption(bike.title, bike.title);
        drop.setValue(this.plugin.settings.defaultBike);
        drop.onChange(async (value) => {
          this.plugin.settings.defaultBike = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl).setName("Workshop").setHeading();

    new Setting(containerEl)
      .setName("Low stock at")
      .setDesc("At or below this many spares of a consumable, the stock tab says to reorder.")
      .addSlider((slider) =>
        slider
          .setLimits(0, 5, 1)
          .setValue(this.plugin.settings.lowStock)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.lowStock = value;
            await this.plugin.saveSettings();
            this.plugin.refreshViews();
          })
      );

    new Setting(containerEl)
      .setName("Include retired")
      .setDesc("Show retired bikes and parts in the diagram, lists and due checks.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.includeRetired).onChange(async (value) => {
          this.plugin.settings.includeRetired = value;
          await this.plugin.saveSettings();
          this.plugin.refreshViews();
        })
      );
  }
}
