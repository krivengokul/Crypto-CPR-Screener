import { sameLevel, inBandTolerant, strictlyBetweenTolerant } from "@/lib/levelEquality";
import { OHLC, CPRResult, analyzeCPR, isExpandedPatternPair, OUTER_PATTERN_KEYS, pickOuterLevelPattern } from "./cpr";
import { fetchTopUSDTSymbols, fetchDailyKlines, isLiveDailyCandle } from "./binance";
import {
  buildViewTree,
  type ViewTreeNode,
  VIEWS,
  getView,
  type ViewDef,
  passesView,
  matchesGapBadge,
  ALL_GAP_BADGES,
  matchesCandleCheck,
  ALL_CANDLE_CHECKS,
  matchesCPRSize,
  parseComposedViewKey,
  stripDisambiguationSuffixes,
  isRequireFullMatchOn,
  areLevelCheckDefsEqual,
  resolveCreateViewKey,
  resolveEditViewKey,
  registerSessionView,
  replaceSessionView,
  getViewCreatedAt,
} from "./views";
import type { CPRSizeKey } from "./views/cprSizes";
import { gradeTargetHit } from "./backtestOutcome";
import {
  findPD15MBelowTCPass,
  findPreviousConsolidateAPassWithZone,
  findInsideR1S1DetailPass,
  findVolADetailPass,
  findVolBDetailPass,
  findPreviousUpexPass,
  getPrevious15MACeiling,
  getPrevious15MAExtremeLow,
  getConsolidateABc,
  getConsolidateAPivot,
  pickExclusiveConsolidateSide,
  getConsolidateBPivot,
  getConsolidateBTc,
  getPD15MBelowTCFailureNote,
  getPD15MBelowTCPassNote,
  getPrevious15MBFloor,
  getPrevious15MBExtremeHigh,
  previousUpexSessionStartUtcMs,
  findCPRBOSymbols,
  getCPRBOLevels,
  findPDHBOSymbols,
  findPDLBOSymbols,
} from "./15MCandleCheck";
export type BacktestSource = "binance";
export const CPRBO_CATEGORY_KEY = "cprbo";
export const PDHBO_CATEGORY_KEY = "pdhbo";
export const PDLBO_CATEGORY_KEY = "pdlbo";
/** Historical session reached R4 (entry-day high ≥ todayCPR.R4). */
export const PASS_R4_CATEGORY_KEY = "pass-r4";
/** Historical session reached S4 (entry-day low ≤ todayCPR.S4). */
export const PASS_S4_CATEGORY_KEY = "pass-s4";

export interface BacktestCPRSizeFilter {
  prev?: CPRSizeKey | "";
  today?: CPRSizeKey | "";
}

function matchesBacktestCPRSizeFilter(
  result: CPRResult,
  filter?: BacktestCPRSizeFilter,
): boolean {
  return !filter || matchesCPRSize(result, filter.prev, filter.today);
}

/**
 * A backtestable pattern needs a machine-readable target level, not just
 * the descriptive "Target" text in Screener.tsx's legend. Each entry here
 * pins down: which CPR level counts as "the target" for that pattern, and
 * whether price needs to go UP to it (bullish) or DOWN to it (bearish).
 *
 * v1 scope: only 2 patterns, chosen to exercise both target styles you'll
 * need later — "target = today's own CPR level" vs "target = previous
 * day's CPR level". Add more entries here once this is validated; each one
 * needs its target level worked out from that pattern's legend/condition.
 */
/**
 * A single View's Level Check rule for one of the 13 ADK ladder lines
 * (R4, R3, R2, PH, R1, TC, Pivot, BC, PL, S1, S2, S3, S4).
 *
 * `subject` picks which day's value at `key` is being tested: "today" is
 * the common case — does today's own level sit inside a band drawn from
 * yesterday's levels. "previous" runs the check the other way — did
 * YESTERDAY's level get absorbed into a band drawn from TODAY's new
 * structure; this is for a View's target/breakout rungs, where the
 * meaningful question is whether the old resistance/support zone is now
 * inside the new range, not whether today's own rung held its old spot.
 * Either way, `bandKeys` is always read from the day `subject` is NOT.
 */
export type LevelCheckKey =
  | "r4" | "r3" | "r2" | "prevHigh" | "r1" | "tc" | "pivot" | "bc"
  | "prevLow" | "s1" | "s2" | "s3" | "s4";

export interface LevelCheckCondition {
  key: LevelCheckKey;
  subject: "today" | "previous";
  bandKeys: [LevelCheckKey, LevelCheckKey];
}

/**
 * NEW: auto-derivation for levelCheckDefs — this is what a "Create View"
 * button in the SR Ladder panel would call instead of a human eyeballing
 * two ladders and writing 13 lines by hand (see the worked example this
 * replaces: A-A-AA-AA-U3L3-SSLLGap:R4's levelCheckDefs above).
 *
 * The rule, per rung:
 *   1. Find the TIGHTEST adjacent band from the OTHER day's 13 rungs
 *      containing this rung's value. Equality is treated as a valid
 *      boundary, using the same tolerance as CPR classification. This is
 *      important when (for example) today's S2 equals previous S4:
 *      the generated band must be [today S1, today S2], not [today S1,
 *      today S3] with today's S2 incorrectly left inside the band.
 *   2. If no such band exists because the value breaks out beyond the
 *      OTHER day's entire range (e.g. today's own R4/R3 sitting above
 *      every prev level in a strong bullish shift), flip it: check
 *      whether YESTERDAY's rung at this key fits inside a band drawn
 *      from TODAY's structure instead (subject: "previous"). This is
 *      exactly the "did yesterday's R4/R3 get absorbed into today's
 *      new R3-R2 band" check we wrote by hand for the top two rungs —
 *      here it falls out automatically instead of being hardcoded to
 *      "the top two rungs", so it also works for a bearish View whose
 *      breakout happens at the bottom (S4/S3) instead of the top.
 *
 * No `direction` parameter is needed: the function just reacts to
 * whichever side of the ladder actually broke out in the reconstructed
 * CPRResult, so it self-adapts to bullish and bearish Views alike.
 */
export const LEVEL_CHECK_KEYS: LevelCheckKey[] = [
  "r4", "r3", "r2", "prevHigh", "r1", "tc", "pivot", "bc",
  "prevLow", "s1", "s2", "s3", "s4",
];

interface RungEntry {
  key: LevelCheckKey;
  value: number;
}


/** Closest value meaningfully greater than `target`, or null if none. */
function closestGreater(entries: RungEntry[], target: number): RungEntry | null {
  let best: RungEntry | null = null;
  for (const e of entries) {
    if (
      Number.isFinite(e.value) &&
      e.value > target &&
      !sameLevel(e.value, target) &&
      (!best || e.value < best.value)
    ) best = e;
  }
  return best;
}

/** Closest value meaningfully less than `target`, or null if none. */
function closestLesser(entries: RungEntry[], target: number): RungEntry | null {
  let best: RungEntry | null = null;
  for (const e of entries) {
    if (
      Number.isFinite(e.value) &&
      e.value < target &&
      !sameLevel(e.value, target) &&
      (!best || e.value > best.value)
    ) best = e;
  }
  return best;
}

/**
 * Tightest adjacent band from `entries` containing `value`, as
 * [higherKey, lowerKey].
 *
 * If value equals a rung within the level tolerance, that rung is used as
 * the nearest boundary and the next rung above it is preferred. This keeps
 * an equality such as today's S2 == previous S4 from skipping S2 and
 * generating the non-adjacent [S1, S3] band.
 */
function tightestAdjacentBand(entries: RungEntry[], value: number): [LevelCheckKey, LevelCheckKey] | null {
  const equal = entries.find((e) => Number.isFinite(e.value) && sameLevel(e.value, value));
  if (equal) {
    const upper = closestGreater(entries, equal.value);
    if (upper) return [upper.key, equal.key];

    const lower = closestLesser(entries, equal.value);
    if (lower) return [equal.key, lower.key];

    return null;
  }

  const upper = closestGreater(entries, value);
  const lower = closestLesser(entries, value);
  if (!upper || !lower) return null;
  return [upper.key, lower.key];
}

/**
 * Shared bracket lookup for both Backtest and Copy View.
 *
 * The band belongs to the opposite day's ladder, so the same-named level is
 * a valid candidate. For example, EU2L4 explicitly places previous S4
 * between today's S4 and S3; excluding today's S4 would make that valid
 * condition impossible to derive.
 */
export function findTightestAdjacentBand(
  bandCPR: CPRResult["todayCPR"],
  value: number
): [LevelCheckKey, LevelCheckKey] | null {
  const entries: RungEntry[] = LEVEL_CHECK_KEYS.map((key) => ({
    key,
    value: (bandCPR as unknown as Record<LevelCheckKey, number>)[key],
  }));
  return tightestAdjacentBand(entries, value);
}

/**
 * Evaluates a View's levelCheckDefs against a specific result's
 * prevCPR/todayCPR, returning whether ALL conditions matched. Same
 * subject/band semantics as compareSRLadders in pages/SRLadderDiff.tsx —
 * duplicated here rather than imported, since lib/ shouldn't import from
 * pages/ (same reason LevelCheckCondition itself is a local type there
 * instead of importing this one).
 *
 * A View with no levelCheckDefs at all imposes no extra gate — it's
 * still filtered purely by its passesPattern condition, same as before
 * this existed. A View WITH levelCheckDefs (via Copy View / Create View)
 * is stricter: a row only counts as matching the View if it also hits
 * the View's full signature, not just the underlying real-time/backtest
 * condition — otherwise a copied View would show every row the ORIGINAL
 * condition matches, most of which may only partially resemble the
 * specific setup the copy was made to capture.
 *
 * FIX: this used to only check "does the subject value fall inside
 * [lower, upper]?", which is a WEAKER test than compareSRLadders/
 * getLadderMatchSummary's own "Matching" rule (SRLadderDiff.tsx) — that
 * one additionally requires the band to be INTACT: no other one of the
 * 13 same-day lines may sit strictly between the two named band
 * boundaries, or the pair is no longer the adjacent band the condition
 * was written against. Because this function skipped that second half,
 * a symbol could pass this gate (raw value happens to land inside
 * [lower, upper]) while the "Ladder Check" column — built from the SAME
 * levelCheckDefs via getLadderMatchSummary — scored it well under
 * 13/13, since that column DOES apply the intact-band rule. That
 * mismatch is exactly how a View like "C-CL3U3-SH-AGapB-S4" could show
 * rows with a 5/13 Ladder Check: they passed the loose gate here but
 * fail the strict one everyone actually reads as "matching". Mirroring
 * the same intact-band check here makes levelCheckFullyMatches(r,
 * conditions) === true exactly when getLadderMatchSummary(r.prevCPR,
 * r.todayCPR, conditions).fullMatch === true — i.e. only genuine 13/13
 * rows pass the View from here on, for both the live Screener
 * (ScreenerUtils.tsx's passesPattern) and Backtest (below).
 */
export function levelCheckFullyMatches(r: CPRResult, conditions: LevelCheckCondition[] | undefined): boolean {
  if (!conditions || conditions.length === 0) return true;
  const today = r.todayCPR as unknown as Record<LevelCheckKey, number>;
  const prev = r.prevCPR as unknown as Record<LevelCheckKey, number>;

  return conditions.every((cond) => {
    const subjectIsToday = cond.subject === "today";
    const subjectVal = (subjectIsToday ? today : prev)[cond.key];
    const bandCPR = subjectIsToday ? prev : today;
    const bandA = bandCPR[cond.bandKeys[0]];
    const bandB = bandCPR[cond.bandKeys[1]];
    const lower = Math.min(bandA, bandB);
    const upper = Math.max(bandA, bandB);
    if (!inBandTolerant(subjectVal, lower, upper)) return false;

    // Band-intact check — same rule as compareSRLadders: any OTHER of
    // the 13 same-day (bandCPR) lines strictly between lower/upper
    // breaks the band, even though subjectVal itself still numerically
    // qualifies.
    const bandKeySet = new Set<LevelCheckKey>(cond.bandKeys);
    for (const key of LEVEL_CHECK_KEYS) {
      if (bandKeySet.has(key)) continue;
      const v = bandCPR[key];
      if (Number.isFinite(v) && strictlyBetweenTolerant(v, lower, upper)) return false;
    }
    return true;
  });
}

/**
 * Prev vs Prev-Prev days CPR (ppCPR vs prevCPR) full 13/13 Level Check.
 * Reuses levelCheckFullyMatches with prevCPR acting as "today" and ppCPR as "previous".
 */
export function prevLevelCheckFullyMatches(
  r: CPRResult,
  conditions: LevelCheckCondition[] | undefined,
): boolean {
  if (!conditions || conditions.length === 0) return true;
  if (!r.ppCPR) return false;
  return levelCheckFullyMatches(
    { ...r, todayCPR: r.prevCPR, prevCPR: r.ppCPR } as CPRResult,
    conditions,
  );
}

/**
 * Derives all 13 LevelCheckCondition rows for a View from a single real
 * reconstructed CPRResult (e.g. whatever's currently on screen in the SR
 * Ladder panel when "Create View" is clicked) — see the algorithm
 * comment above. `CPRResult["todayCPR"]`/`["prevCPR"]` are assumed to
 * expose a property per LevelCheckKey (r4, r3, ..., prevHigh, ...,
 * prevLow, ..., s4), matching how getTarget/getEntry/getStoploss above
 * already read them (e.g. `r.todayCPR.r4`).
 */
export function deriveLevelCheckDefs(r: CPRResult): LevelCheckCondition[] {
  const today = r.todayCPR as unknown as Record<LevelCheckKey, number>;
  const prev = r.prevCPR as unknown as Record<LevelCheckKey, number>;

  const todayEntries: RungEntry[] = LEVEL_CHECK_KEYS.map((key) => ({ key, value: today[key] }));
  const prevEntries: RungEntry[] = LEVEL_CHECK_KEYS.map((key) => ({ key, value: prev[key] }));

  // Expanded pairs (EU2L4/EU3L4/EUTL3/EL2U4/...): today's structure
  // expands on prev's rather than sitting inside it, so grade the whole
  // ladder uniformly as "did YESTERDAY's rung get absorbed into TODAY's
  // new structure" (subject: "previous") instead of the mixed per-rung
  // forward/reversed check below — that mixed check would otherwise flip
  // direction rung-by-rung as today's wider range progressively falls
  // outside prev's narrower one, producing an inconsistent signature.
  if (isExpandedPatternPair(r.todayCPR, r.prevCPR)) {
    const defs: LevelCheckCondition[] = [];
    for (const key of LEVEL_CHECK_KEYS) {
      const todayVal = today[key];
      const prevVal = prev[key];
      if (!Number.isFinite(todayVal) || !Number.isFinite(prevVal)) {
        console.warn(`[levelCheck] "${key}" missing today/prev value — skipping`);
        continue;
      }
      const band = tightestAdjacentBand(todayEntries, prevVal);
      if (band) {
        defs.push({ key, subject: "previous", bandKeys: band });
      } else {
        console.warn(`[levelCheck] could not derive a "previous"-subject band for "${key}" — skipping`);
      }
    }
    return defs;
  }

  const defs: LevelCheckCondition[] = [];

  for (const key of LEVEL_CHECK_KEYS) {
    const todayVal = today[key];
    const prevVal = prev[key];
    if (!Number.isFinite(todayVal) || !Number.isFinite(prevVal)) {
      console.warn(`[levelCheck] "${key}" missing today/prev value — skipping`);
      continue;
    }

    // 1. Natural check: does today's rung sit inside a band from prev's ladder?
    const forwardBand = tightestAdjacentBand(prevEntries, todayVal);
    if (forwardBand) {
      defs.push({ key, subject: "today", bandKeys: forwardBand });
      continue;
    }

    // 2. Breakout: today's value is outside prev's entire range. Flip the
    // check — did YESTERDAY's rung get absorbed into TODAY's new structure?
    const reversedBand = tightestAdjacentBand(todayEntries, prevVal);
    if (reversedBand) {
      defs.push({ key, subject: "previous", bandKeys: reversedBand });
      continue;
    }

    // 3. Neither direction found a strict band — surface it rather than
    // silently emitting a bad rule (e.g. all 13 today/prev values equal,
    // or a genuinely broken reconstruction).
    console.warn(`[levelCheck] could not derive a band for "${key}" from either direction — skipping`);
  }

  return defs;
}

/** Derive 13 Level Check conditions for Prev vs Prev-Prev days CPR (ppCPR vs prevCPR). */
export function derivePrevLevelCheckDefs(r: CPRResult): LevelCheckCondition[] {
  if (!r.ppCPR) return [];
  return deriveLevelCheckDefs({ ...r, todayCPR: r.prevCPR, prevCPR: r.ppCPR } as CPRResult);
}

export interface CopyViewResult {
  ok: boolean;
  reason?:
    | "source-not-found"
    | "duplicate-key"
    | "source-not-in-tree"
    | "invalid-target"
    | "invalid-gap-badge"
    | "invalid-candle-check"
    | "invalid-entry"
    | "invalid-stoploss";
  cloned?: ViewDef;
}

/**
 * NEW: flat, indented list of every Category/Pattern/Subpattern node in
 * BACKTEST_CATEGORIES (Views excluded — they're leaves and can't host
 * children), for the Create/Copy View popovers' "attach under" dropdown.
 * Mirrors the same tree the "Category / Pattern / Subpattern / View"
 * picker at the top of BacktestPanel renders, so a person copying/
 * creating a View can file it under any node in that tree, not just a
 * flat, unrelated Screener-sidebar bucket.
 */
export function findContainingNodeKey(key: string): string | null {
  return getView(key)?.parentKey ?? null;
}

export interface AttachPointOption {
  key: string;
  label: string;
  depth: number; // 0 = category, 1 = Pattern, 2+ = nested Subpattern
  categoryLabel: string;
}

export function getAttachPointOptions(): AttachPointOption[] {
  const tree = buildViewTree();
  const opts: AttachPointOption[] = [];

  const walk = (nodes: ViewTreeNode[], depth: number, categoryLabel: string) => {
    for (const n of nodes) {
      if (n.kind === "pattern") {
        opts.push({ key: n.key, label: n.label, depth, categoryLabel });
        walk(n.children, depth + 1, categoryLabel);
      }
    }
  };

  for (const cat of tree) {
    if (cat.kind === "category") {
      opts.push({ key: cat.key, label: cat.label, depth: 0, categoryLabel: cat.label });
      walk(cat.children, 1, cat.label);
    }
  }

  return opts;
}


