// Under the drawing: what's been done to this bike and what it has cost. Parts' prices come from the
// garage; service lines are in the part notes' bodies, so they are read when the section is drawn.

import { setIcon } from "obsidian";
import { belongsTo, bikeHistory, costSummary, HistoryEvent, moneyText, parseServiceLog, perKmText, ServiceEntry } from "./history";
import { Build } from "./types";
import { day, km, ViewContext } from "./viewContext";

const SHOWN = 8;
const openBikes = new Set<string>();

export function renderHistory(root: HTMLElement, ctx: ViewContext, build: Build): void {
  const bike = build.bike.title;
  const section = root.createDiv({ cls: "brewin-bikes-history" });
  const head = section.createEl("h3", { text: "History & costs" });
  head.setAttr("id", "brewin-bikes-history");
  const summary = section.createDiv({ cls: "brewin-bikes-history-summary brewin-bikes-muted", text: "Reading the service logs…" });
  const list = section.createDiv({ cls: "brewin-bikes-history-list" });
  const parts = ctx.garage.parts.filter((p) => belongsTo(p, bike));
  void (async () => {
    const logs = new Map<string, ServiceEntry[]>();
    for (const p of parts) {
      const f = ctx.store.fileFor(p.path);
      if (f) logs.set(p.path, parseServiceLog(await ctx.app.vault.cachedRead(f)));
    }
    if (!section.isConnected) return;
    const events = bikeHistory(bike, parts, logs);
    const cost = costSummary(bike, parts, events, build.km);
    const cur = ctx.settings.currency;
    summary.empty();
    if (cost.total > 0) {
      const strong = summary.createSpan({ cls: "brewin-bikes-history-total", text: moneyText(cost.total, cur) });
      strong.setAttr("aria-label", "Spent on parts and service");
      summary.createSpan({
        text: ` on parts (${moneyText(cost.parts, cur)}) and service (${moneyText(cost.service, cur)})${cost.perKm !== null ? ` · ${perKmText(cost.perKm, cur)} over ${km(build.km)}` : ""}.`,
      });
    } else summary.setText("No costs recorded yet: add a part's price from its ⋯ menu, or a cost when logging a service.");
    if (cost.unpriced) summary.createDiv({ text: `${cost.unpriced} part${cost.unpriced === 1 ? " has" : "s have"} no price.` });
    drawEvents(list, ctx, events, bike);
  })();
}

function drawEvents(list: HTMLElement, ctx: ViewContext, events: HistoryEvent[], bike: string): void {
  list.empty();
  if (!events.length) {
    list.createDiv({ cls: "brewin-bikes-hint", text: "Nothing dated yet. Fitting a part or logging a service adds a line here." });
    return;
  }
  const all = openBikes.has(bike);
  const icon: Record<HistoryEvent["kind"], string> = { fitted: "plus-circle", removed: "minus-circle", service: "wrench" };
  for (const e of all ? events : events.slice(0, SHOWN)) {
    const row = list.createDiv({ cls: `brewin-bikes-history-row is-${e.kind}` });
    setIcon(row.createSpan({ cls: "brewin-bikes-history-icon" }), icon[e.kind]);
    const text = row.createDiv({ cls: "brewin-bikes-history-text" });
    const line = text.createDiv();
    const link = line.createSpan({ cls: "brewin-bikes-link", text: e.part.title });
    link.addEventListener("click", () => ctx.open(e.part.path));
    line.createSpan({ text: e.kind === "fitted" ? " fitted" : e.kind === "removed" ? " taken off" : ` · ${e.what}` });
    text.createDiv({ cls: "brewin-bikes-muted", text: day(e.date) });
    if (e.cost !== null) row.createSpan({ cls: "brewin-bikes-history-cost", text: moneyText(e.cost, ctx.settings.currency) });
  }
  if (events.length > SHOWN) {
    const more = list.createEl("button", { cls: "brewin-bikes-chip", text: all ? "Show fewer" : `Show all ${events.length}` });
    more.addEventListener("click", () => {
      if (all) openBikes.delete(bike);
      else openBikes.add(bike);
      drawEvents(list, ctx, events, bike);
    });
  }
}
