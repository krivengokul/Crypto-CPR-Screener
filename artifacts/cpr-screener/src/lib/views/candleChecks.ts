import type { CPRResult } from "../cpr.ts";

export const ALL_CANDLE_CHECK_CODES = ["CA", "MA", "VR", "CB", "MB", "PPCA", "PPCB", "PPMA", "PPMB", "PPVR", "PPVA", "PPVB", "VA", "VB"] as const;
export type CandleCheckCode = (typeof ALL_CANDLE_CHECK_CODES)[number];
export const ALL_CANDLE_CHECKS: readonly string[] = ALL_CANDLE_CHECK_CODES;

/** P-day exclusive candle options (Create/Edit/Copy View P dropdown). */
export const CANDLE_CHECK_OPTIONS: Array<{ value: CandleCheckCode | ""; label: string }> = [
  { value: "", label: "None" },
  { value: "CA", label: "P-CON-A" },
  { value: "MA", label: "P-MOM-A" },
  { value: "VR", label: "P-VOL-C" },
  { value: "VA", label: "P-VOL-A" },
  { value: "VB", label: "P-VOL-B" },
  { value: "CB", label: "P-CON-B" },
  { value: "MB", label: "P-MOM-B" },
];

/** PP-day independent options (Create/Edit/Copy View PP dropdown). */
export const PP_CANDLE_CHECK_OPTIONS: Array<{ value: "PPCA" | "PPCB" | "PPMA" | "PPMB" | "PPVR" | "PPVA" | "PPVB" | ""; label: string }> = [
  { value: "", label: "None" },
  { value: "PPCA", label: "PP-CON-A" },
  { value: "PPMA", label: "PP-MOM-A" },
  { value: "PPCB", label: "PP-CON-B" },
  { value: "PPMB", label: "PP-MOM-B" },
  { value: "PPVR", label: "PP-VOL-C" },
  { value: "PPVA", label: "PP-VOL-A" },
  { value: "PPVB", label: "PP-VOL-B" },
];

/** Split stored candleCheck ("PPCA+CA" or single code) into PP + P parts. */
export function splitCandleCheck(code: string | undefined | null): {
  pp: "" | "PPCA" | "PPCB" | "PPMA" | "PPMB" | "PPVR" | "PPVA" | "PPVB";
  p: string;
} {
  const raw = (code ?? "").trim();
  if (!raw) return { pp: "", p: "" };
  const parts = raw.split("+").map((s) => s.trim()).filter(Boolean);
  let pp: "" | "PPCA" | "PPCB" | "PPMA" | "PPMB" | "PPVR" | "PPVA" | "PPVB" = "";
  const pParts: string[] = [];
  for (const part of parts) {
    if (part === "PPCA" || part === "PPCB" || part === "PPMA" || part === "PPMB" || part === "PPVR" || part === "PPVA" || part === "PPVB") pp = part;
    else pParts.push(part);
  }
  return { pp, p: pParts[0] ?? "" };
}

/** Join PP + P dropdown values into the stored candleCheck string. */
export function joinCandleCheck(pp: string, p: string): string {
  return [pp.trim(), p.trim()].filter(Boolean).join("+");
}

/**
 * Exclusive buckets aligned with Screener `candleBucket`. When both CON-A and CON-B pass, CON-A is the exclusive P label (zone majority; tie → A).
 * PPCA / PPCB / PPMA / PPMB are independent of P-buckets (AND when combined via "+").
 */
