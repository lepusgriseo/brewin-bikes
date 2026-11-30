// The bike drawing, and the list of its parts underneath.
//
// Pins rather than hit-testing the tubes themselves: a seatpost is eight pixels wide and a chain is
// three, and clicking either reliably is miserable. A pin also has somewhere to put a colour, which
// is what turns the drawing from a picture into a status display.
//
// On a phone the whole drawing is about 370 pixels wide, so a pin is a dot a few pixels across with
// its neighbours a finger's width away. The list under it is the dependable way in — one row per
// slot, tap to open it in place — and a pin opens the same row.

import { setIcon } from "obsidian";
import { buildFor, odoOf, slotCoverage } from "./garage";
import {
  artFor,
  BIKE_TYPE_BY_ID,
  BIKE_VIEWBOX,
  GROUP_LABELS,
  isWheelsetSlot,
  SlotDef,
  SlotGroup,
  slotsFor,
  SLOT_BY_ID,
  SlotId,
  WHEELSET_SLOTS,
} from "./slots";
import { Build, Part, Wear } from "./types";
import { km, ViewContext } from "./viewContext";
import { byUrgency, clockGap, shade, wearOf } from "./wear";
import { PartPickerModal } from "./partPickerModal";
import { RidesModal } from "./ridesModal";
import { BikeModal } from "./bikeModal";
import { StartClockModal } from "./startClockModal";
import { renderPartCard } from "./partCard";
import { renderWheelset } from "./wheelsetPanel";
import { bikeSetup, setupLabel } from "./wheelset";

export interface DiagramState {
  slot: SlotId | null;
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svg<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = activeDocument.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  parent.appendChild(el);
  return el;
}

/** One word for how a slot is doing, which is also its CSS modifier. */
type SlotState = "empty" | "fresh" | "worn" | "due" | "overdue" | "unknown" | "steady";

function stateOf(parts: Part[], build: Build, today: string): SlotState {
  if (!parts.length) return "empty";
  const levels = parts.map((p) => shade(wearOf(p, odoOf(build), today)));
  if (levels.includes("overdue")) return "overdue";
  if (levels.includes("due")) return "due";
  if (levels.includes("worn")) return "worn";
  if (levels.includes("fresh")) return "fresh";
  // Waiting for a start date is worth a colour; having no schedule is not.
  return levels.includes("unknown") ? "unknown" : "steady";
}

/** The parts in a slot — for any wheel or tyre slot, everything on either wheel, each note once. */
function partsIn(build: Build, slot: SlotId): Part[] {
  const ids = isWheelsetSlot(slot) ? WHEELSET_SLOTS : [slot];
  const seen = new Set<string>();
  const out: Part[] = [];
  for (const id of ids) for (const part of build.bySlot.get(id) ?? []) if (!seen.has(part.path)) {
    seen.add(part.path);
    out.push(part);
  }
  return out;
}

/** Whether `slot` is open, counting the four wheel slots as one. */
function isOpen(state: DiagramState, slot: SlotId): boolean {
  return state.slot !== null && (state.slot === slot || (isWheelsetSlot(slot) && isWheelsetSlot(state.slot)));
}

