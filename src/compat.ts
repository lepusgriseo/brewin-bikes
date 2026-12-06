// Compatibility hints: what the parts' own words say about each other. Only what's written is
// compared — a spec that doesn't mention speeds is not a clash, it's unknown. Pure.

import type { Build, Part } from "./types";
import type { SlotId } from "./slots";

export interface Hint {
  /** "clash": the notes contradict each other. "note": worth knowing. */
  level: "clash" | "note";
  text: string;
  parts: Part[];
}

const words = (p: Part) => [p.spec, p.title, p.model, p.make].filter(Boolean).join(" ").toLowerCase();

/** "11-speed", "11 speed", "11s", "Rival 1 11 speed", "KMC X11", "1x11" → 11. */
export function speeds(p: Part): number | null {
  const s = words(p);
  const m = /\b(\d{1,2})\s*-?\s*(?:speed|spd|sp)\b/.exec(s) ?? /\b1\s*x\s*(\d{1,2})\b/.exec(s) ?? /\b(\d{1,2})s\b/.exec(s) ?? /\bkmc\s+x(\d{1,2})\b/.exec(s) ?? /\bx(\d{2})\b/.exec(s);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 5 && n <= 13 ? n : null;
}

export type RimSize = "622" | "584" | "559" | "571";
/** The bead seat a wheel or tyre is for: 700c/622/29er, 650b/584/27.5, 26"/559, 650c/571. */
export function rimSize(p: Part): RimSize | null {
  const s = words(p);
  if (/\b(700\s*c?|622|29er|29\s*(?:"|in|x))/.test(s) && !/\b650/.test(s)) return "622";
  if (/\b650\s*c\b|\b571\b/.test(s)) return "571";
  // A bare "650" ("650x47", "650x") is 650b: 650c is a narrow road size, written as such.
  if (/\b(650|584|27\.5)/.test(s)) return "584";
  if (/\b(26\s*(?:"|in|x)|559)\b/.test(s)) return "559";
  return null;
}

export function brakeKind(p: Part): "disc" | "rim" | null {
  const s = words(p);
  if (/\b(disc|rotor|hydraulic|centre\s?lock|center\s?lock|6[- ]bolt|flat\s?mount|post\s?mount)\b/.test(s)) return "disc";
  if (/\b(rim\s?brake|caliper|calliper|v[- ]brake|cantilever|brake track)\b/.test(s)) return "rim";
  return null;
}

/** "160mm rotor", "rotor 140" → mm. A frame or fork's "max 160mm rotor" is read by `maxRotor`. */
export function rotorMm(p: Part): number | null {
  const m = /\b(1[46]0|180|203|220)\s*mm?\b/.exec(words(p));
  return m && /rotor|disc/.test(words(p)) ? Number(m[1]) : null;
}
export function maxRotor(p: Part): number | null {
  const m = /max(?:imum)?\.?\s*(?:rotor\s*)?(1[46]0|180|203)\s*mm/.exec(words(p)) ?? /(1[46]0|180|203)\s*mm\s*max/.exec(words(p));
  return m ? Number(m[1]) : null;
}

/** Rear axle spacing: "12 x 142mm" → 142; 130/135/142/148 only. */
export function axleMm(p: Part): number | null {
  const m = /\b(130|135|142|148|157)\s*mm\b/.exec(words(p)) ?? /x\s*(130|135|142|148|157)\b/.exec(words(p));
  return m ? Number(m[1]) : null;
}

const BB = ["bsa", "ita", "pf30", "bb30", "bb86", "bb92", "t47", "bb386", "pf86", "press fit", "english"] as const;
export function bbStandard(p: Part): string | null {
  const s = words(p);
  const hit = BB.find((b) => new RegExp(`\\b${b.replace(" ", "\\s?")}\\b`).test(s));
  if (!hit) return null;
  return hit === "english" ? "bsa" : hit === "press fit" ? "press-fit" : hit;
}

export function compatHints(build: Build): Hint[] {
  const at = (...slots: SlotId[]) => slots.flatMap((s) => build.bySlot.get(s) ?? []).filter((p, i, a) => a.indexOf(p) === i);
  const out: Hint[] = [];

  // Speeds across the drivetrain.
  if (build.bike.type === "geared") {
    const rated = at("chain", "cassette", "rear-derailleur", "shifters").map((p) => ({ p, n: speeds(p) })).filter((x): x is { p: Part; n: number } => x.n !== null);
    const counts = new Set(rated.map((x) => x.n));
    if (counts.size > 1) out.push({ level: "clash", text: `Speeds don't agree: ${rated.map((x) => `${x.p.title} ${x.n}-speed`).join(", ")}.`, parts: rated.map((x) => x.p) });
  } else {
    const chain = at("chain").find((p) => (speeds(p) ?? 0) >= 9);
    if (chain) out.push({ level: "note", text: `${chain.title} is a ${speeds(chain)}-speed chain on a ${build.bike.type === "fixed" ? "fixed-wheel" : "single-speed"} bike: it works on 3/32" cogs, but a 1/8" single-speed chain is stronger.`, parts: [chain] });
  }

  // Tyres on the wheels they're for.
  for (const side of ["front", "rear"] as const) {
    const wheel = at(`${side}-wheel` as SlotId)[0];
    const tyre = at(`${side}-tyre` as SlotId)[0];
    if (!wheel || !tyre) continue;
    const w = rimSize(wheel);
    const t = rimSize(tyre);
    if (w && t && w !== t && !out.some((h) => h.parts.includes(wheel) && h.parts.includes(tyre))) {
      out.push({ level: "clash", text: `${tyre.title} reads as a ${label(t)} tyre, but ${wheel.title} as ${label(w)} wheels.`, parts: [tyre, wheel] });
    }
  }

  // Disc brakes and rim-brake wheels.
  const brakes = at("front-brake", "rear-brake");
  const wheels = at("front-wheel", "rear-wheel");
  for (const b of brakes) {
    const kind = brakeKind(b);
    const odd = wheels.find((w) => brakeKind(w) !== null && brakeKind(w) !== kind && kind !== null);
    if (odd) out.push({ level: "clash", text: `${b.title} reads as ${kind} brakes, but ${odd.title} as ${brakeKind(odd)}-brake wheels.`, parts: [b, odd] });
  }

  // Rotors over the frame's or fork's stated maximum.
  for (const [side, holder] of [["front", "fork"], ["rear", "frame"]] as const) {
    const brake = at(`${side}-brake` as SlotId)[0];
    const host = at(holder)[0];
    const r = brake ? rotorMm(brake) : null;
    const max = host ? maxRotor(host) : null;
    if (brake && host && r && max && r > max) out.push({ level: "clash", text: `${brake.title} has a ${r} mm rotor; ${host.title} says ${max} mm at most.`, parts: [brake, host] });
  }

  // Rear axle spacing.
  const hub = at("rear-hub", "rear-wheel").find((p) => axleMm(p) !== null);
  const frame = at("frame")[0];
  if (hub && frame && axleMm(frame) !== null && axleMm(frame) !== axleMm(hub)) {
    out.push({ level: "clash", text: `${hub.title} is ${axleMm(hub)} mm at the rear axle; ${frame.title} says ${axleMm(frame)} mm.`, parts: [hub, frame] });
  }

  // Bottom bracket standard.
  const bb = at("bottom-bracket")[0];
  if (bb && frame && bbStandard(bb) && bbStandard(frame) && bbStandard(bb) !== bbStandard(frame)) {
    out.push({ level: "clash", text: `${bb.title} is ${bbStandard(bb)!.toUpperCase()}; ${frame.title} says ${bbStandard(frame)!.toUpperCase()}.`, parts: [bb, frame] });
  }
  return out;
}

const label = (r: RimSize) => ({ "622": "700c (622)", "584": "650b (584)", "559": "26\" (559)", "571": "650c (571)" })[r];
