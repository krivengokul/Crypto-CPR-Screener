/**
 * SRLadderDiff — compares prevCPR vs todayCPR (same CPRLevels shape used
 * throughout SRLadderPanel.tsx) against a View's own 13 Level Check
 * conditions (BACKTEST_TARGETS' levelCheckDefs in backtest.ts), flagging
 * whether each of the 13 lines held its expected relationship to the
 * other day, or crossed it.
 *
 * There is no generic/default check: a View with no levelCheckDefs has
 * no Level Check to run, and every function here reports that plainly
 * ("LevelCheck UnDefined") rather than falling back to a guessed rule.
 *
 * A condition's two named band lines (bandKeys) are meant to be an
 * unbroken, adjacent pair on the band day. If some other one of the 13
 * lines has moved in between them since the View's levelCheckDefs was
 * written, the band no longer means what the condition intended — so a
 * line only reports "Matching" when BOTH its value falls inside the
 * band AND no other band-day line intrudes between the two named
 * boundaries. An intruding line fails the check even if the subject
 * value is still numerically inside [low, high].
 *
 * Example output for a line whose condition is satisfied/not:
 *   S4 IN P-S4 & P-S3   (tick on the right)
 *   TC IN P-TC & P-PH   (X on the right) (TC above P-PV)
 *   PL IN P-PL & P-BC   (X on the right; intruder detail if band broken)
 */

import { memo } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import type { CPRLevels } from "@/lib/cpr";
import { inBandTolerant, strictlyBetweenTolerant } from "@/lib/levelEquality";

// Same 13 keys / order SRLadderPanel.tsx already uses (LEVEL_KEYS).
// Exported so BacktestPanel.tsx can build a from-scratch levelCheckDefs
// set for a View that doesn't have one yet — see
// deriveLevelCheckDefsForSymbol's "no sourceConditions" branch.
export const LEVEL_KEYS = [
  "r4", "r3", "r2", "prevHigh", "r1", "tc", "pivot", "bc", "prevLow", "s1", "s2", "s3", "s4",
] as const;

export type LevelKey = (typeof LEVEL_KEYS)[number];

// Same label mapping as SRLadderPanel.tsx's levelLabel().
function levelLabel(key: LevelKey): string {
  if (key === "prevHigh") return "PH";
  if (key === "prevLow") return "PL";
  if (key === "pivot") return "PV";
  return key.toUpperCase();
}

// Same color mapping as SRLadderPanel.tsx's levelColor(), reused so the
// diff list visually matches the ladder/chart it sits beside.
function levelColor(key: LevelKey): string {
  if (key === "tc") return "#FF5F1F";
  if (key === "pivot") return "#fde047";
  if (key === "bc") return "#FF00FF";
  if (key === "prevHigh") return "#38bdf8";
  if (key === "prevLow") return "#38bdf8";
  if (key.startsWith("r")) return "#4ade80";
  return "#ff6bb5"; // s1-s4 bright pink
}

/**
 * A View-specific Level Check condition for one of the 13 ADK ladder
 * lines (see backtest.ts's BacktestTargetDef.levelCheckDefs, where these
 * are actually defined per View). Structurally identical to the type of
 * the same name in backtest.ts — kept as a separate local type rather
 * than imported, since lib/ shouldn't import from pages/; the two stay
 * in sync because both are just "one of the 13 level keys, a subject,
 * and a two-key band" and never need anything more.
 *
 * `subject` is which day's value at `key` is being checked: "today" is
 * the common case (does today's own level sit inside a band drawn from
 * yesterday). "previous" is for a View's target/breakout rungs, where
 * the meaningful check runs the other way — did YESTERDAY's level get
 * absorbed into a band drawn from TODAY's new structure. Either way,
 * `bandKeys` is always read from the day `subject` is NOT.
 */
export type LevelCheckCondition = {
  key: LevelKey;
  subject: "today" | "previous";
  bandKeys: [LevelKey, LevelKey];
};

export type SRLevelCheck = {
  key: LevelKey;
  label: string;            // e.g. "TC"
  neighborKey: LevelKey;
  neighborLabel: string;    // e.g. "PH"
  prevSelf: number;
  prevNeighbor: number;
  today: number;
  matching: boolean;
  direction?: "above" | "below"; // set only when not matching
  text: string;              // full line incl. crossing detail — used by Vs. View Pass Baseline
  basicText: string;         // same line without the "(X above/below prev Y)" detail — used by Level Check
};

/**
 * Compares prevCPR vs todayCPR, line by line, against a View's own 13
 * Level Check conditions (that View's levelCheckDefs from
 * BACKTEST_TARGETS in backtest.ts — see LevelCheckCondition above).
 *
 * There is no generic fallback: when `conditions` is omitted or empty
 * (the View has no levelCheckDefs yet), this returns an empty array —
 * callers (getLadderMatchSummary, SRLadderDiffPanel) all treat that as
 * "no Level Check to show" rather than guessing at a rule.
 */