export {
  isRequireFullMatchOn,
  areLevelCheckDefsEqual,
  resolveCreateViewKey,
  resolveEditViewKey,
};

export interface CopyViewOverrides {
  direction?: "Up" | "Down";
  target?: string;
  entry?: string;
  stoploss?: string;
  gapBadge?: string;
  candleCheck?: string;
  prevCPRSize?: string;
  todayCPRSize?: string;
  prevLevelCheckDefs?: LevelCheckCondition[];
  requirePrevFullMatch?: boolean;
  carryT1?: boolean;
}

/** Validate shared View ingredients without mutating the registry. */
function validateViewIngredients(opts: {
  direction: "Up" | "Down";
  target: string;
  entry?: string;
  stoploss?: string;
  gapBadge?: string;
  candleCheck?: string;
  prevCPRSize?: string;
  todayCPRSize?: string;
}) {
  const isUp = opts.direction === "Up" || (opts.direction as string) === "bullish";
  const targetDefs = isUp ? BULLISH_TARGETS : BEARISH_TARGETS;
  const targetDef = targetDefs[opts.target];
  if (!targetDef) return { ok: false as const, reason: "invalid-target" as const };

  const entryDef = ENTRY_DEFS[opts.entry ?? (isUp ? "TC" : "BC")];
  if (!entryDef) return { ok: false as const, reason: "invalid-entry" as const };

  const stoplossDef = STOPLOSS_DEFS[opts.stoploss ?? (isUp ? "S1" : "R1")];
  if (!stoplossDef) return { ok: false as const, reason: "invalid-stoploss" as const };

  const trimmedGapBadge = opts.gapBadge?.trim();
  if (trimmedGapBadge && !ALL_GAP_BADGES.includes(trimmedGapBadge)) {
    return { ok: false as const, reason: "invalid-gap-badge" as const };
  }

  const trimmedCandleCheck = opts.candleCheck?.trim();
  if (trimmedCandleCheck && !isValidCandleCheckCode(trimmedCandleCheck)) {
    return { ok: false as const, reason: "invalid-candle-check" as const };
  }

  return {
    ok: true as const,
    isUp,
    targetDef,
    entryDef,
    stoplossDef,
    trimmedGapBadge,
    trimmedCandleCheck,
    trimmedPrevCPRSize: opts.prevCPRSize?.trim(),
    trimmedTodayCPRSize: opts.todayCPRSize?.trim(),
  };
}

function buildFilterCondition(
  baseKey: string,
  trimmedGapBadge?: string,
  trimmedCandleCheck?: string,
  trimmedPrevCPRSize?: string,
  trimmedTodayCPRSize?: string,
) {
  const hasFilter = Boolean(
    trimmedGapBadge || trimmedCandleCheck || trimmedPrevCPRSize || trimmedTodayCPRSize,
  );
  if (!hasFilter) return undefined;
  return (r: CPRResult) => {
    if (!passesView(r, baseKey)) return false;
    if (trimmedGapBadge && !matchesGapBadge(r, trimmedGapBadge)) return false;
    if (trimmedCandleCheck && !matchesCandleCheck(r, trimmedCandleCheck)) return false;
    if (trimmedPrevCPRSize && !matchesCPRSize(r, trimmedPrevCPRSize, undefined)) return false;
    if (trimmedTodayCPRSize && !matchesCPRSize(r, undefined, trimmedTodayCPRSize)) return false;
    return true;
  };
}

/**
 * Resolve the authoritative grading pattern key for an existing ViewDef.
 * Checks explicit conditionKey first, then a passesView(...) call inside a
 * custom filter condition, and finally falls back to parentKey / fallbackKey.
 */
export function resolveGradingPatternKey(
  view: ViewDef | undefined,
  fallbackKey: string,
): string {
  if (!view) return fallbackKey;
  if (view.conditionKey && view.conditionKey !== view.key) {
    return view.conditionKey;
  }
  if (view.condition) {
    const condText = view.condition.toString();
    const match = condText.match(/\bpassesView\s*\([^,]+,\s*["']([^"']+)["']\)/);
    if (match?.[1] && match[1] !== view.key) {
      return match[1];
    }
  }
  if (view.parentKey && view.parentKey !== view.key) {
    return view.parentKey;
  }
  return fallbackKey;
}

export function copyBacktestView(
  sourceKey: string,
  newKey: string,
  newLabel: string,
  _attachKey?: string,
  levelCheckDefs?: LevelCheckCondition[],
  requireFullMatch?: boolean,
  overrides?: CopyViewOverrides,
): CopyViewResult {
  const sourceView = getView(sourceKey);
  if (!sourceView) {
    return { ok: false, reason: "source-not-found" };
  }

  const effectiveReqPrevFull =
    overrides?.requirePrevFullMatch !== undefined
      ? overrides.requirePrevFullMatch
      : sourceView.requirePrevFullMatch;
  const effectiveCarryT1 =
    overrides?.carryT1 === true
      ? true
      : overrides?.carryT1 === false
        ? false
        : sourceView.carryT1;
  const rawPrevLevelChecks = overrides?.prevLevelCheckDefs ?? sourceView.prevLevelCheckDefs;
  const clonedPrevLevelChecks: LevelCheckCondition[] | undefined = rawPrevLevelChecks
    ? rawPrevLevelChecks.map(d => ({ ...d, bandKeys: [d.bandKeys[0], d.bandKeys[1]] }))
    : undefined;

  const resolved = resolveCreateViewKey(
    newKey,
    requireFullMatch,
    undefined,
    levelCheckDefs,
    effectiveReqPrevFull,
    clonedPrevLevelChecks,
  );
  if (resolved.conflict) {
    return { ok: false, reason: "duplicate-key" };
  }
  newKey = resolved.key;

  // Tree parent and conditionKey always equal the grading pattern (attachKey ignored).
  const conditionKey = resolveGradingPatternKey(sourceView, sourceKey);
  const resolvedParentKey = conditionKey;

  const clonedLevelChecks: LevelCheckCondition[] | undefined = levelCheckDefs
    ? levelCheckDefs.map(d => ({ ...d, bandKeys: [d.bandKeys[0], d.bandKeys[1]] }))
    : sourceView.levelCheckDefs
    ? sourceView.levelCheckDefs.map(d => ({ ...d, bandKeys: [d.bandKeys[0], d.bandKeys[1]] }))
    : undefined;

  if (overrides?.target !== undefined) {
    const validated = validateViewIngredients({
      direction: overrides.direction ?? (sourceView.direction === "Down" ? "Down" : "Up"),
      target: overrides.target,
      entry: overrides.entry,
      stoploss: overrides.stoploss,
      gapBadge: overrides.gapBadge,
      candleCheck: overrides.candleCheck,
      prevCPRSize: overrides.prevCPRSize,
      todayCPRSize: overrides.todayCPRSize,
    });
    if (!validated.ok) return { ok: false, reason: validated.reason };

    const patternKey = resolvedParentKey;
    const filterCondition = buildFilterCondition(
      patternKey,
      validated.trimmedGapBadge,
      validated.trimmedCandleCheck,
      validated.trimmedPrevCPRSize,
      validated.trimmedTodayCPRSize,
    );
    const {
      condition: _oldCondition,
      conditionKey: _oldConditionKey,
      standalone: _oldStandalone,
      ...sourceRest
    } = sourceView;

    const newViewDef: ViewDef = {
      ...sourceRest,
      key: newKey,
      createdAt: new Date().toISOString(),
      label: newLabel,
      parentKey: patternKey,
      kind: "view",
      direction: validated.isUp ? "Up" : "Down",
      targetLabel: validated.targetDef.label,
      getTarget: validated.targetDef.getTarget,
      entryLabel: validated.entryDef.label,
      getEntry: (r: CPRResult) => r.todayCPR[validated.entryDef.key],
      stoplossLabel: validated.stoplossDef.label,
      getStoploss: (r: CPRResult) => r.todayCPR[validated.stoplossDef.key],
      levelCheckDefs: clonedLevelChecks,
      candleCheck: validated.trimmedCandleCheck || undefined,
      prevCPRSize: validated.trimmedPrevCPRSize || undefined,
      todayCPRSize: validated.trimmedTodayCPRSize || undefined,
      requireFullMatch:
        requireFullMatch !== undefined ? requireFullMatch : sourceView.requireFullMatch,
      prevLevelCheckDefs: clonedPrevLevelChecks,
      requirePrevFullMatch: effectiveReqPrevFull,
      carryT1: effectiveCarryT1,
      conditionKey: patternKey,
      ...(filterCondition
        ? { condition: filterCondition, standalone: true as const }
        : {}),
    };
    registerSessionView(newViewDef);
    return { ok: true, cloned: newViewDef };
  }

  const newViewDef: ViewDef = {
    ...sourceView,
    key: newKey,
    createdAt: new Date().toISOString(),
    label: newLabel,
    parentKey: resolvedParentKey,
    conditionKey,
    kind: "view",
    levelCheckDefs: clonedLevelChecks,
    requireFullMatch:
      requireFullMatch !== undefined ? requireFullMatch : sourceView.requireFullMatch,
    prevLevelCheckDefs: clonedPrevLevelChecks,
    requirePrevFullMatch: effectiveReqPrevFull,
    carryT1: effectiveCarryT1,
  };

  registerSessionView(newViewDef);
  return { ok: true, cloned: newViewDef };
}

// Finds the Pattern/Subpattern node (at any depth, under a category's
// `patterns` tree) whose OWN key matches `patternKey`, returning its
// subPatternKeys array (creating an empty one if the node doesn't have
// one yet). Distinct from findSubPatternKeysArray above, which searches
// for a node CONTAINING a given key — this searches for a node's own
// identity, since createBacktestView (below) has no existing View to
// search for; it's given the Pattern/Subpattern's own key directly.

export interface CreateViewResult {
  ok: boolean;
  reason?: "pattern-not-found" | "duplicate-key" | "invalid-target" | "invalid-gap-badge" | "invalid-candle-check" | "invalid-entry" | "invalid-stoploss";
  created?: ViewDef;
}

export interface BacktestTargetDef {
  label: string;
  getTarget: (r: CPRResult) => number;
}

const BULLISH_TARGETS: Record<string, BacktestTargetDef> = {
  // PH = previous day's high (todayCPR.prevHigh) — sits above R1 in the
  // Target dropdown; its position relative to R1 varies day to day (HL-A/HL-B).
  PH: { label: "PH", getTarget: (r: CPRResult) => r.todayCPR.prevHigh },
  // R1 is the nearest rung above entry (TC) — the quickest-to-hit target,
  // and the one an Up View's own stoploss (S1) mirrors on the other side.
  R1: { label: "R1", getTarget: (r: CPRResult) => r.todayCPR.r1 },
  R2: { label: "R2", getTarget: (r: CPRResult) => r.todayCPR.r2 },
  R3: { label: "R3", getTarget: (r: CPRResult) => r.todayCPR.r3 },
  R4: { label: "R4", getTarget: (r: CPRResult) => r.todayCPR.r4 },
  PR4: { label: "PR4", getTarget: (r: CPRResult) => r.prevCPR.r4 },
};
const BEARISH_TARGETS: Record<string, BacktestTargetDef> = {
  // PL = previous day's low (todayCPR.prevLow), listed above S1.
  PL: { label: "PL", getTarget: (r: CPRResult) => r.todayCPR.prevLow },
  // S1 mirrors R1 above: nearest rung below entry (BC), stoploss R1.
  S1: { label: "S1", getTarget: (r: CPRResult) => r.todayCPR.s1 },
  S2: { label: "S2", getTarget: (r: CPRResult) => r.todayCPR.s2 },
  S3: { label: "S3", getTarget: (r: CPRResult) => r.todayCPR.s3 },
  S4: { label: "S4", getTarget: (r: CPRResult) => r.todayCPR.s4 },
  PS4: { label: "PS4", getTarget: (r: CPRResult) => r.prevCPR.s4 },
};

/**
 * Every rung a View's entry can be set to — the full R4..S4 ladder
 * (BacktestPanel.tsx's new Entry dropdown, sat between Direction and
 * Target). Keyed by the same label the dropdown shows ("R1", "TC",
 * "Pivot", ...) so createBacktestView can look a selection up directly.
 * Previously entry was hardcoded off direction alone (Up -> TC, Down ->
 * BC) — ENTRY_DEFS.TC/BC are still exactly that pair, just now one
 * option among the rest rather than the only ones available.
 */
export const ENTRY_DEFS: Record<
  string,
  { label: string; key: "r4" | "r3" | "r2" | "r1" | "prevHigh" | "tc" | "pivot" | "bc" | "prevLow" | "s1" | "s2" | "s3" | "s4" }
> = {
  R4: { label: "R4", key: "r4" },
  R3: { label: "R3", key: "r3" },
  R2: { label: "R2", key: "r2" },
  R1: { label: "R1", key: "r1" },
  PH: { label: "PH", key: "prevHigh" },
  TC: { label: "TC", key: "tc" },
  Pivot: { label: "Pivot", key: "pivot" },
  BC: { label: "BC", key: "bc" },
  PL: { label: "PL", key: "prevLow" },
  S1: { label: "S1", key: "s1" },
  S2: { label: "S2", key: "s2" },
  S3: { label: "S3", key: "s3" },
  S4: { label: "S4", key: "s4" },
};

/** Stoploss rungs — same ladder as ENTRY_DEFS (Create/Edit/Copy View Stoploss dropdown). */
export const STOPLOSS_DEFS = ENTRY_DEFS;

/**
 * Creates a brand-new View directly under a Pattern/Subpattern that
 * doesn't have one of its own yet (BacktestPanel.tsx's activePatternTarget
 * undefined for it — the case that currently shows a fallback "U4
 * (today's R4)"-style description instead of a real graded View).
 *
 * `direction` fixes stoploss to this codebase's own convention — bullish:
 * stoploss S1; bearish: stoploss R1 (see e.g. "7PM:MoMi-<L4:2AM" for a
 * real bearish example of this exact shape) — `target` picks which of
 * that direction's four rungs (R1/R2/R3/R4 bullish, S1/S2/S3/S4 bearish)
 * actually grades the View. Entry is independently selectable — see
 * `entry` below.
 * Grades against `patternKey` itself via conditionKey — a
 * Pattern/Subpattern node's own key is already a real passesPattern
 * condition, so no new pattern-matching logic is needed.
 *
 * `levelCheckDefs` is the caller's responsibility to derive (see
 * deriveLevelCheckDefs above) — typically from whichever symbol's row
 * was on screen in the SR Ladder panel when "Create View" was clicked.
 *
 * `entry` (one of ENTRY_DEFS' keys — "R4".."R1"/"TC"/"Pivot"/"BC"/
 * "S1".."S4", from BacktestPanel.tsx's Entry dropdown) picks which rung
 * getEntry reads off today's CPR. Defaults to direction's own TC/BC rung
 * (ENTRY_DEFS.TC for Up, ENTRY_DEFS.BC for Down) when omitted, matching
 * the original hardcoded behavior for any caller that predates this
 * param. stoploss is unaffected — still fixed by direction alone (Up:
 * S1, Down: R1).
 *
 * `_attachKey` is retained only for signature compatibility and is ignored:
 * `parentKey` and `conditionKey` always stay pinned to the grading pattern
 * (`patternKey` on create, or the resolved grading pattern on edit/copy).
 *
 * `gapBadge` (optional, one of views.ts's ALL_GAP_BADGES, e.g.
 * "RH-GapAB", "SL-GapBB") narrows the View further: the created View still
 * writes `conditionKey: patternKey` AND gets a `condition` requiring BOTH
 * patternKey's condition (via passesView) AND this exact composite Gap Badge
 * label (via matchesGapBadge — the same label ScreenerUtils.tsx's
 * Pattern-column badge would show for that row). Omit/leave blank to keep
 * the plain `conditionKey` redirect without an extra `condition` filter.
 */

/**
 * Validates and applies the updated ViewDef to the current session registry.
 * The workflow command generated by the caller persists the edit to the repo.
 */
export function editBacktestView(
  oldKey: string,
  newKey: string,
  newLabel: string,
  direction: "Up" | "Down",
  target: string,
  entry: string,
  _attachKey?: string,
  gapBadge?: string,
  levelCheckDefs?: LevelCheckCondition[],
  candleCheck?: string,
  stoploss?: string,
  requireFullMatch?: boolean,
  prevCPRSize?: string,
  todayCPRSize?: string,
  prevLevelCheckDefs?: LevelCheckCondition[],
  requirePrevFullMatch?: boolean,
  carryT1?: boolean,
): { ok: boolean; reason?: string; updated?: ViewDef } {
  const idx = VIEWS.findIndex((v) => v.key === oldKey);
  if (idx === -1) return { ok: false, reason: "pattern-not-found" };
  const old = VIEWS[idx];
  const nextPrevFullMatch =
    requirePrevFullMatch === true ? true : requirePrevFullMatch === false ? false : old.requirePrevFullMatch;
  const nextCarryT1 =
    carryT1 === true ? true : carryT1 === false ? false : old.carryT1;
  const nextPrevLevelCheckDefs = prevLevelCheckDefs ?? old.prevLevelCheckDefs;
  const resolved = resolveEditViewKey(
    oldKey,
    newKey,
    requireFullMatch,
    levelCheckDefs,
    nextPrevFullMatch,
    nextPrevLevelCheckDefs,
  );
  if (resolved.conflict) {
    return { ok: false, reason: "duplicate-key" };
  }
  newKey = resolved.key;

  const validated = validateViewIngredients({
    direction,
    target,
    entry,
    stoploss,
    gapBadge,
    candleCheck,
    prevCPRSize,
    todayCPRSize,
  });
  if (!validated.ok) return { ok: false, reason: validated.reason };

  // Grading pattern: never take attachKey. Prefer explicit conditionKey / passesView, else parentKey.
  const patternKey = resolveGradingPatternKey(old, oldKey);

  const filterCondition = buildFilterCondition(
    patternKey,
    validated.trimmedGapBadge,
    validated.trimmedCandleCheck,
    validated.trimmedPrevCPRSize,
    validated.trimmedTodayCPRSize,
  );

  // Drop prior grading fields so a custom condition (e.g. grades against a
  // broader compound only) cannot survive a pattern-dropdown change.
  const {
    condition: _oldCondition,
    conditionKey: _oldConditionKey,
    standalone: _oldStandalone,
    ...oldRest
  } = old;

  const updatedDef: ViewDef = {
    ...oldRest,
    key: newKey,
    createdAt: old.createdAt ?? getViewCreatedAt(old) ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    label: newLabel,
    parentKey: patternKey,
    direction: validated.isUp ? "Up" : "Down",
    targetLabel: validated.targetDef.label,
    getTarget: validated.targetDef.getTarget,
    entryLabel: validated.entryDef.label,
    getEntry: (r: CPRResult) => r.todayCPR[validated.entryDef.key],
    stoplossLabel: validated.stoplossDef.label,
    getStoploss: (r: CPRResult) => r.todayCPR[validated.stoplossDef.key],
    levelCheckDefs: levelCheckDefs ?? old.levelCheckDefs,
    candleCheck: validated.trimmedCandleCheck || undefined,
    prevCPRSize: validated.trimmedPrevCPRSize || undefined,
    todayCPRSize: validated.trimmedTodayCPRSize || undefined,
    requireFullMatch:
      requireFullMatch === true ? true : requireFullMatch === false ? false : old.requireFullMatch,
    prevLevelCheckDefs: nextPrevLevelCheckDefs,
    requirePrevFullMatch: nextPrevFullMatch,
    carryT1: nextCarryT1,
    conditionKey: patternKey,
    ...(filterCondition
      ? { condition: filterCondition, standalone: true as const }
      : {}),
  };

  if (!replaceSessionView(oldKey, updatedDef)) {
    return { ok: false, reason: "pattern-not-found" };
  }
  return { ok: true, updated: updatedDef };
}

