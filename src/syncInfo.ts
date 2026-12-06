// Where a bike's kilometres come from: when garmin-sync last ran, how many rides count toward this
// bike, and what makes a ride count. Shown under the odometer.

import { setIcon } from "obsidian";
import { Build } from "./types";
import { RidesModal } from "./ridesModal";
import { day, km, ViewContext } from "./viewContext";
import { syncLine } from "./sync";

export function renderRideSource(parent: HTMLElement, ctx: ViewContext, build: Build): void {
  const box = parent.createDiv({ cls: "brewin-bikes-source" });
  const sync = syncLine(ctx.garage.lastSync, ctx.store.today());
  const line = box.createDiv({ cls: "brewin-bikes-source-line" + (sync.stale ? " is-stale" : "") });
  setIcon(line.createSpan({ cls: "brewin-bikes-source-icon" }), sync.stale ? "cloud-off" : "refresh-cw");
  const last = build.rides[0];
  const words = line.createDiv({ cls: "brewin-bikes-source-text" });
  words.createSpan({
    text: `${sync.text} ${build.rides.length} ride${build.rides.length === 1 ? "" : "s"} on ${build.bike.title}${last ? `, the latest ${day(last.date)}` : ""}.`,
  });
  const why = words.createEl("button", { cls: "brewin-bikes-why", text: "What counts?" });
  why.setAttr("aria-expanded", "false");
  let open: HTMLElement | null = null;
  why.addEventListener("click", () => {
    if (open) {
      open.remove();
      open = null;
    } else {
      open = box.createDiv({ cls: "brewin-bikes-explain" });
      open.createEl("p", { text: `A ride counts toward ${build.bike.title} when its note in ${ctx.settings.activitiesFolder} is a cycling activity and says bike: [[${build.bike.title}]]. Nothing is given a bike by itself: assign each ride once.` });
      open.createEl("p", {
        text: `The odometer is ${build.bike.baseKm > 0 ? `${km(build.bike.baseKm)} from before tracking plus ` : ""}the rides counted here: ${km(build.km)} in all.`,
      });
      if (sync.stale) open.createEl("p", { text: "Rides only arrive when garmin-sync runs on your computer: run it to bring in recent ones." });
      const n = ctx.garage.unclaimedRides.length;
      if (n) open.createEl("button", { cls: "brewin-bikes-chip", text: `Assign ${n} ride${n === 1 ? "" : "s"}` }).addEventListener("click", () => new RidesModal(ctx).open());
    }
    why.setAttr("aria-expanded", String(!!open));
  });
}
