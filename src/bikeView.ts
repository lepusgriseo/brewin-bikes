import { undoLast } from "./undoNotice";
import { MoreItem, addBtn, moreBtn, showMenuAt, viewBar } from "./bar";
import { ItemView, Menu, setIcon, TFile, WorkspaceLeaf } from "obsidian";
import { allDue, buildFor } from "./garage";
import { DiagramState, renderDiagram } from "./diagramTab";
import { renderParts } from "./partsTab";
import { renderService } from "./serviceTab";
import { renderStock } from "./stockTab";
import { slotFromText } from "./slots";
import { ViewContext } from "./viewContext";
import { BikeModal } from "./bikeModal";
import { PartModal } from "./partModal";
import { RidesModal } from "./ridesModal";
import { WheelsetModal } from "./wheelsetModal";
import type BrewinBikesPlugin from "./main";

export const BIKES_VIEW_TYPE = "brewin-bikes";

type Tab = "diagram" | "parts" | "service" | "stock";

const TABS: { id: Tab; label: string }[] = [
  { id: "diagram", label: "Bike" },
  { id: "parts", label: "Parts" },
  { id: "service", label: "Service" },
  { id: "stock", label: "Shelf" },
];

export class BikesView extends ItemView {
  private tab: Tab = "diagram";
  /** Kept across renders, so a vault change doesn't close the open slot. */
  private diagram: DiagramState = { slot: null };
  private bike: string | null = null;

  constructor(leaf: WorkspaceLeaf, private plugin: BrewinBikesPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return BIKES_VIEW_TYPE;
  }
  getDisplayText(): string {
    return "Bikes";
  }
  getIcon(): string {
    return "bike";
  }

  async onOpen(): Promise<void> {
    this.render();
  }

  /** The view owns the context the modal needs, so the command asks it to do the opening. */
  openRides(): void {
    new RidesModal(this.context()).open();
  }

  private context(): ViewContext {
    const garage = this.plugin.store.garage();
    // Fall back to the first bike whenever the remembered one has gone or was never set.
    if (!this.bike || !garage.bikes.some((b) => b.title === this.bike)) {
      this.bike = this.plugin.settings.defaultBike && garage.bikes.some((b) => b.title === this.plugin.settings.defaultBike)
        ? this.plugin.settings.defaultBike
        : garage.bikes[0]?.title ?? null;
    }
    return {
      app: this.app,
      store: this.plugin.store,
      settings: this.plugin.settings,
      garage,
      bike: this.bike,
      open: (path: string) => {
        const file = this.app.vault.getAbstractFileByPath(path);
        if (file instanceof TFile) void this.app.workspace.getLeaf(false).openFile(file);
      },
      refresh: () => this.render(),
      saveSettings: () => this.plugin.saveSettings(),
      selectBike: (title: string) => {
        this.bike = title;
        this.render();
      },
      focusSlot: (bike: string, slot: string) => {
        this.bike = bike;
        this.diagram.slot = slotFromText(slot);
        this.tab = "diagram";
        this.revealSlot = true;
        this.render();
      },
      showService: () => {
        this.tab = "service";
        this.render();
      },
      revealSlot: () => {
        this.revealSlot = true;
      },
    };
  }

  render(): void {
    const root = this.contentEl;
    // A redraw follows every tap and every edit to a bike, part or ride; starting again from the
    // top each time meant scrolling back down to whatever was just tapped. The body is what scrolls
    // (the view itself is fixed), and it is rebuilt, so its position is carried across by tab.
    const before = root.querySelector<HTMLElement>(".brewin-bikes-body");
    if (before) this.scrollByTab.set(this.tab, before.scrollTop);
    root.empty();
    root.addClass("brewin-bikes");
    const ctx = this.context();
    this.draw(root, ctx);
    const after = root.querySelector<HTMLElement>(".brewin-bikes-body");
    if (after) after.scrollTop = this.scrollByTab.get(this.tab) ?? 0;
    this.revealPending();
  }

  /** A slot chosen from a pin or another tab: bring its row into view once it exists. */
  private revealSlot = false;
  /** Each tab keeps its own scroll position. */
  private scrollByTab = new Map<Tab, number>();