export function createBacktestView(
  patternKey: string,
  newKey: string,
  newLabel: string,
  direction: "Up" | "Down",
  target: string,
  levelCheckDefs?: LevelCheckCondition[],
  _attachKey?: string,
  gapBadge?: string,
  entry?: string,
  candleCheck?: string,
  stoploss?: string,
  requireFullMatch?: boolean,
  prevCPRSize?: string,
  todayCPRSize?: string,
  prevLevelCheckDefs?: LevelCheckCondition[],
  requirePrevFullMatch?: boolean,
  carryT1?: boolean,
): CreateViewResult {
  const resolved = resolveCreateViewKey(
    newKey,
    requireFullMatch,
    undefined,
    levelCheckDefs,
    requirePrevFullMatch,
    prevLevelCheckDefs,
  );
  if (resolved.conflict) {
    return { ok: false, reason: "duplicate-key" };
  }
  newKey = resolved.key;

  const validated = validateViewIngredients({
    direction,
    target,
    entry,
    stoploss,
    gapBadge,
    candleCheck,
    prevCPRSize,
    todayCPRSize,
  });
  if (!validated.ok) return { ok: false, reason: validated.reason };

  // Tree parent and conditionKey always equal the grading pattern (attachKey ignored).
  const resolvedParentKey = patternKey;
  const filterCondition = buildFilterCondition(
    patternKey,
    validated.trimmedGapBadge,
    validated.trimmedCandleCheck,
    validated.trimmedPrevCPRSize,
    validated.trimmedTodayCPRSize,
  );

  const newViewDef: ViewDef = {
    key: newKey,
    createdAt: new Date().toISOString(),
    label: newLabel,
    parentKey: resolvedParentKey,
    kind: "view",
    direction: validated.isUp ? "Up" : "Down",
    targetLabel: validated.targetDef.label,
    getTarget: validated.targetDef.getTarget,
    entryLabel: validated.entryDef.label,
    getEntry: (r: CPRResult) => r.todayCPR[validated.entryDef.key],
    stoplossLabel: validated.stoplossDef.label,
    getStoploss: (r: CPRResult) => r.todayCPR[validated.stoplossDef.key],
    levelCheckDefs: levelCheckDefs
      ? levelCheckDefs.map(d => ({ ...d, bandKeys: [...d.bandKeys] }))
      : undefined,
    candleCheck: validated.trimmedCandleCheck || undefined,
    prevCPRSize: validated.trimmedPrevCPRSize || undefined,
    todayCPRSize: validated.trimmedTodayCPRSize || undefined,
    requireFullMatch: requireFullMatch === true ? true : undefined,
    prevLevelCheckDefs: prevLevelCheckDefs
      ? prevLevelCheckDefs.map(d => ({ ...d, bandKeys: [d.bandKeys[0], d.bandKeys[1]] }))
      : undefined,
    requirePrevFullMatch: requirePrevFullMatch === true ? true : undefined,
    carryT1: carryT1 === true ? true : undefined,
    conditionKey: patternKey,
    ...(filterCondition
      ? { condition: filterCondition, standalone: true }
      : {}),
  };

  // Register for this browser session so Run Backtest / dropdowns see the View
  // immediately (no hard refresh). Workflow still persists to the repo for deploys.
  registerSessionView(newViewDef);
  return { ok: true, created: newViewDef };
}

/**
 * The dropdown no longer renders bold, non-selectable group headings
 * ("LittleCPR Above", "Overlap Below", ...). Instead every group's own
 * "— all (symbol list only)" row IS the heading: the category name is
 * rendered bold and the "— all (symbol list only)" suffix normal-weight,
 * e.g. render each option as:
 *
 *   <span className="font-semibold">{opt.boldLabel}</span>
 *   <span className="font-normal opacity-70">{opt.suffix}</span>
 *
 * Nested Pattern nodes follow their parent at any depth. Views remain leaf
 * entries beneath the Pattern node that owns them and have no bold part.
 */
export type BacktestOptionKind = "category" | "pattern" | "view";

export interface BacktestOption {
  value: string;              // category key, or category + full Pattern path, or a View key
  kind: BacktestOptionKind;
  boldLabel: string;          // bold part, e.g. "LittleCPR Above" ("" for patterns)
  suffix: string;             // normal-weight part, e.g. " — all (symbol list only)"
  plainLabel: string;         // boldLabel + suffix, for the collapsed/selected value
  depth: number;              // indentation level
  categoryKey: string;
  patternKey?: string;           // Pattern or Subpattern node key
  viewKey?: string;              // View leaf key
  symbolListOnly: boolean;    // true => runCategoryScan / runPivotLevelScan (Close + % Change columns)
}

export const SYMBOL_LIST_ONLY_SUFFIX = " — all (symbol list only)";

export function buildBacktestOptions(): BacktestOption[] {
  const tree = buildViewTree();
  const opts: BacktestOption[] = [];

  const walkPattern = (sub: ViewTreeNode, catKey: string, path: string[], depth: number) => {
    const selectionValue = [catKey, ...path].join("::");
    opts.push({
      value: selectionValue,
      kind: "pattern",
      boldLabel: sub.label,
      suffix: "",
      plainLabel: sub.label,
      depth,
      categoryKey: catKey,
      patternKey: sub.key,
      symbolListOnly: false,
    });

    for (const child of sub.children) {
      if (child.kind === "view") {
        opts.push({
          value: child.key,
          kind: "view",
          boldLabel: "",
          suffix: child.label,
          plainLabel: child.label,
          depth: depth + 1,
          categoryKey: catKey,
          patternKey: sub.key,
          viewKey: child.key,
          symbolListOnly: false,
        });
      } else if (child.kind === "pattern") {
        walkPattern(child, catKey, [...path, child.key], depth + 1);
      }
    }
  };

  for (const cat of tree) {
    opts.push({
      value: cat.key,
      kind: "category",
      boldLabel: cat.label,
      suffix: SYMBOL_LIST_ONLY_SUFFIX,
      plainLabel: cat.label + SYMBOL_LIST_ONLY_SUFFIX,
      depth: 0,
      categoryKey: cat.key,
      symbolListOnly: true,
    });

    for (const child of cat.children) {
      if (child.kind === "view") {
        opts.push({
          value: child.key,
          kind: "view",
          boldLabel: "",
          suffix: child.label,
          plainLabel: child.label,
          depth: 1,
          categoryKey: cat.key,
          viewKey: child.key,
          symbolListOnly: false,
        });
      } else if (child.kind === "pattern") {
        walkPattern(child, cat.key, [child.key], 1);
      }
    }
  }

  return opts;
}


export const BACKTEST_OPTIONS: BacktestOption[] = buildBacktestOptions();

export function findBacktestOption(value: string): BacktestOption | undefined {
  return BACKTEST_OPTIONS.find((o) => o.value === value);
}

export interface BacktestRow {
  symbol: string;
  source: BacktestSource;
  entryDate: string;               // YYYY-MM-DD (UTC) — the date the pattern was flagged
  todayCPR: CPRResult["todayCPR"];
  prevCPR: CPRResult["prevCPR"];
  compressionRatio: number;         // NEW: shown as a ratio in BacktestPanel's results table
  targetLevel: number;
  targetLabel: string;
  // NEW: Entry/Stoploss levels for the View, per BacktestTargetDef's
  // getEntry/getStoploss (today's TC/S1 for bullish R-level targets,
  // today's BC/R1 for bearish S-level targets).
  entryLevel: number;
  entryLabel: string;
  stoplossLevel: number;
  stoplossLabel: string;
  // NEW: "invalid-target" — the pattern matched on this date, but the CPR
  // level getTarget() reads off (e.g. todayCPR.r4) came back NaN/undefined
  // for this reconstruction, so there's no real price to grade the outcome
  // against. Previously this silently fell through to "fail", which read
  // as a real miss even though the target itself was never computable —
  // see BACKTEST_TARGETS' getTarget comment and backtestSymbolOnDate below.
  result: "pass" | "fail" | "insufficient-data" | "invalid-target" | "not-triggered";
  hitDate: string | null;          // which day (entryDate, entryDate+1, or entryDate+2) hit target, if any
  daysToHit: 0 | 1 | null;
  /** Entry-day close / prev close / day-before-prev close / day-over-day % change (same as CategoryScanRow). */
  closePrice: number | null;
  prevClose: number | null;
  ppClose: number | null;
  changePct: number | null;
  /**
   * The full reconstructed CPRResult (all pattern-flag booleans,
   * todayCPR/prevCPR/ppCPR) — same field CategoryScanRow carries, so the
   * pattern-backtest ("view") table renders the IDENTICAL S/R ladder panel
   * and Pattern badges as the category-scan tables.
   */
  raw: CPRResult;
  /** Per-row outcome for the applicable nested View when a non-View node is selected. */
  viewOutcome?: BacktestViewOutcome | null;
}

export interface BacktestViewOutcome {
  targetLevel: number | null;
  targetLabel: string;
  result: "pass" | "fail" | "insufficient-data" | "invalid-target" | "not-triggered";
  hitDate: string | null;
  daysToHit: 0 | 1 | null;
}

/**
 * NEW: Simplified row for category scans — same CPR reconstruction as
 * BacktestRow, but deliberately has no targetLevel/result/hitDate fields.
 * A category (e.g. "LittleCPR Above") has no single defined target, so
 * there's nothing meaningful to grade; this just proves which symbols
 * matched the category's base condition on the entry date, plus their CPR
 * shape for reference (compressionRatio, widths via todayCPR/prevCPR).
 *
 * Also reused, unchanged, for Pattern scans (e.g.
 * "CPR Inside" → "CU4L4") — same shape, same reasoning: a Pattern
 * bucket within a category still has no single target to grade.
 */
export interface CategoryScanRow {
  symbol: string;
  source: BacktestSource;
  entryDate: string;
  todayCPR: CPRResult["todayCPR"];
  prevCPR: CPRResult["prevCPR"];
  compressionRatio: number;
  /**
   * NEW: entry-day close price and day-over-day % change, so the results
   * table can show "Close" and "% Change" columns (colour them green when
   * changePct >= 0, red when < 0) for every "— all (symbol list only)"
   * scan. Null when the entry-day candle isn't available (e.g. entryDate
   * is today and the daily candle hasn't printed yet).
   */
  closePrice: number | null;
  prevClose: number | null;
  ppClose: number | null;
  changePct: number | null;
  /**
   * NEW: the full reconstructed CPRResult (all pattern-flag booleans,
   * todayCPR/prevCPR/ppCPR) for this symbol/date. Lets consumers (e.g.
   * BacktestPanel's results table) render the same "Pattern" and
   * "Prev Pattern" badges as ScreenerTableRow does, via
   * renderTodayPatternBadges / renderPrevPatternBadge in
   * ScreenerTableRow.tsx.
   */
  raw: CPRResult;
}

/**
 * NEW: entry-day close + day-over-day % change for a scanned symbol.
 * Uses the entry date's own daily candle when it exists; falls back to the
 * last completed candle (D-1, the one that built todayCPR) otherwise.
 */
function closeAndChange(
  window: Map<string, OHLC>,
  entryDateISO: string
): { closePrice: number | null; prevClose: number | null; ppClose: number | null; changePct: number | null } {
  const candle = window.get(entryDateISO) ?? window.get(addDaysISO(entryDateISO, -1)) ?? null;
  if (!candle) return { closePrice: null, prevClose: null, ppClose: null, changePct: null };
  const baseDate = window.get(entryDateISO) ? entryDateISO : addDaysISO(entryDateISO, -1);
  const prevCandle = window.get(addDaysISO(baseDate, -1)) ?? null;
  const prevClose = prevCandle ? prevCandle.close : candle.open;
  // Close from two days before the entry/base date — feeds the SR Ladder's
  // ppClose row (the close that built ppCPR). Null when that candle isn't in
  // the reconstruction window.
  const ppCandle = window.get(addDaysISO(baseDate, -2)) ?? null;
  const ppClose = ppCandle ? ppCandle.close : null;
  const changePct = prevClose ? ((candle.close - prevClose) / prevClose) * 100 : null;
  return { closePrice: candle.close, prevClose, ppClose, changePct };
}

function utcDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDaysISO(dateISO: string, days: number): string {
  const d = new Date(dateISO + "T00:00:00.000Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * ADK PERF FIX (instant multi-date / yearly backtests)
 * ----------------------------------------------------
 * The old implementation fetched a fresh 9-candle window PER SYMBOL PER DATE.
 * A 1-day scan of 500 symbols = 500 HTTP calls; a 31-day sweep = 15,500 calls;
 * a full year = ~180,000 calls. That's why even a monthly sweep crawled.
 *
 * Daily candles never change once closed, so we now fetch each symbol's WHOLE
 * daily history ONCE (up to 1500 candles ≈ 4 years, a single API page) and
 * cache it in memory for the session. Every subsequent date in the sweep is a
 * pure in-memory Map lookup — zero network. A yearly sweep therefore costs the
 * same ~500 requests as a single day, and every date after the first is
 * effectively instant.
 */
/**
 * ADK FIX (backtest returned far fewer symbols than the Live Scanner)
 * ------------------------------------------------------------------
 * A 1500-candle klines page costs request-weight 10 on Binance Futures.
 * Prefetching ~530 symbols therefore burned ~5300 weight in one burst,
 * well past the 2400/min ceiling: most symbols came back 429/418, their
 * retries were exhausted, and they were silently dropped — which is why a
 * category showing 20 live only listed 9 in the backtest.
 *
 * A 500-candle page costs weight 2 (~1060 total for the whole universe),
 * which stays inside the limit, and still covers ~16 months of history —
 * more than enough for the date ranges the UI offers. Longer sweeps can
 * opt in via setBacktestHistoryLimit().
 */
// Start with the smallest useful window. Before each run, the requested date
// expands this only as far as needed (D-3 through D+1 plus a small safety
// margin). Recent single-date scans therefore transfer ~10-15 candles per
// symbol instead of 500, cutting both payload and Binance request weight.
let HISTORY_LIMIT = 10;

function ensureHistoryCoverage(entryDateISO: string): void {
  const entryMs = Date.parse(entryDateISO + "T00:00:00.000Z");
  if (!Number.isFinite(entryMs)) return;
  const todayMs = Date.parse(utcTodayISO() + "T00:00:00.000Z");
  const daysAgo = Math.max(0, Math.ceil((todayMs - entryMs) / 86_400_000));
  const required = Math.max(10, Math.min(1500, daysAgo + 6));
  if (required <= HISTORY_LIMIT) return;
  HISTORY_LIMIT = required;
  clearBacktestHistoryCache();
}

/** Opt-in for very long sweeps (max 1500). Clears the cache when changed. */
export function setBacktestHistoryLimit(limit: number): void {
  const next = Math.max(10, Math.min(1500, Math.floor(limit)));
  if (next === HISTORY_LIMIT) return;
  HISTORY_LIMIT = next;
  clearBacktestHistoryCache();
}

/** Symbols dropped by the last run because Binance never returned candles. */
let lastRunSkipped: string[] = [];
export function getLastRunSkippedSymbols(): string[] {
  return [...lastRunSkipped];
}

/** symbol -> full daily-candle history, keyed by UTC date string, plus which
 *  UTC calendar day the fetch happened on. */
interface CachedHistory {
  map: Map<string, OHLC>;
  fetchedOnUTCDate: string;
  fetchedAt: number;
}

/**
 * PERF FIX (the real cause of "Run Backtest is slow"): while TODAY's daily
 * candle is still forming, the freshness check below refused to reuse ANY
 * cached history, so every getHistory() call re-hit the network — once per
 * symbol, per date, per scan. prefetchHistories couldn't help either,
 * because hasCachedHistory() used a *different* (date-only) rule and
 * reported those symbols as already cached, so the parallel prefetch
 * skipped them and the refetching happened one-at-a-time inside the scan
 * loop instead. A short TTL keeps the intraday-freshness intent (a run a
 * minute later still picks up new prices) while letting a single run reuse
 * memory, and both call sites now share one freshness rule.
 */
const LIVE_CANDLE_TTL_MS = 60 * 1000;

function isHistoryFresh(cached: CachedHistory): boolean {
  const today = utcDateKey(Date.now());
  if (cached.fetchedOnUTCDate !== today) return false; // may hold yesterday's live candle
  const todaysCandle = cached.map.get(today);
  const stillLive = !!todaysCandle && isLiveDailyCandle(todaysCandle.openTime);
  if (!stillLive) return true; // day closed — snapshot is final
  return Date.now() - cached.fetchedAt < LIVE_CANDLE_TTL_MS;
}
const binanceHistoryCache = new Map<string, CachedHistory | null>();

function historyCacheFor(_source: BacktestSource): Map<string, CachedHistory | null> {
  return binanceHistoryCache;
}
/** In-flight de-dupe so parallel dates/symbols never double-fetch. */
const inFlight = new Map<string, Promise<Map<string, OHLC> | null>>();

/** True when a symbol's history is already in memory for TODAY (no network
 *  needed) — a cache entry from a previous UTC day doesn't count, since it
 *  may still be holding yesterday's live/incomplete candle (see getHistory). */
export function hasCachedHistory(symbol: string, source: BacktestSource): boolean {
  const cache = historyCacheFor(source);
  const cached = cache.get(symbol);
  if (cached === undefined) return false;
  if (cached === null) return true; // cached failure — still "resolved", don't re-hammer it
  // Must use the SAME rule as getHistory, or the prefetch skips symbols that
  // getHistory then refetches serially inside the scan loop.
  return isHistoryFresh(cached);
}

/** Drop all cached candle history (e.g. to pick up a newly closed day). */
export function clearBacktestHistoryCache(): void {
  binanceHistoryCache.clear();
  inFlight.clear();
}

/**
 * Full Binance daily history for a symbol, keyed by UTC date string.
 *
 * ADK FIX (single source of truth): this used to re-implement Binance access
 * — its own URLs, its own venue cache, its own kline parsing and NO retry on
 * 429/418. It now delegates to binance.ts's `fetchDailyKlines`, so
 * rate-limit backoff and kline parsing are shared with the live screener
 * and can never drift apart again.
 *
 * FUTURES/PERPS ONLY: `fetchDailyKlines` only ever fetches from Binance
 * USDⓈ-M Futures now — there is no Spot fallback anywhere in the app. A
 * symbol with no perpetual listing, or whose futures request keeps
 * failing, is simply skipped for this backtest run rather than silently
 * analysed on Spot data (which could be a different instrument than the
 * one the Live Scanner charts/links).
 */
async function fetchBinanceHistory(symbol: string): Promise<Map<string, OHLC> | null> {
  const candles = await fetchDailyKlines(symbol, HISTORY_LIMIT);
  if (!candles || !candles.length) return null;
  const map = new Map<string, OHLC>();
  for (const c of candles) map.set(utcDateKey(c.openTime), c);
  return map;
}
/**
 * Cached accessor — one network call per symbol per UTC calendar day, shared
 * by every date in a sweep within that day. Replaces the old
 * fetchBinanceWindow.
 *
 * FIX (false "Fail" on a same-day breakout): fetchDailyKlines has no
 * endTime, so its response always includes TODAY's still-forming daily
 * candle — whatever high/low it has SO FAR at fetch time, not the day's
 * eventual final high/low (see isLiveDailyCandle in binance.ts, used for the
 * exact same reason by the live screener). The old cache kept that
 * snapshot for the rest of the browser session with no expiry: fetch once
 * mid-day, and even after the real day closes with a much higher high (a
 * late breakout, say), every later backtest run in that session kept
 * grading against the stale, incomplete candle — a pattern whose target was
 * genuinely reached could still show "Fail" for the rest of the session.
 * Cache entries now carry the UTC calendar date they were fetched on; once
 * "now" rolls past that date, the entry is treated as stale and refetched,
 * so a candle that was live at fetch time is re-read once it's actually
 * closed. Still only one network call per symbol per day, not per request.
 */
async function getHistory(
  symbol: string,
  source: BacktestSource,
  opts?: { allowStaleToday?: boolean },
): Promise<Map<string, OHLC> | null> {
  const cache = historyCacheFor(source);
  const today = utcDateKey(Date.now());
  const cached = cache.get(symbol);

  // FIX (stale live price on repeated same-day runs): a cache entry from
  // earlier today is only safe to reuse once TODAY's own daily candle has
  // actually closed. While it's still forming, its close/high/low keep
  // moving (that's the whole point of isLiveDailyCandle — see binance.ts),
  // so a snapshot fetched once mid-day and reused for every later run
  // this session would keep showing an old close/price long after the
  // live Screener has moved on. Only short-circuit here once today's
  // candle (if present in the cached map) is no longer live; otherwise
  // fall through and refetch so intraday price moves are picked up.
  //
  // Historical entry dates (allowStaleToday): closed days in the map will
  // not change. After prefetch, a 60s TTL must not force a serial re-fetch
  // of the whole universe mid-scan (that made PASS-R4/S4 crawl).
  if (cached === null) return null; // cached failure — still "resolved", don't re-hammer it
  if (cached !== undefined && isHistoryFresh(cached)) return cached.map;
  if (
    opts?.allowStaleToday &&
    cached !== undefined &&
    cached.fetchedOnUTCDate === today
  ) {
    return cached.map;
  }

  const key = `${source}:${symbol}`;
  const existing = inFlight.get(key);
  if (existing) return existing;

  const p = fetchBinanceHistory(symbol)
    .then((hist) => {
      // Only cache SUCCESS. A null here almost always means "rate-limited
      // / transient network failure", and caching it used to permanently
      // amputate that symbol from every later scan in the session.
      if (hist) cache.set(symbol, { map: hist, fetchedOnUTCDate: today, fetchedAt: Date.now() });
      inFlight.delete(key);
      return hist;
    })
    .catch(() => {
      inFlight.delete(key);
      return null;
    });
  inFlight.set(key, p);
  return p;
}

/**
 * Returns a date-aware symbol universe for a backtest.
 *
 * Binance exposes the current tradable universe, not a complete
 * historical listing/unlisting archive. This function uses three protections
 * against look-ahead bias:
 *
 * 1. A saved snapshot for the requested UTC date is preferred when available.
 * 2. For older dates without a snapshot, only symbols with an actual candle on
 *    the requested date are retained. This prevents later listings from
 *    entering an older backtest.
 * 3. For today's date, the current live universe is valid and is snapshotted
 *    for future reuse.
 *
 * The candle-based fallback cannot recover symbols that were delisted and are
 * no longer returned by the exchange's current universe endpoint. That is an
 * exchange-data limitation, so the fallback is logged as approximate.
 */
const HISTORICAL_UNIVERSE_STORAGE_PREFIX = "cpr_historical_universe_v1:";

type StoredUniverse = string[];

function universeStorageKey(source: BacktestSource, dateISO: string): string {
  return HISTORICAL_UNIVERSE_STORAGE_PREFIX + source + ":" + dateISO;
}

function readStoredUniverse(source: BacktestSource, dateISO: string): StoredUniverse | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(universeStorageKey(source, dateISO));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every((value): value is string => typeof value === "string" && value.length > 0)) {
      return null;
    }
    return [...new Set(parsed)];
  } catch {
    return null;
  }
}

function writeStoredUniverse(source: BacktestSource, dateISO: string, symbols: string[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(universeStorageKey(source, dateISO), JSON.stringify([...new Set(symbols)]));
  } catch {
    // Storage may be disabled or full. The backtest can still run in memory.
  }
}

export function utcTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function isValidUTCDateISO(dateISO: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return false;
  const parsed = Date.parse(dateISO + "T00:00:00.000Z");
  return Number.isFinite(parsed);
}

async function getCurrentSymbolCandidates(source: BacktestSource): Promise<string[]> {
  void source; // Binance-only
  const symbols = (await fetchTopUSDTSymbols()).map((ticker) => ticker.symbol);
  return [...new Set(symbols)];
}

// PERF/CONSISTENCY FIX: a date-range sweep used to call getCurrentSymbolCandidates
// (a live exchange fetch) once per date -- 10 dates meant 10 live fetches in quick
// succession, which both slowed the sweep down and made it more likely to get
// rate-limited partway through, silently shrinking the candidate universe for
// whichever dates lost that race. The live top-symbols list also doesn't change
// meaningfully within the few seconds/minutes a sweep takes, so there's nothing
// gained by refetching it per date. This short-TTL cache makes every date in one
// sweep share a single fetch; a genuinely new run later (past the TTL) still gets
// a fresh live list.
const CANDIDATE_CACHE_TTL_MS = 5 * 60 * 1000;
const candidateCache = new Map<BacktestSource, { symbols: string[]; fetchedAt: number }>();

async function getCurrentSymbolCandidatesCached(source: BacktestSource): Promise<string[]> {
  const cached = candidateCache.get(source);
  if (cached && Date.now() - cached.fetchedAt < CANDIDATE_CACHE_TTL_MS) return cached.symbols;
  const symbols = await getCurrentSymbolCandidates(source);
  candidateCache.set(source, { symbols, fetchedAt: Date.now() });
  return symbols;
}

// NEW: Single-symbol backtest. When set, every run (View / Category /
// Pattern) scans ONLY this symbol instead of the full universe.
let symbolOverride: string | null = null;
export function setBacktestSymbolOverride(symbol: string | null): void {
  const s = symbol?.trim().toUpperCase();
  symbolOverride = s ? s : null;
}

function singleSymbolCandidates(wanted: string): string[] {
  const w = wanted.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!w) return [];
  const out: string[] = [];
  const push = (s: string) => {
    if (s && !out.includes(s)) out.push(s);
  };
  push(w);
  if (!w.endsWith("USDT") && !w.endsWith("USD") && !w.endsWith("INR")) {
    push(w + "USDT");
  }
  if (w.endsWith("USDT") && w.length > 4) push(w.slice(0, -4));
  return out;
}

export async function getSymbolUniverse(
  source: BacktestSource,
  entryDateISO: string,
  onProgress?: (done: number, total: number, symbol: string) => void,
): Promise<string[]> {
  if (!symbolOverride) return getFullSymbolUniverse(source, entryDateISO, onProgress);
  if (!isValidUTCDateISO(entryDateISO)) {
    throw new Error("Invalid backtest date " + entryDateISO + ". Expected YYYY-MM-DD.");
  }
  ensureHistoryCoverage(entryDateISO);
  const wanted = symbolOverride;
  const candidates = singleSymbolCandidates(wanted);
  if (!candidates.length) {
    throw new Error('Symbol "' + wanted + '" is empty after normalization.');
  }

  onProgress?.(0, 1, "resolve " + wanted + "…");
  let match: string | null = null;
  let lastErr: string | null = null;
  for (const candidate of candidates) {
    onProgress?.(0, 1, "history " + candidate + "…");
    const history = await getHistory(candidate, source);
    if (!history) {
      lastErr = "No history for " + candidate + " on " + source + ".";
      continue;
    }
    if (!history.has(entryDateISO)) {
      lastErr =
        "No candle data for " + candidate + " on " + entryDateISO + " (" + source + ").";
      match = match ?? candidate;
      continue;
    }
    onProgress?.(1, 1, candidate);
    return [candidate];
  }

  if (match) {
    throw new Error(
      lastErr ||
        "No candle data for " + match + " on " + entryDateISO + " (" + source + ").",
    );
  }
  throw new Error(
    lastErr ||
      'Symbol "' + wanted + '" was not found on ' + source + " (tried " + candidates.join(", ") + ").",
  );
}

async function getFullSymbolUniverse(
  source: BacktestSource,
  entryDateISO: string,
  onProgress?: (done: number, total: number, symbol: string) => void,
): Promise<string[]> {
  if (!isValidUTCDateISO(entryDateISO)) {
    throw new Error("Invalid backtest date " + entryDateISO + ". Expected YYYY-MM-DD.");
  }

  // Size the exchange response for this date before any history is fetched.
  // The limit only grows during a range sweep, so an older date warms enough
  // data for every newer date without repeatedly clearing the cache.
  ensureHistoryCoverage(entryDateISO);

  const saved = readStoredUniverse(source, entryDateISO);
  if (saved && saved.length > 0) return saved;

  // PERF/CONSISTENCY FIX: shared across every date in a sweep (see cache above)
  // instead of a fresh live fetch per date.
  const currentCandidates = await getCurrentSymbolCandidatesCached(source);
  if (!currentCandidates.length) {
    throw new Error("No current " + source + " symbols were returned by the exchange.");
  }

  // Today's current exchange universe is the correct as-of-date universe.
  if (entryDateISO === utcTodayISO()) {
    writeStoredUniverse(source, entryDateISO, currentCandidates);
    return currentCandidates;
  }

  // Warm history once. The run functions prefetch the filtered list again,
  // but those entries are already cached here.
  await prefetchHistories(currentCandidates, source, onProgress);

  // PERF FIX: this used to await getHistory() one symbol at a time. With the
  // cache warmed above that is cheap, but any symbol the prefetch missed
  // turned into a serial network round-trip per symbol. Resolve in parallel
  // chunks instead, preserving the original ordering.
  const historicalSymbols: string[] = [];
  const COVERAGE_CHUNK = 20;
  for (let i = 0; i < currentCandidates.length; i += COVERAGE_CHUNK) {
    const chunk = currentCandidates.slice(i, i + COVERAGE_CHUNK);
    const histories = await Promise.all(chunk.map((s) => getHistory(s, source)));
    histories.forEach((history, idx) => {
      if (history?.has(entryDateISO)) historicalSymbols.push(chunk[idx]);
    });
  }

  if (!historicalSymbols.length) {
    throw new Error(
      "No historical candle coverage was found for " + source + " on " + entryDateISO + ". " +
      "The date may be outside the configured history limit, or a date-specific universe snapshot is required."
    );
  }

  console.warn(
    "[backtest] Using a candle-availability universe for " + entryDateISO + ": " +
    historicalSymbols.length + "/" + currentCandidates.length + " current symbols had a candle on that date. " +
    "Delisted symbols cannot be recovered from the exchange's current universe endpoint; treat this as approximate unless a saved snapshot exists."
  );

  // CONSISTENCY FIX: previously only "today's" universe was ever persisted, so
  // every run against a past date -- single-date or range -- re-derived its
  // universe from scratch against whatever the live top-symbols list happened
  // to be at that moment. That's what let a single-date run and a range run
  // disagree on the very same historical date. Persisting it here means the
  // FIRST run for a given (source, date) pins the snapshot, and every later
  // run -- either mode -- reuses that exact list via readStoredUniverse above
  // instead of re-deriving a possibly-different one.
  writeStoredUniverse(source, entryDateISO, historicalSymbols);

  return historicalSymbols;
}

/**
 * Yields to the browser's paint cycle. `await Promise.all(...)` alone only
 * yields a microtask — when every symbol in a batch already has cached
 * candles (no real network I/O), the whole scan resolves as a chain of
 * microtasks with no macrotask in between, so the browser never gets a
 * chance to repaint the progress bar between onProgress calls: it stays at
 * 0% until the entire scan finishes, then jumps straight to 100%. This
 * forces an actual macrotask boundary so each progress update gets painted.
 */
function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Warms the cache for a whole symbol universe in parallel chunks. Call this
 * once before a multi-date sweep: after it resolves, every date in the range
 * scans purely in memory.
 */
export async function prefetchHistories(
  symbols: string[],
  source: BacktestSource,
  onProgress?: (done: number, total: number, symbol: string) => void,
  // Small recent-date requests cost less exchange weight, so they can use a
  // wider pool. Long-history pages stay conservative to avoid 429/418 waits.
  concurrency = HISTORY_LIMIT <= 100 ? 40 : HISTORY_LIMIT <= 500 ? 20 : 5
): Promise<void> {
  lastRunSkipped = [];

  // Up to 3 passes: anything that failed (almost always a 429 burst) is
  // retried after a short cool-off instead of vanishing from the results.
  // A worker pool replaces fixed Promise.all chunks: when one request finishes,
  // the next starts immediately instead of waiting for the slowest request in
  // its chunk. This matters on first-run single-date scans with 500+ symbols.
  let pending = symbols.filter((s) => !hasCachedHistory(s, source));
  for (let pass = 0; pass < 3 && pending.length; pass++) {
    if (pass > 0) await new Promise((r) => setTimeout(r, 2000 * pass));
    let nextIndex = 0;
    let completed = symbols.length - pending.length;
    const runWorker = async () => {
      while (true) {
        const index = nextIndex++;
        if (index >= pending.length) return;
        const symbol = pending[index];
        await getHistory(symbol, source);
        completed++;
        onProgress?.(completed, symbols.length, symbol);
        if (completed % 25 === 0) await yieldToBrowser();
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(concurrency, pending.length) }, () => runWorker())
    );
    pending = pending.filter((s) => !hasCachedHistory(s, source));
  }

  lastRunSkipped = pending;
  if (pending.length) {
    console.warn(
      `[backtest] ${pending.length}/${symbols.length} symbols had no ${source} candles after 3 passes:`,
      pending
    );
  }
}

/**
 * Shared reconstruction step used by both backtestSymbolOnDate (patterns,
 * below), categoryScanSymbolOnDate (categories, further below), and
 * pivotLevelScanSymbolOnDate (Pattern sub-categories, further below):
 * fetches the candle window for a symbol/date and rebuilds the CPRResult
 * that would have been active on entryDate, exactly as the live scanner
 * does (pp/prev/today candle selection). Returns null if there isn't
 * enough history to reconstruct it at all.
 */
export async function reconstructCPRForDate(
  symbol: string,
  source: BacktestSource,
  entryDateISO: string
): Promise<{ result: CPRResult; window: Map<string, OHLC> } | null> {
  // Expand HISTORY_LIMIT so entry dates older than ~1 week still have D-1/D-2/D-3
  // daily candles in the fetch window (default limit is only 10 days).
  ensureHistoryCoverage(entryDateISO);
  // Past entry dates only need closed candles — reuse prefetch even if today's
  // live candle TTL has expired (avoids serial re-fetch mid-scan).
  const historical = entryDateISO < utcTodayISO();
  const window = await getHistory(symbol, source, { allowStaleToday: historical });
  if (!window) return null;

  // ADK FIX (backtest count < live count): the old version looked up the
  // EXACT calendar keys D-1/D-2/D-3 and bailed out whenever one was
  // missing. Binance occasionally has gaps in daily data for thin pairs,
  // and the Live Scanner never sees those gaps because it selects candles
  // BY POSITION (the last completed klines), not by date. We now do the
  // same: take every completed candle strictly before the entry date and
  // use the last three — identical semantics to runScreener's
  // pp/prev/today selection in binance.ts.
  const entryMs = Date.parse(entryDateISO + "T00:00:00.000Z");
  const completed = [...window.values()]
    .filter((c) => c.openTime < entryMs)
    .sort((a, b) => a.openTime - b.openTime);
  if (completed.length < 2) return null; // not enough history to reconstruct the CPR

  const todayCandle = completed[completed.length - 1]; // D-1 → today's CPR
  const prevCandle = completed[completed.length - 2]; // D-2 → prev CPR
  const ppCandle = completed.length >= 3 ? completed[completed.length - 3] : null;
  const pppCandle = completed.length >= 4 ? completed[completed.length - 4] : null;

  const candlesForAnalysis: OHLC[] =
    pppCandle && ppCandle
      ? [pppCandle, ppCandle, prevCandle, todayCandle]
      : ppCandle
        ? [ppCandle, prevCandle, todayCandle]
        : [prevCandle, todayCandle];

  // currentPrice/change24h/quoteVolume aren't read by passesPattern for
  // any of the target/category patterns used here, so placeholder values
  // (todayCandle.close, 0, 0) are fine.
  const result = analyzeCPR(symbol, candlesForAnalysis, todayCandle.close, 0, 0, todayCandle.open);
  if (!result) return null;

  return { result, window };
}

