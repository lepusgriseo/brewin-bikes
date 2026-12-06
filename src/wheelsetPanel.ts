// The wheels page.
//
// Opened by clicking any wheel, hub or tyre pin, because a wheelset is the unit that is bought,
// fitted and worried about as one thing. Front and rear sit side by side, and anything fitted as a
// pair is drawn spanning both columns — which is the whole point: a pair of tyres is one job and
// one record, not two.

import { renderPressure } from "./pressureCard";
import { odoOf } from "./garage";
import { PAIR_SLOT, SLOT_BY_ID, SlotId, WHEELSET_SLOTS } from "./slots";
import { Build, Part, TyreSetup } from "./types";
import { ViewContext } from "./viewContext";
import { wearOf } from "./wear";
import { renderPartCard } from "./partCard";
import { PartPickerModal } from "./partPickerModal";
import { WheelsetModal } from "./wheelsetModal";
import { bikeSetup, setupLabel } from "./wheelset";

// Outside in: the wheel (rim and spokes), the hub laced into it, the tyre on it.
const COLUMNS: { side: "front" | "rear"; label: string; slots: SlotId[] }[] = [
  { side: "front", label: "Front", slots: ["front-wheel", "front-hub", "front-tyre"] },
  { side: "rear", label: "Rear", slots: ["rear-wheel", "rear-hub", "rear-tyre"] },
];

/** The tubes/tubeless chip. A muted one when nothing records it, so the gap is visible. */
function setupChip(parent: HTMLElement, setup: TyreSetup | "mixed" | null, suffix = ""): void {
  parent.createSpan({ cls: `brewin-bikes-setup is-${setup ?? "unknown"}`, text: setupLabel(setup) + suffix });
}

/** A part occupying both sides of its pair, found once so it can be drawn spanning the columns. */
function spanningPairs(build: Build): Part[] {
  const seen = new Set<string>();
  const out: Part[] = [];
  for (const slot of WHEELSET_SLOTS) {
    for (const part of build.bySlot.get(slot) ?? []) {
      if (part.slots.length < 2 || seen.has(part.path)) continue;
      seen.add(part.path);
      out.push(part);
    }
  }
  return out;
}

export function renderWheelset(panel: HTMLElement, ctx: ViewContext, build: Build): void {
  const today = ctx.store.today();

  const head = panel.createDiv({ cls: "brewin-bikes-panel-head" });
  head.createSpan({ cls: "brewin-bikes-panel-title", text: "Wheels" });
  head.createSpan({ cls: "brewin-bikes-panel-group", text: "Front and rear together" });

  // How the bike holds its air, said once when both wheels agree.
  const setup = bikeSetup(build);
  const setupRow = panel.createDiv({ cls: "brewin-bikes-setuprow" });
  if (setup.same) setupChip(setupRow, setup.front, setup.front && setup.front !== "mixed" ? " · both wheels" : "");
  else {
    setupChip(setupRow, setup.front, " front");
    setupChip(setupRow, setup.rear, " rear");
  }

  const actions = head.createDiv({ cls: "brewin-bikes-panel-actions" });
  actions.createEl("button", { cls: "brewin-bikes-chip is-cta", text: "＋ New wheelset" }).addEventListener("click", () => {
    new WheelsetModal(ctx, build).open();
  });
  actions.createEl("button", { cls: "brewin-bikes-chip", text: "⇄ Fit tyres (pair)" }).addEventListener("click", () => {
    new PartPickerModal(ctx, build, "front-tyre", null, { pair: true }).open();
  });
  actions.createEl("button", { cls: "brewin-bikes-chip", text: "⇄ Fit a wheelset" }).addEventListener("click", () => {
    new PartPickerModal(ctx, build, "front-wheel", null, { pair: true }).open();
  });

  // ── Anything fitted as a pair, spanning both columns ──────────────────────────
  const pairs = spanningPairs(build);
  if (pairs.length) {
    const band = panel.createDiv({ cls: "brewin-bikes-pairband" });
    band.createDiv({ cls: "brewin-bikes-pairband-label", text: "Fitted as a pair" });
    for (const part of pairs) {
      const wear = wearOf(part, odoOf(build), today);
      const row = band.createDiv({ cls: "brewin-bikes-pairband-row" });
      // Splitting keeps the front by convention — the rear is what wears out first and gets
      // replaced, so the surviving half is nearly always the front one.
      renderPartCard(row, ctx, build, part, wear, { splitKeep: part.slots.find((s) => SLOT_BY_ID.get(s)?.pair?.side === "front") });
    }
  }

  // ── Front | Rear ──────────────────────────────────────────────────────────────
  const grid = panel.createDiv({ cls: "brewin-bikes-wheelgrid" });
  for (const column of COLUMNS) {
    const col = grid.createDiv({ cls: "brewin-bikes-wheelcol" });
    col.createDiv({ cls: "brewin-bikes-wheelcol-head", text: column.label });

    for (const slot of column.slots) {
      const def = SLOT_BY_ID.get(slot);
      const all = build.bySlot.get(slot) ?? [];
      // Pairs are already shown in the band above; this column lists what is on this side alone.
      const singles = all.filter((p) => p.slots.length === 1);

      const box = col.createDiv({ cls: "brewin-bikes-wheelslot" });
      const label = box.createDiv({ cls: "brewin-bikes-wheelslot-head" });
      label.createSpan({ cls: "brewin-bikes-wheelslot-name", text: def?.label ?? slot });
      const fit = label.createEl("button", { cls: "brewin-bikes-chip", text: singles.length ? "⇄" : "＋" });
      fit.setAttr("aria-label", singles.length ? `Replace the ${def?.label.toLowerCase()}` : `Fit a ${def?.label.toLowerCase()}`);
      fit.addEventListener("click", () => new PartPickerModal(ctx, build, slot, singles[0] ?? null).open());

      if (!singles.length) {
        const covered = all.length > 0;
        box.createDiv({
          cls: "brewin-bikes-hint",
          // Most wheelsets are recorded without separate hubs — that is a choice, not a gap.
          text: covered ? "covered by the pair above" : slot.endsWith("-hub") ? "not tracked separately" : "nothing recorded",
        });
        continue;
      }
      for (const part of singles) renderPartCard(box, ctx, build, part, wearOf(part, odoOf(build), today), { compact: true });
    }
  }

  const note = panel.createDiv({ cls: "brewin-bikes-muted brewin-bikes-wheelnote" });
  note.setText(
    `Fitting a pair writes one note covering both sides. When one wears out first, use “keep front only” to break the pair — the surviving side keeps its fitting date and its mileage. Hubs are optional: record them when their bearings are serviced on their own clock.`
  );
  if (ctx.settings.pressureOn) renderPressure(panel, ctx, build);
}

/** Label used on the pair chips elsewhere in the UI. */
export function pairLabel(slot: SlotId): string {
  const key = SLOT_BY_ID.get(slot)?.pair?.key;
  return key ? PAIR_SLOT[key].label : SLOT_BY_ID.get(slot)?.label ?? slot;
}
