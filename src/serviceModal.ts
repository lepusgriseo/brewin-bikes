import { doneNotice } from "./undoNotice";
import { Modal, Setting } from "obsidian";
import { Part } from "./types";
import { money } from "./parse";
import { ViewContext } from "./viewContext";

/**
 * Records that something was done to a part today.
 *
 * This restarts the calendar clock but deliberately not the distance one: bleeding a brake does
 * not un-wear the pads, and greasing a headset does not reset a chain. Replacing a part is fitting
 * a different part, which is a separate action with its own odometer stamp.
 */
export class ServiceModal extends Modal {
  private what = "";
  private cost: number | null = null;

  constructor(private ctx: ViewContext, private part: Part) {
    super(ctx.app);
  }

  onOpen(): void {
    this.titleEl.setText(`Service — ${this.part.title}`);
    const { contentEl } = this;
    contentEl.addClass("brewin-bikes-modal");

    contentEl.createEl("p", {
      cls: "brewin-bikes-muted",
      text: "Dated in the note's Service log and restarts the months clock. The kilometres clock keeps running — only fitting a new part resets that.",
    });

    new Setting(contentEl)
      .setName("What was done")
      .addText((t) =>
        t.setPlaceholder("bled, greased, trued, adjusted…").onChange((v) => {
          this.what = v;
        })
      );

    if (this.ctx.settings.costsOn) new Setting(contentEl)
      .setName("Cost")
      .setDesc("Optional: parts, a shop's bill. Goes into the bike's costs.")
      .addText((t) => {
        t.inputEl.setAttr("inputmode", "decimal");
        t.setPlaceholder("0.00").onChange((v) => {
          this.cost = money(v);
        });
      });

    const quick = contentEl.createDiv({ cls: "brewin-bikes-quick" });
    for (const preset of ["bled", "greased and re-torqued", "trued", "adjusted indexing", "cleaned and lubed", "checked — no action"]) {
      quick.createEl("button", { cls: "brewin-bikes-chip", text: preset }).addEventListener("click", () => {
        this.what = preset;
        void this.save();
      });
    }

    new Setting(contentEl).addButton((b) =>
      b
        .setButtonText("Log it")
        .setCta()
        .onClick(() => void this.save())
    );
  }

  private async save(): Promise<void> {
    await this.ctx.store.logService(this.part.path, this.what, this.cost, this.ctx.settings.currency);
    this.close();
    this.ctx.refresh();
    doneNotice(this.ctx.store, `Logged against ${this.part.title}.`, () => this.ctx.refresh());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
