// Wear warnings as Brewin Planner tasks. The part note keeps `planner_task:` (a link to the task
// note), so a part gets one task per spell of being due, never one per refresh; logging a service or
// taking the part off ticks that task done. Pure parts first, then the Obsidian side.

import type { App, TFile } from "obsidian";
import type { Build, Wear } from "./types";

export interface TaskSpec {
  title: string;
  scheduled: string;
  due: string | null;
  body: string;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** The task for a part that's due: today, with the date the month clock runs out as its deadline. */
export function wearTask(build: Build, wear: Wear, today: string): TaskSpec {
  const verb = /chain|cassette|tyre|pad|tape|cable|cog/.test(wear.part.slots.join(" ")) ? "Check or replace" : "Service";
  const due = wear.daysLeft !== null && wear.daysLeft > 0 ? addDays(today, wear.daysLeft) : null;
  return {
    title: `${verb} ${wear.part.title} (${build.bike.title})`,
    scheduled: today,
    due,
    body: `${wear.summary}. Made by Brewin Bikes from [[${wear.part.title}]]; logging a service there ticks this off.`,
  };
}

/** Whether a part wants a task now: due or overdue, with no task already open for it. */
export const wantsTask = (wear: Wear, open: boolean) => (wear.level === "due" || wear.level === "overdue") && !open;

type PlannerApi = { version?: number; addTask: (t: { title: string; scheduled: string | null; due?: string | null; body?: string }) => Promise<string> };

/** Brewin Planner's api, when it's on and new enough to make tasks for other plugins. */
export function plannerApi(app: App): PlannerApi | null {
  const p = (app as unknown as { plugins?: { plugins?: Record<string, { api?: Partial<PlannerApi> }> } }).plugins?.plugins?.["brewin-tasks"];
  const api = p?.api;
  return api?.version === 1 && typeof api.addTask === "function" ? (api as PlannerApi) : null;
}

/** The task note a part's `planner_task:` points to, if it still exists. */
export function taskFile(app: App, link: string | null, from: string): TFile | null {
  if (!link) return null;
  return app.metadataCache.getFirstLinkpathDest(link, from);
}

/** Open = the note exists and isn't done or cancelled. */
export function taskOpen(app: App, file: TFile | null): boolean {
  if (!file) return false;
  const status = String(app.metadataCache.getFileCache(file)?.frontmatter?.status ?? "").toLowerCase();
  return status !== "done" && status !== "cancelled";
}

/** Makes the task and links it from the part note. Null when the Planner isn't there. */
export async function makeWearTask(app: App, store: { today(): string; setPlannerTask(path: string, task: string): Promise<void> }, build: Build, wear: Wear): Promise<string | null> {
  const api = plannerApi(app);
  if (!api) return null;
  const path = await api.addTask(wearTask(build, wear, store.today()));
  await store.setPlannerTask(wear.part.path, path);
  return path;
}

/**
 * The automatic side: a task for each part that has fallen due and has none open. `made` holds what
 * this session already made, since the part note's new `planner_task:` isn't in the cache at once.
 */
export async function makeDueTasks(app: App, store: Parameters<typeof makeWearTask>[1], builds: Build[], made: Set<string>): Promise<number> {
  if (!plannerApi(app)) return 0;
  let n = 0;
  for (const build of builds) {
    for (const wear of build.wear) {
      if (made.has(wear.part.path)) continue;
      const open = taskOpen(app, taskFile(app, wear.part.plannerTask, wear.part.path));
      if (!wantsTask(wear, open)) continue;
      made.add(wear.part.path);
      if (await makeWearTask(app, store, build, wear)) n++;
    }
  }
  return n;
}
