// The pre-ride check: a short list for this bike, drawn from what's on it. A fixed wheel gets chain
// tension instead of gears; tubeless tyres get sealant; anything due or overdue comes first; the
// rider's own checks (`checks:` on the bike note) come last. Pure.

import type { Build } from "./types";
import { bikeSetup } from "./wheelset";

export interface Check {
  id: string;
  text: string;
  /** Why it's on the list: a part that's due, the pressures, the rider's own. */
  hint?: string;
  urgent?: boolean;
}

export function preRideChecks(build: Build, pressure?: { front: number | null; rear: number | null }, own: string[] = []): Check[] {
  const out: Check[] = [];
  for (const w of build.wear) {
    if (w.level !== "due" && w.level !== "overdue") continue;
    out.push({ id: `due:${w.part.path}`, text: `${w.part.title}: ${w.summary}`, hint: w.level === "overdue" ? "Overdue: fine for today?" : "Due soon", urgent: w.level === "overdue" });
  }
  const has = (slot: string) => (build.bySlot.get(slot as never) ?? []).length > 0;
  const fixed = build.bike.type === "fixed";
  const psi = pressure && (pressure.front !== null || pressure.rear !== null) ? `About ${pressure.front ?? "?"} psi front, ${pressure.rear ?? "?"} psi rear.` : undefined;
  out.push({ id: "tyres", text: "Tyres pumped, no cuts or glass", hint: psi });
  const setup = bikeSetup(build);
  if (setup.front === "tubeless" || setup.rear === "tubeless") out.push({ id: "sealant", text: "Sealant still sloshing (top up every few months)" });
  out.push({ id: "wheels", text: "Wheels secure: quick releases closed, axles and track nuts tight" });
  const brakes = [has("front-brake") ? "front" : "", has("rear-brake") ? "rear" : ""].filter(Boolean);
  out.push({
    id: "brakes",
    text: brakes.length ? `Brakes bite before the lever reaches the bar (${brakes.join(" and ")})` : "Brakes bite before the lever reaches the bar",
    hint: !fixed || has("rear-brake")
      ? undefined
      : brakes.length
        ? "On a fixed wheel, your legs are the rear brake: check the front one works."
        : "No brake recorded on this bike. On a fixed wheel, your legs are the rear brake.",
  });
  out.push(fixed || build.bike.type === "singlespeed"
    ? { id: "chain", text: "Chain tension right: a little slack, no more" }
    : { id: "chain", text: "Chain clean and lubed; gears change cleanly" });
  out.push({ id: "cockpit", text: "Bars, stem and saddle tight and straight" });
  out.push({ id: "headset", text: "No knock in the headset (front brake on, rock the bike)" });
  out.push({ id: "kit", text: "Lights charged, lock, and a spare or plugs" });
  own.forEach((text, n) => out.push({ id: `own:${n}`, text, hint: "Your own check" }));
  return out;
}

/** The bike note's own checks: `checks:` as a list or one line split on semicolons. */
export function ownChecks(v: unknown): string[] {
  const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(";") : [];
  return list.map((x) => String(x ?? "").trim()).filter(Boolean);
}
