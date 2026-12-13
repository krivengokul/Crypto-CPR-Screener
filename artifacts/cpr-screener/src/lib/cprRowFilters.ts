/**
 * Row-level CPR / TOUCH / PDH-PDL filter predicates used by the Backtest panel's
 * "CPR" filter panel. They mirror the Screener's CPR panel rules (same chips,
 * same flag logic) but operate on a single reconstructed CPRResult.
 */
import type { CPRResult } from "./cpr";

export const CPR_WIDTH_FILTERS = [
  { id: "narrow-a", label: "Narrow-A", title: "Today CPR narrower than prev + CPR Above (Narrow-A badge)" },
  { id: "wide-a", label: "Wide-A", title: "Today CPR wider than prev + CPR Above (Wide-A badge)" },
  { id: "narrow-b", label: "Narrow-B", title: "Today CPR narrower than prev + CPR Below (Narrow-B badge)" },
  { id: "wide-b", label: "Wide-B", title: "Today CPR wider than prev + CPR Below (Wide-B badge)" },
] as const;

export const CPR_TOUCH_FILTERS = [
  { id: "insidecpr", label: "INCPR" },
  { id: "outcpr", label: "OutCPR" },
  { id: "OVA", label: "Overlap Above" },
  { id: "overlapLower", label: "Overlap Below" },
  { id: "equal-cpr", label: "Equal CPR" },
] as const;

export const CPR_PDHL_FILTERS = [
  { id: "s1r1in", label: "S1-R1 IN", title: "TOUCH category only: today's S1/R1 inside previous day's CPR, or previous day's S1/R1 inside today's CPR" },
  { id: "pdhin", label: "PDH-IN", title: "Today's PrevHigh (PDH) inside previous CPR band (between Prev TC and Prev BC)" },
  { id: "pdlin", label: "PDL-IN", title: "Today's PrevLow (PDL) inside previous CPR band (between Prev TC and Prev BC)" },
  { id: "pdhgtu1", label: "PDHL-A", title: "Today's Previous Day High (PDH) is above today's R1 (U1)" },
  { id: "pdlltl1", label: "PDHL-B", title: "Today's Previous Day Low (PDL) is below today's S1 (L1)" },
] as const;

function inBand(lvl: number, b: { bc: number; tc: number }): boolean {
  const lo = Math.min(b.bc, b.tc);
  const hi = Math.max(b.bc, b.tc);
  return lvl >= lo && lvl <= hi;
}

export function matchesS1R1In(r: CPRResult): boolean {
  if (!r.touchCategory) return false;
  const todayInPrev = inBand(r.todayCPR.s1, r.prevCPR) || inBand(r.todayCPR.r1, r.prevCPR);
  const prevInToday = inBand(r.prevCPR.s1, r.todayCPR) || inBand(r.prevCPR.r1, r.todayCPR);
  return todayInPrev || prevInToday;
}

function levelInPrevCpr(level: number | undefined, r: CPRResult): boolean {
  const tc = r.prevCPR?.tc;
  const bc = r.prevCPR?.bc;
  if (!Number.isFinite(level) || !Number.isFinite(tc) || !Number.isFinite(bc)) return false;
  return inBand(level as number, { tc: tc as number, bc: bc as number });
}

export function matchesPdhInPrevCpr(r: CPRResult): boolean {
  return levelInPrevCpr(r.todayCPR?.prevHigh, r);
}

export function matchesPdlInPrevCpr(r: CPRResult): boolean {
  return levelInPrevCpr(r.todayCPR?.prevLow, r);
}

/** CPR width / TOUCH chip (single-select in the UI). Empty id = no filter. */
export function matchesCprTouchFilter(r: CPRResult, id: string): boolean {
  if (!id) return true;
  switch (id) {
    case "insidecpr": return !!r.touchCategory && !!(r.InsideCPR || (r as any).insideCPR);
    case "outcpr": return !!r.touchCategory && !!r.outCPR;
    case "OVA": return !!r.touchCategory && !!r.overlapHigher;
    case "overlapLower": return !!r.touchCategory && !!r.overlapLower;
    case "equal-cpr": return !!r.touchCategory && !!r.equalCPR;
    case "narrow-a": return !!r.narrowCPR && !r.InsideCPR && !!r.cprRising;
    case "wide-a": return !!r.strWideCPR && !r.outCPR && !!r.cprRising;
    case "narrow-b": return !!r.narrowCPR && !r.InsideCPR && !!r.cprFalling;
    case "wide-b": return !!r.strWideCPR && !r.outCPR && !!r.cprFalling;
    default: return true;
  }
}

/** PDH/PDL chip (multi-select in the UI; all selected must pass). */
export function matchesPdhlFilter(r: CPRResult, id: string): boolean {
  switch (id) {
    case "s1r1in": return matchesS1R1In(r);
    case "pdhin": return matchesPdhInPrevCpr(r);
    case "pdlin": return matchesPdlInPrevCpr(r);
    case "pdhgtu1": return r.todayCPR.prevHigh > r.todayCPR.r1;
    case "pdlltl1": return r.todayCPR.prevLow < r.todayCPR.s1;
    default: return true;
  }
}
