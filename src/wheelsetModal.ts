// "New wheelset": wheels, hubs and tyres recorded in one go — each as one note for both sides or a
// note per side, any of them left out — plus how the wheels are set up, tubeless or inner tubes.
// The decisions live in wheelset.ts; this is only the form around them.

import { Modal, Notice, Setting } from "obsidian";
import { COMPONENTS, ComponentInput, displacedBy, emptyComponent, planWheelset, WheelComponent, WheelsetInput } from "./wheelset";
import { Build, TyreSetup } from "./types";
import { km, ViewContext } from "./viewContext";

const EXAMPLES: Record<WheelComponent, { name: string; spec: string; front: string; rear: string }> = {
  wheel: { name: "Hunt 4 Season Gravel wheelset", spec: "650b, 25mm internal", front: "650b, 12×100 thru-axle", rear: "650b, 12×142 thru-axle" },
  hub: { name: "DT Swiss 350 hubs", spec: "12×100 / 12×142, Centre Lock", front: "12×100, Centre Lock", rear: "12×142, Centre Lock, HG freehub" },
  tyre: { name: "WTB Byway 650×47c", spec: "650×47c", front: "650×47c", rear: "650×47c" },
};

export class WheelsetModal extends Modal {
  private input: WheelsetInput = {
    wheel: emptyComponent(true),
    hub: emptyComponent(false),
    tyre: emptyComponent(true),
    setup: null,
  };
  /** Fitting needs a bike to fit to; opened from the shelf, the notes just go on the shelf. */
  private fitNow: boolean;
  private takeOff = true;
  /** An old wheelset is usually kept — a winter set, a spare — so the default is the shelf. */
  private oldGoesTo: "spare" | "retired" = "spare";
  private problems: string[] = [];

  constructor(private ctx: ViewContext, private build: Build | null) {
    super(ctx.app);
    this.fitNow = build !== null;
  }

  onOpen(): void {
    this.render();
  }

  /** Redrawn whenever a choice changes what the form asks for; typed values live in `input`. */
  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("brewin-bikes-modal", "brewin-bikes-wheelset-modal");
    this.titleEl.setText(this.build && this.fitNow ? `New wheelset for ${this.build.bike.title}` : "New wheelset");

    contentEl.createEl("p", {
      cls: "brewin-bikes-muted",
      text: "Record the wheels, hubs and tyres as one note for both sides or a note per side. Switch off anything you don't track separately.",
    });

    new Setting(contentEl)
      .setName("Setup")
      .setDesc(
        this.input.tyre.include
          ? "Tubeless or inner tubes — saved on the tyres and shown on the wheels page."
          : this.input.wheel.include
          ? "Tubeless or inner tubes — saved on the wheels (no tyres being added) and shown on the wheels page."
          : "Saved on tyres or wheels — add one of them to record it."
      )
      .addDropdown((d) =>
        d
          .addOption("", "— not recorded —")
          .addOption("tubeless", "Tubeless")
          .addOption("tubes", "Inner tubes")
          .setValue(this.input.setup ?? "")
          .setDisabled(!this.input.tyre.include && !this.input.wheel.include)
          .onChange((v) => {
            this.input.setup = (v || null) as TyreSetup | null;
          })
      );

    for (const c of COMPONENTS) this.renderComponent(c.id, c.label);

    if (this.build) this.renderFitting(this.build);

    if (this.problems.length) {
      const box = contentEl.createDiv({ cls: "brewin-bikes-problems" });
      for (const p of this.problems) box.createDiv({ text: p });
    }