export interface LadderLabelPrefixes {
  /** Prefix for the level under test, e.g. "P-" → "P-R4". */
  subject: string;
  /** Prefix for the band levels it is tested against, e.g. "PP-" → "PP-R2". */
  band: string;
}

export function compareSRLadders(
  prevCPR: CPRLevels,
  todayCPR: CPRLevels,
  conditions?: LevelCheckCondition[],
  /** Optional display prefixes (P-13/13 check shows "P-R4 IN PP-R2 & PP-R3"). Display text only. */
  labelPrefixes?: LadderLabelPrefixes
): SRLevelCheck[] {
  if (!conditions || conditions.length === 0) return [];

  const results = conditions.map((cond) => {
    const subjectIsToday = cond.subject === "today";
    const subjectVal = (subjectIsToday ? todayCPR : prevCPR)[cond.key] as number;
    // The band always comes from the day `subject` is NOT.
    const bandCPR = subjectIsToday ? prevCPR : todayCPR;
    const bandA = bandCPR[cond.bandKeys[0]] as number;
    const bandB = bandCPR[cond.bandKeys[1]] as number;
    const lower = Math.min(bandA, bandB);
    const upper = Math.max(bandA, bandB);
    const valueInBand = inBandTolerant(subjectVal, lower, upper);

    const selfLabel = levelLabel(cond.key);
    const subjectPrefix = subjectIsToday ? (labelPrefixes?.subject ?? "") : "P-";
    const bandPrefix = subjectIsToday ? (labelPrefixes?.band ?? "P-") : "";
    // Name of the level under test in the "(X above Y)" detail.
    const selfName = subjectIsToday && labelPrefixes ? `${labelPrefixes.subject}${selfLabel}` : selfLabel;
    const [lowKey, highKey] =
      bandA <= bandB ? [cond.bandKeys[0], cond.bandKeys[1]] : [cond.bandKeys[1], cond.bandKeys[0]];
    const lowLabel = levelLabel(lowKey);
    const highLabel = levelLabel(highKey);

    // The condition's two named band lines only mean what they're
    // supposed to (an unbroken run from lowKey to highKey) if no OTHER
    // of the 13 lines from that same band day has moved in between
    // them. If one has — e.g. prev S1 sliding between prev PL and prev
    // BC — the band is no longer the adjacent pair the condition was
    // written against, so the check must fail even though subjectVal
    // still lands numerically inside [lower, upper].
    const bandKeySet = new Set<LevelKey>(cond.bandKeys);
    const interveningKeys = LEVEL_KEYS.filter((k) => {
      if (bandKeySet.has(k)) return false;
      const v = bandCPR[k] as number;
      return strictlyBetweenTolerant(v, lower, upper);
    });
    const bandIntact = interveningKeys.length === 0;

    const matching = valueInBand && bandIntact;

    let direction: "above" | "below" | undefined;
    let basicText: string;
    let text: string;

    if (matching) {
      basicText = `${subjectPrefix}${selfLabel} IN ${bandPrefix}${lowLabel} & ${bandPrefix}${highLabel}`;
      text = basicText;
    } else if (!valueInBand) {
      direction = subjectVal > upper ? "above" : "below";
      const crossed = direction === "above" ? highLabel : lowLabel;
      basicText = `${subjectPrefix}${selfLabel} IN ${bandPrefix}${lowLabel} & ${bandPrefix}${highLabel}`;
      text = `${basicText} (${selfName} ${direction} ${bandPrefix}${crossed})`;
    } else {
      // subjectVal is inside [lower, upper], but another band-day line
      // now sits between lowKey and highKey too — they're not adjacent
      // anymore, so this isn't a real match. List the intruder(s),
      // highest value first.
      const intruderLabels = interveningKeys
        .slice()
        .sort((a, b) => (bandCPR[b] as number) - (bandCPR[a] as number))
        .map((k) => `${bandPrefix}${levelLabel(k)}`)
        .join(", ");
      basicText = `${subjectPrefix}${selfLabel} IN ${bandPrefix}${lowLabel} & ${bandPrefix}${highLabel}`;
      text = `${basicText} (${intruderLabels} between ${bandPrefix}${lowLabel} and ${bandPrefix}${highLabel})`;
    }

    // neighborKey/neighborLabel/prevSelf/prevNeighbor aren't read by any
    // caller outside this file (only key/label/matching/text/basicText
    // are) — filled in with well-defined, if not perfectly "neighbor-
    // shaped", values for a "previous"-subject condition.
    return {
      key: cond.key,
      label: selfLabel,
      neighborKey: lowKey === cond.key ? highKey : lowKey,
      neighborLabel: lowKey === cond.key ? highLabel : lowLabel,
      prevSelf: prevCPR[cond.key] as number,
      prevNeighbor: bandA,
      today: todayCPR[cond.key] as number,
      matching,
      direction,
      text,
      basicText,
    };
  });

  // Match SRLadder's own ordering exactly: sort by that day's actual
  // value, high to low — not a fixed name order (SRLadder itself doesn't
  // use one either, since PH/R1 or S1/PL can swap position depending on
  // the day's real numbers). Today's value at each key is what's on
  // screen in the "Today S/R" ladder these lines sit beside, so that's
  // what this sorts on — regardless of which day (`subject`) the
  // condition actually tests.
  return results.sort((a, b) => b.today - a.today);
}