  private revealPending(): void {
    if (!this.revealSlot) return;
    this.revealSlot = false;
    const row = this.contentEl.querySelector(".brewin-bikes-slotrow.is-open");
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  private draw(root: HTMLElement, ctx: ViewContext): void {

    const dueCount = allDue(ctx.garage).length;
    if (this.tab === "stock" && !ctx.settings.shelfOn) this.tab = "diagram";
    // Service and Shelf are about every bike; Bike and Parts are about one, whose name is the title.
    const one = this.tab === "diagram" || this.tab === "parts";
    const bike = ctx.garage.bikes.find((b) => b.title === this.bike) ?? null;

    // ── The bar ────────────────────────────────────────────────────────────────
    const bar = viewBar(root, one && bike ? bike.title : "Bikes");
    if (one && bike && ctx.garage.bikes.length > 1) {
      const title = bar.firstElementChild as HTMLElement;
      title.empty();
      const pick = title.createEl("button", { cls: "clickable-icon brewin-bikes-pick", attr: { "aria-label": `${bike.title}. Choose another bike`, "aria-haspopup": "menu" } });
      pick.createSpan({ cls: "brewin-bikes-pick-name", text: bike.title });
      setIcon(pick.createSpan({ cls: "brewin-bikes-pick-icon" }), "chevron-down");
      pick.addEventListener("click", (e) => {
        const menu = new Menu();
        for (const b of ctx.garage.bikes) {
          menu.addItem((i) =>
            i
              .setTitle(b.title)
              .setIcon("bike")
              .setChecked(b.title === this.bike)
              .onClick(() => {
                this.bike = b.title;
                this.diagram.slot = null;
                this.diagram.zoom = null;
                this.render();
              })
          );
        }
        showMenuAt(menu, e);
      });
    }
    const undo = ctx.store.undoLabel();
    const waiting = ctx.garage.unclaimedRides.length;
    const more: MoreItem[] = [
      ...(undo ? [{ title: `Undo ${undo}`, icon: "undo-2", run: () => void undoLast(ctx.store, () => this.render()) }] : []),
      ...(one && bike ? [{ title: `Edit ${bike.title}`, icon: "pencil", run: () => new BikeModal(ctx, bike, () => this.render()).open() }] : []),
      ...(ctx.settings.ridesOn ? [{ title: waiting ? `Assign rides (${waiting} waiting)` : "Assign rides", icon: "mountain", run: () => new RidesModal(ctx).open() }] : []),
    ];
    if (more.length) moreBtn(bar, "More for Bikes", () => more);
    addBtn(bar, "Add a part, wheelset or bike", (ev) => {
      const menu = new Menu();
      menu.addItem((i) => i.setTitle("New part").setIcon("package-plus").onClick(() => new PartModal(ctx, [], null).open()));
      // Fits to the bike in view when there is one; otherwise the notes go on the shelf.
      if (ctx.settings.wheelsetsOn) menu.addItem((i) => i.setTitle("New wheelset").setIcon("circle-dashed").onClick(() => new WheelsetModal(ctx, buildFor(ctx.garage, ctx.bike)).open()));
      menu.addItem((i) => i.setTitle("New bike").setIcon("bike").onClick(() => new BikeModal(ctx, null, () => this.render()).open()));
      showMenuAt(menu, ev);
    });

    const tabs = root.createDiv({ cls: "brewin-bikes-tabs", attr: { role: "tablist" } });
    for (const tab of TABS.filter((t) => t.id !== "stock" || ctx.settings.shelfOn)) {
      const button = tabs.createEl("button", { cls: "brewin-bikes-tab" + (this.tab === tab.id ? " is-on" : ""), attr: { role: "tab", "aria-selected": String(this.tab === tab.id) } });
      button.createSpan({ text: tab.label });
      if (tab.id === "service" && dueCount) button.createSpan({ cls: "brewin-bikes-tab-badge", text: String(dueCount) });
      button.addEventListener("click", () => {
        this.tab = tab.id;
        this.render();
      });
    }

    // ── Body ───────────────────────────────────────────────────────────────────
    const body = root.createDiv({ cls: `brewin-bikes-body is-${this.tab}` });
    switch (this.tab) {
      case "diagram":
        renderDiagram(body, ctx, this.diagram);
        break;
      case "parts":
        renderParts(body, ctx);
        break;
      case "service":
        renderService(body, ctx);
        break;
      case "stock":
        renderStock(body, ctx);
        break;
    }
  }
}
