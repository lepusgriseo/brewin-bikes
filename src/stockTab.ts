// The shelf: what is in the box, and what is about to be needed and is not.
//
// The useful question is not "how many chains do I own" but "is there a chain here for the bike
// that is about to need one", so consumable slots are listed whether or not any spares exist —
// a kind with zero spares is exactly the row worth seeing.

import { odoOf } from "./garage";
import { hasSlot, SLOTS, SLOT_BY_ID, SlotId } from "./slots";
import { Part } from "./types";
import { ViewContext } from "./viewContext";
import { PartModal } from "./partModal";
import { wearOf } from "./wear";

interface StockRow {
  slot: SlotId;
  label: string;
  spares: Part[];
  count: number;
  /** Bikes whose part in this slot is due or overdue — the reason to care about the count. */
  wanting: string[];
}

function rowsFor(ctx: ViewContext): StockRow[] {
  const today = ctx.store.today();
  const rows: StockRow[] = [];

  // Only consumables some bike in the garage actually has. A shed of fixed-wheel bikes has no
  // business being asked whether it has a spare cassette.
  const live = ctx.garage.bikes.filter((b) => b.status !== "retired");
  for (const def of SLOTS) {
    if (!def.consumable) continue;
    if (live.length && !live.some((b) => hasSlot(b.type, def.id))) continue;
    const spares = ctx.garage.stock.filter((p) => p.slots.includes(def.id));
    const count = spares.reduce((n, p) => n + p.quantity, 0);

    const wanting: string[] = [];
    for (const build of ctx.garage.builds) {
      const fitted = build.bySlot.get(def.id) ?? [];
      const needs = fitted.some((p) => {
        const level = wearOf(p, odoOf(build), today).level;
        return level === "due" || level === "overdue";
      });
      if (needs) wanting.push(build.bike.title);
    }
    rows.push({ slot: def.id, label: def.label, spares, count, wanting });
  }

  // Most urgent first: something wanted with nothing on the shelf is the top of the shopping list.
  return rows.sort((a, b) => {
    const score = (r: StockRow) => (r.wanting.length && r.count === 0 ? 0 : r.wanting.length ? 1 : r.count === 0 ? 2 : 3);
    if (score(a) !== score(b)) return score(a) - score(b);
    return a.label.localeCompare(b.label);
  });
}

export function renderStock(root: HTMLElement, ctx: ViewContext): void {
  const rows = rowsFor(ctx);

  const head = root.createDiv({ cls: "brewin-bikes-stock-head" });
  const shortlist = rows.filter((r) => r.wanting.length && r.count === 0);
  head.createSpan({
    cls: shortlist.length ? "brewin-bikes-badge is-overdue" : "brewin-bikes-badge is-fresh",
    text: shortlist.length ? `${shortlist.length} to buy` : "Nothing needed",
  });
  head.createEl("button", { cls: "brewin-bikes-chip", text: "＋ Add a spare" }).addEventListener("click", () => new PartModal(ctx, [], null).open());

  const table = root.createEl("table", { cls: "brewin-bikes-table" });
  const hrow = table.createEl("thead").createEl("tr");
  for (const label of ["Consumable", "On the shelf", "What's waiting on it", "Spares"]) hrow.createEl("th", { text: label });

  const body = table.createEl("tbody");
  for (const row of rows) {
    const low = row.count <= ctx.settings.lowStock;
    const urgent = row.wanting.length > 0 && row.count === 0;
    const tr = body.createEl("tr", { cls: urgent ? "brewin-bikes-row-urgent" : "" });

    tr.createEl("td", { text: row.label });

    const countCell = tr.createEl("td");
    // Amber only when a bike is about to want one: an empty box nothing is waiting on is not news,
    // and eight orange zeros under "Nothing needed" read as eight problems.
    const level = urgent ? "overdue" : low && row.wanting.length ? "due" : row.count ? "fresh" : "none";
    countCell.createSpan({ cls: `brewin-bikes-badge is-${level}`, text: String(row.count) });

    const wantCell = tr.createEl("td", { cls: "brewin-bikes-muted" });
    wantCell.setText(row.wanting.length ? row.wanting.join(", ") : "—");

    const sparesCell = tr.createEl("td");
    if (!row.spares.length) {
      sparesCell.createSpan({ cls: "brewin-bikes-muted", text: "—" });
    } else {
      for (const spare of row.spares) {
        const chip = sparesCell.createDiv({ cls: "brewin-bikes-spare" });
        const link = chip.createSpan({ cls: "brewin-bikes-link", text: spare.title });
        link.addEventListener("click", () => ctx.open(spare.path));
        if (spare.quantity > 1) chip.createSpan({ cls: "brewin-bikes-qty", text: `×${spare.quantity}` });
        if (spare.status === "worn") chip.createSpan({ cls: "brewin-bikes-muted", text: "worn" });
      }
    }
  }

  // Non-consumable spares still deserve somewhere to live, or they vanish from the vault's view.
  const other = ctx.garage.stock.filter((p) => !p.slots.length || !p.slots.some((s) => SLOT_BY_ID.get(s)?.consumable));
  if (other.length) {
    const box = root.createDiv({ cls: "brewin-bikes-untracked" });
    box.createEl("h4", { text: `Other spares (${other.length})` });
    for (const part of other) {
      const line = box.createDiv({ cls: "brewin-bikes-untracked-row" });
      const link = line.createSpan({ cls: "brewin-bikes-link", text: part.title });
      link.addEventListener("click", () => ctx.open(part.path));
      const def = part.slots.length ? SLOT_BY_ID.get(part.slots[0]) : undefined;
      line.createSpan({ cls: "brewin-bikes-muted", text: def?.label ?? part.rawSlot ?? "no slot" });
    }
  }
}
