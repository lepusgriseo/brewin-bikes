import { undoLast } from "./undoNotice";
import { makeDueTasks } from "./wearTask";
import { getAllTags, Notice, Plugin, TAbstractFile, TFile, WorkspaceLeaf } from "obsidian";
import { BrewinBikesSettings, BrewinBikesSettingTab, migrateSettings } from "./settings";
import { BikeStore } from "./bikeStore";
import { BIKES_VIEW_TYPE, BikesView } from "./bikeView";
import { allDue } from "./garage";
import { hasTag } from "./parse";

export default class BrewinBikesPlugin extends Plugin {
  settings!: BrewinBikesSettings;
  store!: BikeStore;
  private refreshQueued = false;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.store = new BikeStore(this.app, this.settings);

    this.registerView(BIKES_VIEW_TYPE, (leaf: WorkspaceLeaf) => new BikesView(leaf, this));
    this.addRibbonIcon("bike", "Brewin: Bikes", () => void this.activate());

    this.addCommand({ id: "open", name: "Open bikes", callback: () => void this.activate() });

    this.addCommand({
      id: "due",
      name: "What needs doing",
      callback: () => {
        const due = allDue(this.store.garage());
        const overdue = due.filter((d) => d.wear.level === "overdue").length;
        new Notice(
          due.length === 0
            ? "Bikes: nothing due."
            : `Bikes: ${due.length} item${due.length === 1 ? "" : "s"} due${overdue ? `, ${overdue} overdue` : ""}.`
        );
        void this.activate();
      },
    });

    this.addCommand({
      id: "claim-rides",
      name: "Assign rides to a bike",
      checkCallback: (checking) => {
        if (!this.settings.ridesOn) return false;
        if (!checking) void this.activate().then(() => this.openRides());
        return true;
      },
    });

    this.addCommand({
      id: "adopt-part",
      name: "Mark this note as a part",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const ok = !!file && file.extension === "md";
        if (ok && !checking) {
          void this.store.adoptNote(file.path, "part").then(() => {
            new Notice(`${file.basename} is now a part.`);
            this.refreshViews();
          });
        }
        return ok;
      },
    });

    this.addCommand({
      id: "adopt-bike",
      name: "Mark this note as a bike",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const ok = !!file && file.extension === "md";
        if (ok && !checking) {
          void this.store.adoptNote(file.path, "bike").then(() => {
            new Notice(`${file.basename} is now a bike.`);
            this.refreshViews();
          });
        }
        return ok;
      },
    });

    this.addCommand({
      id: "undo",
      name: "Undo the last change",
      checkCallback: (checking) => {
        if (!this.store.undoLabel()) return false;
        if (!checking) void undoLast(this.store, () => this.refreshViews());
        return true;
      },
    });
    // The toolbar's Undo button comes and goes with the stack.
    this.store.onUndoChange(() => this.queueRefresh());

    this.addSettingTab(new BrewinBikesSettingTab(this.app, this));

    // Only a bike, part or ride note moves the diagram. Every other edit in the vault used to
    // rebuild the garage — reading every note three times — and redraw the view, losing its scroll.
    const onChange = (file: TAbstractFile, oldPath?: string) => {
      if (!this.isOurs(file) && !(oldPath && this.store.knows(oldPath))) return;
      this.store.invalidate();
      this.queueRefresh();
    };
    this.registerEvent(this.app.metadataCache.on("changed", (file) => onChange(file)));
    this.registerEvent(this.app.vault.on("create", (file) => onChange(file)));
    this.registerEvent(this.app.vault.on("delete", (file) => onChange(file)));
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => onChange(file, oldPath)));
  }

  /**
   * Whether a note is a bike, a part or a ride — by folder, by tag (they can live anywhere), or
   * because it was one when last read and has just stopped being one.
   */
  private isOurs(file: TAbstractFile): boolean {
    const s = this.settings;
    const path = file.path;
    const inside = (folder: string) => {
      const root = folder.replace(/\/+$/, "");
      return root !== "" && (path === root + ".md" || path.startsWith(root + "/"));
    };
    if (inside(s.bikesFolder) || inside(s.partsFolder) || inside(s.activitiesFolder)) return true;
    if (this.store.knows(path)) return true;
    if (!(file instanceof TFile)) return false;
    const cache = this.app.metadataCache.getFileCache(file);
    const tags = cache ? getAllTags(cache) ?? [] : [];
    return hasTag(tags, s.bikeTag) || hasTag(tags, s.partTag);
  }

  onunload(): void {
    // Leaves are cleaned up by Obsidian; the plugin holds nothing else.
  }

  async activate(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(BIKES_VIEW_TYPE)[0];
    if (!leaf) {
      // The drawing wants the width, so this opens in the main area rather than the sidebar.
      leaf = workspace.getLeaf(true);
      await leaf.setViewState({ type: BIKES_VIEW_TYPE, active: true });
    }
    void workspace.revealLeaf(leaf);
  }

  private openRides(): void {
    const leaf = this.app.workspace.getLeavesOfType(BIKES_VIEW_TYPE)[0];
    if (leaf?.view instanceof BikesView) leaf.view.openRides();
  }

  refreshViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(BIKES_VIEW_TYPE)) {
      if (leaf.view instanceof BikesView) leaf.view.render();
    }
  }

  /** Coalesced, because a single edit in Obsidian fires several cache events. */
  private queueRefresh(): void {
    if (this.refreshQueued) return;
    this.refreshQueued = true;
    window.setTimeout(() => {
      this.refreshQueued = false;
      this.refreshViews();
      void this.autoTasks();
    }, 300);
  }

  private tasksMade = new Set<string>();
  /** With "Planner tasks by themselves" on: a task for each part that has just fallen due. */
  private async autoTasks(): Promise<void> {
    if (!this.settings.plannerOn || !this.settings.autoTasks) return;
    const n = await makeDueTasks(this.app, this.store, this.store.garage().builds, this.tasksMade);
    if (n) new Notice(`Brewin Bikes: ${n} part${n === 1 ? "" : "s"} due, added to Brewin Planner.`);
  }

  async loadSettings(): Promise<void> {
    this.settings = migrateSettings(await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    // The store holds the settings object by reference, but its garage was read under the old
    // folders and tags.
    this.store.invalidate();
    this.refreshViews();
  }
}