export function renderDiagram(body: HTMLElement, ctx: ViewContext, state: DiagramState): void {
  const build = buildFor(ctx.garage, ctx.bike);
  // A wrapper the body's container query can lay out: a container cannot restyle itself.
  const root = body.createDiv({ cls: "brewin-bikes-diagram" });
  if (!build) {
    const empty = root.createDiv({ cls: "brewin-bikes-empty" });
    empty.createEl("p", { text: "No bikes yet." });
    empty.createEl("button", { cls: "brewin-bikes-chip", text: "＋ Add your first bike" }).addEventListener("click", () => {
      new BikeModal(ctx, null, () => ctx.refresh()).open();
    });
    return;
  }

  renderSummary(root, ctx, build);

  const today = ctx.store.today();
  const choose = (slot: SlotId) => {
    state.slot = isOpen(state, slot) ? null : slot;
    ctx.revealSlot();
    ctx.refresh();
  };

  const wrap = root.createDiv({ cls: "brewin-bikes-canvas" });
  const el = svg(wrap, "svg", { viewBox: BIKE_VIEWBOX, class: "brewin-bikes-svg", preserveAspectRatio: "xMidYMid meet" });

  for (const art of artFor(build.bike.type)) {
    const cls = `brewin-bikes-art is-${art.role}`;
    if (art.kind === "line") {
      svg(el, "line", { x1: art.x1, y1: art.y1, x2: art.x2, y2: art.y2, "stroke-width": art.w, class: cls, "stroke-linecap": "round" });
    } else if (art.kind === "circle") {
      svg(el, "circle", { cx: art.cx, cy: art.cy, r: art.r, "stroke-width": art.w, class: cls, fill: "none" });
    } else {
      svg(el, "path", { d: art.d, "stroke-width": art.w, class: cls, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" });
    }
  }

  for (const slot of slotsFor(build.bike.type)) {
    const parts = build.bySlot.get(slot.id) ?? [];
    const slotState = stateOf(parts, build, today);
    // All four wheel pins light up together: they open one row, so they read as one control.
    const selected = isOpen(state, slot.id);
    if (slot.leader) {
      svg(el, "line", {
        x1: slot.pin.x,
        y1: slot.pin.y,
        x2: slot.leader.x,
        y2: slot.leader.y,
        class: "brewin-bikes-leader",
        "stroke-width": 2,
      });
    }
    const group = svg(el, "g", { class: `brewin-bikes-pin is-${slotState}` + (selected ? " is-selected" : ""), role: "button", tabindex: 0 });
    // An invisible disc around each pin, so a finger does not have to land on the dot itself.
    svg(group, "circle", { cx: slot.pin.x, cy: slot.pin.y, r: 26, class: "brewin-bikes-pin-hit" });
    svg(group, "circle", { cx: slot.pin.x, cy: slot.pin.y, r: selected ? 17 : 13, class: "brewin-bikes-pin-dot" });
    if (parts.length > 1) {
      svg(group, "text", { x: slot.pin.x, y: slot.pin.y + 5, class: "brewin-bikes-pin-count", "text-anchor": "middle" }).textContent = String(parts.length);
    }
    const title = svg(group, "title", {});
    title.textContent = parts.length ? `${slot.label} — ${parts.map((p) => p.title).join(", ")}` : `${slot.label} — empty`;

    group.addEventListener("click", () => choose(slot.id));
    group.addEventListener("keydown", (ev) => {
      const key = (ev as KeyboardEvent).key;
      if (key === "Enter" || key === " ") {
        ev.preventDefault();
        choose(slot.id);
      }
    });
  }

  renderWarnings(root, ctx, build);
  renderSlotList(root, ctx, build, state, choose);
}

function renderSummary(root: HTMLElement, ctx: ViewContext, build: Build): void {
  const bar = root.createDiv({ cls: "brewin-bikes-summary" });

  const odo = bar.createDiv({ cls: "brewin-bikes-odo" });
  odo.createSpan({ cls: "brewin-bikes-odo-value", text: km(build.km) });
  const detail = build.bike.baseKm > 0 ? `${km(build.bike.baseKm)} before tracking + ${build.rides.length} ride${build.rides.length === 1 ? "" : "s"}` : `${build.rides.length} ride${build.rides.length === 1 ? "" : "s"}`;
  odo.createSpan({ cls: "brewin-bikes-odo-detail", text: detail });

  const typeDef = BIKE_TYPE_BY_ID.get(build.bike.type);
  if (typeDef && build.bike.type !== "geared") {
    const chip = bar.createDiv({ cls: "brewin-bikes-typechip" });
    chip.setText(typeDef.label);
    chip.setAttr("aria-label", typeDef.description);
  }

  const coverage = slotCoverage(build);
  const stat = (label: string, value: string, cls = "") => {
    const box = bar.createDiv({ cls: "brewin-bikes-stat" + (cls ? " " + cls : "") });
    box.createSpan({ cls: "brewin-bikes-stat-value", text: value });
    box.createSpan({ cls: "brewin-bikes-stat-label", text: label });
  };
  stat("slots filled", `${coverage.filled}/${coverage.total}`);
  const due = build.wear.filter((w) => w.level === "due" || w.level === "overdue").length;
  stat("need attention", String(due), due ? "is-due" : "");

  // The nag that keeps every odometer in this plugin worth trusting.
  if (ctx.garage.unclaimedRides.length) {
    const nag = bar.createEl("button", { cls: "brewin-bikes-nag" });
    const icon = nag.createSpan({ cls: "brewin-bikes-nag-icon" });
    setIcon(icon, "alert-circle");
    nag.createSpan({ text: `${ctx.garage.unclaimedRides.length} ride${ctx.garage.unclaimedRides.length === 1 ? "" : "s"} not on any bike — assign` });
    nag.addEventListener("click", () => new RidesModal(ctx).open());
  }

  // Parts with a schedule but no starting point: their clocks cannot run until someone says when
  // they went on. One button for the lot, because they usually all went on together.
  const waiting = build.wear.filter((w) => {
    const gap = clockGap(w.part);
    return gap === "start" || gap === "date";
  });
  if (waiting.length) {
    const prompt = bar.createEl("button", { cls: "brewin-bikes-nag is-clock" });
    setIcon(prompt.createSpan({ cls: "brewin-bikes-nag-icon" }), "timer");
    prompt.createSpan({ text: `${waiting.length} part${waiting.length === 1 ? "" : "s"} can't be tracked yet — set when ${waiting.length === 1 ? "it" : "they"} went on` });
    prompt.addEventListener("click", () => new StartClockModal(ctx, build, waiting.map((w) => w.part)).open());
  }
}

/** Fitted parts the drawing has nowhere to put. Said rather than hidden. */
function renderWarnings(root: HTMLElement, ctx: ViewContext, build: Build): void {
  if (build.offType.length) {
    const typeDef = BIKE_TYPE_BY_ID.get(build.bike.type);
    const warn = root.createDiv({ cls: "brewin-bikes-unplaced" });
    warn.createSpan({
      text: `${build.offType.length} fitted part${build.offType.length === 1 ? "" : "s"} that a ${(typeDef?.label ?? build.bike.type).toLowerCase()} bike has no slot for: `,
    });
    for (const part of build.offType) {
      const link = warn.createSpan({ cls: "brewin-bikes-link", text: `${part.title} (${part.rawSlot ?? "?"})` });
      link.addEventListener("click", () => ctx.open(part.path));
    }
    warn.createDiv({ cls: "brewin-bikes-muted", text: "Either the part or the bike's drivetrain is wrong — nothing has been removed." });
  }

  if (build.unplaced.length) {
    const warn = root.createDiv({ cls: "brewin-bikes-unplaced" });
    warn.createSpan({ text: `${build.unplaced.length} fitted part${build.unplaced.length === 1 ? "" : "s"} with an unrecognised slot: ` });
    for (const part of build.unplaced) {
      const link = warn.createSpan({ cls: "brewin-bikes-link", text: `${part.title} (${part.rawSlot ?? "no slot"})` });
      link.addEventListener("click", () => ctx.open(part.path));
    }
  }
}

/** The short status a row has room for: the first clock, or what is missing. Nothing for a frame. */
function rowStatus(wear: Wear): string | null {
  if (wear.level !== "unknown") {
    // The first clock only, without the "(0 km ridden)" aside: a row has room for one fact.
    const text = wear.summary.replace(/ \(.*\)$/, "").replace(/^Overdue — /, "overdue · ");
    return text.split(" · ").slice(0, wear.level === "overdue" ? 2 : 1).join(" ");
  }
  const gap = clockGap(wear.part);
  return gap === "schedule" ? null : wear.summary;
}

/**
 * One row per slot, grouped as the drawing is, the four wheel slots as a single "Wheels & tyres"
 * row because they open one page. Tapping a row opens it in place.
 */
function renderSlotList(root: HTMLElement, ctx: ViewContext, build: Build, state: DiagramState, choose: (slot: SlotId) => void): void {
  const today = ctx.store.today();
  const slots = slotsFor(build.bike.type);
  const list = root.createDiv({ cls: "brewin-bikes-slotlist" });
  if (!build.bySlot.size) {
    list.createDiv({ cls: "brewin-bikes-hint", text: `Nothing recorded on ${build.bike.title} yet. Open a slot to fit a part.` });
  }

  for (const group of Object.keys(GROUP_LABELS) as SlotGroup[]) {
    const inGroup = slots.filter((s) => s.group === group);
    if (!inGroup.length) continue;
    list.createDiv({ cls: "brewin-bikes-slotgroup", text: GROUP_LABELS[group] });
    let wheels = false;
    for (const slot of inGroup) {
      if (isWheelsetSlot(slot.id)) {
        if (wheels) continue;
        wheels = true;
      }
      renderSlotRow(list, ctx, build, state, slot, today, choose);
    }
  }
}

function renderSlotRow(
  list: HTMLElement,
  ctx: ViewContext,
  build: Build,
  state: DiagramState,
  slot: SlotDef,
  today: string,
  choose: (slot: SlotId) => void
): void {
  const parts = partsIn(build, slot.id);
  const open = isOpen(state, slot.id);
  const wheels = isWheelsetSlot(slot.id);
  const row = list.createDiv({ cls: "brewin-bikes-slotrow" + (open ? " is-open" : "") });

  const head = row.createDiv({ cls: "brewin-bikes-slotrow-head", attr: { role: "button", tabindex: "0", "aria-expanded": String(open) } });
  head.createSpan({ cls: `brewin-bikes-slotdot is-${stateOf(parts, build, today)}` });
  const text = head.createDiv({ cls: "brewin-bikes-slotrow-text" });
  // The wheels row carries how the bike holds its air, when both wheels agree and it is recorded.
  const setup = wheels ? bikeSetup(build) : null;
  const setupNote = setup && setup.same && setup.front && setup.front !== "mixed" ? ` · ${setupLabel(setup.front).toLowerCase()}` : "";
  text.createDiv({ cls: "brewin-bikes-slotrow-label", text: wheels ? `Wheels, hubs & tyres${setupNote}` : slot.label });
  text.createDiv({ cls: "brewin-bikes-slotrow-part", text: parts.length ? parts.map((p) => p.title).join(" · ") : "empty" });
  const worst = parts.map((p) => wearOf(p, odoOf(build), today)).sort(byUrgency)[0];
  const status = worst ? rowStatus(worst) : null;
  if (status) head.createSpan({ cls: `brewin-bikes-badge is-${shade(worst)}`, text: status });
  setIcon(head.createSpan({ cls: "brewin-bikes-slotrow-chevron" }), open ? "chevron-up" : "chevron-down");
  head.addEventListener("click", () => choose(slot.id));
  head.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      choose(slot.id);
    }
  });

  if (!open) return;
  const body = row.createDiv({ cls: "brewin-bikes-slotrow-body" });
  // Either wheel or either tyre opens the wheels page rather than a single slot: a wheelset is
  // the unit that gets bought and fitted, and a pair of tyres is one job, not two.
  if (wheels) {
    renderWheelset(body, ctx, build);
    return;
  }

  const def = SLOT_BY_ID.get(slot.id);
  if (!def) return;
  const fit = body.createEl("button", { cls: "brewin-bikes-chip brewin-bikes-fit", text: parts.length ? "⇄ Replace" : "＋ Fit a part" });
  fit.addEventListener("click", () => new PartPickerModal(ctx, build, def.id, parts[0] ?? null).open());

  if (!parts.length) {
    body.createDiv({ cls: "brewin-bikes-hint", text: `Nothing recorded in this slot. Fit an existing part note, or create one.` });
    return;
  }
  for (const part of parts) {
    const pairedElsewhere = part.slots.find((s) => s !== slot.id);
    renderPartCard(body, ctx, build, part, wearOf(part, odoOf(build), today), { splitKeep: pairedElsewhere ? slot.id : undefined });
  }
}
