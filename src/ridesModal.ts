import { Modal, Notice, Setting, setIcon } from "obsidian";
import { Ride } from "./types";
import { km, ViewContext } from "./viewContext";

/**
 * Says which bike a ride was on.
 *
 * Garmin does not record this, so it has to be claimed. Nothing is ever attributed automatically:
 * an odometer that silently absorbed rides from the wrong bike would quietly corrupt every wear
 * figure downstream of it, and there would be no way to tell from looking.
 */
export class RidesModal extends Modal {
  private chosen = new Set<string>();
  private bike: string;
  /** Unclaimed only by default — the claimed ones are usually just noise here. */
  private showAll = false;

  constructor(private ctx: ViewContext) {
    super(ctx.app);
    this.bike = ctx.settings.defaultBike || ctx.bike || ctx.garage.bikes[0]?.title || "";
  }

  private rides(): Ride[] {
    return this.showAll ? this.ctx.garage.rides : this.ctx.garage.unclaimedRides;
  }

  onOpen(): void {
    this.titleEl.setText("Which bike were these rides on?");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("brewin-bikes-modal");

    if (!this.ctx.garage.bikes.length) {
      contentEl.createEl("p", { text: "Add a bike first." });
      return;
    }

    new Setting(contentEl).setName("Bike").addDropdown((d) => {
      for (const bike of this.ctx.garage.bikes) d.addOption(bike.title, bike.title);
      d.setValue(this.bike);
      d.onChange((v) => {
        this.bike = v;
      });
    });

    const rides = this.rides();
    const bar = contentEl.createDiv({ cls: "brewin-bikes-quick" });
    bar.createEl("button", { cls: "brewin-bikes-chip", text: "Select all" }).addEventListener("click", () => {
      rides.forEach((r) => this.chosen.add(r.path));
      this.onOpen();
    });
    bar.createEl("button", { cls: "brewin-bikes-chip", text: "Select none" }).addEventListener("click", () => {
      this.chosen.clear();
      this.onOpen();
    });
    bar.createEl("button", { cls: "brewin-bikes-chip", text: this.showAll ? "Unclaimed only" : "Show claimed too" }).addEventListener("click", () => {
      this.showAll = !this.showAll;
      this.onOpen();
    });

    if (!rides.length) {
      contentEl.createDiv({ cls: "brewin-bikes-hint", text: "Every ride is on a bike. Nothing to do." });
      return;
    }

    const list = contentEl.createDiv({ cls: "brewin-bikes-rides" });
    for (const ride of rides.slice(0, 200)) {
      // The whole row is the target — a 13px checkbox is a poor thing to aim at on a phone — and it
      // says what Garmin knows about the ride, which is what tells a track session from a commute.
      const row = list.createEl("label", { cls: "brewin-bikes-ride" });
      const box = row.createEl("input", { type: "checkbox" });
      box.checked = this.chosen.has(ride.path);
      box.addEventListener("change", () => {
        if (box.checked) this.chosen.add(ride.path);
        else this.chosen.delete(ride.path);
        row.toggleClass("is-chosen", box.checked);
        this.updateFooter();
      });
      row.toggleClass("is-chosen", box.checked);
      const text = row.createDiv({ cls: "brewin-bikes-ride-text" });
      const top = text.createDiv({ cls: "brewin-bikes-ride-top" });
      top.createSpan({ cls: "brewin-bikes-ride-date", text: rideDay(ride) });
      if (ride.title) top.createSpan({ cls: "brewin-bikes-ride-title", text: ride.title });
      text.createDiv({ cls: "brewin-bikes-muted brewin-bikes-ride-facts", text: rideFacts(ride) });
      const open = row.createEl("button", { cls: "brewin-bikes-icon-btn brewin-bikes-ride-open" });
      setIcon(open, "file-text");
      open.setAttr("aria-label", "Open the ride's note");
      open.addEventListener("click", (ev) => {
        // Inside the label, so a click here would tick the box too.
        ev.preventDefault();
        ev.stopPropagation();
        this.close();
        this.ctx.open(ride.path);
      });
    }
    if (rides.length > 200) {
      contentEl.createDiv({ cls: "brewin-bikes-hint", text: `Showing the most recent 200 of ${rides.length}.` });
    }

    const footer = contentEl.createDiv({ cls: "brewin-bikes-modal-footer" });
    this.footer = footer;
    this.updateFooter();
  }

  private footer: HTMLElement | null = null;

  private updateFooter(): void {
    const footer = this.footer;
    if (!footer) return;
    footer.empty();
    const picked = this.rides().filter((r) => this.chosen.has(r.path));
    const total = picked.reduce((n, r) => n + r.km, 0);
    footer.createSpan({
      cls: "brewin-bikes-muted",
      text: picked.length ? `${picked.length} ride${picked.length === 1 ? "" : "s"}, ${km(total)}` : "Nothing selected",
    });
    const assign = footer.createEl("button", { cls: "brewin-bikes-chip is-cta", text: `Assign to ${this.bike}` });
    assign.disabled = !picked.length || !this.bike;
    assign.addEventListener("click", () => void this.assign(picked));
    const clear = footer.createEl("button", { cls: "brewin-bikes-chip", text: "Unassign" });
    clear.disabled = !picked.length;
    clear.addEventListener("click", () => void this.assign(picked, true));
  }

  private async assign(picked: Ride[], clear = false): Promise<void> {
    const done = await this.ctx.store.claimRides(
      picked.map((r) => r.path),
      clear ? null : this.bike
    );
    new Notice(clear ? `${done} ride${done === 1 ? "" : "s"} unassigned.` : `${done} ride${done === 1 ? "" : "s"} on ${this.bike}.`);
    this.close();
    this.ctx.refresh();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/** "Sat 6 Sep · 12:37" */
function rideDay(ride: Ride): string {
  const d = new Date(ride.date + "T00:00:00Z");
  const when = Number.isNaN(d.getTime())
    ? ride.date
    : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return ride.start ? `${when} · ${ride.start}` : when;
}

/** "13.1 km · 57 min · 13.7 km/h · 90 m climb · on Arkose" */
function rideFacts(ride: Ride): string {
  const facts = [`${(Math.round(ride.km * 10) / 10).toLocaleString("en-GB")} km`];
  if (ride.durationMin) facts.push(`${Math.round(ride.durationMin)} min`);
  if (ride.speedKmh) facts.push(`${ride.speedKmh.toFixed(1)} km/h`);
  if (ride.climbM) facts.push(`${Math.round(ride.climbM)} m climb`);
  if (ride.bike) facts.push(`on ${ride.bike}`);
  return facts.join(" · ");
}
