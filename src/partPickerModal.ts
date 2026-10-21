import { Modal, Notice, Setting } from "obsidian";
import { candidatesFor } from "./garage";
import { PAIR_SLOT, SLOT_BY_ID, SlotId } from "./slots";
import { Build, Part } from "./types";
import { km, ViewContext } from "./viewContext";
import { PartModal } from "./partModal";

export interface PickerOptions {
  /** Open with "both sides" already chosen — how the wheels page invites a pair. */
  pair?: boolean;
}

/**
 * Fit something into a slot.
 *
 * Picks from part notes that already exist, because the whole point is to link the build to notes
 * rather than re-type component names. Creating a new one is one click away for the case where the
 * note genuinely does not exist yet.
 *
 * On a pairable slot this can fit one note to both sides at once, which is what stops a pair of
 * tyres having to be entered twice.
 */
export class PartPickerModal extends Modal {
  /** What is currently in the slot, if anything — offered for removal when the swap is made. */
  private replacing: Part | null;
  private removeOld = true;
  private oldGoesTo: "spare" | "retired" = "retired";
  private both: boolean;

  constructor(private ctx: ViewContext, private build: Build, private slot: SlotId, replacing: Part | null, opts: PickerOptions = {}) {
    super(ctx.app);
    this.replacing = replacing;
    this.both = Boolean(opts.pair) && Boolean(SLOT_BY_ID.get(slot)?.pair);
  }

  private pairDef() {
    return SLOT_BY_ID.get(this.slot)?.pair ?? null;
  }

  /** Where the chosen part will end up. */
  private targets(): SlotId[] {
    const pair = this.pairDef();
    return this.both && pair ? [this.slot, pair.other] : [this.slot];
  }

  private targetLabel(): string {
    const pair = this.pairDef();
    if (this.both && pair) return PAIR_SLOT[pair.key].label;
    return SLOT_BY_ID.get(this.slot)?.label ?? this.slot;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("brewin-bikes-modal");
    this.titleEl.setText(`${this.targetLabel()} — ${this.build.bike.title}`);

    contentEl.createEl("p", {
      cls: "brewin-bikes-muted",
      text: `Wear is counted from the odometer at the moment of fitting — ${km(this.build.km)} right now.`,
    });

    const pair = this.pairDef();
    if (pair) {
      const otherLabel = SLOT_BY_ID.get(pair.other)?.label ?? "the other side";
      const thisLabel = SLOT_BY_ID.get(this.slot)?.label ?? "this side";
      new Setting(contentEl)
        .setName("Fit to")
        .setDesc("A pair is one note covering both sides — fitted once, serviced once, replaced once.")
        .addDropdown((d) =>
          d
            .addOption("both", `Both — ${thisLabel.toLowerCase()} and ${otherLabel.toLowerCase()}`)
            .addOption("one", `${thisLabel} only`)
            .setValue(this.both ? "both" : "one")
            .onChange((v) => {
              this.both = v === "both";
              this.onOpen();
            })
        );
    }

    if (this.replacing) {
      const current = this.replacing;
      contentEl.createEl("h4", { text: "Coming off" });
      const line = contentEl.createDiv({ cls: "brewin-bikes-muted" });
      line.setText(current.slots.length > 1 ? `${current.title} (currently fitted as a pair)` : current.title);
      new Setting(contentEl)
        .setName("Take the old part off")
        .setDesc("Leave this off to keep both fitted — a bike can carry two of something.")
        .addToggle((t) =>
          t.setValue(this.removeOld).onChange((v) => {
            this.removeOld = v;
          })
        );
      new Setting(contentEl).setName("And send it to").addDropdown((d) =>
        d
          .addOption("retired", "Worn out — retire it")
          .addOption("spare", "Still good — back on the shelf")
          .setValue(this.oldGoesTo)
          .onChange((v) => {
            this.oldGoesTo = v as "spare" | "retired";
          })
      );
    }

    contentEl.createEl("h4", { text: "Going on" });
    const candidates = candidatesFor(this.ctx.garage, this.slot, this.build.bike.title);

    if (!candidates.length) contentEl.createDiv({ cls: "brewin-bikes-hint", text: "No part notes for this slot yet." });

    const list = contentEl.createDiv({ cls: "brewin-bikes-picker" });
    for (const part of candidates) {
      const row = list.createDiv({ cls: "brewin-bikes-picker-row" });
      const main = row.createDiv({ cls: "brewin-bikes-picker-main" });
      main.createSpan({ cls: "brewin-bikes-picker-title", text: part.title });
      const bits = [
        [part.make, part.model].filter(Boolean).join(" "),
        part.spec ?? "",
        part.status === "spare" ? "on the shelf" : part.status === "worn" ? "worn but usable" : part.fittedTo ? `on ${part.fittedTo}` : "",
      ].filter(Boolean);
      if (bits.length) main.createSpan({ cls: "brewin-bikes-muted", text: bits.join(" · ") });
      if (part.quantity > 1) main.createSpan({ cls: "brewin-bikes-qty", text: `×${part.quantity}` });

      row.createEl("button", { cls: "brewin-bikes-chip", text: "Fit" }).addEventListener("click", () => void this.fit(part));
    }

    new Setting(contentEl).addButton((b) =>
      b.setButtonText("＋ New part note").onClick(() => {
        this.close();
        new PartModal(this.ctx, this.targets(), { bike: this.build.bike.title, atKm: this.build.km }).open();
      })
    );
  }

  private async fit(part: Part): Promise<void> {
    if (this.replacing && this.removeOld) await this.ctx.store.removePart(this.replacing, this.oldGoesTo);
    // Fitting to both sides is a change to what the part *is*, so the slot is rewritten too.
    const targets = this.targets();
    const same = targets.length === part.slots.length && targets.every((s) => part.slots.includes(s));
    if (!same) await this.ctx.store.setPartSlots(part, targets);
    await this.ctx.store.fitPart(part, this.build.bike.title, this.build.km);
    new Notice(`${part.title} fitted to ${this.build.bike.title}${targets.length > 1 ? " (both sides)" : ""}.`);
    this.close();
    this.ctx.refresh();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