/**
 * Backtests one symbol on one date:
 *   1. Reconstruct the CPR that would have been active on entryDate D
 *      (todayCPR from D-1's candle, prevCPR from D-2's, ppCPR from D-3's —
 *      identical candle selection to the live scanner).
 *   2. Check whether the pattern condition actually held on that date.
 *      If not, this symbol isn't part of the backtest for D — returns null,
 *      NOT a "fail" (fail is reserved for "matched the pattern but target
 *      wasn't hit").
 *   3. If it matched, check whether target was reached within the entry
 *      day or D+1 — using each day's high (bullish) or low (bearish).
 *      A hit on either of these two days counts as a pass; CHANGED: D+2 is
 *      no longer checked at all, so a miss on both the entry day and D+1
 *      is graded "fail" outright instead of getting a third D+2 chance.
 *
 * Returns null when there isn't enough candle history to evaluate at all
 * (e.g. symbol didn't exist yet, or D is too recent for D+1 data to
 * exist).
 */
export async function backtestSymbolOnDate(
  symbol: string,
  source: BacktestSource,
  entryDateISO: string,
  target: ViewDef,
  passesPatternFn: (r: CPRResult, pattern: string) => boolean,
  onPreviousUpexUnavailable?: (symbol: string) => void,
  onPrevious15MBUnavailable?: (symbol: string) => void,
  onPD15MBelowTCUnavailable?: (symbol: string) => void,
  cprSizeFilter?: BacktestCPRSizeFilter,
): Promise<BacktestRow | null> {
  const dPlus1 = addDaysISO(entryDateISO, 1);

  const reconstructed = await reconstructCPRForDate(symbol, source, entryDateISO);
  if (!reconstructed) return null;
  const { result, window } = reconstructed;
  if (!matchesBacktestCPRSizeFilter(result, cprSizeFilter)) return null;

  if (target.key === "P15MABC") {
    if (!result.LevelsAbove) return null;

    const sessionStart = Date.parse(`${entryDateISO}T00:00:00.000Z`);
    const PD15MAboveBCPass = await findPreviousUpexPass(
      { symbol, source, bc: result.prevCPR.bc },
      sessionStart,
    );
    if (PD15MAboveBCPass === null) onPreviousUpexUnavailable?.(symbol);
    result.PD15MAboveBCPass = PD15MAboveBCPass === true;
  }

  // 15m P-flags are expensive. Only evaluate when the View gates on a
  // candleCheck, or AFTER a cheap pattern match (badges on matched rows only).
  const activeCandleCheck = target.candleCheck ?? parseComposedViewKey(target.key).candleCheck;
  if (activeCandleCheck) {
    await populateAllPFilterFlags(result, symbol, source, entryDateISO);
    if (!matchesCandleCheck(result, activeCandleCheck)) return null;
  }

  const parsedForSize = parseComposedViewKey(target.key);
  const activePrevSize = target.prevCPRSize ?? parsedForSize.prevCPRSize;
  const activeTodaySize = target.todayCPRSize ?? parsedForSize.todayCPRSize;
  if (activePrevSize || activeTodaySize) {
    if (!matchesCPRSize(result, activePrevSize, activeTodaySize)) return null;
  }

  // Grade against the View's own condition when filters are present, or redirect
  // via conditionKey when it has no custom condition; the optional 13/13 gate
  // below is applied separately.
  if (!passesPatternFn(result, target.condition ? target.key : (target.conditionKey ?? target.key))) return null;

  // 13/13 MATCH (ViewDef.requireFullMatch): when explicitly true, only keep
  // rows whose Level Check is a full match against this View's levelCheckDefs.
  // Backtest otherwise lists every symbol matching the pattern condition and
  // shows each row's own N/13 in the Ladder Check column.
  if (target.requireFullMatch === true) {
    if (!levelCheckFullyMatches(result, target.levelCheckDefs)) return null;
  }
  if (target.requirePrevFullMatch === true) {
    if (!prevLevelCheckFullyMatches(result, target.prevLevelCheckDefs)) return null;
  }

  // Badges for matched rows only (skip if already populated for candleCheck).
  if (!activeCandleCheck) {
    await populateAllPFilterFlags(result, symbol, source, entryDateISO);
  }

  const getTarget = target.getTarget ?? ((r: CPRResult) => r.todayCPR.r4);
  const isDown = target.direction === "Down" || (target.direction as string) === "bearish";
  const isUp = target.direction === "Up" || (target.direction as string) === "bullish" || !isDown;
  const getEntry = target.getEntry ?? ((r: CPRResult) => (isDown ? r.todayCPR.bc : r.todayCPR.tc));
  const getStoploss = target.getStoploss ?? ((r: CPRResult) => (isDown ? r.todayCPR.r1 : r.todayCPR.s1));

  const targetLevel = getTarget(result);
  const entryLevel = getEntry(result);
  const stoplossLevel = getStoploss(result);
  const entryDayCandle = window.get(entryDateISO) ?? null;
  const nextDayCandle = window.get(dPlus1) ?? null;

  // FIX: a NaN/undefined targetLevel (getTarget read off a CPR level that
  // wasn't computed for this reconstruction, e.g. todayCPR.r4 missing) used
  // to fall through to the hits() check below, where every `c.high >=
  // NaN` comparison is false — so hitDate never got set and the row was
  // mislabeled "fail" even though no real target existed to miss. Bail out
  // to "invalid-target" instead so it reads distinctly from a genuine miss.
  if (!Number.isFinite(targetLevel)) {
    console.warn(
      `[backtest] ${symbol} on ${entryDateISO}: pattern "${target.key}" matched but its target ` +
        `level ("${target.targetLabel}") came back non-finite (${targetLevel}) — marking invalid-target.`
    );
    return {
      symbol,
      source,
      entryDate: entryDateISO,
      todayCPR: result.todayCPR,
      prevCPR: result.prevCPR,
      compressionRatio: result.compressionRatio,
      targetLevel,
      targetLabel: target.targetLabel ?? "R4",
      entryLevel,
      entryLabel: target.entryLabel ?? "TC",
      stoplossLevel,
      stoplossLabel: target.stoplossLabel ?? "S1",
      result: "invalid-target",
      hitDate: null,
      daysToHit: null,
      ...closeAndChange(window, entryDateISO),
      raw: result,
    };
  }

  const { result: outcome, hitDate, daysToHit } = gradeTargetHit(
    isUp,
    targetLevel,
    entryDateISO,
    entryDayCandle,
    nextDayCandle,
    entryLevel,
    target.carryT1 === true,
  );

  return {
    symbol,
    source,
    entryDate: entryDateISO,
    todayCPR: result.todayCPR,
    prevCPR: result.prevCPR,
    compressionRatio: result.compressionRatio,
    targetLevel,
    targetLabel: target.targetLabel ?? "R4",
    entryLevel,
    entryLabel: target.entryLabel ?? "TC",
    stoplossLevel,
    stoplossLabel: target.stoplossLabel ?? "S1",
    result: outcome,
    hitDate,
    daysToHit,
    ...closeAndChange(window, entryDateISO),
    raw: result,
  };
}

/**
 * Grade a scanned row against its matching View's own target, rather than a
 * category/pattern fallback target. A null View means the row has no
 * applicable View and should remain ungraded in the results table.
 */
export async function evaluateBacktestViewOutcome(
  row: Pick<CategoryScanRow, "symbol" | "source" | "entryDate" | "raw">,
  view: ViewDef | null
): Promise<BacktestViewOutcome | null> {
  if (!view?.getTarget) return null;

  const targetLabel = view.targetLabel ?? "R4";
  const targetLevel = view.getTarget(row.raw);
  if (!Number.isFinite(targetLevel)) {
    return {
      targetLevel: null,
      targetLabel,
      result: "invalid-target",
      hitDate: null,
      daysToHit: null,
    };
  }

  const window = await getHistory(row.symbol, row.source);
  if (!window) {
    return {
      targetLevel,
      targetLabel,
      result: "insufficient-data",
      hitDate: null,
      daysToHit: null,
    };
  }

  const dPlus1 = addDaysISO(row.entryDate, 1);
  const isDown = view.direction === "Down" || (view.direction as string) === "bearish";
  const entryLevel = view.getEntry ? view.getEntry(row.raw) : null;
  const outcome = gradeTargetHit(
    !isDown,
    targetLevel,
    row.entryDate,
    window.get(row.entryDate) ?? null,
    window.get(dPlus1) ?? null,
    entryLevel,
    view.carryT1 === true,
  );
  return { targetLevel, targetLabel, ...outcome };
}

/**
 * NEW: Category-scan version of backtestSymbolOnDate — same CPR
 * reconstruction, but checks the CATEGORY's base condition (e.g.
 * "compressed") instead of a specific pattern's, and returns a
 * CategoryScanRow with no target/result/hitDate fields, since a category
 * has no single defined target to grade against.
 */
