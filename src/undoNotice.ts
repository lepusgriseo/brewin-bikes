import { Notice } from "obsidian";
import type { BikeStore } from "./bikeStore";

/** Undoes the store's last step and says what happened. */
export async function undoLast(store: BikeStore, after: () => void): Promise<void> {
  const r = await store.undoLast();
  if (!r) return void new Notice("Nothing to undo.");
  if (!r.done) new Notice(`Couldn't undo ${r.label}: ${r.skipped.join(", ")}.`);
  else new Notice(`Undid ${r.label}.${r.skipped.length ? ` Left alone: ${r.skipped.join(", ")}.` : ""}`);
  after();
}

/** A notice saying what was done, with an Undo button for it. */
export function doneNotice(store: BikeStore, text: string, after: () => void): void {
  const message = createFragment((f) => {
    const box = f.createDiv({ cls: "brewin-bikes-notice" });
    box.createSpan({ text });
    const b = box.createEl("button", { text: "Undo" });
    b.addEventListener("click", () => {
      notice.hide();
      void undoLast(store, after);
    });
  });
  const notice = new Notice(message, 8000);
}
