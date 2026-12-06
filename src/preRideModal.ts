import { Modal, Notice } from "obsidian";
import { ownChecks, preRideChecks } from "./preride";
import { partWidth, pressurePlan } from "./pressure";
import { bikeSetup } from "./wheelset";
import { Build } from "./types";
import { ViewContext } from "./viewContext";

/**
 * The pre-ride check: tick down the list, then "Ready to ride" dates it on the bike note
 * (`last_check:`). Nothing is stopped by an unticked line; it's a list, not a gate.
 */
export class PreRideModal extends Modal {
  constructor(private ctx: ViewContext, private build: Build) {
    super(ctx.app);
  }

  onOpen(): void {
    const { contentEl, build, ctx } = this;
    this.titleEl.setText(`Before riding ${build.bike.title}`);
    contentEl.addClass("brewin-bikes-modal", "brewin-bikes-preride");
    const file = ctx.store.fileFor(build.bike.path);
    const fm = file ? ctx.app.metadataCache.getFileCache(file)?.frontmatter : undefined;
    let pressure: { front: number | null; rear: number | null } | undefined;
    if (ctx.settings.riderKg !== null) {
      const t = (s: "front-tyre" | "rear-tyre") => (build.bySlot.get(s) ?? [])[0];
      const f = t("front-tyre");
      const r = t("rear-tyre");
      const setup = bikeSetup(build);
      const plan = pressurePlan({ riderKg: ctx.settings.riderKg, bikeKg: build.bike.weightKg ?? 10, frontMm: f ? partWidth(f) : null, rearMm: r ? partWidth(r) : null, setup: setup.same ? setup.front : "mixed" });
      pressure = { front: plan.front?.psi ?? null, rear: plan.rear?.psi ?? null };
    }
    const checks = preRideChecks(build, pressure, ownChecks(fm?.checks));
    const progress = contentEl.createDiv({ cls: "brewin-bikes-muted brewin-bikes-preride-progress" });
    const list = contentEl.createDiv({ cls: "brewin-bikes-preride-list" });
    const ticked = new Set<string>();
    const paint = () => progress.setText(`${ticked.size} of ${checks.length} checked`);
    for (const c of checks) {
      const row = list.createEl("label", { cls: "brewin-bikes-preride-row" + (c.urgent ? " is-urgent" : "") });
      const box = row.createEl("input", { type: "checkbox" });
      const text = row.createDiv({ cls: "brewin-bikes-preride-text" });
      text.createDiv({ text: c.text });
      if (c.hint) text.createDiv({ cls: "brewin-bikes-muted", text: c.hint });
      box.addEventListener("change", () => {
        if (box.checked) ticked.add(c.id);
        else ticked.delete(c.id);
        row.toggleClass("is-done", box.checked);
        paint();
      });
    }
    paint();
    contentEl.createDiv({ cls: "brewin-bikes-muted", text: "Add your own checks to the bike note as checks: (a list)." });
    const row = contentEl.createDiv({ cls: "brewin-bikes-modal-buttons" });
    row.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
    const go = row.createEl("button", { cls: "mod-cta", text: "Ready to ride" });
    go.addEventListener("click", () => {
      void ctx.store.logCheck(build.bike).then(() => {
        new Notice(ticked.size === checks.length ? `${build.bike.title}: all checked. Enjoy the ride.` : `${build.bike.title}: checked ${ticked.size} of ${checks.length}.`);
        this.close();
        ctx.refresh();
      });
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