/** True for a single candle-check code or a "+"-joined combo (e.g. "PPCA+CA"). */
function isValidCandleCheckCode(code: string): boolean {
  const parts = code.split("+").map((c) => c.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((c) => ALL_CANDLE_CHECKS.includes(c));
}

/**
 * Backtest categories that mirror the Screener's previous-session 15m filter
 * buttons (P-CONSOLIDATE-A/B, P-MOMENTUM-A/B). Their conditions read flags
 * that are not part of the daily-candle CPR reconstruction, so the scan
 * populates them from the previous session's 15m candles first.
 */
export const P_FILTER_CATEGORY_KEYS: ReadonlySet<string> = new Set([
  "CON-A",
  "MOM-A",
  "CON-B",
  "MOM-B",
  "INSIDE-R1S1", // shown as P-VOLATILE-R1S1
]);

/**
 * Fill ALL previous-session 15m P-filter flags on `result`:
 *   PD15MConsolidateAPass, PD15MAboveBCPass,
 *   PD15MBelowTCPass,      PD15MMomentumBPass,
 *   PD15MPPConsolidateAPass, PD15MPPConsolidateBPass,
 *   PD15MPPMomentumAPass, PD15MPPMomentumBPass,
 *   PD15MPPInsideR1S1Pass (when ppCPR exists)
 *
 * Used for every category / view / pattern backtest row so the View column
 * can show P-CONSOLIDATE-A/B, P-MOMENTUM-A/B, and PP-CONSOLIDATE / PP-MOMENTUM
 * the same way as the live Screener. PP checks run in the same Promise.all as
 * P-day checks (no extra sequential wait). Returns false when the source has
 * no 15m path.
 * Unavailable candles count as "not passing" (flag = false).
 */
async function populateAllPFilterFlags(
  result: CPRResult,
  symbol: string,
  source: BacktestSource,
  entryDateISO: string,
): Promise<boolean> {
  const sessionStart = Date.parse(`${entryDateISO}T00:00:00.000Z`);
  const { prevCPR } = result;

  const floor = getPrevious15MBFloor(prevCPR);
  const ceiling = getPrevious15MACeiling(prevCPR);
  // The Pivot-Ceiling reference actually under test for CON-B / MOM-B: PDay Pivot,
  // or PPDay Pivot when PDay was Overlap-Below / Inside vs PPDay (see getConsolidateBPivot).
  const conBPivot = getConsolidateBPivot(prevCPR, result.ppCPR);
  const conBPivotFromPP = !!result.ppCPR && conBPivot === result.ppCPR.pivot && conBPivot !== prevCPR.pivot;
  const conBPivotName = conBPivotFromPP ? "PPDay Pivot" : "PDay Pivot";
  // PP-CONSOLIDATE-A/B: same rules on the day-before-previous session.
  // Levels from ppCPR only. Skip the fetch when ppCPR is missing (resolve false)
  // so wall-time stays in the same Promise.all batch as the P-day checks.
  const pp = result.ppCPR;
  const ppNow = previousUpexSessionStartUtcMs(sessionStart);
  const ppHasLevels =
    !!pp &&
    Number.isFinite(pp.bc) &&
    Number.isFinite(pp.tc) &&
    Number.isFinite(pp.r1) &&
    Number.isFinite(pp.r2) &&
    Number.isFinite(pp.s1) &&
    Number.isFinite(pp.s2) &&
    Number.isFinite(pp.prevHigh) &&
    Number.isFinite(pp.prevLow);

  // Zone midpoint counts come back with the CON-A passes (in memory, per call).
  let pZone: { zoneA: number; zoneB: number; above?: number; below?: number } | null = null;
  let ppZone: { zoneA: number; zoneB: number; above?: number; below?: number } | null = null;

  const [
    consolidateA,
    momentumA,
    consolidateB,
    momentumB,
    insideR1S1,
    volA,
    volB,
    ppConsolidateA,
    ppConsolidateB,
    ppMomentumA,
    ppMomentumB,
    ppInsideR1S1,
    ppVolA,
    ppVolB,
  ] = await Promise.all([
    findPreviousConsolidateAPassWithZone(
      {
        symbol,
        source,
        bc: getConsolidateABc(prevCPR, result.ppCPR),
        referenceFloor: getConsolidateAPivot(prevCPR, result.ppCPR),
        ceiling,
        r2: prevCPR.r2,
        extremeLow: getPrevious15MAExtremeLow(prevCPR),
        floor,
        tc: getConsolidateBTc(prevCPR, result.ppCPR),
        pivot: prevCPR.pivot,
      },
      sessionStart,
    ).then((res) => {
      pZone = res.zone;
      return res.pass;
    }),
    findPreviousUpexPass(
      // MOMENTUM-A uses the PDay Pivot as its reference-floor level.
      {
        symbol,
        source,
        bc: getConsolidateABc(prevCPR, result.ppCPR),
        referenceFloor: getConsolidateAPivot(prevCPR, result.ppCPR),
        extremeLow: getPrevious15MAExtremeLow(prevCPR),
        momentumGuardCeiling: getPrevious15MACeiling(prevCPR),
        momentumGuardR2: prevCPR.r2,
      },
      sessionStart,
    ),
    findPD15MBelowTCPass(
      {
        symbol,
        source,
        bc: getConsolidateBPivot(prevCPR, result.ppCPR),
        floor,
        s2: prevCPR.s2,
        extremeHigh: getPrevious15MBExtremeHigh(prevCPR),
      },
      sessionStart,
    ),
    // MOMENTUM-B = CONSOLIDATE-B Pivot-Ceiling/Extreme High checks without the PL/S1 floor or S2.
    // Same Pivot ceiling as CON-B: getConsolidateBPivot (ppCPR.pivot when prev was INCPR / Overlap-Below).
    findPD15MBelowTCPass(
      {
        symbol,
        source,
        bc: getConsolidateBPivot(prevCPR, result.ppCPR),
        extremeHigh: getPrevious15MBExtremeHigh(prevCPR),
        momentumGuardFloor: getPrevious15MBFloor(prevCPR),
        momentumGuardS2: prevCPR.s2,
      },
      sessionStart,
    ),
    findInsideR1S1DetailPass(
      {
        symbol,
        source,
        bc: getConsolidateAPivot(prevCPR, result.ppCPR),
        referenceFloor: getConsolidateAPivot(prevCPR, result.ppCPR),
        conBPivot: getConsolidateBPivot(prevCPR, result.ppCPR),
        floor,
        ceiling,
        r2: prevCPR.r2,
        s2: prevCPR.s2,
      },
      sessionStart,
    ),
    findVolADetailPass(
      {
        symbol,
        source,
        bc: getConsolidateAPivot(prevCPR, result.ppCPR),
        floor,
        ceiling,
        r2: prevCPR.r2,
      },
      sessionStart,
    ),
    findVolBDetailPass(
      {
        symbol,
        source,
        bc: getConsolidateBPivot(prevCPR, result.ppCPR),
        floor,
        ceiling,
        s2: prevCPR.s2,
      },
      sessionStart,
    ),
    ppHasLevels
      ? findPreviousConsolidateAPassWithZone(
          {
            symbol,
            source,
            bc: getConsolidateABc(pp, result.pppCPR ?? null),
            referenceFloor: getConsolidateAPivot(pp, result.pppCPR ?? null),
            ceiling: getPrevious15MACeiling(pp),
            r2: pp.r2,
            extremeLow: getPrevious15MAExtremeLow(pp),
            floor: getPrevious15MBFloor(pp),
            tc: getConsolidateBTc(pp, result.pppCPR ?? null),
            pivot: pp.pivot,
          },
          ppNow,
        ).then((res) => {
          ppZone = res.zone;
          return res.pass;
        })
      : Promise.resolve(false),
    ppHasLevels
      ? findPD15MBelowTCPass(
          {
            symbol,
            source,
            bc: getConsolidateBPivot(pp, result.pppCPR ?? null),
            floor: getPrevious15MBFloor(pp),
            s2: pp.s2,
            extremeHigh: getPrevious15MBExtremeHigh(pp),
          },
          ppNow,
        )
      : Promise.resolve(false),
    // PP-MOMENTUM-A: Pivot reference-floor + Extreme Low check on PPDay (no PH/R1 ceiling or R2).
    ppHasLevels
      ? findPreviousUpexPass(
          {
            symbol,
            source,
            bc: getConsolidateABc(pp, result.pppCPR ?? null),
            referenceFloor: getConsolidateAPivot(pp, result.pppCPR ?? null),
            extremeLow: getPrevious15MAExtremeLow(pp),
          },
          ppNow,
        )
      : Promise.resolve(false),
    // PP-MOMENTUM-B: Pivot-Ceiling + Extreme High checks on PPDay (no PL/S1 floor / S2).
    ppHasLevels
      ? findPD15MBelowTCPass(
          {
            symbol,
            source,
            bc: getConsolidateBPivot(pp, result.pppCPR ?? null),
            extremeHigh: getPrevious15MBExtremeHigh(pp),
          },
          ppNow,
        )
      : Promise.resolve(false),
    // PP-VOLATILE-R1S1: inside max(R1,PH)–min(S1,PL) on PPDay.
    ppHasLevels
      ? findInsideR1S1DetailPass(
          {
            symbol,
            source,
            bc: getConsolidateAPivot(pp, result.pppCPR ?? null),
            referenceFloor: getConsolidateAPivot(pp, result.pppCPR ?? null),
            conBPivot: getConsolidateBPivot(pp, result.pppCPR ?? null),
            floor: getPrevious15MBFloor(pp),
            ceiling: getPrevious15MACeiling(pp),
            r2: pp.r2,
            s2: pp.s2,
          },
          ppNow,
        )
      : Promise.resolve({ volC: false, momA: false, momB: false }),
    // PP-VOL-A: floor passes while the PP-VOL-C ceiling rule fails.
    ppHasLevels
      ? findVolADetailPass(
          {
            symbol,
            source,
            bc: getConsolidateAPivot(pp, result.pppCPR ?? null),
            floor: getPrevious15MBFloor(pp),
            ceiling: getPrevious15MACeiling(pp),
            r2: pp.r2,
          },
          ppNow,
        )
      : Promise.resolve({ volA: false, momA: false, r2VolA: false }),
    // PP-VOL-B: ceiling/Pivot checks pass with a failed floor rule or an S2 wick.
    ppHasLevels
      ? findVolBDetailPass(
          {
            symbol,
            source,
            bc: getConsolidateBPivot(pp, result.pppCPR ?? null),
            floor: getPrevious15MBFloor(pp),
            ceiling: getPrevious15MACeiling(pp),
            s2: pp.s2,
          },
          ppNow,
        )
      : Promise.resolve({ volB: false, momB: false, s2VolB: false }),
  ]);

  result.PD15MConsolidateAPass = consolidateA === true;
  result.PD15MAboveBCPass = momentumA === true;
  result.PD15MBelowTCPass = consolidateB === true;
  result.PD15MMomentumBPass = momentumB === true;
  result.PD15MInsideR1S1Pass = insideR1S1.volC === true;
  result.PD15MVolCMomAPass = insideR1S1.momA === true;
  result.PD15MVolCMomBPass = insideR1S1.momB === true;
  result.PD15MVolAPass = volA.volA === true;
  result.PD15MVolAMomAPass = volA.momA === true;
  result.PD15MVolAR2Pass = volA.r2VolA;
  result.PD15MVolBPass = volB.volB === true;
  result.PD15MVolBMomBPass = volB.momB === true;
  result.PD15MVolBS2Pass = volB.s2VolB;
  result.PD15MPPConsolidateAPass = ppConsolidateA === true;
  result.PD15MPPConsolidateBPass = ppConsolidateB === true;
  result.PD15MPPMomentumAPass = ppMomentumA === true;
  result.PD15MPPMomentumBPass = ppMomentumB === true;
  result.PD15MPPInsideR1S1Pass = ppInsideR1S1.volC === true;
  result.PD15MPPVolCMomAPass = ppInsideR1S1.momA === true;
  result.PD15MPPVolCMomBPass = ppInsideR1S1.momB === true;
  result.PD15MPPVolAPass = ppVolA.volA === true;
  result.PD15MPPVolAMomAPass = ppVolA.momA === true;
  result.PD15MPPVolAR2Pass = ppVolA.r2VolA;
  result.PD15MPPVolBPass = ppVolB.volB === true;
  result.PD15MPPVolBMomBPass = ppVolB.momB === true;
  result.PD15MPPVolBS2Pass = ppVolB.s2VolB;

  // Zone-majority exclusive side (zone counts returned by the CON-A passes above).
  {
    const pz = pZone as { zoneA: number; zoneB: number; above?: number; below?: number } | null;
    const ppz = ppZone as { zoneA: number; zoneB: number; above?: number; below?: number } | null;
    result.PD15MConsolidateExclusive = pickExclusiveConsolidateSide(
      consolidateA === true,
      consolidateB === true,
      pz?.zoneA ?? 0,
      pz?.zoneB ?? 0,
      pz?.above,
      pz?.below,
    );
    result.PD15MPPConsolidateExclusive = pickExclusiveConsolidateSide(
      ppConsolidateA === true,
      ppConsolidateB === true,
      ppz?.zoneA ?? 0,
      ppz?.zoneB ?? 0,
      ppz?.above,
      ppz?.below,
    );
  }

  // Why CON-B didn't pass. If MOM-B (Pivot-Ceiling reference rule only) also failed, that's the
  // blocking reason; otherwise CON-B failed on the floor / S2 rule.
  if (consolidateB === true) {
    result.PD15MBelowTCFailure = undefined;
    result.PD15MBelowTCPassNote =
      getPD15MBelowTCPassNote(
        { symbol, source, bc: conBPivot, floor, s2: prevCPR.s2 },
        sessionStart,
        conBPivotName,
      ) ?? undefined;
  } else {
    result.PD15MBelowTCPassNote = undefined;
    result.PD15MBelowTCFailure =
      (momentumB !== true
        ? getPD15MBelowTCFailureNote({ symbol, source, bc: conBPivot }, sessionStart, conBPivotName)
        : null) ??
      getPD15MBelowTCFailureNote(
        { symbol, source, bc: conBPivot, floor, s2: prevCPR.s2 },
        sessionStart,
        conBPivotName,
      ) ??
      undefined;
  }
  return true;
}

export async function categoryScanSymbolOnDate(
  symbol: string,
  source: BacktestSource,
  entryDateISO: string,
  categoryKey: string,
  passesPatternFn: (r: CPRResult, pattern: string) => boolean,
  cprSizeFilter?: BacktestCPRSizeFilter,
  /**
   * Skip the (expensive, 15m-candle) P-flag fill for matched rows. The caller
   * is then responsible for calling populateAllPFilterFlags on the rows it
   * keeps. Used by TOP 15 GAINERS/LOSERS, whose base condition matches every
   * symbol but only 15 rows are ever kept.
   */
  deferPFlags = false,
): Promise<CategoryScanRow | null> {
  const reconstructed = await reconstructCPRForDate(symbol, source, entryDateISO);
  if (!reconstructed) return null;
  const { result, window } = reconstructed;
  if (!matchesBacktestCPRSizeFilter(result, cprSizeFilter)) return null;

  // P-* categories need 15m flags BEFORE the condition. All other categories
  // match on daily CPR first, then fill flags only for the matched minority.
  const isPFilterCategory = P_FILTER_CATEGORY_KEYS.has(categoryKey);
  if (isPFilterCategory) {
    await populateAllPFilterFlags(result, symbol, source, entryDateISO);
  }

  const boundaryLevels = getCPRBOLevels(
    result.todayCPR,
    result.prevCPR,
    result.InsideCPR,
  );
  const boundaryCandidate = {
    symbol,
    source,
    ...boundaryLevels,
    prevHigh: result.todayCPR.prevHigh,
    prevLow: result.todayCPR.prevLow,
  };
  // PASS-R4 / PASS-S4: entry-day OHLC vs that day's CPR extremes (historical).
  // todayCPR is built from D-1; the session that can touch R4/S4 is entry day D.
  const entryDayCandle = window.get(entryDateISO) ?? null;
  const passR4 =
    !!entryDayCandle &&
    Number.isFinite(result.todayCPR?.r4) &&
    Number.isFinite(entryDayCandle.high) &&
    (entryDayCandle.high as number) >= (result.todayCPR.r4 as number);
  const passS4 =
    !!entryDayCandle &&
    Number.isFinite(result.todayCPR?.s4) &&
    Number.isFinite(entryDayCandle.low) &&
    (entryDayCandle.low as number) <= (result.todayCPR.s4 as number);

  const matchesCategory = categoryKey === CPRBO_CATEGORY_KEY
    ? boundaryCandidate !== null && (await findCPRBOSymbols(
        [boundaryCandidate],
        Date.parse(`${entryDateISO}T00:00:00.000Z`),
      )).symbols.has(`${source}:${symbol}`)
    : categoryKey === PDHBO_CATEGORY_KEY
    ? boundaryCandidate !== null && (await findPDHBOSymbols(
        [boundaryCandidate],
        Date.parse(`${entryDateISO}T00:00:00.000Z`),
      )).symbols.has(`${source}:${symbol}`)
    : categoryKey === PDLBO_CATEGORY_KEY
    ? boundaryCandidate !== null && (await findPDLBOSymbols(
        [boundaryCandidate],
        Date.parse(`${entryDateISO}T00:00:00.000Z`),
      )).symbols.has(`${source}:${symbol}`)
    : categoryKey === PASS_R4_CATEGORY_KEY
    ? passR4
    : categoryKey === PASS_S4_CATEGORY_KEY
    ? passS4
    : passesPatternFn(result, categoryKey);
  if (!matchesCategory) return null; // didn't match the category's base condition

  // PASS-R4 / PASS-S4 only need daily OHLC vs R4/S4 — skip expensive 15m P-flags.
  const isPassR4S4 =
    categoryKey === PASS_R4_CATEGORY_KEY || categoryKey === PASS_S4_CATEGORY_KEY;
  if (!isPFilterCategory && !isPassR4S4 && !deferPFlags) {
    await populateAllPFilterFlags(result, symbol, source, entryDateISO);
  }

  return {
    symbol,
    source,
    entryDate: entryDateISO,
    todayCPR: result.todayCPR,
    prevCPR: result.prevCPR,
    compressionRatio: result.compressionRatio,
    ...closeAndChange(window, entryDateISO),
    raw: result,
  };
}

/**
 * NEW: Pattern backtest version of backtestSymbolOnDate — same CPR
 * reconstruction, and checks BOTH the parent CATEGORY's base condition
 * (e.g. "inside-cpr") AND the named Pattern's raw flag (e.g.
 * "CU4L4", via matchesPatternFn — see matchesPatternFlag in
 * ScreenerUtils.tsx), same two-part match as before. CHANGED: every
 * existing Pattern now grades against a fixed target — today's own R4 /
 * U4, bullish ("-R4") — instead of running as a symbol-list-only scan, so
 * it returns a full BacktestRow (targetLevel/result/hitDate/daysToHit)
 * using the identical entry/D+1 hit-window logic as
 * backtestSymbolOnDate. This lets the Backtest panel render Pattern
 * selections with the exact same Result/Hit Date/Change columns as a
 * View backtest.
 */
export async function pivotLevelBacktestSymbolOnDate(
  symbol: string,
  source: BacktestSource,
  entryDateISO: string,
  categoryKey: string,
  pivotLevelKey: string,
  passesPatternFn: (r: CPRResult, pattern: string) => boolean,
  matchesPatternFn: (r: CPRResult, label: string) => boolean,
  cprSizeFilter?: BacktestCPRSizeFilter,
): Promise<BacktestRow | null> {
  const dPlus1 = addDaysISO(entryDateISO, 1);

  const reconstructed = await reconstructCPRForDate(symbol, source, entryDateISO);
  if (!reconstructed) return null;
  const { result, window } = reconstructed;
  if (!matchesBacktestCPRSizeFilter(result, cprSizeFilter)) return null;

  if (!passesPatternFn(result, categoryKey)) return null; // didn't match the parent category's base condition

  // 15m only when the pattern itself needs flags (e.g. P15MABC) or after a
  // match for View-column badges — not for every symbol that passed the parent
  // category gate.
  const pivotNeeds15mBeforeMatch =
    pivotLevelKey === "P15MABC" ||
    pivotLevelKey.startsWith("P-");
  if (pivotNeeds15mBeforeMatch) {
    await populateAllPFilterFlags(result, symbol, source, entryDateISO);
  }

  if (!matchesPatternFn(result, pivotLevelKey)) return null; // didn't match this Pattern's raw flag

  if (!pivotNeeds15mBeforeMatch) {
    await populateAllPFilterFlags(result, symbol, source, entryDateISO);
  }

  // NEW: if this Pattern (or a nested Subpattern under it — see
  // BacktestSubCategoryDef.patterns in the interfaces above) has its own
  // BACKTEST_TARGETS entry keyed by its exact pivotLevelKey (e.g.
  // "E-E-AA-BB-EL1U2" graded against today's own R2), grade against THAT
  // specific target/direction instead. Falls back to the original
  // hardcoded bullish U4/R4 target below for every Pattern that has no
  // defined target of its own, so existing Pattern-only selections are
  // unaffected.
  const definedTarget = getView(pivotLevelKey);
  const isUpTarget = definedTarget
    ? definedTarget.direction === "Up" || (definedTarget.direction as string) === "bullish" || (definedTarget.direction as string) !== "Down" && (definedTarget.direction as string) !== "bearish"
    : true;
  const targetLevel = definedTarget?.getTarget ? definedTarget.getTarget(result) : result.todayCPR.r4;
  const targetLabel = definedTarget?.targetLabel ?? "R4";
  const entryLevel = definedTarget?.getEntry ? definedTarget.getEntry(result) : (isUpTarget ? result.todayCPR.tc : result.todayCPR.bc);
  const entryLabel = definedTarget?.entryLabel ?? (isUpTarget ? "TC" : "BC");
  const stoplossLevel = definedTarget?.getStoploss ? definedTarget.getStoploss(result) : (isUpTarget ? result.todayCPR.s1 : result.todayCPR.r1);
  const stoplossLabel = definedTarget?.stoplossLabel ?? (isUpTarget ? "S1" : "R1");
  const entryDayCandle = window.get(entryDateISO) ?? null;
  const nextDayCandle = window.get(dPlus1) ?? null;

  // Same non-finite-target guard as backtestSymbolOnDate — see its
  // comment for why this is "invalid-target" rather than a silent "fail".
  if (!Number.isFinite(targetLevel)) {
    console.warn(
      `[backtest] ${symbol} on ${entryDateISO}: Pattern "${pivotLevelKey}" matched but its ` +
        `target (${targetLabel}) came back non-finite (${targetLevel}) — marking invalid-target.`
    );
    return {
      symbol,
      source,
      entryDate: entryDateISO,
      todayCPR: result.todayCPR,
      prevCPR: result.prevCPR,
      compressionRatio: result.compressionRatio,
      targetLevel,
      targetLabel,
      entryLevel,
      entryLabel,
      stoplossLevel,
      stoplossLabel,
      result: "invalid-target",
      hitDate: null,
      daysToHit: null,
      ...closeAndChange(window, entryDateISO),
      raw: result,
    };
  }

  const { result: outcome, hitDate, daysToHit } = gradeTargetHit(
    isUpTarget,
    targetLevel,
    entryDateISO,
    entryDayCandle,
    nextDayCandle,
    entryLevel,
    definedTarget?.kind === "view" ? definedTarget.carryT1 === true : true,
  );

  return {
    symbol,
    source,
    entryDate: entryDateISO,
    todayCPR: result.todayCPR,
    prevCPR: result.prevCPR,
    compressionRatio: result.compressionRatio,
    targetLevel,
    targetLabel,
    entryLevel,
    entryLabel,
    stoplossLevel,
    stoplossLabel,
    result: outcome,
    hitDate,
    daysToHit,
    ...closeAndChange(window, entryDateISO),
    raw: result,
  };
}

/**
 * Runs the requested historical universe through backtestSymbolOnDate.
 *
 * The universe is date-aware: saved point-in-time snapshots are preferred,
 * and otherwise symbols must have a candle on the requested entry date. The
 * fallback still cannot restore delisted symbols that are absent from the
 * exchange's current symbol endpoint.
 */
export async function runBacktest(
  patternKey: string,
  entryDateISO: string,
  source: BacktestSource,
  passesPatternFn: (r: CPRResult, pattern: string) => boolean,
  onProgress?: (done: number, total: number, symbol: string) => void,
  // NEW: streams matched rows to the UI as each batch resolves, instead of
  // waiting for the full scan to finish before showing anything.
  onPartialRows?: (newRows: BacktestRow[]) => void,
  onWarning?: (message: string) => void,
  cprSizeFilter?: BacktestCPRSizeFilter,
): Promise<BacktestRow[]> {
  const target = getView(patternKey);
  if (!target) throw new Error(`No backtest target defined yet for pattern "${patternKey}"`);

  // Single source of truth — see getSymbolUniverse above. No per-call
  // duplication of the fetch/filter/sort logic. onProgress is forwarded so
  // the initial universe prefetch reports progress instead of going silent.
  const isSingleSymbolOverride = symbolOverride !== null;
  const symbols: string[] = await getSymbolUniverse(source, entryDateISO, onProgress);

  // Warm the daily-candle cache once; previous 15-minute checks are separately
  // date-scoped and cached by the 15-minute helper.
  // The explicit single-symbol path already fetched its history while resolving
  // the symbol; keep full-universe runs on the normal prefetch path.
  if (isSingleSymbolOverride && symbols.length === 1) {
    onProgress?.(0, 1, "scan " + symbols[0] + "…");
  } else {
    await prefetchHistories(symbols, source, onProgress);
  }

  const rows: BacktestRow[] = [];
  // Full-universe 15m only when the View has a candleCheck; otherwise flags
  // run after match on a small set. Use higher concurrency for the common path.
  const viewNeeds15mUpFront = !!(
    target.candleCheck ?? parseComposedViewKey(target.key).candleCheck
  );
  const batchSize = viewNeeds15mUpFront ? 12 : 40;
  let previousUpexUnavailable = 0;
  let previous15MBUnavailable = 0;
  let pd15MBelowTCUnavailable = 0;

  // PERF FIX: streamed rows are now buffered and flushed to onPartialRows
  // at most every FLUSH_INTERVAL_MS, instead of once per batch. Flushing
  // less often directly cuts total work: BacktestPanel's onPartialRows
  // handler does setRows((prev) => [...prev, ...streamed]), which
  // re-copies the WHOLE accumulated rows array on every call -- so total
  // copy + re-render cost scales with the NUMBER of flushes, not just the
  // number of rows. Time-based throttling keeps the UI live on slow scans
  // (network-bound, real waiting) while collapsing many small flushes
  // into a few large ones on fast scans (cache-warm, CPU-bound), where
  // the old per-batch flush was pure overhead.
  const FLUSH_INTERVAL_MS = 200;
  let pendingFlush: BacktestRow[] = [];
  let lastFlushAt = Date.now();
  const maybeFlush = (force: boolean) => {
    if (!pendingFlush.length) return;
    if (!force && Date.now() - lastFlushAt < FLUSH_INTERVAL_MS) return;
    onPartialRows?.(pendingFlush);
    pendingFlush = [];
    lastFlushAt = Date.now();
  };

  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map((sym) =>
        backtestSymbolOnDate(
          sym,
          source,
          entryDateISO,
          target,
          passesPatternFn,
          () => previousUpexUnavailable++,
          () => previous15MBUnavailable++,
          () => pd15MBelowTCUnavailable++,
          cprSizeFilter,
        ),
      )
    );
    const isLastBatch = i + batchSize >= symbols.length;
    batchResults.forEach((r) => {
      if (r) { rows.push(r); pendingFlush.push(r); }
    });
    maybeFlush(isLastBatch);
    onProgress?.(Math.min(i + batchSize, symbols.length), symbols.length, batch[batch.length - 1]);
    await yieldToBrowser();
  }

  if (previousUpexUnavailable > 0) {
    const message =
      `MOMENTUM-A candles were unavailable for ${previousUpexUnavailable} structurally ` +
      `matching ${source} symbol(s) on ${entryDateISO}; they were omitted, not counted as passing.`;
    console.warn(`[backtest] ${message}`);
    onWarning?.(message);
  }
  if (previous15MBUnavailable > 0) {
    const message =
      `P-15M-B candles were unavailable for ${previous15MBUnavailable} structurally ` +
      `matching ${source} symbol(s) on ${entryDateISO}; they were omitted, not counted as passing.`;
    console.warn(`[backtest] ${message}`);
    onWarning?.(message);
  }

  if (pd15MBelowTCUnavailable > 0) {
    const message =
      `CONSOLIDATE-B candles were unavailable for ${pd15MBelowTCUnavailable} structurally ` +
      `matching ${source} symbol(s) on ${entryDateISO}; they were omitted, not counted as passing.`;
    console.warn(`[backtest] ${message}`);
    onWarning?.(message);
  }

  return rows;
}

