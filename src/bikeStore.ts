import { UndoStack, stepLabel, undoAction } from "./undo";
import { App, CachedMetadata, normalizePath, TFile, TFolder } from "obsidian";
import { BrewinBikesSettings } from "./settingsData";
import { bikeFromNote, hasTag, isRide, NoteInput, partFromNote, pick, rideFromNote } from "./parse";
import { buildGarage } from "./garage";
import { BikeType, SlotId, slotsToText } from "./slots";
import { Bike, Garage, Part, PartStatus, Ride, TyreSetup } from "./types";

export interface NewBikeFields {
  title: string;
  make: string;
  model: string;
  year: number | null;
  size: string;
  wheelSize: string;
  /** Decides which slots the build offers and how the drivetrain is drawn. */
  type: BikeType;
  baseKm: number;
}

export interface NewPartFields {
  title: string;
  /** One slot, or two for a pair bought and fitted as one thing. */
  slots: SlotId[];
  make: string;
  model: string;
  spec: string;
  /** Tyres and wheels: tubeless or inner tubes. Null writes nothing. */
  setup?: TyreSetup | null;
  status: PartStatus;
  intervalKm: number | null;
  intervalMonths: number | null;
  quantity: number;
  purchased: string;
  /** What it cost; null writes nothing. */
  price?: number | null;
  /** Set when the part is being created straight into a slot from the diagram. */
  fitTo: { bike: string; atKm: number } | null;
}

/**
 * The one place that touches the vault.
 *
 * Reads come from Obsidian's metadata cache rather than disk, so rebuilding the garage on every
 * render is cheap and can never lag the notes. Writes go through `processFrontMatter`, which leaves
 * the body of a note alone — the single exception is the service log, which is *appended* to,
 * never rewritten.
 */
export class BikeStore {
  /**
   * The garage as last read, kept until a bike, part or ride note changes (the plugin calls
   * `invalidate`) or the day turns. Rebuilding it meant reading every note in the vault three
   * times — on each pin tap, tab switch and keystroke anywhere.
   */
  private cached: { garage: Garage; today: string } | null = null;

  constructor(private app: App, private settings: BrewinBikesSettings) {}

  invalidate(): void {
    this.cached = null;
  }

  /** Whether `path` was a bike, part or ride when the garage was last read — so a note that stops being one still refreshes it. */
  knows(path: string): boolean {
    const g = this.cached?.garage;
    return !!g && (g.byPath.has(path) || g.rides.some((r) => r.path === path));
  }

  private tagsOf(fm: Record<string, unknown>, cache: CachedMetadata | null): string[] {
    const tags = new Set<string>();
    const raw = fm.tags ?? fm.tag;
    if (Array.isArray(raw)) raw.forEach((t) => tags.add(String(t)));
    else if (typeof raw === "string") raw.split(/[,\s]+/).forEach((t) => t && tags.add(t));
    cache?.tags?.forEach((t) => tags.add(t.tag));
    return [...tags];
  }

  private inFolder(path: string, folder: string): boolean {
    const root = folder.replace(/\/+$/, "");
    return root !== "" && (path === root + ".md" || path.startsWith(root + "/"));
  }

