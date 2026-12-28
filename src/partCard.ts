// One fitted part, drawn the same way wherever it appears — the slot panel and the wheels page
// both use this, so a tyre looks and behaves identically whichever route you reached it by.

import { doneNotice } from "./undoNotice";
import { Menu, setIcon } from "obsidian";
import { PAIR_SLOT, SLOT_BY_ID, SlotId } from "./slots";
import { Build, Part, TyreSetup, Wear } from "./types";
import { setupLabel } from "./wheelset";
import { day, km, ViewContext } from "./viewContext";
import { showMenuAt } from "./bar";
import { chip } from "./ui";
import { ServiceModal } from "./serviceModal";
import { StartClockModal } from "./startClockModal";
import { clockGap, explainWear, shade } from "./wear";
import { moneyText, partPerKm, perKmText } from "./history";
import { PriceModal } from "./priceModal";

export interface PartCardOptions {
  /** When this part sits in a pair, offering to break it needs to know which side to keep. */
  splitKeep?: SlotId;
  /** What Replace does; left out where the surrounding layout has its own. */
  replace?: () => void;
  /** Suppresses the make/model line where the surrounding layout already says it. */
  compact?: boolean;
}

export function renderPartCard(parent: HTMLElement, ctx: ViewContext, build: Build, part: Part, wear: Wear, opts: PartCardOptions = {}): void {
  const paired = part.slots.length > 1;
  const card = parent.createDiv({ cls: `brewin-bikes-part is-${shade(wear)}` });

  const title = card.createDiv({ cls: "brewin-bikes-part-title" });
  const link = title.createSpan({ cls: "brewin-bikes-link", text: part.title });
  link.addEventListener("click", () => ctx.open(part.path));
  if (paired) {
    const key = SLOT_BY_ID.get(part.slots[0])?.pair?.key;
    title.createSpan({ cls: "brewin-bikes-pairbadge", text: key ? PAIR_SLOT[key].label : "pair" });
  }
  if (part.setup) title.createSpan({ cls: `brewin-bikes-setup is-${part.setup}`, text: setupLabel(part.setup) });
  if (!opts.compact) {
    const made = [part.make, part.model].filter(Boolean).join(" ");
    if (made && made !== part.title) title.createSpan({ cls: "brewin-bikes-muted", text: made });
    if (part.spec) title.createSpan({ cls: "brewin-bikes-muted", text: part.spec });
  }

  const meta = card.createDiv({ cls: "brewin-bikes-part-meta" });
  meta.createSpan({ cls: `brewin-bikes-badge is-${shade(wear)}`, text: wear.summary });
  if (part.fittedOn) meta.createSpan({ cls: "brewin-bikes-muted", text: `fitted ${day(part.fittedOn)}` });
  if (wear.ridden !== null) meta.createSpan({ cls: "brewin-bikes-muted", text: `${km(wear.ridden)} on it` });
  if (ctx.settings.costsOn && part.price !== null) {
    const per = partPerKm(part, wear.ridden);
    meta.createSpan({ cls: "brewin-bikes-muted", text: `${moneyText(part.price, ctx.settings.currency)}${per !== null ? ` · ${perKmText(per, ctx.settings.currency)}` : ""}` });
  }

  if (wear.fraction !== null) {
    const bar = card.createDiv({ cls: "brewin-bikes-bar" });
    const fill = bar.createDiv({ cls: `brewin-bikes-bar-fill is-${wear.level}` });
    fill.style.width = `${Math.min(100, Math.round(wear.fraction * 100))}%`;
  }

  // "How is this worked out?": the clock behind the meter, in words, one tap away.
  const why = meta.createEl("button", { cls: "brewin-bikes-why", text: "How?" });
  why.setAttr("aria-expanded", "false");
  why.setAttr("aria-label", `How ${part.title}'s wear is worked out`);
  let box: HTMLElement | null = null;
  why.addEventListener("click", () => {
    if (box) {
      box.remove();
      box = null;
    } else {
      box = createDiv({ cls: "brewin-bikes-explain" });
      for (const line of explainWear(wear, day)) box.createEl("p", { text: line });
      meta.insertAdjacentElement("afterend", box);
    }
    why.setAttr("aria-expanded", String(!!box));
  });

  // The everyday action stays on the card; the rare and the destructive go in a menu. Four
  // buttons wrapped to three rows on a phone, with "worn out" — which takes the part off and stops
  // its clock — one slip away from "log service".
  const actions = card.createDiv({ cls: "brewin-bikes-part-actions" });
  chip(actions, "check", "Log service", () => new ServiceModal(ctx, part).open());

  const gap = clockGap(part);
  if (gap === "start" || gap === "date") {
    chip(actions, "timer", "When did it go on?", () => new StartClockModal(ctx, build, [part]).open(), "is-cta");
  } else if (opts.replace) chip(actions, "arrow-left-right", "Replace", opts.replace);

  const more = actions.createEl("button", { cls: "clickable-icon brewin-bikes-more", attr: { "aria-haspopup": "menu" } });
  setIcon(more, "more-horizontal");
  more.setAttr("aria-label", `More for ${part.title}`);
  more.addEventListener("click", (ev) => {
    const menu = new Menu();
    const replace = opts.replace;
    if (replace && (gap === "start" || gap === "date")) menu.addItem((i) => i.setTitle("Replace").setIcon("arrow-left-right").onClick(replace));
    if (paired && opts.splitKeep) {
      const keep = opts.splitKeep;
      const keepLabel = SLOT_BY_ID.get(keep)?.label ?? "this side";
      menu.addItem((i) =>
        i
          .setTitle(`Keep the ${keepLabel.toLowerCase()} only`)
          .setIcon("split")
          .onClick(() => void ctx.store.splitPair(part, keep).then(() => ctx.refresh()))
      );
    }
    // Tyres and wheels say how they hold air; the menu is where an existing note gets told.
    if (part.slots.some((s) => /-(tyre|wheel)$/.test(s))) {
      const choose = (setup: TyreSetup | null) => void ctx.store.setPartSetup(part, setup).then(() => ctx.refresh());
      menu.addItem((i) => i.setTitle("Tubeless").setIcon("droplet").setChecked(part.setup === "tubeless").onClick(() => choose("tubeless")));
      menu.addItem((i) => i.setTitle("Inner tubes").setIcon("circle-dot").setChecked(part.setup === "tubes").onClick(() => choose("tubes")));
      if (part.setup) menu.addItem((i) => i.setTitle("Setup not recorded").setIcon("circle-help").onClick(() => choose(null)));
      menu.addSeparator();
    }
    if (ctx.settings.costsOn) {
      menu.addItem((i) => i.setTitle(part.price === null ? "Add its price…" : "Change its price…").setIcon("coins").onClick(() => new PriceModal(ctx, part).open()));
      menu.addSeparator();
    }
    menu.addItem((i) =>
      i.setTitle(paired ? "Both to the shelf" : "Back to the shelf").setIcon("package").onClick(() => void takeOff(ctx, part, "spare"))
    );
    menu.addItem((i) =>
      i
        .setTitle(paired ? "Both worn out" : "Worn out")
        .setIcon("trash-2")
        .setWarning(true)
        .onClick(() => void takeOff(ctx, part, "retired"))
    );
    showMenuAt(menu, ev);
  });
}

/**
 * Takes a part off, with Undo. Taking it off clears its fitting odometer, so a slip used to lose the
 * part's wear clock for good; the notice puts everything back from the part as it was just read.
 */
async function takeOff(ctx: ViewContext, part: Part, status: "spare" | "retired"): Promise<void> {
  await ctx.store.removePart(part, status);
  ctx.refresh();
  doneNotice(ctx.store, status === "spare" ? `${part.title} is back on the shelf.` : `${part.title} retired.`, () => ctx.refresh());
}
