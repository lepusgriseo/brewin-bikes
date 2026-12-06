// The tyre-pressure helper on the wheels page: the rider's weight (kept in the plugin's settings on
// this device) and the bike's (`weight_kg:` on its note), the tyres' widths and setup from their
// notes, and a starting pressure for each wheel.

import { bikeSetup } from "./wheelset";
import { partWidth, pressurePlan } from "./pressure";
import { Build } from "./types";
import { ViewContext } from "./viewContext";

const DEFAULT_BIKE_KG = 10;

export function renderPressure(panel: HTMLElement, ctx: ViewContext, build: Build): void {
  const box = panel.createDiv({ cls: "brewin-bikes-pressure" });
  box.createDiv({ cls: "brewin-bikes-pressure-title", text: "Tyre pressure" });

  const tyre = (slot: "front-tyre" | "rear-tyre") => (build.bySlot.get(slot) ?? [])[0] ?? null;
  const front = tyre("front-tyre");
  const rear = tyre("rear-tyre");
  const frontMm = front ? partWidth(front) : null;
  const rearMm = rear ? partWidth(rear) : null;

  const inputs = box.createDiv({ cls: "brewin-bikes-pressure-inputs" });
  const number = (label: string, value: number | null, placeholder: string, save: (n: number | null) => Promise<void>) => {
    const wrap = inputs.createEl("label", { cls: "brewin-bikes-pressure-field" });
    wrap.createSpan({ text: label });
    const input = wrap.createEl("input", { type: "text", attr: { inputmode: "decimal", placeholder } });
    input.value = value === null ? "" : String(value);
    input.addEventListener("change", () => {
      const n = Number(input.value.replace(",", "."));
      void save(input.value.trim() && Number.isFinite(n) && n > 0 && n < 400 ? n : null);
    });
  };
  number("Rider kg", ctx.settings.riderKg, "75", async (n) => {
    ctx.settings.riderKg = n;
    await ctx.saveSettings();
  });
  number("Bike kg", build.bike.weightKg, String(DEFAULT_BIKE_KG), async (n) => {
    await ctx.store.setBikeWeight(build.bike, n);
    ctx.refresh();
  });

  if (!front && !rear) {
    box.createDiv({ cls: "brewin-bikes-muted", text: "No tyres recorded on this bike yet." });
    return;
  }
  if (ctx.settings.riderKg === null) {
    box.createDiv({ cls: "brewin-bikes-muted", text: "Put in your weight (kept in this plugin's settings, on this device) for a starting pressure." });
    return;
  }
  const setup = bikeSetup(build);
  const plan = pressurePlan({
    riderKg: ctx.settings.riderKg,
    bikeKg: build.bike.weightKg ?? DEFAULT_BIKE_KG,
    frontMm,
    rearMm,
    setup: setup.same ? setup.front : "mixed",
  });
  const grid = box.createDiv({ cls: "brewin-bikes-pressure-grid" });
  for (const [label, w, part] of [["Front", plan.front, front], ["Rear", plan.rear, rear]] as const) {
    const cell = grid.createDiv({ cls: "brewin-bikes-pressure-cell" });
    cell.createDiv({ cls: "brewin-bikes-muted", text: label });
    if (w) {
      cell.createDiv({ cls: "brewin-bikes-pressure-psi", text: `${w.psi} psi` });
      cell.createDiv({ cls: "brewin-bikes-muted", text: `${w.bar} bar · ${w.widthMm} mm · ${w.loadKg} kg on it` });
    } else {
      cell.createDiv({ cls: "brewin-bikes-pressure-psi is-missing", text: "—" });
      cell.createDiv({ cls: "brewin-bikes-muted", text: part ? `No width in ${part.title}: add it to its spec, e.g. 700x28c` : "No tyre recorded" });
    }
  }
  const notes = box.createEl("ul", { cls: "brewin-bikes-pressure-notes" });
  notes.createEl("li", { text: `A starting point: Berto's 15% tyre drop, 40% of the weight on the front${build.bike.weightKg === null ? `, the bike taken as ${DEFAULT_BIKE_KG} kg` : ""}.` });
  for (const n of plan.notes) notes.createEl("li", { text: n });
}
