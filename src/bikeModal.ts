import { Modal, Notice, Setting } from "obsidian";
import { NewBikeFields } from "./bikeStore";
import { BIKE_TYPES, BIKE_TYPE_BY_ID, BikeType, slotIdsFor } from "./slots";
import { Bike } from "./types";
import { km, ViewContext } from "./viewContext";

/** Creates a bike note, or edits the type and odometer baseline of one that exists. */
export class BikeModal extends Modal {
  private fields: NewBikeFields = { title: "", make: "", model: "", year: null, size: "", wheelSize: "", type: "geared", baseKm: 0 };

  constructor(private ctx: ViewContext, private existing: Bike | null, private onDone: () => void) {
    super(ctx.app);
    if (existing) {
      this.fields = {
        title: existing.title,
        make: existing.make ?? "",
        model: existing.model ?? "",
        year: existing.year,
        size: existing.size ?? "",
        wheelSize: existing.wheelSize ?? "",
        type: existing.type,
        baseKm: existing.baseKm,
      };
    }
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("brewin-bikes-modal");

    if (this.existing) {
      this.titleEl.setText(this.existing.title);
      const claimed = this.ctx.garage.builds.find((b) => b.bike.path === this.existing!.path);
      contentEl.createEl("p", {
        cls: "brewin-bikes-muted",
        text: `Odometer is the baseline below plus every claimed ride. Claimed rides currently add ${km((claimed?.km ?? 0) - this.existing.baseKm)}.`,
      });
      this.typeSetting(contentEl);
      new Setting(contentEl)
        .setName("Distance before tracking")
        .setDesc("What this bike had done before any ride note named it. Set once and leave alone.")
        .addText((t) =>
          t.setValue(String(this.fields.baseKm)).onChange((v) => {
            const n = Number(v.replace(/[^\d.]/g, ""));
            this.fields.baseKm = Number.isFinite(n) && n >= 0 ? n : 0;
          })
        );
      new Setting(contentEl).addButton((b) =>
        b
          .setButtonText("Save")
          .setCta()
          .onClick(() => {
            const bike = this.existing!;
            void Promise.all([this.ctx.store.setBaseKm(bike, this.fields.baseKm), this.ctx.store.setBikeType(bike, this.fields.type)]).then(() => {
              this.close();
              this.onDone();
            });
          })
      );
      return;
    }

    this.titleEl.setText("New bike");
    new Setting(contentEl)
      .setName("Name")
      .setDesc("What you call it. This is what parts and rides point at.")
      .addText((t) =>
        t.setPlaceholder("Arkose").onChange((v) => {
          this.fields.title = v;
        })
      );
    this.typeSetting(contentEl);
    new Setting(contentEl).setName("Make").addText((t) =>
      t.setPlaceholder("Genesis").onChange((v) => {
        this.fields.make = v;
      })
    );
    new Setting(contentEl).setName("Model").addText((t) =>
      t.onChange((v) => {
        this.fields.model = v;
      })
    );
    new Setting(contentEl).setName("Year").addText((t) =>
      t.onChange((v) => {
        const n = Number(v.replace(/[^\d]/g, ""));
        this.fields.year = Number.isFinite(n) && n > 1900 ? n : null;
      })
    );
    new Setting(contentEl).setName("Frame size").addText((t) =>
      t.setPlaceholder("M").onChange((v) => {
        this.fields.size = v;
      })
    );
    new Setting(contentEl).setName("Wheel size").addText((t) =>
      t.setPlaceholder("650b").onChange((v) => {
        this.fields.wheelSize = v;
      })
    );
    new Setting(contentEl)
      .setName("Distance before tracking")
      .setDesc("Kilometres already ridden. Leave at 0 if you are starting from new or do not know.")
      .addText((t) =>
        t.setPlaceholder("0").onChange((v) => {
          const n = Number(v.replace(/[^\d.]/g, ""));
          this.fields.baseKm = Number.isFinite(n) && n >= 0 ? n : 0;
        })
      );

    new Setting(contentEl).addButton((b) =>
      b
        .setButtonText("Create")
        .setCta()
        .onClick(() => void this.create())
    );
  }

  /**
   * The drivetrain chooser, and the live consequence of choosing it.
   *
   * The slot count is shown because that is the whole effect: picking "fixed wheel" is what stops
   * the build offering a rear mech and a cassette for a bicycle that has neither.
   */
  private typeSetting(parent: HTMLElement): void {
    const def = BIKE_TYPE_BY_ID.get(this.fields.type)!;
    const setting = new Setting(parent)
      .setName("Drivetrain")
      .setDesc(`${def.description} ${slotIdsFor(this.fields.type).length} slots on the diagram.`)
      .addDropdown((d) => {
        for (const type of BIKE_TYPES) d.addOption(type.id, type.label);
        d.setValue(this.fields.type);
        d.onChange((v) => {
          this.fields.type = v as BikeType;
          // Redraw so the description and slot count follow the choice.
          this.contentEl.empty();
          this.onOpen();
        });
      });
    if (this.existing && this.existing.type !== this.fields.type) {
      setting.descEl.createDiv({
        cls: "brewin-bikes-warnline",
        text: "Changing this leaves anything already fitted in place — parts the new type has no slot for will be flagged rather than deleted.",
      });
    }
  }

  private async create(): Promise<void> {
    if (!this.fields.title.trim()) {
      new Notice("The bike needs a name.");
      return;
    }
    const file = await this.ctx.store.createBike(this.fields);
    new Notice(`${file.basename} added.`);
    this.close();
    this.onDone();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
