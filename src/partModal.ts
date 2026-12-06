import { money } from "./parse";
import { Modal, Notice, Setting } from "obsidian";
import { NewPartFields } from "./bikeStore";
import { defaultIntervals, GROUP_LABELS, PAIR_SLOT, PairKey, SLOTS, slotsFor, SLOT_BY_ID, SlotId, slotsFromText, slotsToText } from "./slots";
import { PartStatus, TyreSetup } from "./types";
import { ViewContext } from "./viewContext";

/** Creates a part note, optionally fitting it straight onto a bike. */
export class PartModal extends Modal {
  private fields: NewPartFields;

  constructor(private ctx: ViewContext, slots: SlotId[], fitTo: { bike: string; atKm: number } | null) {
    super(ctx.app);
    // Intervals default from the slot — for a pair, the shorter side's, since a pair note has one
    // clock and is due when the first half wears out.
    const iv = defaultIntervals(slots);
    this.fields = {
      title: "",
      slots,
      make: "",
      model: "",
      spec: "",
      setup: null,
      status: fitTo ? "fitted" : "spare",
      // The slot's usual life is offered as a starting point, never imposed.
      intervalKm: iv.km,
      intervalMonths: iv.months,
      quantity: 1,
      purchased: "",
      price: null,
      fitTo,
    };
  }

