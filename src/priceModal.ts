import { Modal, Notice, Setting } from "obsidian";
import { money } from "./parse";
import { Part } from "./types";
import { ViewContext } from "./viewContext";

/** What a part cost, for one already in the vault. Empty clears it. */
export class PriceModal extends Modal {
  constructor(private ctx: ViewContext, private part: Part) {
    super(ctx.app);
  }

  onOpen(): void {
    this.titleEl.setText(`Price of ${this.part.title}`);
    this.contentEl.addClass("brewin-bikes-modal");
    let value = this.part.price === null ? "" : String(this.part.price);
    const save = async () => {
      const n = value.trim() ? money(value) : null;
      if (value.trim() && n === null) return void new Notice("The price should be a number, like 24.99.");
      await this.ctx.store.setPrice(this.part, n);
      this.close();
      this.ctx.refresh();
    };
    new Setting(this.contentEl).setName(`Price (${this.ctx.settings.currency})`).addText((t) => {
      t.inputEl.setAttr("inputmode", "decimal");
      t.setPlaceholder("0.00").setValue(value).onChange((v) => (value = v));
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") void save();
      });
      window.setTimeout(() => t.inputEl.focus(), 0);
    });
    new Setting(this.contentEl).addButton((b) => b.setButtonText("Save").setCta().onClick(() => void save()));
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