    const footer = contentEl.createDiv({ cls: "brewin-bikes-modal-footer" });
    footer.createEl("button", { cls: "brewin-bikes-chip", text: "Cancel" }).addEventListener("click", () => this.close());
    footer
      .createEl("button", { cls: "brewin-bikes-chip is-cta", text: this.build && this.fitNow ? "Create and fit" : "Create" })
      .addEventListener("click", () => void this.create());
  }

  private renderComponent(id: WheelComponent, label: string): void {
    const f: ComponentInput = this.input[id];
    const ex = EXAMPLES[id];
    new Setting(this.contentEl)
      .setName(label)
      .setHeading()
      .addToggle((t) =>
        t.setValue(f.include).onChange((v) => {
          f.include = v;
          this.render();
        })
      );
    if (!f.include) return;

    new Setting(this.contentEl)
      .setName("Front and rear")
      .addDropdown((d) =>
        d
          .addOption("pair", "One note for both")
          .addOption("separate", "A note for each")
          .setValue(f.pair ? "pair" : "separate")
          .onChange((v) => {
            f.pair = v === "pair";
            this.render();
          })
      );

    const text = (name: string, get: () => string, set: (v: string) => void, placeholder = "", desc = "") => {
      const s = new Setting(this.contentEl).setName(name);
      if (desc) s.setDesc(desc);
      s.addText((t) => t.setPlaceholder(placeholder).setValue(get()).onChange(set));
    };

    text("Make", () => f.make, (v) => (f.make = v));
    text("Model", () => f.model, (v) => (f.model = v));
    if (f.pair) {
      text("Name", () => f.name, (v) => (f.name = v), ex.name, "What the note will be called.");
      text("Spec", () => f.spec, (v) => (f.spec = v), ex.spec);
    } else {
      text("Front name", () => f.frontName, (v) => (f.frontName = v), `${ex.name} front`);
      text("Front spec", () => f.frontSpec, (v) => (f.frontSpec = v), ex.front);
      text("Rear name", () => f.rearName, (v) => (f.rearName = v), `${ex.name} rear`);
      text("Rear spec", () => f.rearSpec, (v) => (f.rearSpec = v), ex.rear);
    }
  }

  /** Whether to fit now, and what comes off if so — only what the new notes actually replace. */
  private renderFitting(build: Build): void {
    new Setting(this.contentEl).setName("Fitting").setHeading();
    new Setting(this.contentEl)
      .setName(`Fit to ${build.bike.title} now`)
      .setDesc(`Wear is counted from the odometer now — ${km(build.km)}. Off: the notes go on the shelf.`)
      .addToggle((t) =>
        t.setValue(this.fitNow).onChange((v) => {
          this.fitNow = v;
          this.render();
        })
      );
    if (!this.fitNow) return;

    const outgoing = displacedBy(build, planWheelset(this.input).parts);
    if (!outgoing.length) return;
    new Setting(this.contentEl)
      .setName("Take off what they replace")
      .setDesc(outgoing.map((p) => (p.slots.length > 1 ? `${p.title} (both sides)` : p.title)).join(" · "))
      .addToggle((t) =>
        t.setValue(this.takeOff).onChange((v) => {
          this.takeOff = v;
          this.render();
        })
      );
    if (!this.takeOff) return;
    new Setting(this.contentEl).setName("And send it to").addDropdown((d) =>
      d
        .addOption("spare", "Still good — back on the shelf")
        .addOption("retired", "Worn out — retire it")
        .setValue(this.oldGoesTo)
        .onChange((v) => {
          this.oldGoesTo = v as "spare" | "retired";
        })
    );
  }

  private async create(): Promise<void> {
    const { parts, problems } = planWheelset(this.input);
    if (problems.length) {
      this.problems = problems;
      this.render();
      return;
    }
    const build = this.build;
    const fitting = build && this.fitNow ? { bike: build.bike.title, atKm: build.km } : null;
    if (build && fitting && this.takeOff) {
      for (const old of displacedBy(build, parts)) await this.ctx.store.removePart(old, this.oldGoesTo);
    }
    for (const p of parts) {
      await this.ctx.store.createPart({
        title: p.title,
        slots: p.slots,
        make: p.make,
        model: p.model,
        spec: p.spec,
        setup: p.setup,
        status: fitting ? "fitted" : "spare",
        intervalKm: p.intervalKm,
        intervalMonths: p.intervalMonths,
        quantity: 1,
        purchased: "",
        fitTo: fitting,
      });
    }
    const n = parts.length;
    new Notice(fitting ? `${n} note${n === 1 ? "" : "s"} created and fitted to ${fitting.bike}.` : `${n} note${n === 1 ? "" : "s"} added to the shelf.`);
    this.close();
    this.ctx.refresh();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
