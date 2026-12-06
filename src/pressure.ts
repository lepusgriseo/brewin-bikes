// A starting tyre pressure per wheel, from the weight on it and the tyre's width. Pure.
//
// The model is Frank Berto's: pump a tyre until the load on it squashes it by 15% of its height. The
// curve used is a fit of his chart posted on Bike Forums ("15% drop formula for tire pressure as a
// function of width and load"): P(psi) = 600·L/W² + 0.75·W − 25, with L the load on one wheel in
// pounds and W the tyre's width in mm, within about 2 psi of the chart. His chart covers roughly
// 20–37 mm tyres, so wider ones are an extrapolation and are labelled as rough.
//
// The weight splits 40% front, 60% rear, as Berto's sitting-on-the-bike measurements did.

import type { Part, TyreSetup } from "./types";

export const FRONT_SHARE = 0.4;
const LB_PER_KG = 2.20462;
const PSI_PER_BAR = 14.5038;
/** Hookless rims: the ETRTO/ISO limit is 5 bar. */
export const HOOKLESS_MAX_PSI = 72.5;
const CHART_MAX_MM = 37;

/** A tyre's width in mm from text like "700x25c", "WTB Riddler 45c", "28 mm", "29 x 2.25\"". */
export function tyreWidthMm(...texts: (string | null | undefined)[]): number | null {
  for (const t of texts) {
    if (!t) continue;
    const s = t.toLowerCase();
    const inch = /\b\d{2}\s*[x×]\s*(\d(?:\.\d+)?)\s*(?:"|in\b|inch)?/.exec(s);
    if (inch && Number(inch[1]) >= 1 && Number(inch[1]) < 3.5) return Math.round(Number(inch[1]) * 25.4);
    const m = /(?:\b\d{3}\s*[x×]\s*|\b)(\d{2})\s*(?:c\b|mm\b)/.exec(s) ?? /\b\d{3}\s*[x×]\s*(\d{2})\b/.exec(s);
    if (m) {
      const w = Number(m[1]);
      if (w >= 18 && w <= 70) return w;
    }
  }
  return null;
}

export const partWidth = (p: Part): number | null => tyreWidthMm(p.spec, p.title, p.model);

/** Pressure in psi for `loadKg` on one wheel and a tyre `widthMm` wide. */
export function bertoPsi(loadKg: number, widthMm: number): number {
  const lb = loadKg * LB_PER_KG;
  return (600 * lb) / (widthMm * widthMm) + 0.75 * widthMm - 25;
}

export interface WheelPressure {
  psi: number;
  bar: number;
  widthMm: number;
  loadKg: number;
}

export interface PressurePlan {
  front: WheelPressure | null;
  rear: WheelPressure | null;
  notes: string[];
}

const round = (n: number, step: number) => Math.round(n / step) * step;

/** The two pressures for a rider and bike, with what to keep in mind. Null where a width is unknown. */
export function pressurePlan(o: { riderKg: number; bikeKg: number; frontMm: number | null; rearMm: number | null; setup: TyreSetup | "mixed" | null }): PressurePlan {
  const total = o.riderKg + o.bikeKg;
  const wheel = (share: number, mm: number | null): WheelPressure | null => {
    if (mm === null) return null;
    const loadKg = total * share;
    const psi = Math.max(10, round(bertoPsi(loadKg, mm), 1));
    return { psi, bar: Math.round((psi / PSI_PER_BAR) * 10) / 10, widthMm: mm, loadKg: Math.round(loadKg) };
  };
  const front = wheel(FRONT_SHARE, o.frontMm);
  const rear = wheel(1 - FRONT_SHARE, o.rearMm);
  const notes: string[] = [];
  const widest = Math.max(o.frontMm ?? 0, o.rearMm ?? 0);
  if (widest > CHART_MAX_MM) notes.push(`Berto's chart stops near ${CHART_MAX_MM} mm, so for ${widest} mm tyres this is rough: adjust by feel.`);
  if (o.setup === "tubeless") {
    notes.push("Tubeless can't pinch-flat, so this is a ceiling to work down from rather than a floor.");
    if (Math.max(front?.psi ?? 0, rear?.psi ?? 0) > HOOKLESS_MAX_PSI) notes.push("On hookless rims, never above 5 bar (72 psi).");
  } else if (o.setup === "tubes") {
    notes.push("On inner tubes, going much lower risks pinch flats.");
  }
  notes.push("Stay within the tyre's and the rim's printed limits.");
  return { front, rear, notes };
}