export function matchesCandleCheck(r: CPRResult, code: string): boolean {
  const raw = (code ?? "").trim();
  if (!raw) return true;
  // Combined PP + P: every segment must pass.
  if (raw.includes("+")) {
    return raw.split("+").map((s) => s.trim()).filter(Boolean).every((c) => matchesCandleCheck(r, c));
  }
  // Mirror exclusivePDayBadge / exclusivePPDayBadge:
  // VOL-C Candle1 one-sided break → CON (not MOM). VOL-A/B demotion → MOM.
  const conA = r.PD15MConsolidateAPass === true || r.PD15MVolCMomAPass === true;
  const conB = r.PD15MBelowTCPass === true || r.PD15MVolCMomBPass === true;
  const volAFromR2 = r.PD15MVolAR2Pass === true && r.PD15MVolAPass === true;
  const momA =
    !volAFromR2 &&
    (r.PD15MAboveBCPass === true || r.PD15MVolAMomAPass === true);
  const volBFromS2 = r.PD15MVolBS2Pass === true && r.PD15MVolBPass === true;
  const momB =
    !volBFromS2 &&
    (r.PD15MMomentumBPass === true || r.PD15MVolBMomBPass === true);
  const inside = r.PD15MInsideR1S1Pass === true;
  const volA = r.PD15MVolAPass === true;
  const volB = r.PD15MVolBPass === true;
  const ppA = r.PD15MPPConsolidateAPass === true || r.PD15MPPVolCMomAPass === true;
  const ppB = r.PD15MPPConsolidateBPass === true || r.PD15MPPVolCMomBPass === true;
  const ppVolAFromR2 = r.PD15MPPVolAR2Pass === true && r.PD15MPPVolAPass === true;
  const ppMomA =
    !ppVolAFromR2 &&
    (r.PD15MPPMomentumAPass === true || r.PD15MPPVolAMomAPass === true);
  const ppVolBFromS2 = r.PD15MPPVolBS2Pass === true && r.PD15MPPVolBPass === true;
  const ppMomB =
    !ppVolBFromS2 &&
    (r.PD15MPPMomentumBPass === true || r.PD15MPPVolBMomBPass === true);
  const ppInside = r.PD15MPPInsideR1S1Pass === true;
  const ppVolA = r.PD15MPPVolAPass === true;
  const ppVolB = r.PD15MPPVolBPass === true;
  switch (raw) {
    case "CB":
      if (!conB) return false;
      if (!conA) return true;
      return r.PD15MConsolidateExclusive === "B";
    case "MB":
      return momB && !conB && !conA;
    case "CA":
      if (!conA) return false;
      if (!conB) return true;
      return r.PD15MConsolidateExclusive !== "B";
    case "MA":
      return momA && !conA && !conB;
    case "VR":
    case "IR":
    case "INSIDE":
      return inside && !conA && !conB;
    case "VA":
      return volA && !conA && !conB && !momA && !momB && !inside;
    case "VB":
      return volB && !conA && !conB && !momA && !momB && !inside;
    case "PPCB":
      if (!ppB) return false;
      if (!ppA) return true;
      return r.PD15MPPConsolidateExclusive === "B";
    case "PPMB":
      return ppMomB && !ppB && !ppA;
    case "PPCA":
      // Both PP-CON sides pass → zone-majority exclusive side (mirrors CA; missing/tie → A).
      if (!ppA) return false;
      if (!ppB) return true;
      return r.PD15MPPConsolidateExclusive !== "B";
    case "PPMA":
      // Mirror MA: momentum exclusive of both PP-CON sides.
      return ppMomA && !ppA && !ppB;
    case "PPVR":
      // Mirror VR: inside R1/PH–S1/PL on PPDay, exclusive of PP-CON-A/B.
      return ppInside && !ppA && !ppB;
    case "PPVA":
      return ppVolA && !ppA && !ppB && !ppMomA && !ppMomB && !ppInside;
    case "PPVB":
      return ppVolB && !ppA && !ppB && !ppMomA && !ppMomB && !ppInside && !ppVolA;
    default:
      return true;
  }
}

export function candleCheckToCategoryKey(code: string): string | undefined {
  // Only the P segment maps to a left-nav P category.
  const { p } = splitCandleCheck(code);
  switch (p) {
    case "CA":
      return "CON-A";
    case "MA":
      return "MOM-A";
    case "CB":
      return "CON-B";
    case "VR":
      return "INSIDE-R1S1";
    case "MB":
      return "MOM-B";
    default:
      return undefined;
  }
}

/**
 * Derive the Create-View candleCheck string from a live/backtest row's
 * 15m flags — MUST match exclusivePDayBadge / exclusivePPDayBadge
 * (candleExclusiveBadges.ts), including VOL-C Candle1 one-sided break
 * → CON (not MOM). Used to preselect the PP / P dropdowns.
 *
 * Priority (same as classifyExclusiveCandleLabel):
 *   CON-B → MOM-B → CON-A → MOM-A → VOL-C → VOL-A → VOL-B
 */