/**
 * NEW: Category-scan counterpart of runBacktest — same symbol-universe
 * caveat applies (see KNOWN LIMITATION above). Runs categoryScanSymbolOnDate
 * across the full universe and returns the simplified CategoryScanRow list
 * (symbol list + CPR data only, no target/result/hitDate).
 */
export async function runCategoryScan(
  categoryKey: string,
  entryDateISO: string,
  source: BacktestSource,
  passesPatternFn: (r: CPRResult, pattern: string) => boolean,
  onProgress?: (done: number, total: number, symbol: string) => void,
  cprSizeFilter?: BacktestCPRSizeFilter,
): Promise<CategoryScanRow[]> {
  // Single source of truth — see getSymbolUniverse above. No per-call
  // duplication of the fetch/filter/sort logic.
  const isSingleSymbolOverride = symbolOverride !== null;
  onProgress?.(0, 1, "loading universe…");
  const symbols: string[] = await getSymbolUniverse(source, entryDateISO, onProgress);

  const rows: CategoryScanRow[] = [];
  const isPassR4S4 =
    categoryKey === PASS_R4_CATEGORY_KEY || categoryKey === PASS_S4_CATEGORY_KEY;
  if (isSingleSymbolOverride && symbols.length === 1) {
    onProgress?.(0, 1, "scan " + symbols[0] + "…");
  } else {
    onProgress?.(0, Math.max(symbols.length, 1), "prefetch…");
    // PASS scans only need a few closed daily candles; keep prefetch concurrency high.
    await prefetchHistories(symbols, source, onProgress, isPassR4S4 ? 50 : undefined);
  }

  // P-* / CPRBO need small batches (15m). PASS-R4/S4 are daily-only — use larger batches.
  // TOP 15 GAINERS/LOSERS: the base condition matches every symbol and only 15
  // rows survive the ranking, so rank first on the cheap daily data and fill the
  // 15m P-flags for just those 15 (instead of ~every symbol in the universe).
  const topMoverDirection = TOP_MOVER_CATEGORIES.get(categoryKey);
  const batchSize = P_FILTER_CATEGORY_KEYS.has(categoryKey) || [CPRBO_CATEGORY_KEY, PDHBO_CATEGORY_KEY, PDLBO_CATEGORY_KEY].includes(categoryKey)
    ? 12
    : isPassR4S4 || topMoverDirection
    ? 60
    : 40;

  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map((sym) =>
        categoryScanSymbolOnDate(
          sym,
          source,
          entryDateISO,
          categoryKey,
          passesPatternFn,
          cprSizeFilter,
          !!topMoverDirection,
        ),
      )
    );
    batchResults.forEach((r) => {
      if (r) rows.push(r);
    });
    onProgress?.(Math.min(i + batchSize, symbols.length), symbols.length, batch[batch.length - 1]);
    await yieldToBrowser();
  }

  if (topMoverDirection) {
    const top = selectTopByChange(rows, topMoverDirection);
    onProgress?.(symbols.length, Math.max(symbols.length, 1), "15m flags for top " + top.length + "…");
    await Promise.all(
      top.map((r) => populateAllPFilterFlags(r.raw, r.symbol, source, entryDateISO)),
    );
    return top;
  }

  return rows;
}

/**
 * NEW: Pattern backtest counterpart of runCategoryScan — same
 * symbol-universe caveat applies (see KNOWN LIMITATION above). Runs
 * pivotLevelBacktestSymbolOnDate across the full universe and returns a
 * graded BacktestRow list (Target/Result/Hit Date, target = today's R4 /
 * U4, bullish) for a category's Pattern sub-bucket (e.g. "CPR Inside"
 * → "CU4L4-R4"), same shape as runBacktest's output.
 */
/**
 * NEW: Pattern Stats page support. One row per dropdown pattern entry
 * (every `sub.key` nested under a BACKTEST_CATEGORIES category's
 * `patterns` list — e.g. "A-A-AA-AA", "B-C-BB-C") plus how many real
 * historical (symbol, date) rows actually matched it.
 */
export interface PatternCensusRow {
  categoryKey: string;
  categoryLabel: string;
  patternKey: string; // matches passesPattern's `pattern` param
  patternLabel: string;
  count: number;
  // Only ever set for kind:"view" entries (ViewDef.direction is documented
  // as view-only metadata — see the "Copy View" doc comment on ViewDef in
  // views.ts). Patterns/subpatterns/categories leave this undefined.
  direction?: "Up" | "Down";
}

/**
 * One row per category — the count of distinct (symbol, date) rows that
 * matched ONLY that category's own base condition (passesPatternFn(result,
 * categoryKey)), with no nested pattern/subpattern layered on top. This is
 * the same thing the left-nav sidebar counts for "today" (e.g. "ABOVE
 * LEVEL4 (53)") — unlike PatternCensusRow.count summed per category (which
 * adds up every nested pattern/subpattern's count and so double- and
 * triple-counts any symbol that matches more than one of them), this
 * number can be compared directly against the sidebar's.
 */
export interface CategoryMatchRow {
  categoryKey: string;
  categoryLabel: string;
  count: number;
}

/**
 * TEMPORARY DEBUG ADDITION — one row per distinct raw
 * (HHLLCategory, RRHHCategory, SSLLCategory) combination actually observed
 * among the real historical rows that pass a category's base condition
 * (passesPatternFn(result, categoryKey)). This is the same raw-flag triple
 * the comments throughout BACKTEST_PATTERN_MATCHERS reason about ("of the
 * 9x9 naive HHLLCategory x RRHHCategory x SSLLCategory combinations, only
 * N are reachable") — surfaced directly from live data instead of by
 * proof, so those claims can be sanity-checked per category. Remove this
 * (and its plumbing in runPatternCensus/PatternStats) once no longer needed.
 */
export interface CategoryComboRow {
  categoryKey: string;
  categoryLabel: string;
  combo: string; // e.g. "HHLL-A / RRHH-AA / SSLL-AA", or, for
                 // "top15gainers"/"top15losers" only,
                 // "RRSS-A / HHLL-A / RRHH-AA / SSLL-OA" (see
                 // RRSS_COMBO_CATEGORIES below).
  hhll: string;
  rrhh: string;
  ssll: string;
  rrss?: string; // only set for RRSS_COMBO_CATEGORIES ("top15gainers"/"top15losers")
  count: number;
}

// TEMPORARY DEBUG ADDITION — categories whose combo tally gets the raw
// SSRRCategory (RRSS-A/RRSS-B/RRSS-C/RRSS-E/RRSS=) prepended as a 4th
// segment, ahead of HHLL/RRHH/SSLL. Requested for "TOP 15 GAINERS"/
// "TOP 15 LOSERS" only — every other category keeps the plain
// HHLL/RRHH/SSLL combo.
const RRSS_COMBO_CATEGORIES = new Set(["top15gainers", "top15losers"]);

// TOP 15 GAINERS / LOSERS are ranked categories, not condition categories:
// their ViewDef condition is `() => true`, so passesPatternFn(result, key)
// alone matches EVERY symbol.
//
// selectTopByChange is THE single ranking rule for them — BacktestPanel's
// category scan and runPatternCensus below both call it, so the two can't
// drift apart. Sorts by CategoryScanRow.changePct (entry-day % change, from
// closeAndChange) and keeps `limit` rows in the requested direction; rows
// with a null changePct (no entry-day candle yet) are excluded — there's
// nothing to rank them by. Callers apply it once per entry date.
export const TOP_MOVER_LIMIT = 15;
export function selectTopByChange<T extends { changePct: number | null }>(
  rows: T[],
  direction: "gainers" | "losers",
  limit = TOP_MOVER_LIMIT
): T[] {
  return rows
    .filter((r): r is T & { changePct: number } => r.changePct !== null && r.changePct !== undefined)
    .sort((a, b) => (direction === "gainers" ? b.changePct - a.changePct : a.changePct - b.changePct))
    .slice(0, limit);
}

// Which census categories are ranked (and in which direction).
const TOP_MOVER_CATEGORIES = new Map<string, "gainers" | "losers">([
  ["top15gainers", "gainers"],
  ["top15losers", "losers"],
]);

// The TOP 15 GAINERS/LOSERS bucket keys, exposed as a Set for callers (e.g.
// BacktestPanel's Create View flow) that just need membership checks rather
// than the gainers/losers direction — kept derived from TOP_MOVER_CATEGORIES
// so the two lists can't drift apart.
export const SYMBOL_LIST_ONLY_CATEGORY_KEYS = new Set([
  ...TOP_MOVER_CATEGORIES.keys(),
  PDHBO_CATEGORY_KEY,
  PDLBO_CATEGORY_KEY,
  PASS_R4_CATEGORY_KEY,
  PASS_S4_CATEGORY_KEY,
]);

// OUTER PATTERNS — a synthetic census category (it isn't in views.ts's tree)
// with one flat entry per OUTER_PATTERN_KEYS name (L2U4, EU2L4, CU3L3, ...):
// the band-classification flags the Screener's Pattern column shows as
// second-row badges. Each is an independent boolean on CPRResult, so unlike
// the tree categories it's counted straight from result[key] rather than via
// passesPatternFn, and a row can hit several entries at once.
export const OUTER_PATTERNS_CATEGORY_KEY = "outerPatterns";
export const OUTER_PATTERNS_CATEGORY_LABEL = "OUTER PATTERNS";

// INNER PATTERNS — the other synthetic census category: the PivotPattern
// badge shown in row 2 of the Screener's Pattern column ("C-A-C-AA",
// "A-A-AA-AA", ...), i.e. today's RRSS-HHLL-RRHH-SSLL combo written as one
// key. ScreenerUtils owns that list (INNER_LEVEL_PATTERN_KEYS) and the per-row
// derivation (computeInnerLevelPattern), and ScreenerUtils can't be imported
// from here, so PatternStats hands both in through runPatternCensus's
// optional `innerPatterns` argument — same injection idea as
// passesPatternFn. Omit the argument and the category is left out.
// Unlike OUTER PATTERNS, a row matches AT MOST one entry.
export const INNER_PATTERNS_CATEGORY_KEY = "innerPatterns";
export const INNER_PATTERNS_CATEGORY_LABEL = "INNER PATTERNS";
export interface InnerPatternsConfig {
  keys: readonly string[];
  compute: (r: CPRResult) => string | null;
}

// VIEWS — a third synthetic census category, same idea as OUTER/INNER
// PATTERNS above: flattens EVERY kind:"view" ViewDef in views.ts's tree
// into one flat list, regardless of which real top-level category it's
// actually nested under (a view under "R1AbovePR4" and one under
// "compressed" both land here side by side). Unlike OUTER/INNER PATTERNS,
// this doesn't read a separate raw flag — a view is graded exactly like
// any other pairs entry (passesPatternFn(result, patternKey) already
// walks its real parentKey chain), so each view just gets a SECOND
// (categoryKey, patternKey) pair alongside its normal one, under this key
// instead of its real category. See the "VIEWS" duplication in
// runPatternCensus's collectPatterns below.
/**
 * Categories whose top-level children are sub-GROUPS (e.g. TOUCH -> OutCPR,
 * INCPR, Overlap Above...) with the real compound patterns (A-B-E-E...) one
 * level deeper. For these, the "Missing Subpatterns" check runs on the
 * compound level too, not just on the direct children of the category.
 */
export const NESTED_COMPOUND_CATEGORY_KEYS: ReadonlySet<string> = new Set(["touch"]);

export const VIEWS_CATEGORY_KEY = "allViews";
export const VIEWS_CATEGORY_LABEL = "VIEWS";

/**
 * Counts live matches for EVERY dropdown pattern across a date range in a
 * single sweep, instead of re-running runPivotLevelBacktest once per
 * pattern (which would reconstruct the same symbol/date CPR dozens of
 * times over — one pass per pattern instead of one pass total). For each
 * (symbol, date) in range, reconstructCPRForDate runs ONCE (cached candle
 * history, so no extra network calls after the initial prefetch), and the
 * resulting CPRResult is checked against every (categoryKey, patternKey)
 * pair via a single passesPatternFn(result, patternKey) call (see
 * passesPattern in ScreenerUtils.tsx).
 *
 * FIXED: this used to also take a separate matchesPatternFn (typically
 * matchesPatternFlag), used only for the per-pattern check. That function
 * calls passesView() directly rather than passesPattern(), so for any
 * "Copy View" entry (a view with its own `conditionKey`) it skipped that
 * view's `levelCheckDefs` gate entirely and fell back to the redirected
 * condition's bare pass/fail — e.g. "A6-EUTL3-BGapB-Giant-S1" (nested
 * under "A-A-AA-AA-EUTL3" with its own 13-line Level Check) was silently
 * counted as a match for every row that merely passed "R1AbovePR4",
 * making its census count identical to the whole category's. Passing the
 * SAME passesPatternFn used for the category check into the per-pattern
 * check too (passesPattern already applies conditionKey redirects AND
 * levelCheckDefs — see its own doc comment in ScreenerUtils.tsx) fixes
 * this for all Copy View entries, not just this one.
 *
 * The explicit category-level passesPatternFn(result, p.categoryKey)
 * check that used to run ahead of the per-pattern check is gone too —
 * passesPatternFn(result, p.patternKey) alone already walks the full
 * parentKey chain back up to the category (no VIEWS entry currently sets
 * `standalone: true`, which is the only thing that chain walk skips), so
 * it was redundant.
 *
 * TOP 15 GAINERS / LOSERS are the exception to "check every pair against
 * passesPatternFn": their base condition is `() => true`, so they're ranked
 * per date instead via selectTopByChange (the same helper BacktestPanel
 * uses) — each date contributes at most 15 rows to each of the two
 * categories.
 *
 * OUTER PATTERNS is a synthetic extra category (OUTER_PATTERNS_CATEGORY_KEY):
 * one flat entry per OUTER_PATTERN_KEYS name, counted from the raw CPRResult
 * flags — see the constants above. INNER PATTERNS (INNER_PATTERNS_CATEGORY_KEY)
 * is the same idea for the PivotPattern badge, driven by the optional
 * `innerPatterns` argument.
 *
 * The symbol universe is resolved once, as of endDateISO (the most recent
 * date in range) — same "current exchange universe, walked backward"
 * caveat as getSymbolUniverse's other callers; see its KNOWN LIMITATION
 * comment above for what that means for delisted symbols.
 */
export interface UnclassifiedPatternMatch {
  flag: string;
  count: number;
  /**
   * The row's own RRSS-HHLL-RRHH-SSLL compound written the way views.ts keys
   * it ("C-C-BB-AA", "B-A-C-C", ...), or null when any of the four category
   * fields is missing. Together with `flag` it forms the suggested
   * subpattern key: `${combo}-${flag}` (e.g. "C-C-BB-AA-CL4U3").
   */
  combo: string | null;
}

// "RRSS-C" -> "C", "HHLL-C" -> "C", "RRHH-BB" -> "BB", "SSLL-AA" -> "AA".
function stripCategoryPrefix(v: string | null | undefined): string | null {
  if (!v) return null;
  return v.replace(/^(RRSS|HHLL|RRHH|SSLL)-/, "");
}

// The compound key views.ts uses for a row ("C-C-BB-AA"), built straight from
// the row's four raw category fields so it works for rows that match NO known
// compound pattern too (which is exactly the unclassified case).
function compoundComboKey(r: CPRResult): string | null {
  const parts = [
    stripCategoryPrefix(r.SSRRCategory as string | null | undefined),
    stripCategoryPrefix(r.HHLLCategory as string | null | undefined),
    stripCategoryPrefix(r.RRHHCategory as string | null | undefined),
    stripCategoryPrefix(r.SSLLCategory as string | null | undefined),
  ];
  return parts.every((p) => !!p) ? parts.join("-") : null;
}

