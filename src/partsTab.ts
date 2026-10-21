// Everything fitted to the current bike, as a table. The diagram answers "what is on the stem";
// this answers "what is on the bike", which is the question asked when writing an insurance list
// or working out what to strip before selling.

import { buildFor, fittedParts, odoOf } from "./garage";
import { GROUP_LABELS, PAIR_SLOT, slotIdsFor, SLOT_BY_ID } from "./slots";
import { km, ViewContext } from "./viewContext";
import { setupLabel } from "./wheelset";
import { shade, wearOf } from "./wear";

export function renderParts(root: HTMLElement, ctx: ViewContext): void {
  const build = buildFor(ctx.garage, ctx.bike);
  if (!build) {
    root.createDiv({ cls: "brewin-bikes-hint", text: "No bike selected." });
    return;
  }

  // Ordered by this bike's own slots, so a fixed wheel doesn't leave gaps where mechs would be.
  const parts = fittedParts(build, slotIdsFor(build.bike.type));
  if (!parts.length) {
    root.createDiv({ cls: "brewin-bikes-hint", text: `Nothing recorded on ${build.bike.title} yet. Fit something from the diagram.` });
    return;
  }

  const today = ctx.store.today();
  // On a phone each row becomes a card (styles.css); the labels say what each line of it is.
  const table = root.createEl("table", { cls: "brewin-bikes-table brewin-bikes-parts-table" });
  const head = table.createEl("thead").createEl("tr");
  for (const label of ["Slot", "Part", "Spec", "Fitted", "Ridden", "Status"]) head.createEl("th", { text: label });

  const body = table.createEl("tbody");
  let group = "";
  for (const part of parts) {
    const def = part.slots.length ? SLOT_BY_ID.get(part.slots[0]) : undefined;
    if (def && def.group !== group) {
      group = def.group;
      const sep = body.createEl("tr", { cls: "brewin-bikes-group" });
      sep.createEl("td", { attr: { colspan: "6" }, text: GROUP_LABELS[def.group] });
    }

    const wear = wearOf(part, odoOf(build), today);
    const row = body.createEl("tr");
    // A pair is one row, labelled as the pair rather than as whichever half sorted first.
    const pairKey = part.slots.length > 1 ? def?.pair?.key : undefined;
    row.createEl("td", { cls: "brewin-bikes-muted brewin-bikes-cell-slot", text: pairKey ? PAIR_SLOT[pairKey].label : def?.label ?? part.rawSlot ?? "—" });

    const nameCell = row.createEl("td");
    const link = nameCell.createSpan({ cls: "brewin-bikes-link", text: part.title });
    link.addEventListener("click", () => ctx.open(part.path));
    const made = [part.make, part.model].filter(Boolean).join(" ");
    if (made && made !== part.title) nameCell.createDiv({ cls: "brewin-bikes-muted", text: made });

    const specCell = row.createEl("td", { cls: "brewin-bikes-muted brewin-bikes-cell-spec", text: part.spec ?? (part.setup ? "" : "—") });
    if (part.setup) specCell.createSpan({ cls: `brewin-bikes-setup is-${part.setup}`, text: setupLabel(part.setup) });
    row.createEl("td", { cls: "brewin-bikes-muted", text: part.fittedOn ?? "—", attr: { "data-label": "Fitted" } });
    row.createEl("td", { text: wear.ridden === null ? "—" : km(wear.ridden), attr: { "data-label": "Ridden" } });

    const statusCell = row.createEl("td", { cls: "brewin-bikes-cell-status" });
    statusCell.createSpan({ cls: `brewin-bikes-badge is-${shade(wear)}`, text: wear.summary });
    if (def) {
      const go = statusCell.createSpan({ cls: "brewin-bikes-link brewin-bikes-goto", text: "◎" });
      go.setAttr("aria-label", "Show on the diagram");
      go.addEventListener("click", () => ctx.focusSlot(build.bike.title, def.id));
    }
  }
}