export function candleCheckFromRow(r: CPRResult): string {
  // ── P-day: mirror exclusivePDayBadge flag construction ──────────────
  // VOL-C Candle1 one-sided break → CON (not MOM)
  const pConA = r.PD15MConsolidateAPass === true || r.PD15MVolCMomAPass === true;
  const pConB = r.PD15MBelowTCPass === true || r.PD15MVolCMomBPass === true;
  const pVolAFromR2 = r.PD15MVolAR2Pass === true && r.PD15MVolAPass === true;
  const pMomA =
    !pVolAFromR2 &&
    (r.PD15MAboveBCPass === true || r.PD15MVolAMomAPass === true);
  const pVolBFromS2 = r.PD15MVolBS2Pass === true && r.PD15MVolBPass === true;
  const pMomB =
    !pVolBFromS2 &&
    (r.PD15MMomentumBPass === true || r.PD15MVolBMomBPass === true);
  const pInside = r.PD15MInsideR1S1Pass === true;
  const pSide = r.PD15MConsolidateExclusive ?? null;

  let p = "";
  const pExclusiveConB = pConB && (!pConA || pSide === "B");
  const pExclusiveConA = pConA && (!pConB || pSide !== "B");
  if (pExclusiveConB) p = "CB";
  else if (pMomB && !pConA && !pConB) p = "MB";
  else if (pExclusiveConA) p = "CA";
  else if (pMomA && !pConA && !pConB) p = "MA";
  else if (pInside && !pConA && !pConB) p = "VR";
  else if (r.PD15MVolAPass === true && !pConA && !pConB && !pMomA && !pMomB && !pInside)
    p = "VA";
  else if (
    r.PD15MVolBPass === true &&
    !pConA &&
    !pConB &&
    !pMomA &&
    !pMomB &&
    !pInside &&
    r.PD15MVolAPass !== true
  )
    p = "VB";

  // ── PP-day: mirror exclusivePPDayBadge flag construction ────────────
  const ppConA =
    r.PD15MPPConsolidateAPass === true || r.PD15MPPVolCMomAPass === true;
  const ppConB =
    r.PD15MPPConsolidateBPass === true || r.PD15MPPVolCMomBPass === true;
  const ppVolAFromR2 = r.PD15MPPVolAR2Pass === true && r.PD15MPPVolAPass === true;
  const ppMomA =
    !ppVolAFromR2 &&
    (r.PD15MPPMomentumAPass === true || r.PD15MPPVolAMomAPass === true);
  const ppVolBFromS2 = r.PD15MPPVolBS2Pass === true && r.PD15MPPVolBPass === true;
  const ppMomB =
    !ppVolBFromS2 &&
    (r.PD15MPPMomentumBPass === true || r.PD15MPPVolBMomBPass === true);
  const ppInside = r.PD15MPPInsideR1S1Pass === true;
  const ppSide = r.PD15MPPConsolidateExclusive ?? null;

  let pp = "";
  const ppExclusiveConB = ppConB && (!ppConA || ppSide === "B");
  const ppExclusiveConA = ppConA && (!ppConB || ppSide !== "B");
  if (ppExclusiveConB) pp = "PPCB";
  else if (ppMomB && !ppConA && !ppConB) pp = "PPMB";
  else if (ppExclusiveConA) pp = "PPCA";
  else if (ppMomA && !ppConA && !ppConB) pp = "PPMA";
  else if (ppInside && !ppConA && !ppConB) pp = "PPVR";
  else if (
    r.PD15MPPVolAPass === true &&
    !ppConA &&
    !ppConB &&
    !ppMomA &&
    !ppMomB &&
    !ppInside
  )
    pp = "PPVA";
  else if (
    r.PD15MPPVolBPass === true &&
    !ppConA &&
    !ppConB &&
    !ppMomA &&
    !ppMomB &&
    !ppInside &&
    r.PD15MPPVolAPass !== true
  )
    pp = "PPVB";

  return joinCandleCheck(pp, p);
}
