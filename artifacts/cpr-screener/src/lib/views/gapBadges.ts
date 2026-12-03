import type { CPRResult } from "../cpr";
import type { GapBadgeLetter1, GapBadgeLetter2, GapBadgeLetterAB } from "./types";

export function buildGapBadgeLabel(
  letter1: GapBadgeLetter1,
  letter2: GapBadgeLetter2,
  letter3: GapBadgeLetterAB,
  letter4: GapBadgeLetterAB,
  gapWinsPrev: boolean,
  gapWinsToday: boolean
): string {
  const part3 = gapWinsPrev ? `Gap${letter3}` : letter3;
  const part4 = gapWinsToday ? `${letter4}Gap` : letter4;
  return `${letter1}${letter2}-${part3}${part4}`;
}

export function computeGapBadge(r: CPRResult): string {
  const letter1: GapBadgeLetter1 =
    r.RRSSGapCategory === "RRGap" ? "R" : r.RRSSGapCategory === "SSGap" ? "S" : "Q";
  const letter2: GapBadgeLetter2 =
    r.PDHPDLGapCategory === "HHGap" ? "H" : r.PDHPDLGapCategory === "LLGap" ? "L" : "Q";

  const prevSW = r.prevCPR.HLSwitch;
  const todaySW = r.todayCPR.HLSwitch;
  const letter3: GapBadgeLetterAB = prevSW === "HL-A" ? "A" : prevSW === "HL-B" ? "B" : "Q";
  const letter4: GapBadgeLetterAB = todaySW === "HL-A" ? "A" : todaySW === "HL-B" ? "B" : "Q";

  const gapWinsPrev = prevSW !== "HL-Q" && r.hlGapWinner === "prev";
  const gapWinsToday = todaySW !== "HL-Q" && r.hlGapWinner === "today";

  return buildGapBadgeLabel(letter1, letter2, letter3, letter4, gapWinsPrev, gapWinsToday);
}

export const ALL_GAP_BADGES: string[] = (() => {
  const letter1s: GapBadgeLetter1[] = ["R", "S", "Q"];
  const letter2s: GapBadgeLetter2[] = ["H", "L", "Q"];
  const abqs: GapBadgeLetterAB[] = ["A", "B", "Q"];
  const winners: Array<"prev" | "today" | "none"> = ["prev", "today", "none"];

  const seen = new Set<string>();
  const out: string[] = [];
  for (const letter1 of letter1s) {
    for (const letter2 of letter2s) {
      for (const letter3 of abqs) {
        for (const letter4 of abqs) {
          for (const winner of winners) {
            const gapWinsPrev = letter3 !== "Q" && winner === "prev";
            const gapWinsToday = letter4 !== "Q" && winner === "today";
            const label = buildGapBadgeLabel(letter1, letter2, letter3, letter4, gapWinsPrev, gapWinsToday);
            if (!seen.has(label)) {
              seen.add(label);
              out.push(label);
            }
          }
        }
      }
    }
  }
  out.sort();
  return out;
})();

export function matchesGapBadge(r: CPRResult, badge: string): boolean {
  return computeGapBadge(r) === badge;
}

import {
  ALL_CANDLE_CHECKS,
  type CandleCheckCode,
  CANDLE_CHECK_OPTIONS,
  matchesCandleCheck,
  candleCheckToCategoryKey,
} from "./candleChecks.ts";
import { splitCPRSize } from "./cprSizes.ts";

export {
  ALL_CANDLE_CHECKS,
  type CandleCheckCode,
  CANDLE_CHECK_OPTIONS,
  matchesCandleCheck,
  candleCheckToCategoryKey,
};

/** Same ladder rungs as Entry — used by Create/Edit/Copy View Stoploss dropdown. */
export const STOPLOSS_OPTIONS = [
  "R4", "R3", "R2", "R1", "PH", "TC", "Pivot", "BC", "PL", "S1", "S2", "S3", "S4",
] as const;

export const ENTRY_OPTIONS = [
  "R4",
  "R3",
  "R2",
  "R1",
  "PH",
  "TC",
  "Pivot",
  "BC",
  "PL",
  "S1",
  "S2",
  "S3",
  "S4",
];

export const TARGET_OPTIONS = [
  "PR4",
  "PS4",
  "PH",
  "R1",
  "R2",
  "R3",
  "R4",
  "PL",
  "S1",
  "S2",
  "S3",
  "S4",
];

/**
 * Strip trailing disambiguation suffixes (-13, -ANY, -P13, -PANY, -LC\d+) from a View key
 * to get the underlying composed structural key (e.g. entry-candleCheck-pattern-gap-target).
 */
export function stripDisambiguationSuffixes(key: string): string {
  let prev = (key || "").trim();
  while (true) {
    const next = prev.replace(/-(?:13|ANY|P13|PANY|LC\d+)$/, "");
    if (next === prev) break;
    prev = next;
  }
  return prev;
}

export function parseComposedViewKey(
  key: string
): {
  patternKey: string;
  entry?: string;
  target?: string;
  gapBadge?: string;
  candleCheck?: string;
  prevCPRSize?: string;
  todayCPRSize?: string;
} {
  let rest = stripDisambiguationSuffixes(key);

  let entry: string | undefined;
  for (const opt of ENTRY_OPTIONS) {
    if (rest.startsWith(`${opt}-`)) {
      entry = opt;
      rest = rest.slice(opt.length + 1);
      break;
    }
  }

  let candleCheck: string | undefined;
  // Combined PP + P segment first (e.g. "PPCA+CA"), as produced by joinCandleCheck.
  const combined = /^(PPC[AB]\+(?:CA|MA|VR|CB|MB))(?=-|$)/.exec(rest);
  if (combined) {
    candleCheck = combined[1];
    rest = rest === candleCheck ? "" : rest.slice(candleCheck.length + 1);
  } else {
    for (const code of ALL_CANDLE_CHECKS) {
      if (rest === code || rest.startsWith(`${code}-`)) {
        candleCheck = code;
        rest = rest === code ? "" : rest.slice(code.length + 1);
        break;
      }
    }
  }

  let prevCPRSize: string | undefined;
  let todayCPRSize: string | undefined;
  // Match CPR size segment: e.g. "pMini+Mega", "pMini", "Mega"
  const cprSizeMatch = /^((?:p(?:micro|tiny|mini|small|medium|large|mega|giant)\+)?(?:micro|tiny|mini|small|medium|large|mega|giant)|p(?:micro|tiny|mini|small|medium|large|mega|giant))(?=-|$)/i.exec(rest);
  if (cprSizeMatch) {
    const rawSize = cprSizeMatch[1];
    const { prev, today } = splitCPRSize(rawSize);
    if (prev || today) {
      prevCPRSize = prev;
      todayCPRSize = today;
      rest = rest === rawSize ? "" : rest.slice(rawSize.length + 1);
    }
  }

  let target: string | undefined;
  for (const opt of TARGET_OPTIONS) {
    if (rest.endsWith(`-${opt}`)) {
      target = opt;
      rest = rest.slice(0, -(opt.length + 1));
      break;
    }
  }

  let gapBadge: string | undefined;
  for (const badge of ALL_GAP_BADGES) {
    if (rest.endsWith(`-${badge}`)) {
      gapBadge = badge;
      rest = rest.slice(0, -(badge.length + 1));
      break;
    }
  }

  return { patternKey: rest, entry, target, gapBadge, candleCheck, prevCPRSize, todayCPRSize };
}

