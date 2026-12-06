import { undoLast } from "./undoNotice";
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

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "diagram", label: "Bike", icon: "bike" },
  { id: "parts", label: "Parts", icon: "list" },
  { id: "service", label: "Service", icon: "wrench" },
  { id: "stock", label: "Shelf", icon: "package" },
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

    // ── Toolbar ────────────────────────────────────────────────────────────────
    const toolbar = root.createDiv({ cls: "brewin-bikes-toolbar" });
    const tabs = toolbar.createDiv({ cls: "brewin-bikes-tabs" });
    const dueCount = allDue(ctx.garage).length;
    if (this.tab === "stock" && !ctx.settings.shelfOn) this.tab = "diagram";
    for (const tab of TABS.filter((t) => t.id !== "stock" || ctx.settings.shelfOn)) {
      const button = tabs.createEl("button", { cls: "brewin-bikes-tab" + (this.tab === tab.id ? " is-on" : "") });
      const icon = button.createSpan({ cls: "brewin-bikes-tab-icon" });
      setIcon(icon, tab.icon);
      button.createSpan({ text: tab.label });
      if (tab.id === "service" && dueCount) button.createSpan({ cls: "brewin-bikes-tab-badge is-due", text: String(dueCount) });
      button.addEventListener("click", () => {
        this.tab = tab.id;
        this.render();
      });
    }

    // Undo, while there's something of this plugin's to undo.
    const label = ctx.store.undoLabel();
    if (label) {
      const undo = toolbar.createEl("button", { cls: "brewin-bikes-icon-btn brewin-bikes-undo" });
      setIcon(undo, "undo-2");
      undo.setAttr("aria-label", `Undo ${label}`);
      undo.addEventListener("click", () => void undoLast(ctx.store, () => this.render()));
    }

    // One "add" button: the toolbar used to be a second row on a phone, and its refresh button did
    // nothing the view does not already do on every edit.
    const add = toolbar.createEl("button", { cls: "brewin-bikes-icon-btn brewin-bikes-add" });
    setIcon(add, "plus");
    add.setAttr("aria-label", "Add or assign");
    add.addEventListener("click", (ev) => {
      const menu = new Menu();
      menu.addItem((i) => i.setTitle("New part").setIcon("package-plus").onClick(() => new PartModal(ctx, [], null).open()));
      // Fits to the bike in view when there is one; otherwise the notes go on the shelf.
      if (ctx.settings.wheelsetsOn) {
        menu.addItem((i) =>
          i
            .setTitle("New wheelset")
            .setIcon("circle-dashed")
            .onClick(() => new WheelsetModal(ctx, buildFor(ctx.garage, ctx.bike)).open())
        );
      }
      menu.addItem((i) => i.setTitle("New bike").setIcon("bike").onClick(() => new BikeModal(ctx, null, () => this.render()).open()));
      if (ctx.settings.ridesOn) {
        menu.addSeparator();
        menu.addItem((i) =>
          i
            .setTitle(ctx.garage.unclaimedRides.length ? `Assign rides (${ctx.garage.unclaimedRides.length} waiting)` : "Assign rides")
            .setIcon("mountain")
            .onClick(() => new RidesModal(ctx).open())
        );
      }
      menu.showAtMouseEvent(ev);
    });

    // ── Bike switcher ──────────────────────────────────────────────────────────
    if (ctx.garage.bikes.length > 1 && this.tab !== "service" && this.tab !== "stock") {
      const picker = root.createDiv({ cls: "brewin-bikes-switch" });
      for (const bike of ctx.garage.bikes) {
        const chip = picker.createEl("button", { cls: "brewin-bikes-bike" + (bike.title === this.bike ? " is-on" : ""), text: bike.title });
        chip.addEventListener("click", () => {
          this.bike = bike.title;
          this.diagram.slot = null;
          this.render();
        });
      }
      const edit = picker.createEl("button", { cls: "brewin-bikes-icon-btn", text: "✎" });
      edit.setAttr("aria-label", "Edit this bike");
      edit.addEventListener("click", () => {
        const bike = ctx.garage.bikes.find((b) => b.title === this.bike);
        if (bike) new BikeModal(ctx, bike, () => this.render()).open();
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