  private notes(): { file: TFile; input: NoteInput; tags: string[] }[] {
    const out: { file: TFile; input: NoteInput; tags: string[] }[] = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      const cache = this.app.metadataCache.getFileCache(file);
      const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
      out.push({ file, input: { path: file.path, basename: file.basename, frontmatter: fm }, tags: this.tagsOf(fm, cache) });
    }
    return out;
  }

  getBikes(): Bike[] {
    return this.garage().bikes;
  }

  /** One pass over the vault for all three kinds — each used to walk every note on its own. */
  private scan(today: string): Garage {
    const notes = this.notes();
    return { ...buildGarage(this.readBikes(notes), this.readParts(notes), this.readRides(notes), today), lastSync: this.readLastSync(notes) };
  }

  /** garmin-sync stamps every note it writes; the newest stamp is the last sync, ride or not. */
  private readLastSync(notes: { input: NoteInput }[]): string | null {
    let last: string | null = null;
    for (const { input } of notes) {
      if (!this.inFolder(input.path, this.settings.activitiesFolder)) continue;
      const v = input.frontmatter.garmin_synced;
      const s = v instanceof Date ? v.toISOString() : typeof v === "string" ? v : null;
      if (s && /^\d{4}-\d{2}-\d{2}/.test(s) && (!last || Date.parse(s) > Date.parse(last))) last = s;
    }
    return last;
  }

  private readBikes(notes: { input: NoteInput; tags: string[] }[]): Bike[] {
    const bikes: Bike[] = [];
    for (const { input, tags } of notes) {
      // A part is never a bike. This guard matters because tag matching counts nested tags, so a
      // part tag sitting *under* the bike tag — `Bike` and `Bike/Part`, as the defaults once were
      // — would otherwise make all 14 components of a bicycle read as 14 bicycles. The tags no
      // longer nest, but they are user-editable, so the check stays.
      if (hasTag(tags, this.settings.partTag)) continue;
      // A note in the bikes folder counts untagged, but only if it says something about a bike —
      // otherwise the folder's own index note turns into a phantom bicycle.
      const looksLikeOne = pick(input.frontmatter, "make", "model", "odometer_base_km", "wheel_size") !== undefined;
      if (!hasTag(tags, this.settings.bikeTag) && !(this.inFolder(input.path, this.settings.bikesFolder) && looksLikeOne)) continue;
      bikes.push(bikeFromNote(input));
    }
    const wanted = bikes.filter((b) => this.settings.includeRetired || b.status !== "retired");
    return wanted.sort((a, b) => a.title.localeCompare(b.title));
  }

  private readParts(notes: { input: NoteInput; tags: string[] }[]): Part[] {
    const parts: Part[] = [];
    for (const { input, tags } of notes) {
      const looksLikeOne = pick(input.frontmatter, "slot", "fitted_to", "component") !== undefined;
      if (!hasTag(tags, this.settings.partTag) && !(this.inFolder(input.path, this.settings.partsFolder) && looksLikeOne)) continue;
      parts.push(partFromNote(input));
    }
    const wanted = parts.filter((p) => this.settings.includeRetired || p.status !== "retired");
    return wanted.sort((a, b) => a.title.localeCompare(b.title));
  }

  /** Read-only: rides are garmin-sync's notes, and we only ever add a `bike:` key to them. */
  private readRides(notes: { input: NoteInput }[]): Ride[] {
    const rides: Ride[] = [];
    for (const { input } of notes) {
      if (!this.inFolder(input.path, this.settings.activitiesFolder)) continue;
      if (!isRide(input.frontmatter)) continue;
      const ride = rideFromNote(input);
      if (ride) rides.push(ride);
    }
    return rides.sort((a, b) => b.date.localeCompare(a.date));
  }

  garage(): Garage {
    const today = this.today();
    if (!this.cached || this.cached.today !== today) this.cached = { garage: this.scan(today), today };
    return this.cached.garage;
  }

  fileFor(path: string): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? file : null;
  }

  today(): string {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 10);
  }

  private async ensureFolder(path: string): Promise<void> {
    const parts = normalizePath(path).split("/");
    let sofar = "";
    for (const part of parts) {
      sofar = sofar ? `${sofar}/${part}` : part;
      const existing = this.app.vault.getAbstractFileByPath(sofar);
      if (existing instanceof TFolder) continue;
      if (existing) return; // a file of that name is in the way; let the create fail loudly
      try {
        await this.app.vault.createFolder(sofar);
      } catch {
        /* created concurrently — fine */
      }
    }
  }

  private uniquePath(folder: string, title: string, fallback: string): string {
    const safe = title.replace(/[\\/:*?"<>|#^[\]]/g, "").trim() || fallback;
    let path = normalizePath(`${folder}/${safe}.md`);
    let n = 2;
    while (this.app.vault.getAbstractFileByPath(path)) path = normalizePath(`${folder}/${safe} ${n++}.md`);
    return path;
  }

  /** Every frontmatter write goes through here, so `modified:` stays honest. */
  private async edit(path: string, mutate: (fm: Record<string, unknown>) => void): Promise<void> {
    const file = this.fileFor(path);
    if (!file) return;
    await this.recorded(file, () =>
      this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        mutate(fm);
        (fm).modified = this.today();
      })
    );
  }

  // ── Undo ──────────────────────────────────────────────────────────────────

  readonly undo = new UndoStack();
  /** What the current action is called on the Undo button; set by `as`. */
  private label: string | null = null;
  /** Listeners told when the undo stack changes (the view's Undo button). */
  private undoListeners: (() => void)[] = [];

  onUndoChange(fn: () => void): void {
    this.undoListeners.push(fn);
  }

  private async as<T>(label: string, fn: () => Promise<T>): Promise<T> {
    const outer = this.label;
    this.label = outer ?? label;
    try {
      return await fn();
    } finally {
      this.label = outer;
    }
  }

  /** Runs a write to `file` and records the text before and after it. */
  private async recorded(file: TFile, write: () => Promise<unknown>): Promise<void> {
    const before = await this.app.vault.read(file);
    await write();
    this.record(file.path, before, await this.app.vault.read(file));
  }

  private record(path: string, before: string | null, after: string): void {
    const name = path.split("/").pop()!.replace(/\.md$/, "");
    this.undo.record({ path, before, after, label: this.label ?? `change ${name}` }, Date.now());
    this.undoListeners.forEach((f) => f());
  }

  /** What Undo would undo, or null. */
  undoLabel(): string | null {
    const s = this.undo.peek();
    return s ? stepLabel(s) : null;
  }

  /**
   * Undoes the last step: each note back to its text before it, a note the step made to the trash,
   * and a note edited by hand since left as it is.
   */
  async undoLast(): Promise<{ label: string; done: number; skipped: string[] } | null> {
    const step = this.undo.pop();
    if (!step) return null;
    const skipped: string[] = [];
    let done = 0;
    for (const e of [...step.entries].reverse()) {
      const f = this.app.vault.getAbstractFileByPath(e.path);
      const current = f instanceof TFile ? await this.app.vault.read(f) : null;
      const act = undoAction(e, current);
      if (act.kind === "skip" || !(f instanceof TFile)) {
        skipped.push(`${e.path.split("/").pop()!.replace(/\.md$/, "")} (${act.kind === "skip" ? act.why : "it's gone"})`);
        continue;
      }
      done++;
      if (act.kind === "trash") await this.app.fileManager.trashFile(f);
      else await this.app.vault.modify(f, act.text);
    }
    this.invalidate();
    this.undoListeners.forEach((f) => f());
    return { label: stepLabel(step), done, skipped };
  }

  async createBike(fields: NewBikeFields): Promise<TFile> {
    return this.as(`new bike ${fields.title}`, async () => {
      await this.ensureFolder(this.settings.bikesFolder);
      const path = this.uniquePath(this.settings.bikesFolder, fields.title, "Bike");
      const lines = ["---", `up: "[[${this.settings.hubNote}]]"`, "tags:", `  - ${this.settings.bikeTag}`, "status: active", `type: ${fields.type}`];
      if (fields.make) lines.push(`make: ${fields.make}`);
      if (fields.model) lines.push(`model: ${fields.model}`);
      if (fields.year !== null) lines.push(`year: ${fields.year}`);
      if (fields.size) lines.push(`size: ${fields.size}`);
      if (fields.wheelSize) lines.push(`wheel_size: ${fields.wheelSize}`);
      lines.push(
        `odometer_base_km: ${fields.baseKm}`,
        `created: ${this.today()}`,
        `modified: ${this.today()}`,
        "---",
        "",
        `# ${fields.title}`,
        "",
        "> Distance is `odometer_base_km` plus every ride note that names this bike.",
        "",
        "## Service log",
        "",
        "## Notes",
        ""
      );
      const made = await this.app.vault.create(path, lines.join("\n"));
      this.record(made.path, null, await this.app.vault.read(made));
      return made;
    });
  }

  async createPart(fields: NewPartFields): Promise<TFile> {
    return this.as(`new part ${fields.title}`, async () => {
      await this.ensureFolder(this.settings.partsFolder);
      const path = this.uniquePath(this.settings.partsFolder, fields.title, "Part");
      const fitting = fields.fitTo;
      const lines = ["---", `up: "[[${this.settings.hubNote}]]"`, "tags:", `  - ${this.settings.partTag}`];
      const slotText = slotsToText(fields.slots);
      if (slotText) lines.push(`slot: ${slotText}`);
      if (fields.make) lines.push(`make: ${fields.make}`);
      if (fields.model) lines.push(`model: ${fields.model}`);
      if (fields.spec) lines.push(`spec: ${fields.spec}`);
      if (fields.setup) lines.push(`setup: ${fields.setup}`);
      lines.push(`status: ${fitting ? "fitted" : fields.status}`);
      if (fitting) {
        lines.push(`fitted_to: "[[${fitting.bike}]]"`, `fitted_on: ${this.today()}`, `fitted_at_km: ${Math.round(fitting.atKm)}`);
      } else if (fields.quantity > 1) {
        lines.push(`quantity: ${fields.quantity}`);
      }
      if (fields.intervalKm !== null) lines.push(`service_interval_km: ${fields.intervalKm}`);
      if (fields.intervalMonths !== null) lines.push(`service_interval_months: ${fields.intervalMonths}`);
      if (fields.purchased) lines.push(`purchased: ${fields.purchased}`);
      if (fields.price != null) lines.push(`price: ${fields.price}`);
      lines.push(`created: ${this.today()}`, `modified: ${this.today()}`, "---", "", `# ${fields.title}`, "", "## Service log", "", "## Notes", "");
      const made = await this.app.vault.create(path, lines.join("\n"));
      this.record(made.path, null, await this.app.vault.read(made));
      return made;
    });
  }

  /**
   * Bolts a part to a bike.
   *
   * `fitted_at_km` is stamped with the bike's odometer *now*, which is what makes wear measurable
   * later. Anything previously in the slot is left alone — removing it is a separate, deliberate
   * act, because a bike can legitimately carry two of something.
   */
  async fitPart(part: Part, bikeTitle: string, atKm: number): Promise<void> {
    return this.as(`fit ${part.title}`, async () => {
      await this.edit(part.path, (fm) => {
        fm.fitted_to = `[[${bikeTitle}]]`;
        fm.status = "fitted";
        fm.fitted_on = this.today();
        fm.fitted_at_km = Math.round(atKm);
        delete fm.removed_on;
        // Quantity is a shelf concept; a fitted part is exactly one thing.
        delete fm.quantity;
      });
    });
  }

  /**
   * Starts the clocks of parts that went on before anyone wrote it down: the date they went on and
   * the odometer that morning. Both are asked of the user — the dialog works the odometer out from
   * the rides on record and offers it — never assumed.
   */
  async startClocks(parts: Part[], date: string, atKm: number): Promise<void> {
    return this.as("start the clocks", async () => {
      for (const part of parts) {
        await this.edit(part.path, (fm) => {
          fm.fitted_on = date;
          fm.fitted_at_km = Math.round(atKm);
        });
      }
    });
  }



  /** Takes a part off. `status` says whether it goes back on the shelf or in the bin. */
  async removePart(part: Part, status: Exclude<PartStatus, "fitted">): Promise<void> {
    return this.as(status === "spare" ? `${part.title} to the shelf` : `retire ${part.title}`, async () => {
      await this.closeTask(part.path);
      await this.edit(part.path, (fm) => {
        // Kept so the bike's history and costs still count it once it's off.
        if (part.fittedTo) fm.removed_from = `[[${part.fittedTo}]]`;
        delete fm.fitted_to;
        delete fm.fitted_at_km;
        fm.status = status;
        fm.removed_on = this.today();
      });
    });
  }

  async setPartStatus(part: Part, status: PartStatus): Promise<void> {
    await this.edit(part.path, (fm) => {
      fm.status = status;
    });
  }

  /** Tubeless or inner tubes, on a tyre or wheel note. Null clears it. */
  async setPartSetup(part: Part, setup: TyreSetup | null): Promise<void> {
    await this.edit(part.path, (fm) => {
      if (setup === null) delete fm.setup;
      else fm.setup = setup;
      // A hand-written `tubeless: true` would otherwise contradict what was just chosen.
      delete fm.tubeless;
    });
  }

  async setPartSlots(part: Part, slots: SlotId[]): Promise<void> {
    const text = slotsToText(slots);
    await this.edit(part.path, (fm) => {
      if (text === null) delete fm.slot;
      else fm.slot = text;
    });
  }

  /**
   * Breaks a pair, leaving the part on one side only.
   *
   * The case this exists for: a pair of tyres goes on together, the rear wears out first, and only
   * the rear gets replaced. Without this the pair note would have to be retired and the surviving
   * front tyre re-entered by hand, losing its fitting date and its accumulated mileage.
   */
  async splitPair(part: Part, keep: SlotId): Promise<void> {
    return this.as(`split ${part.title}`, async () => {
      await this.setPartSlots(part, [keep]);
    });
  }

  async setIntervals(part: Part, km: number | null, months: number | null): Promise<void> {
    await this.edit(part.path, (fm) => {
      if (km === null) delete fm.service_interval_km;
      else fm.service_interval_km = km;
      if (months === null) delete fm.service_interval_months;
      else fm.service_interval_months = months;
    });
  }

  /** What a part cost; null clears it. */
  async setPrice(part: Part, price: number | null): Promise<void> {
    return this.as(`${part.title}'s price`, async () => {
      await this.edit(part.path, (fm) => {
        if (price === null) delete fm.price;
        else fm.price = price;
      });
    });
  }

  async setQuantity(part: Part, quantity: number): Promise<void> {
    await this.edit(part.path, (fm) => {
      if (quantity <= 1) delete fm.quantity;
      else fm.quantity = Math.round(quantity);
    });
  }

  async setBaseKm(bike: Bike, km: number): Promise<void> {
    await this.edit(bike.path, (fm) => {
      fm.odometer_base_km = Math.round(km);
    });
  }

  /** The bike's weight, for the tyre-pressure helper; null clears it. */
  async setBikeWeight(bike: Bike, kg: number | null): Promise<void> {
    await this.edit(bike.path, (fm) => {
      if (kg === null) delete fm.weight_kg;
      else fm.weight_kg = Math.round(kg * 10) / 10;
    });
  }

  /** Records the Planner task made for a part. */
  async setPlannerTask(path: string, taskPath: string): Promise<void> {
    const base = taskPath.split("/").pop()!.replace(/\.md$/, "");
    await this.edit(path, (fm) => {
      fm.planner_task = `[[${base}]]`;
    });
  }

  /**
   * The part was dealt with: tick its Planner task done (as an edit in a Base would; the Planner
   * reconciles it) and forget it. A task already done or deleted is left alone.
   */
  async closeTask(path: string): Promise<void> {
    const file = this.fileFor(path);
    const fm = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : undefined;
    const link = typeof fm?.planner_task === "string" ? fm.planner_task.replace(/^\[\[|\]\]$/g, "").split("|")[0] : null;
    if (!file || !link) return;
    const task = this.app.metadataCache.getFirstLinkpathDest(link, path);
    const status = task ? String(this.app.metadataCache.getFileCache(task)?.frontmatter?.status ?? "") : "done";
    if (task && status !== "done" && status !== "cancelled") {
      await this.recorded(task, () =>
        this.app.fileManager.processFrontMatter(task, (t: Record<string, unknown>) => {
          t.status = "done";
          t.completed = this.today();
        })
      );
    }
    await this.edit(path, (f) => {
      delete f.planner_task;
    });
  }

  /** Dates a pre-ride check on the bike note. */
  async logCheck(bike: Bike): Promise<void> {
    await this.edit(bike.path, (fm) => {
      fm.last_check = this.today();
    });
  }

  async setBikeStatus(bike: Bike, status: string): Promise<void> {
    await this.edit(bike.path, (fm) => {
      fm.status = status;
    });
  }

  /**
   * Changes what kind of bike this is.
   *
   * Nothing already fitted is touched. A cassette left on a bike that has just become fixed-wheel
   * shows up as an off-type part, which is the honest outcome — the plugin cannot know whether the
   * type or the part is the mistake.
   */
  async setBikeType(bike: Bike, type: BikeType): Promise<void> {
    await this.edit(bike.path, (fm) => {
      fm.type = type;
    });
  }

  /**
   * Records a service against a part.
   *
   * The frontmatter date is what restarts the calendar clock; the body line is the history, and is
   * appended so that everything already written in the note survives untouched.
   */
  async logService(path: string, what: string, cost: number | null = null, currency = "£"): Promise<void> {
    return this.as(`service ${path.split("/").pop()!.replace(/\.md$/, "")}`, async () => {
      await this.closeTask(path);
      await this.edit(path, (fm) => {
        fm.last_service = this.today();
      });
      const file = this.fileFor(path);
      if (!file) return;
      const entry = `- ${this.today()} — ${what.trim() || "serviced"}${cost !== null ? ` · ${currency}${cost.toFixed(2).replace(/\.00$/, "")}` : ""}`;
      await this.recorded(file, () => this.app.vault.process(file, (text) => {
        const heading = /^##\s+Service log\s*$/m.exec(text);
        if (!heading) return `${text.replace(/\s*$/, "")}\n\n## Service log\n\n${entry}\n`;
        const at = heading.index + heading[0].length;
        return `${text.slice(0, at)}\n${entry}${text.slice(at)}`;
      }));
    });
  }

  /** Claims rides for a bike by writing our own `bike:` key. garmin-sync never touches this key. */
  async claimRides(paths: string[], bikeTitle: string | null): Promise<number> {
    let done = 0;
    for (const path of paths) {
      const file = this.fileFor(path);
      if (!file) continue;
      await this.as(bikeTitle ? `assign rides to ${bikeTitle}` : "unassign rides", () =>
        this.recorded(file, () =>
          this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
            if (bikeTitle === null) delete fm.bike;
            else fm.bike = `[[${bikeTitle}]]`;
          })
        )
      );
      done += 1;
    }
    return done;
  }

  /** Adds the right tag to a note that is already about a bike or a part. */
  async adoptNote(path: string, kind: "bike" | "part"): Promise<void> {
    const tag = kind === "bike" ? this.settings.bikeTag : this.settings.partTag;
    await this.edit(path, (fm) => {
      const raw = fm.tags;
      if (Array.isArray(raw)) {
        if (!raw.map(String).some((t) => t.replace(/^#/, "") === tag)) fm.tags = [...(raw as unknown[]), tag];
      } else if (typeof raw === "string" && raw) {
        fm.tags = [raw, tag];
      } else {
        fm.tags = [tag];
      }
    });
  }
}
