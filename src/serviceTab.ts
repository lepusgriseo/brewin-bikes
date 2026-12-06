// What needs doing, across every bike, worst first.
//
// Deliberately not filtered to the selected bike: the whole reason to keep this data is to be told
// about the bike you are *not* currently looking at.

import { allDue } from "./garage";
import { SLOT_BY_ID } from "./slots";
import { km, ViewContext } from "./viewContext";
import { ServiceModal } from "./serviceModal";
import { StartClockModal } from "./startClockModal";
import { Build, Part, Wear } from "./types";
import { clockGap } from "./wear";
import { Notice } from "obsidian";
import { makeWearTask, plannerApi, taskFile, taskOpen } from "./wearTask";

export function renderService(root: HTMLElement, ctx: ViewContext): void {
  const due = allDue(ctx.garage);

  if (!due.length) {
    const ok = root.createDiv({ cls: "brewin-bikes-allclear" });
    ok.createEl("p", { text: "Nothing due." });
    // Counted by reason: "14 with no interval set" was said of fourteen parts, five of which had one.
    const all = ctx.garage.builds.flatMap((b) => b.wear);
    const tracked = all.filter((w) => w.fraction !== null).length;
    const waiting = all.filter((w) => {
      const gap = clockGap(w.part);
      return gap === "start" || gap === "date";
    }).length;
    const bits = [`${tracked} part${tracked === 1 ? "" : "s"} on a clock`];
    if (waiting) bits.push(`${waiting} waiting for a start date`);
    ok.createEl("p", { cls: "brewin-bikes-muted", text: bits.join(" · ") + "." });
    renderUntracked(root, ctx);
    return;
  }

  for (const { build, wear } of due) {
    const def = wear.part.slots.length ? SLOT_BY_ID.get(wear.part.slots[0]) : undefined;
    const card = root.createDiv({ cls: `brewin-bikes-due is-${wear.level}` });

    const head = card.createDiv({ cls: "brewin-bikes-due-head" });
    head.createSpan({ cls: `brewin-bikes-badge is-${wear.level}`, text: wear.level === "overdue" ? "Overdue" : "Due" });
    const link = head.createSpan({ cls: "brewin-bikes-link brewin-bikes-due-title", text: wear.part.title });
    link.addEventListener("click", () => ctx.open(wear.part.path));
    head.createSpan({ cls: "brewin-bikes-muted", text: `${def?.label ?? "unplaced"} · ${build.bike.title}` });

    const detail = card.createDiv({ cls: "brewin-bikes-due-detail" });
    detail.createSpan({ text: wear.summary });
    // Distance only where it means something: "0 km since fitting" on bar tape due by the calendar is noise.
    if (wear.ridden !== null && (wear.part.intervalKm !== null || wear.ridden > 0)) {
      detail.createSpan({ cls: "brewin-bikes-muted", text: `${km(wear.ridden)} since fitting` });
    }

    const actions = card.createDiv({ cls: "brewin-bikes-due-actions" });
    actions.createEl("button", { cls: "brewin-bikes-chip", text: "✓ Log service" }).addEventListener("click", () => new ServiceModal(ctx, wear.part).open());
    if (def) {
      actions.createEl("button", { cls: "brewin-bikes-chip", text: "⇄ Replace" }).addEventListener("click", () => ctx.focusSlot(build.bike.title, def.id));
    }
    plannerButton(actions, ctx, build, wear);
  }

  renderUntracked(root, ctx);
}

/** "→ Planner" makes the task; once made, "✓ In Planner" opens it. Hidden without the Planner. */
function plannerButton(actions: HTMLElement, ctx: ViewContext, build: Build, wear: Wear): void {
  const api = ctx.settings.plannerOn ? plannerApi(ctx.app) : null;
  if (!api) return;
  const file = taskFile(ctx.app, wear.part.plannerTask, wear.part.path);
  if (taskOpen(ctx.app, file)) {
    const b = actions.createEl("button", { cls: "brewin-bikes-chip is-done", text: "✓ In Planner" });
    b.setAttr("aria-label", `Open the Planner task for ${wear.part.title}`);
    b.addEventListener("click", () => ctx.open(file!.path));
    return;
  }
  const b = actions.createEl("button", { cls: "brewin-bikes-chip", text: "→ Planner task" });
  b.addEventListener("click", () => {
    b.disabled = true;
    void makeWearTask(ctx.app, ctx.store, build, wear).then((path) => {
      if (path) new Notice("Task added to Brewin Planner, for today.");
      ctx.refresh();
    });
  });
}

/**
 * Parts with no clock running, in the two kinds that need different things.
 *
 * Shown because an empty due list means nothing if half the bike is not being measured. A part
 * with a schedule but no start date is one tap from being tracked — per bike, all at once, since
 * they usually went on together. A part with no schedule at all (a frame, a stem) is normal, and
 * is listed once, quietly, rather than as fourteen problems.
 */
function renderUntracked(root: HTMLElement, ctx: ViewContext): void {
  const waiting: { build: Build; parts: Part[] }[] = [];
  const unscheduled: { bike: string; part: Part }[] = [];
  for (const build of ctx.garage.builds) {
    const parts: Part[] = [];
    for (const wear of build.wear) {
      if (wear.level !== "unknown") continue;
      const gap = clockGap(wear.part);
      if (gap === "schedule") unscheduled.push({ bike: build.bike.title, part: wear.part });
      else if (gap) parts.push(wear.part);
    }
    if (parts.length) waiting.push({ build, parts });
  }

  for (const { build, parts } of waiting) {
    const box = root.createDiv({ cls: "brewin-bikes-untracked is-waiting" });
    const head = box.createDiv({ cls: "brewin-bikes-untracked-head" });
    head.createEl("h4", { text: `${build.bike.title}: ${parts.length} waiting for a start date` });
    const all = head.createEl("button", { cls: "brewin-bikes-chip is-cta", text: parts.length === 1 ? "Set it" : "Set them all" });
    all.addEventListener("click", () => new StartClockModal(ctx, build, parts).open());
    for (const part of parts) {
      const line = box.createDiv({ cls: "brewin-bikes-untracked-row" });
      const link = line.createSpan({ cls: "brewin-bikes-link", text: part.title });
      link.addEventListener("click", () => ctx.open(part.path));
      const why = part.intervalKm !== null ? `every ${km(part.intervalKm)}` : `every ${part.intervalMonths} months`;
      line.createSpan({ cls: "brewin-bikes-muted", text: why });
      line.createEl("button", { cls: "brewin-bikes-chip", text: "Set" }).addEventListener("click", () => new StartClockModal(ctx, build, [part]).open());
    }
  }

  if (unscheduled.length) {
    const box = root.createDiv({ cls: "brewin-bikes-untracked is-quiet" });
    box.createEl("h4", { text: `No service schedule (${unscheduled.length})` });
    box.createDiv({
      cls: "brewin-bikes-muted",
      text: "Normal for frames, stems and bars. Give a part an interval in its note if it should wear out on one.",
    });
    const names = box.createDiv({ cls: "brewin-bikes-untracked-names" });
    for (const { bike, part } of unscheduled) {
      const link = names.createSpan({ cls: "brewin-bikes-link brewin-bikes-tag", text: part.title });
      link.setAttr("aria-label", bike);
      link.addEventListener("click", () => ctx.open(part.path));
    }
  }
}
