import { Modal, Notice, Setting } from "obsidian";
import { odometerOn } from "./garage";
import { Build, Part } from "./types";
import { day, km, ViewContext } from "./viewContext";

/**
 * "When did it go on?" — the one question that starts a part's wear clocks.
 *
 * A part with a service interval but no fitting date or starting odometer has no clock, by design:
 * assuming it went on at zero would invent wear. This asks instead. The odometer that morning is
 * worked out from the rides on record and offered, never assumed — a bike ridden for years before
 * any ride was logged carried kilometres no note knows about, so the number stays editable.
 */
export class StartClockModal extends Modal {
  private date: string;
  private atKm: number;
  /** Once the user types an odometer, changing the date no longer overwrites it. */
  private kmEdited = false;
  private kmInput: HTMLInputElement | null = null;
  private kmDesc: HTMLElement | null = null;

  constructor(
    private ctx: ViewContext,
    private build: Build,
    private parts: Part[]
  ) {
    super(ctx.app);
    this.date = parts.find((p) => p.fittedOn)?.fittedOn ?? ctx.store.today();
    this.atKm = this.odometerAt(this.date);
  }

  private odometerAt(date: string): number {
    return odometerOn(this.build.bike, this.build.rides, date);
  }

  /** When other parts of this bike went on — usually the answer, so one tap each. */
  private knownDates(): { date: string; label: string }[] {
    const byDate = new Map<string, string[]>();
    for (const list of this.build.bySlot.values()) {
      for (const part of list) {
        if (!part.fittedOn || this.parts.some((p) => p.path === part.path)) continue;
        const titles = byDate.get(part.fittedOn) ?? [];
        if (!titles.includes(part.title)) titles.push(part.title);
        byDate.set(part.fittedOn, titles);
      }
    }
    return [...byDate]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 3)
      .map(([date, titles]) => ({ date, label: `${day(date)} — with ${titles[0]}${titles.length > 1 ? ` +${titles.length - 1}` : ""}` }));
  }

  onOpen(): void {
    const n = this.parts.length;
    this.titleEl.setText(n === 1 ? `When did ${this.parts[0].title} go on?` : `When did these ${n} parts go on?`);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("brewin-bikes-modal", "brewin-bikes-startclock");

    if (n > 1) {
      const list = contentEl.createDiv({ cls: "brewin-bikes-startclock-parts" });
      for (const part of this.parts) list.createSpan({ cls: "brewin-bikes-tag", text: part.title });
    }
    contentEl.createEl("p", {
      cls: "brewin-bikes-muted",
      text: "Wear is counted from here: the date starts the months clock, and the odometer that morning the kilometres one.",
    });

    const quick = contentEl.createDiv({ cls: "brewin-bikes-quick" });
    for (const option of [{ date: this.ctx.store.today(), label: "Today" }, ...this.knownDates()]) {
      const chip = quick.createEl("button", { cls: "brewin-bikes-chip" + (option.date === this.date ? " is-on" : ""), text: option.label });
      chip.addEventListener("click", () => {
        this.setDate(option.date);
        this.onOpen();
      });
    }

    new Setting(contentEl).setName("Went on").addText((t) => {
      t.inputEl.type = "date";
      t.setValue(this.date);
      t.onChange((v) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(v)) this.setDate(v);
      });
    });

    const odo = new Setting(contentEl).setName("Odometer that morning").setDesc(this.kmNote());
    this.kmDesc = odo.descEl;
    odo.addText((t) => {
      t.inputEl.type = "number";
      t.inputEl.inputMode = "decimal";
      t.inputEl.min = "0";
      t.setValue(String(Math.round(this.atKm)));
      this.kmInput = t.inputEl;
      t.onChange((v) => {
        const value = Number(v);
        if (v.trim() !== "" && Number.isFinite(value) && value >= 0) {
          this.atKm = value;
          this.kmEdited = true;
        }
      });
    });

    const footer = contentEl.createDiv({ cls: "brewin-bikes-modal-footer" });
    footer.createEl("button", { cls: "mod-cta", text: n === 1 ? "Start its clock" : `Start ${n} clocks` }).addEventListener("click", () => void this.save());
    footer.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
  }

  private setDate(date: string): void {
    this.date = date;
    if (!this.kmEdited) {
      this.atKm = this.odometerAt(date);
      if (this.kmInput) this.kmInput.value = String(Math.round(this.atKm));
    }
    this.kmDesc?.setText(this.kmNote());
  }

  private kmNote(): string {
    const before = this.build.rides.filter((r) => r.date < this.date).length;
    const base = this.build.bike.baseKm;
    const from = `${km(base)} before tracking + ${before} ride${before === 1 ? "" : "s"} before that day`;
    return `Worked out from your records: ${from}. Change it if the bike was ridden before its rides were logged.`;
  }

  private async save(): Promise<void> {
    await this.ctx.store.startClocks(this.parts, this.date, this.atKm);
    const n = this.parts.length;
    new Notice(n === 1 ? `${this.parts[0].title}: counting from ${day(this.date)}.` : `${n} clocks counting from ${day(this.date)}.`);
    this.close();
    this.ctx.refresh();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