  onOpen(): void {
    const what = this.fields.slots.length === 1 ? (SLOT_BY_ID.get(this.fields.slots[0])?.label.toLowerCase() ?? "part") : "part";
    this.titleEl.setText(this.fields.fitTo ? `New ${what} for ${this.fields.fitTo.bike}` : `New ${what}`);
    const { contentEl } = this;
    contentEl.addClass("brewin-bikes-modal");

    new Setting(contentEl)
      .setName("Name")
      .setDesc("What the note will be called. “Shimano CN-HG601 chain” beats “chain”.")
      .addText((t) =>
        // setValue: picking a slot redraws the dialog, and must not wipe what was already typed.
        t
          .setPlaceholder("Shimano CN-HG601 chain")
          .setValue(this.fields.title)
          .onChange((v) => {
            this.fields.title = v;
          })
      );

    new Setting(contentEl)
      .setName("Slot")
      .setDesc("Pair options fit one note to both sides — a wheelset or a set of tyres is one thing.")
      .addDropdown((d) => {
        d.addOption("", "— unassigned —");
        // Pairs first within their group, since buying a set is the common case.
        const pairFor = new Map<string, PairKey[]>();
        for (const key of Object.keys(PAIR_SLOT) as PairKey[]) {
          const group = SLOT_BY_ID.get(PAIR_SLOT[key].slots[0])!.group;
          pairFor.set(group, [...(pairFor.get(group) ?? []), key]);
        }
        // Fitting to a specific bike offers only the slots that bike has — no rear mech on a fixie.
        const target = this.fields.fitTo ? this.ctx.garage.bikes.find((b) => b.title === this.fields.fitTo!.bike) : undefined;
        const available = target ? slotsFor(target.type) : SLOTS;
        let group = "";
        for (const slot of available) {
          if (slot.group !== group) {
            group = slot.group;
            for (const key of pairFor.get(group) ?? []) d.addOption(PAIR_SLOT[key].id, `${GROUP_LABELS[group as never]} · ${PAIR_SLOT[key].label}`);
          }
          d.addOption(slot.id, `${GROUP_LABELS[slot.group]} · ${slot.label}`);
        }
        d.setValue(slotsToText(this.fields.slots) ?? "");
        d.onChange((v) => {
          this.fields.slots = slotsFromText(v);
          const next = defaultIntervals(this.fields.slots);
          this.fields.intervalKm = next.km;
          this.fields.intervalMonths = next.months;
          // Redraw so the interval boxes show the new slot's usual figures.
          this.contentEl.empty();
          this.onOpen();
        });
      });

    new Setting(contentEl).setName("Make").addText((t) =>
      t
        .setPlaceholder("Shimano")
        .setValue(this.fields.make)
        .onChange((v) => {
          this.fields.make = v;
        })
    );
    new Setting(contentEl).setName("Model").addText((t) =>
      t
        .setPlaceholder("CN-HG601")
        .setValue(this.fields.model)
        .onChange((v) => {
          this.fields.model = v;
        })
    );
    new Setting(contentEl)
      .setName("Spec")
      .setDesc("Whatever identifies this exact thing — “11-speed, 116 links”, “700×42c tubeless”.")
      .addText((t) =>
        t.setValue(this.fields.spec).onChange((v) => {
          this.fields.spec = v;
        })
      );

    if (this.ctx.settings.costsOn) new Setting(contentEl)
      .setName("Price")
      .setDesc("What it cost. Optional; it goes into the bike's costs and cost per km.")
      .addText((t) => {
        t.inputEl.setAttr("inputmode", "decimal");
        t.setPlaceholder("0.00")
          .setValue(this.fields.price == null ? "" : String(this.fields.price))
          .onChange((v) => {
            this.fields.price = money(v);
          });
      });

    // Only tyres and wheels hold air, so only they get asked how.
    if (this.fields.slots.some((s) => /-(tyre|wheel)$/.test(s))) {
      new Setting(contentEl)
        .setName("Setup")
        .setDesc("Tubeless, or on inner tubes — shown on the wheels page so you know what to carry.")
        .addDropdown((d) =>
          d
            .addOption("", "— not recorded —")
            .addOption("tubeless", "Tubeless")
            .addOption("tubes", "Inner tubes")
            .setValue(this.fields.setup ?? "")
            .onChange((v) => {
              this.fields.setup = (v || null) as TyreSetup | null;
            })
        );
    }

    new Setting(contentEl).setName("Service interval").setHeading();
    new Setting(contentEl)
      .setName("Every … km")
      .setDesc("Blank for no distance clock.")
      .addText((t) =>
        t
          .setPlaceholder("3000")
          .setValue(this.fields.intervalKm === null ? "" : String(this.fields.intervalKm))
          .onChange((v) => {
            const n = Number(v.replace(/[^\d.]/g, ""));
            this.fields.intervalKm = v.trim() === "" || !Number.isFinite(n) || n <= 0 ? null : n;
          })
      );
    new Setting(contentEl)
      .setName("Every … months")
      .setDesc("Blank for no calendar clock. Whichever clock runs out first wins.")
      .addText((t) =>
        t
          .setPlaceholder("12")
          .setValue(this.fields.intervalMonths === null ? "" : String(this.fields.intervalMonths))
          .onChange((v) => {
            const n = Number(v.replace(/[^\d.]/g, ""));
            this.fields.intervalMonths = v.trim() === "" || !Number.isFinite(n) || n <= 0 ? null : n;
          })
      );

    if (!this.fields.fitTo) {
      new Setting(contentEl).setName("Shelf").setHeading();
      new Setting(contentEl).setName("Status").addDropdown((d) =>
        d
          .addOption("spare", "Spare — on the shelf")
          .addOption("worn", "Worn but usable")
          .addOption("retired", "Retired")
          .setValue(this.fields.status)
          .onChange((v) => {
            this.fields.status = v as PartStatus;
          })
      );
      new Setting(contentEl)
        .setName("How many")
        .setDesc("For identical spares kept in a box — three chains of the same model is one note, quantity 3.")
        .addText((t) =>
          t.setValue("1").onChange((v) => {
            const n = Number(v.replace(/[^\d]/g, ""));
            this.fields.quantity = Number.isFinite(n) && n > 0 ? n : 1;
          })
        );
    }

    new Setting(contentEl).addButton((b) =>
      b
        .setButtonText(this.fields.fitTo ? "Create and fit" : "Create")
        .setCta()
        .onClick(() => void this.create())
    );
  }

  private async create(): Promise<void> {
    if (!this.fields.title.trim()) {
      new Notice("The part needs a name.");
      return;
    }
    const file = await this.ctx.store.createPart(this.fields);
    new Notice(this.fields.fitTo ? `${file.basename} fitted to ${this.fields.fitTo.bike}.` : `${file.basename} added to the shelf.`);
    this.close();
    this.ctx.refresh();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
