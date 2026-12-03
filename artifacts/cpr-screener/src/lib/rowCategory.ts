import type { CPRResult } from "./cpr";

/**
 * Which top-level category a scanned row belongs to, read directly off its
 * own classification flags — the SAME flags the top-level "category" Views
 * gate on. These are mutually exclusive partitions computed upstream in
 * cpr.ts (R1AbovePR4/S1BelowPS4 are true complements of levelsabove/
 * levelsbelow, and touchCategory already applies the shared precedence
 * rule), so every row resolves to at most one category whether or not it
 * also matches a specific curated View. Shared by SignalDesk and the
 * Screener table row so the two never drift apart.
 */
export function getRowCategory(
  r: Pick<
    CPRResult,
    "LevelsAbove" | "R1AbovePR4" | "LevelsBelow" | "compressed" | "expanded" | "S1BelowPS4" | "touchCategory"
  >
): string {
  if (r.LevelsAbove) return "levelsabove";
  if (r.R1AbovePR4) return "R1AbovePR4";
  if (r.LevelsBelow) return "levelsbelow";
  if (r.compressed) return "compressed";
  if (r.expanded) return "expanded";
  if (r.S1BelowPS4) return "BPS4";
  if (r.touchCategory) return "touch";
  return "";
}

/** Friendly display names for registry navigation keys. */
export const CATEGORY_LABELS: Record<string, string> = {
  levelsabove: "Level Above",
  levelsbelow: "Level Below",
  compressed: "Compressed",
  expanded: "Expanded",
  R1AbovePR4: "Above Level4",
  BPS4: "Below Level4",
  touch: "Touch",
  copyViews: "Created Views",
};

/** Falls back to the raw key so a brand-new category never silently vanishes. */
export function getCategoryLabel(rawCategory: string): string {
  if (!rawCategory) return "";
  return CATEGORY_LABELS[rawCategory] ?? rawCategory;
}

/** Faint text colour per category, for the plain caption in the Screener row. */
export const CATEGORY_TEXT_COLORS: Record<string, string> = {
  levelsabove: "text-emerald-400/80",
  R1AbovePR4: "text-emerald-300/80",
  levelsbelow: "text-rose-400/80",
  BPS4: "text-rose-300/80",
  compressed: "text-amber-400/80",
  expanded: "text-sky-400/80",
  touch: "text-lime-300",
};

/**
 * Level Above + Narow-A (narrow CPR rising): fold into one symbol caption
 * "NARROW ABOVE" and hide the separate Narow-A pattern badge.
 */
export function isLevelNarrowAbove(
  r: Pick<CPRResult, "LevelsAbove" | "narrowCPR" | "cprRising"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  return (
    r.LevelsAbove === true &&
    r.narrowCPR === true &&
    !inside &&
    r.cprRising === true
  );
}

/** Compressed + Narrow-A (rising CPR): fold into "COMPRESS N-ABOVE" and hide Narow-A. */
export function isCompressedNarrowAbove(
  r: Pick<CPRResult, "compressed" | "narrowCPR" | "cprRising"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  return r.compressed === true && r.narrowCPR === true && !inside && r.cprRising === true;
}

/** Compressed + Narrow-B (falling CPR): fold into "NARROW-B COMP" and hide Narow-B. */
export function isCompressedNarrowBelow(
  r: Pick<CPRResult, "compressed" | "narrowCPR" | "cprFalling"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  return r.compressed === true && r.narrowCPR === true && !inside && r.cprFalling === true;
}

/** Compressed + Wide-A (rising CPR): fold into "WIDE-A COMPRESS" and hide Wide-A. */
export function isCompressedWideAbove(
  r: Pick<CPRResult, "compressed" | "strWideCPR" | "cprRising"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
    outCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  return r.compressed === true && r.strWideCPR === true && !inside && !r.outCPR && r.cprRising === true;
}

/** Compressed + Wide-B (falling CPR): fold into "WIDE-B COMPRESS" and hide Wide-B. */
export function isCompressedWideBelow(
  r: Pick<CPRResult, "compressed" | "strWideCPR" | "cprFalling"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
    outCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  return r.compressed === true && r.strWideCPR === true && !inside && !r.outCPR && r.cprFalling === true;
}

/**
 * Expanded rows: which Narow/Wide + A/B merged badge the Level status logic
 * would show (mirrors narrowMerge/wideMerge in ScreenerUtils). These fold into
 * the symbol caption as "Narrow-A(EXP)" / "Narrow-B(EXP)" / "Wide-A(EXP)" /
 * "Wide-B(EXP)" and the Pattern-column badge is hidden. Overlap (AoV/BoV)
 * rows are not included — they keep their own TOUCH/OVERLAP handling.
 */