export async function runPatternCensus(
  startDateISO: string,
  endDateISO: string,
  source: BacktestSource,
  passesPatternFn: (r: CPRResult, pattern: string) => boolean,
  onProgress?: (done: number, total: number, symbol: string) => void,
  innerPatterns?: InnerPatternsConfig
): Promise<{
  rows: PatternCensusRow[];
  combos: CategoryComboRow[];
  categoryMatches: CategoryMatchRow[];
  unclassified: Record<string, UnclassifiedPatternMatch[]>;
}> {
  if (!isValidUTCDateISO(startDateISO) || !isValidUTCDateISO(endDateISO)) {
    throw new Error("Invalid date range " + startDateISO + " .. " + endDateISO + ". Expected YYYY-MM-DD.");
  }
  if (startDateISO > endDateISO) {
    throw new Error("startDateISO must be <= endDateISO.");
  }

  // Flatten every (category, pattern) pair once up front.
  const rootCategories = buildViewTree();
  const pairs: {
    categoryKey: string;
    categoryLabel: string;
    patternKey: string;
    patternLabel: string;
    direction?: "Up" | "Down";
  }[] = [];
  for (const cat of rootCategories) {
    const collectPatterns = (nodes: ViewTreeNode[]) => {
      for (const sub of nodes) {
        if (sub.kind === "pattern" || sub.kind === "view") {
          pairs.push({
            categoryKey: cat.key,
            categoryLabel: cat.label,
            patternKey: sub.key,
            patternLabel: sub.label,
            direction: sub.viewDef?.direction,
          });
          if (sub.kind === "view") {
            // Also list under the synthetic VIEWS category — see
            // VIEWS_CATEGORY_KEY above. Same patternKey, so
            // passesPatternFn grades it identically either way; only
            // the categoryKey differs, so it's a distinct counter.
            pairs.push({
              categoryKey: VIEWS_CATEGORY_KEY,
              categoryLabel: VIEWS_CATEGORY_LABEL,
              patternKey: sub.key,
              patternLabel: sub.label,
              direction: sub.viewDef?.direction,
            });
          }
        }
        if (sub.children && sub.children.length > 0) collectPatterns(sub.children);
      }
    };
    collectPatterns(cat.children);
  }

  const counts = new Map<string, number>();
  const pairKey = (categoryKey: string, patternKey: string) => `${categoryKey}::${patternKey}`;
  pairs.forEach((p) => counts.set(pairKey(p.categoryKey, p.patternKey), 0));

  // Build mapping of top-level Pattern -> its direct Subpattern keys per category
  const scopedPatternToChildKeys = new Map<string, string[]>();
  for (const cat of rootCategories) {
    for (const p of cat.children) {
      if (p.kind === "pattern") {
        const subKeys = (p.children ?? [])
          .filter((c) => c.kind === "pattern")
          .map((c) => c.key);
        scopedPatternToChildKeys.set(`${cat.key}::${p.key}`, subKeys);
      }
    }
    // One level deeper for grouped categories (see NESTED_COMPOUND_CATEGORY_KEYS):
    // each compound under a sub-group gets its own unclassified tracking.
    if (NESTED_COMPOUND_CATEGORY_KEYS.has(cat.key)) {
      for (const group of cat.children) {
        for (const compound of group.children ?? []) {
          if (compound.kind !== "pattern") continue;
          const subKeys = (compound.children ?? [])
            .filter((c) => c.kind === "pattern")
            .map((c) => c.key);
          if (subKeys.length > 0) {
            scopedPatternToChildKeys.set(`${cat.key}::${compound.key}`, subKeys);
          }
        }
      }
    }
  }

  // Record unclassified matches: scopedPatternKey -> Map<flag, count>
  const unclassifiedCounts = new Map<string, Map<string, number>>();

  // OUTER PATTERNS entries live OUTSIDE `pairs` on purpose: everything that
  // loops `pairs` feeds passesPatternFn(result, patternKey), which only
  // understands views.ts keys. These are read off the raw flags instead.
  const outerPairs = OUTER_PATTERN_KEYS.map((key) => ({
    categoryKey: OUTER_PATTERNS_CATEGORY_KEY,
    categoryLabel: OUTER_PATTERNS_CATEGORY_LABEL,
    patternKey: key as string,
    patternLabel: key as string,
  }));
  outerPairs.forEach((p) => counts.set(pairKey(p.categoryKey, p.patternKey), 0));

  // INNER PATTERNS entries — same reasoning as outerPairs above: kept out of
  // `pairs` so passesPatternFn never sees them; each row's key comes from
  // innerPatterns.compute instead.
  const innerPairs = (innerPatterns?.keys ?? []).map((key) => ({
    categoryKey: INNER_PATTERNS_CATEGORY_KEY,
    categoryLabel: INNER_PATTERNS_CATEGORY_LABEL,
    patternKey: key,
    patternLabel: key,
  }));
  innerPairs.forEach((p) => counts.set(pairKey(p.categoryKey, p.patternKey), 0));

  // TEMPORARY DEBUG ADDITION — see CategoryComboRow above. One counter per
  // (category, raw HHLL/RRHH/SSLL combo) observed among rows that pass
  // that category's base condition. Every category is covered here (not
  // just categories with a `patterns` list), since the combo is a property
  // of the base condition itself, not of any nested pattern.
  const comboCounts = new Map<string, number>();
  const comboKey = (categoryKey: string, combo: string) => `${categoryKey}::${combo}`;

  // One counter per category — distinct (symbol, date) rows that pass
  // ONLY the category's own base condition, with no nested pattern
  // layered on top. This is what makes CategoryMatchRow comparable to the
  // sidebar's per-category count (see CategoryMatchRow above), unlike the
  // summed-per-pattern PatternCensusRow.count total.
  const categoryMatchCounts = new Map<string, number>();

  // TOP 15 GAINERS / LOSERS can only be decided once EVERY symbol's change
  // for a date is known, so their candidates are collected during the sweep
  // and ranked afterwards (see the block after the sweep). Everything the
  // ranked rows need is captured here so the CPRResult isn't kept alive.
  interface MoverCandidate {
    dateISO: string;
    changePct: number;
    combo: string; // "RRSS-X / HHLL-X / RRHH-XX / SSLL-XX"
    pairKeys: string[]; // pairKey()s (under this category) that this row also passes
  }
  const moverCategories = rootCategories.filter((c) => TOP_MOVER_CATEGORIES.has(c.key));
  const moverCandidates = new Map<string, MoverCandidate[]>();
  moverCategories.forEach((c) => moverCandidates.set(c.key, []));
  const regularPairs = pairs.filter((p) => !TOP_MOVER_CATEGORIES.has(p.categoryKey));
  const moverPairs = pairs.filter((p) => TOP_MOVER_CATEGORIES.has(p.categoryKey));


  const dates: string[] = [];
  for (let d = startDateISO; d <= endDateISO; d = addDaysISO(d, 1)) dates.push(d);

  // FIXED: this used to resolve ONE universe fixed at endDateISO (today) and
  // reuse it for every date in the range. That undercounts relative to
  // BacktestPanel's date-range Pattern scan (runPivotLevelBacktest), which
  // calls getSymbolUniverse PER DATE — the correct universe for date D is
  // "symbols that existed/traded on D", not "symbols currently listed
  // today". A symbol that mattered on an earlier date but has since been
  // delisted or dropped out of today's top-symbols snapshot was silently
  // excluded from every day of the census, even the day it actually
  // matched. Resolving getSymbolUniverse per date (same function
  // BacktestPanel uses, so results share its persisted per-date snapshot
  // cache) makes this function's counts agree with BacktestPanel's for the
  // same date range and pattern.
  const universeByDate = new Map<string, Set<string>>();
  for (const dateISO of dates) {
    const dayUniverse = await getSymbolUniverse(source, dateISO, onProgress);
    universeByDate.set(dateISO, new Set(dayUniverse));
  }

  // Union of every day's universe — this is the full set of symbols whose
  // candle history needs to be warmed before the sweep below.
  const symbols: string[] = [
    ...new Set(dates.flatMap((d) => [...(universeByDate.get(d) ?? [])])),
  ];
  await prefetchHistories(symbols, source, onProgress);

  const batchSize = 50;
  let done = 0;
  const total = symbols.length;

  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (symbol) => {
        for (const dateISO of dates) {
          // Only grade this (symbol, date) pair if the symbol was actually
          // in that date's own universe — see the FIXED note above.
          if (!universeByDate.get(dateISO)?.has(symbol)) continue;
          const reconstructed = await reconstructCPRForDate(symbol, source, dateISO);
          if (!reconstructed) continue;
          // NOTE: named candleWindow (not `window`) so it can never be
          // confused with the browser global.
          const { result, window: candleWindow } = reconstructed;

          // TEMPORARY DEBUG ADDITION — tally the raw HHLL/RRHH/SSLL combo
          // once per category (independent of any nested pattern loop
          // below), for every category, not only ones with `patterns`.
          // For RRSS_COMBO_CATEGORIES ("top15gainers"/"top15losers") the
          // raw SSRRCategory (RRSS-X) is prepended as a 4th segment.
          const hhll = result.HHLLCategory ?? "none";
          const rrhh = result.RRHHCategory ?? "none";
          const ssll = result.SSLLCategory ?? "none";
          const rrss = result.SSRRCategory ?? "none";
          const baseCombo = `${hhll} / ${rrhh} / ${ssll}`;
          for (const cat of rootCategories) {
            if (TOP_MOVER_CATEGORIES.has(cat.key)) continue; // ranked after the sweep
            if (!passesPatternFn(result, cat.key)) continue; // base category condition
            categoryMatchCounts.set(cat.key, (categoryMatchCounts.get(cat.key) ?? 0) + 1);
            const combo = RRSS_COMBO_CATEGORIES.has(cat.key) ? `${rrss} / ${baseCombo}` : baseCombo;
            const k = comboKey(cat.key, combo);
            comboCounts.set(k, (comboCounts.get(k) ?? 0) + 1);
          }

          let hitAnyView = false;
          const matchedKeys = new Set<string>();
          for (const p of regularPairs) {
            // passesPatternFn already walks the full parentKey chain back
            // to the category, and (unlike matchesPatternFlag) correctly
            // applies a Copy View's conditionKey redirect + levelCheckDefs
            // gate — see the FIXED note on this function above.
            if (!passesPatternFn(result, p.patternKey)) continue;
            matchedKeys.add(pairKey(p.categoryKey, p.patternKey));
            if (p.categoryKey === VIEWS_CATEGORY_KEY) hitAnyView = true;
            const k = pairKey(p.categoryKey, p.patternKey);
            counts.set(k, (counts.get(k) ?? 0) + 1);
          }
          if (hitAnyView) {
            categoryMatchCounts.set(VIEWS_CATEGORY_KEY, (categoryMatchCounts.get(VIEWS_CATEGORY_KEY) ?? 0) + 1);
          }

          // Check for top-level pattern matches that didn't match any child subpatterns
          for (const [scopedKey, childKeys] of scopedPatternToChildKeys.entries()) {
            if (childKeys.length === 0) continue;
            if (matchedKeys.has(scopedKey)) {
              const [catKey] = scopedKey.split("::");
              const hitChild = childKeys.some((ck) => matchedKeys.has(`${catKey}::${ck}`));
              if (!hitChild) {
                const primaryFlag = pickOuterLevelPattern(result) ?? "None";
                // Bucket by (compound combo, outer flag) so the suggested key
                // reads like a real subpattern key: "C-C-BB-AA-CL4U3".
                const combo = compoundComboKey(result);
                const bucket = `${combo ?? ""}|${primaryFlag}`;
                let map = unclassifiedCounts.get(scopedKey);
                if (!map) {
                  map = new Map<string, number>();
                  unclassifiedCounts.set(scopedKey, map);
                }
                map.set(bucket, (map.get(bucket) ?? 0) + 1);
              }
            }
          }

          // OUTER PATTERNS — count every band-classification flag that holds
          // for this row. A row can hit several, so the category's "matched"
          // number (rows with at least one) is <= the sum of its entries.
          let hitAnyOuter = false;
          for (const key of OUTER_PATTERN_KEYS) {
            if (!result[key]) continue;
            hitAnyOuter = true;
            const k = pairKey(OUTER_PATTERNS_CATEGORY_KEY, key);
            counts.set(k, (counts.get(k) ?? 0) + 1);
          }
          if (hitAnyOuter) {
            categoryMatchCounts.set(OUTER_PATTERNS_CATEGORY_KEY, (categoryMatchCounts.get(OUTER_PATTERNS_CATEGORY_KEY) ?? 0) + 1);
          }

          // INNER PATTERNS — the row's single PivotPattern key (or none).
          if (innerPatterns) {
            const innerKey = innerPatterns.compute(result);
            if (innerKey) {
              const k = pairKey(INNER_PATTERNS_CATEGORY_KEY, innerKey);
              counts.set(k, (counts.get(k) ?? 0) + 1);
              categoryMatchCounts.set(INNER_PATTERNS_CATEGORY_KEY, (categoryMatchCounts.get(INNER_PATTERNS_CATEGORY_KEY) ?? 0) + 1);
            }
          }

          // TOP 15 GAINERS / LOSERS — just record this row's day-over-day
          // change; the top 15 per date is picked after the sweep.
          if (moverCategories.length > 0) {
            const { changePct } = closeAndChange(candleWindow, dateISO);
            if (changePct !== null && Number.isFinite(changePct)) {
              for (const cat of moverCategories) {
                if (!passesPatternFn(result, cat.key)) continue;
                moverCandidates.get(cat.key)!.push({
                  dateISO,
                  changePct,
                  combo: `${rrss} / ${baseCombo}`,
                  pairKeys: moverPairs
                    .filter((p) => p.categoryKey === cat.key && passesPatternFn(result, p.patternKey))
                    .map((p) => pairKey(p.categoryKey, p.patternKey)),
                });
              }
            }
          }
        }
      })
    );
    done = Math.min(i + batchSize, symbols.length);
    onProgress?.(done, total, batch[batch.length - 1]);
    await yieldToBrowser();
  }

  // Rank TOP 15 GAINERS / LOSERS per date, then tally only the winners into
  // the same category / combo / pattern counters everything else uses.
  for (const cat of moverCategories) {
    const direction = TOP_MOVER_CATEGORIES.get(cat.key)!;
    const byDate = new Map<string, MoverCandidate[]>();
    for (const c of moverCandidates.get(cat.key) ?? []) {
      const list = byDate.get(c.dateISO);
      if (list) list.push(c);
      else byDate.set(c.dateISO, [c]);
    }
    for (const list of byDate.values()) {
      for (const c of selectTopByChange(list, direction)) {
        categoryMatchCounts.set(cat.key, (categoryMatchCounts.get(cat.key) ?? 0) + 1);
        const ck = comboKey(cat.key, c.combo);
        comboCounts.set(ck, (comboCounts.get(ck) ?? 0) + 1);
        for (const pk of c.pairKeys) counts.set(pk, (counts.get(pk) ?? 0) + 1);
      }
    }
  }

  const rows = [...pairs, ...outerPairs, ...innerPairs]
    .map((p) => ({ ...p, count: counts.get(pairKey(p.categoryKey, p.patternKey)) ?? 0 }))
    .sort((a, b) => b.count - a.count);

  // TEMPORARY DEBUG ADDITION — flatten comboCounts into CategoryComboRow[],
  // sorted highest-count-first within each category (PatternStats groups
  // these back up by categoryKey). RRSS_COMBO_CATEGORIES combos carry an
  // extra leading RRSS-X segment, so they're split into 4 parts instead of 3.
  const combos: CategoryComboRow[] = [];
  for (const cat of rootCategories) {
    const prefix = `${cat.key}::`;
    for (const [k, count] of comboCounts.entries()) {
      if (!k.startsWith(prefix)) continue;
      const combo = k.slice(prefix.length);
      if (RRSS_COMBO_CATEGORIES.has(cat.key)) {
        const [rrss, hhll, rrhh, ssll] = combo.split(" / ");
        combos.push({ categoryKey: cat.key, categoryLabel: cat.label, combo, hhll, rrhh, ssll, rrss, count });
      } else {
        const [hhll, rrhh, ssll] = combo.split(" / ");
        combos.push({ categoryKey: cat.key, categoryLabel: cat.label, combo, hhll, rrhh, ssll, count });
      }
    }
  }
  combos.sort((a, b) => b.count - a.count);

  const categoryMatches: CategoryMatchRow[] = [
    ...rootCategories.map((cat) => ({
      categoryKey: cat.key,
      categoryLabel: cat.label,
      count: categoryMatchCounts.get(cat.key) ?? 0,
    })),
    {
      categoryKey: OUTER_PATTERNS_CATEGORY_KEY,
      categoryLabel: OUTER_PATTERNS_CATEGORY_LABEL,
      count: categoryMatchCounts.get(OUTER_PATTERNS_CATEGORY_KEY) ?? 0,
    },
    {
      categoryKey: VIEWS_CATEGORY_KEY,
      categoryLabel: VIEWS_CATEGORY_LABEL,
      count: categoryMatchCounts.get(VIEWS_CATEGORY_KEY) ?? 0,
    },
    ...(innerPatterns
      ? [
          {
            categoryKey: INNER_PATTERNS_CATEGORY_KEY,
            categoryLabel: INNER_PATTERNS_CATEGORY_LABEL,
            count: categoryMatchCounts.get(INNER_PATTERNS_CATEGORY_KEY) ?? 0,
          },
        ]
      : []),
  ];

  const unclassified: Record<string, UnclassifiedPatternMatch[]> = {};
  for (const [scopedKey, flagMap] of unclassifiedCounts.entries()) {
    const list: UnclassifiedPatternMatch[] = Array.from(flagMap.entries())
      .map(([bucket, count]) => {
        const sep = bucket.lastIndexOf("|");
        const combo = bucket.slice(0, sep);
        return { flag: bucket.slice(sep + 1), combo: combo || null, count };
      })
      .sort((a, b) => b.count - a.count);
    if (list.length > 0) {
      unclassified[scopedKey] = list;
    }
  }

  return { rows, combos, categoryMatches, unclassified };
}

export async function runPivotLevelBacktest(
  categoryKey: string,
  pivotLevelKey: string,
  entryDateISO: string,
  source: BacktestSource,
  passesPatternFn: (r: CPRResult, pattern: string) => boolean,
  matchesPatternFn: (r: CPRResult, label: string) => boolean,
  onProgress?: (done: number, total: number, symbol: string) => void,
  cprSizeFilter?: BacktestCPRSizeFilter,
): Promise<BacktestRow[]> {
  // Single source of truth — see getSymbolUniverse above. No per-call
  // duplication of the fetch/filter/sort logic.
  const symbols: string[] = await getSymbolUniverse(source, entryDateISO);

  const rows: BacktestRow[] = [];
  await prefetchHistories(symbols, source, onProgress);

  // Most patterns only hit 15m after match; P15M* keys still need lower concurrency.
  const batchSize =
    pivotLevelKey === "P15MABC" ||
    pivotLevelKey.startsWith("P-")
      ? 12
      : 40;

  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map((sym) =>
        pivotLevelBacktestSymbolOnDate(
          sym,
          source,
          entryDateISO,
          categoryKey,
          pivotLevelKey,
          passesPatternFn,
          matchesPatternFn,
          cprSizeFilter,
        )
      )
    );
    batchResults.forEach((r) => {
      if (r) rows.push(r);
    });
    onProgress?.(Math.min(i + batchSize, symbols.length), symbols.length, batch[batch.length - 1]);
    await yieldToBrowser();
  }

  return rows;
}