export function summarizeSRLadderDiff(checks: SRLevelCheck[]) {
  const matchingCount = checks.filter((c) => c.matching).length;
  return { matchingCount, notMatchingCount: checks.length - matchingCount, total: checks.length };
}

/**
 * Row-level rollup for table columns / aggregate stats (no JSX): given a
 * single symbol's prev/today CPR, returns the match count plus which
 * levels broke, and whether all 13 held (fullMatch).
 *
 * Always call this scoped to ONE View/Pattern's result set at a time
 * (e.g. BacktestPanel's `rows` for the currently selected dropdown
 * entry). Different Views have different base conditions and targets,
 * so "pass" means something different per View — pooling ladder-match
 * stats across multiple Views' symbols would compare apples to oranges.
 */
export function getLadderMatchSummary(
  prevCPR: CPRLevels,
  todayCPR: CPRLevels,
  conditions?: LevelCheckCondition[]
) {
  const checks = compareSRLadders(prevCPR, todayCPR, conditions);
  const hasConditions = checks.length > 0;
  const mismatches = checks.filter((c) => !c.matching);
  return {
    hasConditions,
    matchingCount: checks.length - mismatches.length,
    total: checks.length,
    mismatchLabels: mismatches.map((c) => c.label),
    fullMatch: hasConditions && mismatches.length === 0,
  };
}

/**
 * Compact list, styled to sit alongside SRLadder / CPRLevelChart inside
 * SRLadderPanel. Shows all 13 lines by default; pass showMatching={false}
 * to only surface the mismatches, which is usually what you're scanning for.
 *
 * Pass `conditions` (a View's levelCheckDefs from BACKTEST_TARGETS) —
 * there's no generic fallback, so omitting it (or a View with no
 * levelCheckDefs yet) renders "LevelCheck UnDefined" instead of a checklist.
 */

/** Compact heading: "13/13 MATCHING" / "P-13/13 MATCHING" (or n/total when not full). */
function formatLevelCheckHeading(title: string, matchingCount: number, total: number): string {
  const isPrev = title.startsWith("P-13/13") || title.includes("P-13/13");
  if (total > 0 && matchingCount === total) {
    return isPrev ? "P-13/13 MATCHING" : "13/13 MATCHING";
  }
  if (isPrev) return `P-${matchingCount}/${total} MATCHING`;
  return `${matchingCount}/${total} MATCHING`;
}

export const SRLadderDiffPanel = memo(function SRLadderDiffPanel({
  prevCPR,
  todayCPR,
  showMatching = true,
  conditions,
  title = "Level Check",
  labelPrefixes,
}: {
  prevCPR: CPRLevels;
  todayCPR: CPRLevels;
  showMatching?: boolean;
  conditions?: LevelCheckCondition[];
  /** Heading (e.g. "P-13/13 Level Check" for the Prev vs Prev-Prev check). */
  title?: string;
  /** Display prefixes for the level names, e.g. { subject: "P-", band: "PP-" } for the P-13/13 check. */
  labelPrefixes?: LadderLabelPrefixes;
}) {
  const checks = compareSRLadders(prevCPR, todayCPR, conditions, labelPrefixes);
  const { matchingCount, total } = summarizeSRLadderDiff(checks);
  const visible = showMatching ? checks : checks.filter((c) => !c.matching);

  if (total === 0) {
    return (
      <div className="min-w-0 w-max">
        <div className="mb-1.5 pl-2 text-left">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
            {title}
          </p>
        </div>
        <p className="text-[10px] text-muted-foreground px-2">LevelCheck UnDefined</p>
      </div>
    );
  }

  return (
    <div className="min-w-0 w-max">
      <div className="mb-1.5 pl-2 text-left">
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
          {formatLevelCheckHeading(title, matchingCount, total)}
        </p>
      </div>
      <div className="space-y-0.5 px-2">
        {visible.map((c) => (
          <div key={c.key} className="text-[10px] font-mono leading-tight">
            <span
              style={{ color: c.matching ? undefined : levelColor(c.key) }}
              className={c.matching ? "text-muted-foreground" : ""}
            >
              {c.basicText}
            </span>
            {c.matching ? (
              <CheckCircle2 className="inline-block w-3 h-3 text-emerald-400 align-[-2px] ml-1" />
            ) : (
              <XCircle className="inline-block w-3 h-3 text-red-400 align-[-2px] ml-1" />
            )}
            {!c.matching && c.text !== c.basicText ? (
              <span className="text-muted-foreground/80"> {c.text.slice(c.basicText.length)}</span>
            ) : null}
          </div>
        ))}
        {visible.length === 0 && (
          <p className="text-[10px] text-muted-foreground px-1">All 13 levels matching.</p>
        )}
      </div>
    </div>
  );
});