export function getExpandedWidthMerge(
  r: Pick<CPRResult, "expanded" | "narrowCPR" | "strWideCPR" | "cprRising" | "cprFalling" | "overlapHigher"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
    outCPR?: boolean;
  },
): { kind: "Narrow" | "Wide"; side: "A" | "B" } | null {
  if (r.expanded !== true) return null;
  const inside = !!(r.InsideCPR || r.insideCPR);
  const isNarrow = r.narrowCPR === true && !inside;
  const showWide = r.strWideCPR === true && !r.outCPR;
  if (isNarrow) {
    if (r.overlapHigher) return null;
    if (r.cprRising) return { kind: "Narrow", side: "A" };
    if (r.cprFalling) return { kind: "Narrow", side: "B" };
  }
  if (showWide) {
    if (r.overlapHigher) return null;
    if (r.cprRising) return { kind: "Wide", side: "A" };
    if (r.cprFalling) return { kind: "Wide", side: "B" };
  }
  return null;
}

/**
 * Level Below + Narow-B (narrow CPR falling): fold into "NARROW BELOW" (pink)
 * and hide the separate Narow-B pattern badge.
 */
export function isLevelNarrowBelow(
  r: Pick<CPRResult, "LevelsBelow" | "narrowCPR" | "cprFalling"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  return (
    r.LevelsBelow === true &&
    r.narrowCPR === true &&
    !inside &&
    r.cprFalling === true
  );
}


/**
 * Level Above + Wide-A (wide CPR rising): fold into "WIDE ABOVE" and hide Wide-A badge.
 */
export function isLevelWideAbove(
  r: Pick<CPRResult, "LevelsAbove" | "strWideCPR" | "cprRising"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
    outCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  const out = !!r.outCPR;
  return (
    r.LevelsAbove === true &&
    r.strWideCPR === true &&
    !inside &&
    !out &&
    r.cprRising === true
  );
}

/** Level 4 Above + Narow-A: fold the badge into the "NARROW-A LEVEL4" caption. */
export function isLevel4NarrowAbove(
  r: Pick<CPRResult, "R1AbovePR4" | "narrowCPR" | "cprRising"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  return r.R1AbovePR4 === true && r.narrowCPR === true && !inside && r.cprRising === true;
}

/** Below Level4 + Narow-B: fold the badge into the "NARROW-B LEVEL4" caption. */
export function isLevel4NarrowBelow(
  r: Pick<CPRResult, "S1BelowPS4" | "narrowCPR" | "cprFalling"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  return r.S1BelowPS4 === true && r.narrowCPR === true && !inside && r.cprFalling === true;
}

/** Level 4 Above + Wide-A: fold the badge into the "W-ABOVE LEVEL4" caption. */
export function isLevel4WideAbove(
  r: Pick<CPRResult, "R1AbovePR4" | "strWideCPR" | "cprRising"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
    outCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  const out = !!r.outCPR;
  return (
    r.R1AbovePR4 === true &&
    r.strWideCPR === true &&
    !inside &&
    !out &&
    r.cprRising === true
  );
}

/** Level Below + Wide-B: fold the badge into the "WIDE BELOW" caption. */
export function isLevelWideBelow(
  r: Pick<CPRResult, "LevelsBelow" | "strWideCPR" | "cprFalling"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
    outCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  const out = !!r.outCPR;
  return (
    r.LevelsBelow === true &&
    r.strWideCPR === true &&
    !inside &&
    !out &&
    r.cprFalling === true
  );
}

/** Below Level4 + Wide-B: fold the badge into the "W-BELOW LEVEL4" caption. */
export function isLevel4WideBelow(
  r: Pick<CPRResult, "S1BelowPS4" | "strWideCPR" | "cprFalling"> & {
    InsideCPR?: boolean;
    insideCPR?: boolean;
    outCPR?: boolean;
  },
): boolean {
  const inside = !!(r.InsideCPR || r.insideCPR);
  const out = !!r.outCPR;
  return (
    r.S1BelowPS4 === true &&
    r.strWideCPR === true &&
    !inside &&
    !out &&
    r.cprFalling === true
  );
}

/** Symbol-cell category line (Screener + Backtest). */
export function getSymbolCategoryCaption(
  r: Parameters<typeof getRowCategory>[0] &
    Pick<CPRResult, "narrowCPR" | "cprRising" | "cprFalling" | "strWideCPR" | "overlapHigher" | "overlapLower"> & {
      outCPR?: boolean;
      InsideCPR?: boolean;
      insideCPR?: boolean;
    },
): {
  label: string;
  className: string;
  segments?: Array<{ label: string; className: string }>;
  /** Render segments with no space between them (e.g. "Narrow-B(EXP)"). */
  tight?: boolean;
} | null {
  if (isLevel4NarrowAbove(r)) {
    return {
      label: "NARROW-A LEVEL4",
      className: CATEGORY_TEXT_COLORS.R1AbovePR4 ?? "text-emerald-300/80",
    };
  }
  if (isLevel4NarrowBelow(r)) {
    return {
      label: "NARROW-B LEVEL4",
      className: CATEGORY_TEXT_COLORS.BPS4 ?? "text-rose-300/80",
    };
  }
  if (isLevelNarrowAbove(r)) {
    return {
      label: "NARROW ABOVE",
      className: CATEGORY_TEXT_COLORS.levelsabove ?? "text-emerald-400/80",
    };
  }
  if (isLevelNarrowBelow(r)) {
    return {
      label: "NARROW BELOW",
      className: "text-[#ff6bb5]",
    };
  }
  if (isCompressedNarrowAbove(r)) {
    return {
      label: "COMPRESS N-ABOVE",
      className: CATEGORY_TEXT_COLORS.compressed ?? "text-amber-400/80",
    };
  }
  if (isCompressedNarrowBelow(r)) {
    const compClass = CATEGORY_TEXT_COLORS.compressed ?? "text-amber-400/80";
    return {
      label: "NARROW-B COMP",
      className: compClass,
      segments: [
        { label: "NARROW-B", className: "text-[#ff6bb5]" },
        { label: "COMP", className: compClass },
      ],
    };
  }
  if (isCompressedWideAbove(r) || isCompressedWideBelow(r)) {
    const compClass = CATEGORY_TEXT_COLORS.compressed ?? "text-amber-400/80";
    const above = isCompressedWideAbove(r);
    const name = above ? "WIDE-A" : "WIDE-B";
    return {
      label: `${name} COMPRESS`,
      className: compClass,
      segments: [
        { label: name, className: above ? "text-green-400" : "text-[#ff6bb5]" },
        { label: "COMPRESS", className: compClass },
      ],
    };
  }
  const expMerge = getExpandedWidthMerge(r);
  if (expMerge) {
    const expClass = CATEGORY_TEXT_COLORS.expanded ?? "text-sky-400/80";
    const name = `${expMerge.kind}-${expMerge.side}`;
    return {
      label: `${name}(EXP)`,
      className: expClass,
      tight: true,
      segments: [
        { label: name, className: expMerge.side === "A" ? "text-green-400" : "text-[#ff6bb5]" },
        { label: "(EXP)", className: expClass },
      ],
    };
  }
  if (isLevelWideAbove(r)) {
    return {
      label: "WIDE ABOVE",
      className: CATEGORY_TEXT_COLORS.levelsabove ?? "text-emerald-400/80",
    };
  }
  if (isLevel4WideAbove(r)) {
    return {
      label: "W-ABOVE LEVEL4",
      className: CATEGORY_TEXT_COLORS.R1AbovePR4 ?? "text-emerald-300/80",
    };
  }
  if (isLevelWideBelow(r)) {
    return {
      label: "WIDE BELOW",
      className: "text-[#ff6bb5]",
    };
  }
  if (isLevel4WideBelow(r)) {
    return {
      label: "W-BELOW LEVEL4",
      className: CATEGORY_TEXT_COLORS.BPS4 ?? "text-rose-300/80",
    };
  }
  const touchColor = CATEGORY_TEXT_COLORS.touch ?? "text-lime-300";
  if (r.touchCategory && r.overlapHigher && r.narrowCPR) {
    return {
      label: "OVERLAP NARROW-A",
      className: touchColor,
      segments: [
        { label: "OVERLAP", className: touchColor },
        { label: "NARROW-A", className: "text-green-400" },
      ],
    };
  }
  if (r.touchCategory && r.overlapLower && r.narrowCPR) {
    return {
      label: "OVERLAP NARROW-B",
      className: touchColor,
      segments: [
        { label: "OVERLAP", className: touchColor },
        { label: "NARROW-B", className: "text-[#ff6bb5]" },
      ],
    };
  }
  if (r.touchCategory && r.overlapHigher && r.strWideCPR) {
    return {
      label: "OVERLAP WIDE-A",
      className: touchColor,
      segments: [
        { label: "OVERLAP", className: touchColor },
        { label: "WIDE-A", className: "text-green-400" },
      ],
    };
  }
  if (r.touchCategory && r.overlapLower && r.strWideCPR) {
    return {
      label: "OVERLAP WIDE-B",
      className: touchColor,
      segments: [
        { label: "OVERLAP", className: touchColor },
        { label: "WIDE-B", className: "text-[#ff6bb5]" },
      ],
    };
  }
  const category = getRowCategory(r);
  if (!category) return null;
  return {
    label: getCategoryLabel(category),
    className: CATEGORY_TEXT_COLORS[category] ?? "text-muted-foreground",
  };
}
