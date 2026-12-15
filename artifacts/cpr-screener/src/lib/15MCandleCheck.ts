import type { OHLC } from "./cpr";
import { safeSetItem } from "./safeStorage.ts";

type FifteenMinuteSource = "binance" | "delta";

const DELTA_BASE = "https://api.india.delta.exchange/v2";
const CANDLE_INTERVAL_MS = 15 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CONCURRENT_REQUESTS = 8;
const PREVIOUS_UPEX_CACHE_KEY = "cpr_previous_upex_results_v22";
const PREVIOUS_15M_B_CACHE_KEY = "cpr_previous_15m_b_results_v6";
const PREVIOUS_15M_TC_B_CACHE_KEY = "cpr_previous_15m_tc_b_results_v19";
const PREVIOUS_15M_MOMENTUM_B_CACHE_KEY = "cpr_previous_15m_momentum_b_results_v13";
const PREVIOUS_15M_CONSOLIDATE_A_CACHE_KEY = "cpr_previous_15m_consolidate_a_results_v23";
const PREVIOUS_15M_PP_CONSOLIDATE_A_CACHE_KEY = "cpr_previous_15m_pp_consolidate_a_results_v15";
const PREVIOUS_15M_PP_CONSOLIDATE_B_CACHE_KEY = "cpr_previous_15m_pp_consolidate_b_results_v11";
const PREVIOUS_15M_PP_MOMENTUM_A_CACHE_KEY = "cpr_previous_15m_pp_momentum_a_results_v6";
const PREVIOUS_15M_PP_MOMENTUM_B_CACHE_KEY = "cpr_previous_15m_pp_momentum_b_results_v5";
const PREVIOUS_15M_PP_INSIDE_R1S1_CACHE_KEY = "cpr_previous_15m_pp_inside_r1s1_results_v9";
const PREVIOUS_15M_INSIDE_R1S1_CACHE_KEY = "cpr_previous_15m_inside_r1s1_results_v11";
const PREVIOUS_15M_VOL_C_MOMA_CACHE_KEY = "cpr_previous_15m_vol_c_moma_results_v2";
const PREVIOUS_15M_PP_VOL_C_MOMA_CACHE_KEY = "cpr_previous_15m_pp_vol_c_moma_results_v2";
const PREVIOUS_15M_VOL_C_MOMB_CACHE_KEY = "cpr_previous_15m_vol_c_momb_results_v2";
const PREVIOUS_15M_PP_VOL_C_MOMB_CACHE_KEY = "cpr_previous_15m_pp_vol_c_momb_results_v2";
const PREVIOUS_15M_VOL_A_CACHE_KEY = "cpr_previous_15m_vol_a_results_v5";
const PREVIOUS_15M_VOL_B_CACHE_KEY = "cpr_previous_15m_vol_b_results_v7";
const PREVIOUS_15M_PP_VOL_A_CACHE_KEY = "cpr_previous_15m_pp_vol_a_results_v5";
const PREVIOUS_15M_PP_VOL_B_CACHE_KEY = "cpr_previous_15m_pp_vol_b_results_v7";
const PREVIOUS_15M_VOL_A_MOMA_CACHE_KEY = "cpr_previous_15m_vol_a_moma_results_v3";
const PREVIOUS_15M_PP_VOL_A_MOMA_CACHE_KEY = "cpr_previous_15m_pp_vol_a_moma_results_v3";
const PREVIOUS_15M_VOL_A_R2_CACHE_KEY = "cpr_previous_15m_vol_a_r2_results_v2";
const PREVIOUS_15M_PP_VOL_A_R2_CACHE_KEY = "cpr_previous_15m_pp_vol_a_r2_results_v2";
const PREVIOUS_15M_VOL_B_S2_CACHE_KEY = "cpr_previous_15m_vol_b_s2_results_v4";
const PREVIOUS_15M_PP_VOL_B_S2_CACHE_KEY = "cpr_previous_15m_pp_vol_b_s2_results_v3";
const PREVIOUS_15M_VOL_B_MOMB_CACHE_KEY = "cpr_previous_15m_vol_b_momb_results_v4";
const PREVIOUS_15M_PP_VOL_B_MOMB_CACHE_KEY = "cpr_previous_15m_pp_vol_b_momb_results_v4";
const PREVIOUS_15M_CONSOLIDATE_ZONE_CACHE_KEY = "cpr_previous_15m_consolidate_zone_scores_v1";
const PREVIOUS_15M_PP_CONSOLIDATE_ZONE_CACHE_KEY = "cpr_previous_15m_pp_consolidate_zone_scores_v1";

export interface UpexCandidate {
  symbol: string;
  source: FifteenMinuteSource;
  bc: number;
  /** Floor line for CON-A/MOM-A reference-candle checks; when set, replaces `bc` for that check. */
  referenceFloor?: number;
  /**
   * Lower bound used by the PD-15M-Below-BC and PD-15M-Below-TC checks (see
   * passesPrevious15MBFilter / passesPD15MBelowTCFilter): the lower of the
   * previous CPR's Prev Low (PL) and S1. Optional because MOMENTUM-A doesn't
   * use it.
   */
  floor?: number;
  /** Upper bound used by CONSOLIDATE-A: the higher of previous CPR Prev High (PH) and R1. */
  ceiling?: number;
  /** R2 of the previous session — CON-A fails on a completed candle wick at/above R2. */
  r2?: number;
  /**
   * Extreme Low of the previous session (lower of PL / S1, see
   * getPrevious15MAExtremeLow) — CON-A and MOM-A fail when any completed
   * candle's wick reaches it (at or below), including a Pivot reference-floor candle.
   */
  extremeLow?: number;
  /**
   * Extreme High of the previous session (higher of PH / R1, see
   * getPrevious15MBExtremeHigh) — CON-B and MOM-B fail when any completed
   * candle's high or low is at/above it, including a Pivot reference candle's wick.
   */
  extremeHigh?: number;
  /** S2 of the previous session — CON-B fails when a completed candle's wick reaches S2. */
  s2?: number;
  /** Ceiling line for CON-B/MOM-B reference-candle checks (Pivot/TC). */
  conBPivot?: number;
  /**
   * MOM-A guard: previous max(R1,PH). MOM-A qualifies only when the CON-A
   * ceiling-side rule (passesVolBFilter) FAILS at this level. Unset → no guard.
   */
  momentumGuardCeiling?: number;
  /**
   * MOM-B guard: previous min(S1,PL). MOM-B qualifies only when the CON-B
   * floor-side rule (passesVolAFilter) FAILS at this level. Unset → no guard.
   */
  momentumGuardFloor?: number;
  /**
   * MOM-A guard extra: previous R2. MOM-A is also allowed when a completed candle's
   * high or low is at/above R2 — i.e. CON-A fails on its R2 wick rule (MOM-A has no R2 check).
   */
  momentumGuardR2?: number;
  /**
   * MOM-B guard extra: previous S2. MOM-B is also allowed when a completed candle's
   * high or low is at/below S2 — i.e. CON-B fails on its S2 wick rule (MOM-B has no S2 check).
   */
  momentumGuardS2?: number;
  /** TC for zone midpoint counts (CON-A candidates set this alongside BC/ceiling/floor). */
  tc?: number;
  /** Pivot of the session's CPR — body midpoints above/below it pick CON-A vs CON-B when both pass. */
  pivot?: number;
}

/**
 * The level the PD-15M-Below-BC check tests candle bodies against on the
 * downside: previous CPR's PL, or its S1 when S1 sits below PL (i.e. the
 * lower of the two).
 */
export function getPrevious15MBFloor(prevLevels: {
  prevLow: number;
  s1: number;
}): number {
  return Math.min(prevLevels.prevLow, prevLevels.s1);
}

/**
 * Extreme High level for the CON-B / MOM-B "Extreme High rule": the HIGHER of the
 * previous CPR's Prev High (PH) and R1. Any completed 15m candle whose high or
 * low reaches it (at or above) fails CON-B and MOM-B, including the wick of a
 * Pivot reference candle.
 */
export function getPrevious15MBExtremeHigh(prevLevels: { prevHigh: number; r1: number }): number {
  return Math.max(prevLevels.prevHigh, prevLevels.r1);
}

/**
 * Extreme Low level for the CON-A / MOM-A "Extreme Low rule": the LOWER of the
 * previous CPR's Prev Low (PL) and S1. Any completed 15m candle whose high or
 * low reaches it (at or below) fails CON-A and MOM-A. (Opposite pick to
 * getPrevious15MBFloor, which uses the same lower of the two for the CON-B floor.)
 */
export function getPrevious15MAExtremeLow(prevLevels: {
  prevLow: number;
  s1: number;
}): number {
  return Math.min(prevLevels.prevLow, prevLevels.s1);
}

/**
 * The level the CONSOLIDATE-A check tests candle bodies against on the
 * upside: previous CPR Prev High (PH), or its R1 when R1 sits above PH (i.e. the
 * higher of the two).
 */
export function getPrevious15MACeiling(prevLevels: {
  prevHigh: number;
  r1: number;
}): number {
  return Math.max(prevLevels.prevHigh, prevLevels.r1);
}

export type CprRelation = "inside" | "overlap-above" | "overlap-below" | "none";

/**
 * How `cur`'s CPR sits versus the day before it (`base`). Single source of
 * truth for the INCPR/overlap rewrite: getConsolidateABc / getConsolidateBTc
 * and the Pattern Statistics diagnosis all read it so they cannot drift.
 * Returns "none" when `base` is missing or not finite.
 */

/**
 * Count completed 15m candles whose body midpoint sits in the CON-A vs CON-B
 * narrative zones (exclusive label when both filters pass):
 *   CON-A zone: [BC, max(R1,PH)]
 *   CON-B zone: [min(S1,PL), TC]
 * A candle can count in both when zones overlap (inside CPR).
 */

export type ConsolidateZoneScore = {
  zoneA: number;
  zoneB: number;
  /** Completed 15m candles with body midpoint above / below the pivot (set when a pivot was supplied). */
  above?: number;
  below?: number;
};

function loadZoneScoreMap(cacheKey: string, sessionStart: number): Map<string, ConsolidateZoneScore> {
  try {
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: unknown }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      typeof (parsed as { results: unknown }).results !== "object" ||
      !(parsed as { results: unknown }).results
    ) {
      return new Map();
    }
    const out = new Map<string, ConsolidateZoneScore>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (
        value &&
        typeof value === "object" &&
        typeof (value as ConsolidateZoneScore).zoneA === "number" &&
        typeof (value as ConsolidateZoneScore).zoneB === "number"
      ) {
        const v = value as ConsolidateZoneScore;
        out.set(key, {
          zoneA: v.zoneA,
          zoneB: v.zoneB,
          ...(typeof v.above === "number" && typeof v.below === "number"
            ? { above: v.above, below: v.below }
            : {}),
        });
      }
    }
    return out;
  } catch {
    return new Map();
  }
}

function saveZoneScoreMap(
  cacheKey: string,
  sessionStart: number,
  results: Map<string, ConsolidateZoneScore>,
): void {
  safeSetItem(
    cacheKey,
    JSON.stringify({ sessionStart, results: Object.fromEntries(results) }),
  );
}

function mergeAndSaveZoneScores(
  cacheKey: string,
  sessionStart: number,
  batch: Map<string, ConsolidateZoneScore>,
): void {
  if (batch.size === 0) return;
  const merged = loadZoneScoreMap(cacheKey, sessionStart);
  for (const [k, v] of batch) merged.set(k, v);
  saveZoneScoreMap(cacheKey, sessionStart, merged);
}

/** P-day zone midpoint scores (written during CON-A 15m scan). */
export function loadConsolidateZoneScores(
  sessionStart: number,
): Map<string, ConsolidateZoneScore> {
  return loadZoneScoreMap(PREVIOUS_15M_CONSOLIDATE_ZONE_CACHE_KEY, sessionStart);
}

/** PP-day zone midpoint scores. */
export function loadPPConsolidateZoneScores(
  sessionStart: number,
): Map<string, ConsolidateZoneScore> {
  return loadZoneScoreMap(PREVIOUS_15M_PP_CONSOLIDATE_ZONE_CACHE_KEY, sessionStart);
}

export function countConsolidateZoneCandles(
  candles: OHLC[],
  bc: number,
  ceiling: number,
  tc: number,
  floor: number,
  startTime: number,
  now: number,
  pivot?: number,
): ConsolidateZoneScore {
  let zoneA = 0;
  let zoneB = 0;
  let above = 0;
  let below = 0;
  const hasPivot = pivot !== undefined && Number.isFinite(pivot);
  if (
    !Number.isFinite(bc) ||
    !Number.isFinite(ceiling) ||
    !Number.isFinite(tc) ||
    !Number.isFinite(floor)
  ) {
    return { zoneA: 0, zoneB: 0 };
  }
  const completed = candles
    .filter(
      (c) =>
        Number.isFinite(c.openTime) &&
        c.openTime >= startTime &&
        c.openTime + CANDLE_INTERVAL_MS <= now &&
        Number.isFinite(c.open) &&
        Number.isFinite(c.close),
    )
    .sort((a, b) => a.openTime - b.openTime);
  for (const c of completed) {
    const mid = (c.open + c.close) / 2;
    if (mid >= bc && mid <= ceiling) zoneA += 1;
    if (mid >= floor && mid <= tc) zoneB += 1;
    if (hasPivot) {
      if (mid > (pivot as number)) above += 1;
      else if (mid < (pivot as number)) below += 1;
    }
  }
  return hasPivot ? { zoneA, zoneB, above, below } : { zoneA, zoneB };
}

/**
 * Exclusive CON side when one or both session filters pass.
 * Both pass → compare completed 15m candles (body midpoint) above vs below the
 * pivot: more below → CON-B, more above → CON-A. Equal or unavailable → fall
 * back to zone midpoint counts (more in the CON-B zone → B), then CON-A.
 */
export function pickExclusiveConsolidateSide(
  conAPass: boolean,
  conBPass: boolean,
  zoneA = 0,
  zoneB = 0,
  above?: number,
  below?: number,
): "A" | "B" | null {
  if (conAPass && conBPass) {
    if (
      typeof above === "number" &&
      typeof below === "number" &&
      above !== below
    ) {
      return below > above ? "B" : "A";
    }
    if (zoneB > zoneA) return "B";
    return "A";
  }
  if (conBPass) return "B";
  if (conAPass) return "A";
  return null;
}


export function cprRelation(
  cur: { tc: number; bc: number },
  base?: { tc: number; bc: number } | null
): CprRelation {
  if (!base || !Number.isFinite(base.bc) || !Number.isFinite(base.tc)) return "none";
  const inside =
    (cur.tc <= base.tc && cur.bc > base.bc) ||
    (cur.tc < base.tc && cur.bc >= base.bc);
  if (inside) return "inside";
  if (cur.bc >= base.bc && cur.bc <= base.tc && cur.tc > base.tc) return "overlap-above";
  if (cur.tc <= base.tc && cur.tc >= base.bc && cur.bc < base.bc) return "overlap-below";
  return "none";
}

/**
 * Bottom (BC) level for the P-CONSOLIDATE-A check. Normally the previous
 * session's own BC (PDay BC). When PDay's CPR was Overlap-Above or Inside
 * (INCPR) versus the day before it (PPDay), the bottom check uses PPDay's BC
 * instead (the "previous day BC" from the checked session's point of view),
 * mirroring getUpexBc for the current session. Falls back to PDay BC when
 * PPDay's CPR isn't available.
 */
export function getConsolidateABc(
  prevCPR: { tc: number; bc: number },
  ppCPR?: { tc: number; bc: number } | null
): number {
  const rel = cprRelation(prevCPR, ppCPR);
  return ppCPR && (rel === "inside" || rel === "overlap-above") ? ppCPR.bc : prevCPR.bc;
}

/** Pivot reference-floor corresponding to the CPR source selected by getConsolidateABc. */
export function getConsolidateAPivot(
  prevCPR: { tc: number; bc: number; pivot: number },
  ppCPR?: { tc: number; bc: number; pivot: number } | null,
): number {
  const rel = cprRelation(prevCPR, ppCPR);
  return ppCPR && (rel === "inside" || rel === "overlap-above")
    ? ppCPR.pivot
    : prevCPR.pivot;
}

/**
 * Top (TC) level for the P-CONSOLIDATE-B check. Normally the previous
 * session's own TC (PDay TC). When PDay's CPR was Overlap-Below or Inside
 * (INCPR) versus the day before it (PPDay), the top check uses PPDay's TC
 * instead. Mirror image of getConsolidateABc. Falls back to PDay's TC when
 * PPDay's CPR isn't available.
 */
export function getConsolidateBTc(
  prevCPR: { tc: number; bc: number },
  ppCPR?: { tc: number; bc: number } | null
): number {
  const rel = cprRelation(prevCPR, ppCPR);
  return ppCPR && (rel === "inside" || rel === "overlap-below") ? ppCPR.tc : prevCPR.tc;
}

/**
 * Pivot ceiling-reference for the CON-B / MOM-B "Pivot-Ceiling reference rule".
 * Uses the same CPR source getConsolidateBTc selects (PPDay when PDay was
 * Overlap-Below / Inside vs PPDay, otherwise PDay), but reads that CPR's Pivot
 * instead of its TC.
 */
export function getConsolidateBPivot(
  prevCPR: { tc: number; bc: number; pivot: number },
  ppCPR?: { tc: number; bc: number; pivot: number } | null,
): number {
  const rel = cprRelation(prevCPR, ppCPR);
  return ppCPR && (rel === "inside" || rel === "overlap-below")
    ? ppCPR.pivot
    : prevCPR.pivot;
}

/**
 * One-time housekeeping: delete superseded versions of the previous-session
 * 15m result caches. Each cache key ends in `_v<N>`; whenever the check's logic
 * changes the version is bumped, which orphans the older keys in localStorage
 * (nothing reads them again). Removes every `<same prefix>_v<other N>` key and
 * leaves the current ones untouched. Returns how many keys were removed.
 */
export function pruneLegacy15MResultCaches(): number {
  if (typeof localStorage === "undefined") return 0;
  const currentKeys = [
    PREVIOUS_UPEX_CACHE_KEY,
    PREVIOUS_15M_B_CACHE_KEY,
    PREVIOUS_15M_TC_B_CACHE_KEY,
    PREVIOUS_15M_MOMENTUM_B_CACHE_KEY,
    PREVIOUS_15M_CONSOLIDATE_A_CACHE_KEY,
    PREVIOUS_15M_PP_CONSOLIDATE_A_CACHE_KEY,
    PREVIOUS_15M_PP_CONSOLIDATE_B_CACHE_KEY,
    PREVIOUS_15M_PP_MOMENTUM_B_CACHE_KEY,
    PREVIOUS_15M_PP_MOMENTUM_A_CACHE_KEY,
    PREVIOUS_15M_INSIDE_R1S1_CACHE_KEY,
    PREVIOUS_15M_PP_INSIDE_R1S1_CACHE_KEY,
    PREVIOUS_15M_VOL_A_CACHE_KEY,
    PREVIOUS_15M_VOL_B_CACHE_KEY,
    PREVIOUS_15M_PP_VOL_A_CACHE_KEY,
    PREVIOUS_15M_PP_VOL_B_CACHE_KEY,
    PREVIOUS_15M_VOL_A_MOMA_CACHE_KEY,
    PREVIOUS_15M_VOL_C_MOMA_CACHE_KEY,
    PREVIOUS_15M_PP_VOL_C_MOMA_CACHE_KEY,
    PREVIOUS_15M_VOL_C_MOMB_CACHE_KEY,
    PREVIOUS_15M_PP_VOL_C_MOMB_CACHE_KEY,
    PREVIOUS_15M_PP_VOL_A_MOMA_CACHE_KEY,
    PREVIOUS_15M_VOL_A_R2_CACHE_KEY,
    PREVIOUS_15M_PP_VOL_A_R2_CACHE_KEY,
    PREVIOUS_15M_VOL_B_S2_CACHE_KEY,
    PREVIOUS_15M_PP_VOL_B_S2_CACHE_KEY,
    PREVIOUS_15M_VOL_B_MOMB_CACHE_KEY,
    PREVIOUS_15M_PP_VOL_B_MOMB_CACHE_KEY,
  ];
  const prefixes = currentKeys.map((key) => key.replace(/\d+$/, ""));
  let removed = 0;
  try {
    for (const key of Object.keys(localStorage)) {
      if (
        !currentKeys.includes(key) &&
        prefixes.some((prefix) => key.startsWith(prefix) && /^\d+$/.test(key.slice(prefix.length)))
      ) {
        localStorage.removeItem(key);
        removed++;
      }
    }
  } catch {
    /* storage unavailable */
  }
  return removed;
}

export function getUpexBc(
  todayBc: number,
  previousBc: number,
  overlapsAboveToday: boolean
): number {
  return overlapsAboveToday ? previousBc : todayBc;
}

/**
 * Start (UTC ms) of the trading session containing `now`: the most recent
 * 00:00 UTC (= 05:30 IST), i.e. the same daily candle boundary the CPR levels
 * are built on.
 */
export function upexSessionStartUtcMs(now = Date.now()): number {
  return Math.floor(now / DAY_MS) * DAY_MS;
}

export function previousUpexSessionStartUtcMs(now = Date.now()): number {
  return upexSessionStartUtcMs(now) - DAY_MS;
}

/** Start of the session before previous (PPDay) — one day before previousUpexSessionStartUtcMs. */
export function previousPreviousUpexSessionStartUtcMs(now = Date.now()): number {
  return previousUpexSessionStartUtcMs(now) - DAY_MS;
}

/**
 * MOMENTUM-A (PD15M above the Pivot reference floor; becomes CONSOLIDATE-A when a `ceiling` is supplied): walk the previous
 * session's completed 15m candles in time order using the Reference Candle Principle.
 *  - Floor rule (Pivot, MOMENTUM-A and CONSOLIDATE-A): full-session Reference Candle Principle.
 *    refFloorLow = minimum low-wick among ALL wick-spanning-Pivot candles in the session. Only
 *    after that final reference is known are full-candle-below-Pivot candles tested (high <
 *    refFloorLow fails). If no Pivot-spanning candle exists but there were full-candle-below-Pivot candles, the
 *    session fails on the first such candle.
 *  - Ceiling rule (CONSOLIDATE-A only, when `ceiling` is supplied): full-session (mirrors
 *    CON-B TC). refCeilingHigh = maximum high-wick among ALL wick-spanning-ceiling candles
 *    (candle.low ≤ max(PH,R1) ≤ candle.high). Only then are full-candle-above-ceiling candles
 *    tested (low > refCeilingHigh fails). If no ceiling-spanning candle exists but bodies fully above
 *    the ceiling existed, the session fails on the first such candle. MOMENTUM-A has no
 *    ceiling check.
 *  - R2 wick rule (CONSOLIDATE-A only, when supplied): any completed 15m
 *    candle whose high or low reaches R2 fails CON-A; MOMENTUM-A has no R2 check.
 *  - Extreme Low rule (when supplied): any completed 15m candle whose high or low
 *    is at or below the Extreme Low (lower of PL / S1) fails both CONSOLIDATE-A
 *    and MOMENTUM-A, including the wick of a Pivot reference-floor candle.
 */


export function passesUpexFilter(
  candles: OHLC[],
  referenceFloor: number,
  startTime: number,
  now: number,
  ceiling?: number,
  r2?: number,
  extremeLow?: number,
): boolean | null {
  if (!Number.isFinite(referenceFloor)) return null;
  if (ceiling !== undefined && !Number.isFinite(ceiling)) return null;

  const completed = candles.filter(
    (candle) =>
      Number.isFinite(candle.openTime) &&
      candle.openTime >= startTime &&
      candle.openTime + CANDLE_INTERVAL_MS <= now &&
      Number.isFinite(candle.open) &&
      Number.isFinite(candle.close) &&
      Number.isFinite(candle.low)
  ).sort((a, b) => a.openTime - b.openTime);
  if (completed.length === 0) return null;

  const useR2 =
    ceiling !== undefined && r2 !== undefined && Number.isFinite(r2);
  const useExtremeLow = extremeLow !== undefined && Number.isFinite(extremeLow);

  // Full-session floor reference: min low among all wick-spanning-Pivot candles.
  let refFloorLow: number | null = null;
  for (const candle of completed) {
    if (
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.high) &&
      candle.low <= referenceFloor &&
      candle.high >= referenceFloor
    ) {
      if (refFloorLow === null || candle.low < refFloorLow) {
        refFloorLow = candle.low;
      }
    }
  }

  // Full-session PH/R1 ceiling: max high among ALL wick-spanning-ceiling candles.
  let refCeilingHigh: number | null = null;
  if (ceiling !== undefined) {
    for (const candle of completed) {
      if (
        Number.isFinite(candle.low) &&
        Number.isFinite(candle.high) &&
        candle.low <= ceiling &&
        candle.high >= ceiling
      ) {
        if (refCeilingHigh === null || candle.high > refCeilingHigh) {
          refCeilingHigh = candle.high;
        }
      }
    }
  }

  let sawCandleBelowPivot = false;
  let sawCandleAboveCeiling = false;

  for (let i = 0; i < completed.length; i++) {
    const candle = completed[i];

    // Floor rule: candle BODY below Pivot (body high < Pivot) vs final reference low (wick-based).
    if (Number.isFinite(Math.max(candle.open, candle.close)) && Math.max(candle.open, candle.close) < referenceFloor) {
      sawCandleBelowPivot = true;
      if (refFloorLow !== null && Math.max(candle.open, candle.close) < refFloorLow) {
        return false;
      }
    }

    // Ceiling rule (R1 / PH): candle BODY above ceiling (body low > ceiling) vs final ref (wick-based)
    if (ceiling !== undefined && Number.isFinite(Math.min(candle.open, candle.close)) && Math.min(candle.open, candle.close) > ceiling) {
      sawCandleAboveCeiling = true;
      if (refCeilingHigh !== null && Math.min(candle.open, candle.close) > refCeilingHigh) {
        return false;
      }
    }

    // CON-A is demoted by a wick reaching R2 or the Extreme Low, including the
    // wick of a Pivot reference-floor candle; MOM-A has no R2 check.
    if (
      (useR2 &&
        r2 !== undefined &&
        ((Number.isFinite(candle.high) && candle.high >= r2) ||
          (Number.isFinite(candle.low) && candle.low >= r2))) ||
      (useExtremeLow &&
        extremeLow !== undefined &&
        ((Number.isFinite(candle.high) && candle.high <= extremeLow) ||
          (Number.isFinite(candle.low) && candle.low <= extremeLow)))
    ) {
      return false;
    }
  }

  // No Pivot-spanning candle, but candles fully below Pivot existed.
  if (refFloorLow === null && sawCandleBelowPivot) {
    return false;
  }

  // No ceiling-spanning candle, but candles fully above the ceiling existed.
  if (ceiling !== undefined && refCeilingHigh === null && sawCandleAboveCeiling) {
    return false;
  }

  return true;
}

/** Why CONSOLIDATE-A / MOMENTUM-A failed on a previous-session 15m walk. */
export type UpexFailureRule = "floor" | "freshHighAboveCeiling" | "wickAtR2" | "wickAtExtremeLow";

export interface UpexFailureInfo {
  rule: UpexFailureRule;
  openTime: string;
  candleNumber: number;
  open: number;
  close: number;
  /** The failing candle's own wick range (fail rules compare these, not the body). */
  high: number;
  low: number;
  floorLevel: number;
  ceiling?: number;
  r2?: number;
  extremeLow?: number;
  previousLowestWick: number | null;
  previousHighestWick: number | null;
  previousHighestWickCandle: number | null;
}

/**
 * Same walk as passesUpexFilter, but reports which candle/rule failed.
 * Null when the session passes or cannot be evaluated.
 */
export function explainUpexFailure(
  candles: OHLC[],
  referenceFloor: number,
  startTime: number,
  now: number,
  ceiling?: number,
  r2?: number,
  extremeLow?: number,
): UpexFailureInfo | null {
  if (!Number.isFinite(referenceFloor)) return null;
  if (ceiling !== undefined && !Number.isFinite(ceiling)) return null;

  const completed = candles
    .filter(
      (candle) =>
        Number.isFinite(candle.openTime) &&
        candle.openTime >= startTime &&
        candle.openTime + CANDLE_INTERVAL_MS <= now &&
        Number.isFinite(candle.open) &&
        Number.isFinite(candle.close) &&
        Number.isFinite(candle.low),
    )
    .sort((a, b) => a.openTime - b.openTime);
  if (completed.length === 0) return null;

  const useR2 = ceiling !== undefined && r2 !== undefined && Number.isFinite(r2);
  const useExtremeLow = extremeLow !== undefined && Number.isFinite(extremeLow);
  const numberOf = (c: OHLC) => Math.floor((c.openTime - startTime) / CANDLE_INTERVAL_MS) + 1;

  // Full-session floor reference (same as passesUpexFilter): wick-span Pivot.
  let refFloorLow: number | null = null;
  for (const candle of completed) {
    if (
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.high) &&
      candle.low <= referenceFloor &&
      candle.high >= referenceFloor
    ) {
      if (refFloorLow === null || candle.low < refFloorLow) {
        refFloorLow = candle.low;
      }
    }
  }

  // Full-session PH/R1 ceiling: wick-span ceiling.
  let refCeilingHigh: number | null = null;
  let refCeilingCandle: OHLC | null = null;
  if (ceiling !== undefined) {
    for (const candle of completed) {
      if (
        Number.isFinite(candle.low) &&
        Number.isFinite(candle.high) &&
        candle.low <= ceiling &&
        candle.high >= ceiling
      ) {
        if (refCeilingHigh === null || candle.high > refCeilingHigh) {
          refCeilingHigh = candle.high;
          refCeilingCandle = candle;
        }
      }
    }
  }

  let firstBodyBelowPivot: OHLC | null = null;
  let firstBodyAboveCeiling: OHLC | null = null;

  for (let i = 0; i < completed.length; i++) {
    const candle = completed[i];
    const bodyLow = Math.min(candle.open, candle.close);
    const bodyHigh = Math.max(candle.open, candle.close);

    if (Number.isFinite(Math.max(candle.open, candle.close)) && Math.max(candle.open, candle.close) < referenceFloor) {
      if (!firstBodyBelowPivot) firstBodyBelowPivot = candle;
      if (refFloorLow !== null && Math.max(candle.open, candle.close) < refFloorLow) {
        return {
          rule: "floor",
          openTime: new Date(candle.openTime).toISOString(),
          candleNumber: numberOf(candle),
          open: candle.open,
          close: candle.close,
          high: candle.high,
          low: candle.low,
          floorLevel: referenceFloor,
          ceiling,
          previousLowestWick: refFloorLow,
          previousHighestWick: refCeilingHigh,
          previousHighestWickCandle: null,
        };
      }
    }

    if (ceiling !== undefined && Number.isFinite(Math.min(candle.open, candle.close)) && Math.min(candle.open, candle.close) > ceiling) {
      if (!firstBodyAboveCeiling) firstBodyAboveCeiling = candle;
      if (refCeilingHigh !== null && Math.min(candle.open, candle.close) > refCeilingHigh) {
        return {
          rule: "freshHighAboveCeiling",
          openTime: new Date(candle.openTime).toISOString(),
          candleNumber: numberOf(candle),
          open: candle.open,
          close: candle.close,
          high: candle.high,
          low: candle.low,
          floorLevel: referenceFloor,
          ceiling,
          previousLowestWick: refFloorLow,
          previousHighestWick: refCeilingHigh,
          previousHighestWickCandle: refCeilingCandle ? numberOf(refCeilingCandle) : null,
        };
      }
    }

    if (
      useR2 &&
      r2 !== undefined &&
      ((Number.isFinite(candle.high) && candle.high >= r2) ||
        (Number.isFinite(candle.low) && candle.low >= r2))
    ) {
      return {
        rule: "wickAtR2",
        openTime: new Date(candle.openTime).toISOString(),
        candleNumber: numberOf(candle),
        open: candle.open,
        close: candle.close,
        high: candle.high,
        low: candle.low,
        floorLevel: referenceFloor,
        ceiling,
        r2,
        extremeLow,
        previousLowestWick: refFloorLow,
        previousHighestWick: refCeilingHigh,
        previousHighestWickCandle: null,
      };
    }

    if (
      useExtremeLow &&
      extremeLow !== undefined &&
      ((Number.isFinite(candle.high) && candle.high <= extremeLow) ||
        (Number.isFinite(candle.low) && candle.low <= extremeLow))
    ) {
      return {
        rule: "wickAtExtremeLow",
        openTime: new Date(candle.openTime).toISOString(),
        candleNumber: numberOf(candle),
        open: candle.open,
        close: candle.close,
        high: candle.high,
        low: candle.low,
        floorLevel: referenceFloor,
        ceiling,
        r2,
        extremeLow,
        previousLowestWick: refFloorLow,
        previousHighestWick: refCeilingHigh,
        previousHighestWickCandle: null,
      };
    }
  }

  // No Pivot-spanning candle in the whole session, but candles fully below Pivot existed.
  if (refFloorLow === null && firstBodyBelowPivot) {
    const first = firstBodyBelowPivot;
    return {
      rule: "floor",
      openTime: new Date(first.openTime).toISOString(),
      candleNumber: numberOf(first),
      open: first.open,
      close: first.close,
      high: first.high,
      low: first.low,
      floorLevel: referenceFloor,
      ceiling,
      previousLowestWick: null,
      previousHighestWick: refCeilingHigh,
      previousHighestWickCandle: null,
    };
  }

  // No ceiling-spanning candle, but candles fully above the ceiling level existed.
  if (ceiling !== undefined && refCeilingHigh === null && firstBodyAboveCeiling) {
    const first = firstBodyAboveCeiling;
    return {
      rule: "freshHighAboveCeiling",
      openTime: new Date(first.openTime).toISOString(),
      candleNumber: numberOf(first),
      open: first.open,
      close: first.close,
      high: first.high,
      low: first.low,
      floorLevel: referenceFloor,
      ceiling,
      previousLowestWick: refFloorLow,
      previousHighestWick: null,
      previousHighestWickCandle: null,
    };
  }

  return null;
}

/** Human-readable CON-A / MOM-A failure note (mirrors getPD15MBelowTCFailureNote style). */
export function formatUpexFailureNote(
  failure: UpexFailureInfo,
  ceilingName = "PH/R1",
  floorName = "Pivot",
): { label: string; detail: string } {
  const ist = new Date(Date.parse(failure.openTime) + 19_800_000).toISOString().slice(11, 16);
  const hhmm = `#${failure.candleNumber} (${ist} IST)`;
  const body = `${failure.open}→${failure.close}`;
  switch (failure.rule) {
    case "freshHighAboveCeiling":
      return {
        label: `fresh high > ${ceilingName} · candle #${failure.candleNumber}`,
        detail:
          `${hhmm} candle ${failure.low}–${failure.high} (body ${body}) has its body above ${ceilingName} ${failure.ceiling ?? "—"}: ` +
          (failure.previousHighestWick === null
            ? `no candle touched ${ceilingName}, so there is no high-wick reference.`
            : `body low ${Math.min(failure.open, failure.close)} > earlier high ${failure.previousHighestWick}` +
              (failure.previousHighestWickCandle ? ` (candle #${failure.previousHighestWickCandle})` : "") +
              ".")
      };
    case "wickAtR2":
      return {
        label: `wick ≥ R2 · candle #${failure.candleNumber}`,
        detail: `candle ${hhmm} wick ${failure.low}–${failure.high} reached R2 ${failure.r2 ?? "—"} — CONSOLIDATE-A fails; MOMENTUM-A does not check R2.`,
      };
    case "wickAtExtremeLow":
      return {
        label: `Extreme Low: wick ≤ PL/S1 · candle #${failure.candleNumber}`,
        detail: `candle ${hhmm} wick ${failure.low}–${failure.high} reached the Extreme Low ${failure.extremeLow ?? "—"} (lower of PL/S1; Extreme Low rule) — both CONSOLIDATE-A and MOMENTUM-A fail.`,
      };
    case "floor":
      return {
        label: `broke below ${floorName} reference · candle #${failure.candleNumber}`,
        detail:
          `candle ${hhmm} ${failure.low}–${failure.high} (body ${body}) has its body below ${floorName} ${failure.floorLevel}: ` +
          (failure.previousLowestWick === null
            ? `no candle touched ${floorName}, so there is no low-wick reference.`
            : `body high ${Math.max(failure.open, failure.close)} < low-wick reference ${failure.previousLowestWick} (lowest low among candles touching ${floorName}).`),
      };
  }
}

/** Fetch previous-session 15m candles for one symbol (public for Pattern Stats / debug). */
export async function fetchPreviousSessionCandles(
  candidate: Pick<UpexCandidate, "symbol" | "source">,
  sessionEndMs: number,
): Promise<OHLC[] | null> {
  const endTime = upexSessionStartUtcMs(sessionEndMs);
  const startTime = previousUpexSessionStartUtcMs(sessionEndMs);
  return fetchUpexCandles(candidate, startTime, endTime);
}

export interface CandleBodyLevelMatch {
  candleNumber: number;
  openTime: string;
  ist: string;
  open: number;
  close: number;
  high: number;
  low: number;
}

/** All completed 15m candles whose body spans `level` (open/close straddle). */
export function allBodiesThroughLevel(
  candles: OHLC[],
  level: number,
  startTime: number,
  now: number,
): CandleBodyLevelMatch[] {
  if (!Number.isFinite(level)) return [];
  const completed = candles
    .filter(
      (c) =>
        Number.isFinite(c.openTime) &&
        c.openTime >= startTime &&
        c.openTime + CANDLE_INTERVAL_MS <= now &&
        Number.isFinite(c.open) &&
        Number.isFinite(c.close),
    )
    .sort((a, b) => a.openTime - b.openTime);
  const matches: CandleBodyLevelMatch[] = [];
  for (const c of completed) {
    const bodyLow = Math.min(c.open, c.close);
    const bodyHigh = Math.max(c.open, c.close);
    if (bodyLow <= level && bodyHigh >= level) {
      const ist = new Date(c.openTime + 19_800_000).toISOString().slice(11, 16);
      matches.push({
        candleNumber: Math.floor((c.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
        openTime: new Date(c.openTime).toISOString(),
        ist,
        open: c.open,
        close: c.close,
        high: c.high,
        low: c.low,
      });
    }
  }
  return matches;
}

/** First completed 15m candle whose body spans `level` (open/close straddle). */
export function firstBodyThroughLevel(
  candles: OHLC[],
  level: number,
  startTime: number,
  now: number,
): CandleBodyLevelMatch | null {
  const matches = allBodiesThroughLevel(candles, level, startTime, now);
  return matches.length > 0 ? matches[0] : null;
}

/**
 * Every completed candle whose full range touches `level` (low ≤ level ≤ high) —
 * a wick-only touch counts. These are the candles that set the 15m reference
 * wicks (BC / TC / PH-R1 / PL-S1); see allBodiesThroughLevel for the stricter
 * body-only variant.
 */
export function allCandlesThroughLevel(
  candles: OHLC[],
  level: number,
  startTime: number,
  now: number,
): CandleBodyLevelMatch[] {
  const completed = candles
    .filter(
      (c) =>
        Number.isFinite(c.openTime) &&
        c.openTime >= startTime &&
        c.openTime + CANDLE_INTERVAL_MS <= now &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.high),
    )
    .sort((a, b) => a.openTime - b.openTime);
  const matches: CandleBodyLevelMatch[] = [];
  for (const c of completed) {
    if (c.low <= level && c.high >= level) {
      matches.push({
        candleNumber: Math.floor((c.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
        openTime: new Date(c.openTime).toISOString(),
        ist: new Date(c.openTime + 19_800_000).toISOString().slice(11, 16),
        open: c.open,
        close: c.close,
        high: c.high,
        low: c.low,
      });
    }
  }
  return matches;
}

/** Split completed 15m candles relative to a price level (wick range).
 *  above: entire range above level (low > level)
 *  touch: range spans level (low <= level <= high)
 *  below: entire range below level (high < level)
 */
export function classifyCandlesVsLevel(
  candles: OHLC[],
  level: number,
  startTime: number,
  now: number,
): { above: CandleBodyLevelMatch[]; touch: CandleBodyLevelMatch[]; below: CandleBodyLevelMatch[] } {
  const above: CandleBodyLevelMatch[] = [];
  const touch: CandleBodyLevelMatch[] = [];
  const below: CandleBodyLevelMatch[] = [];
  if (!Number.isFinite(level)) return { above, touch, below };
  const completed = candles
    .filter(
      (c) =>
        Number.isFinite(c.openTime) &&
        c.openTime >= startTime &&
        c.openTime + CANDLE_INTERVAL_MS <= now &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.high),
    )
    .sort((a, b) => a.openTime - b.openTime);
  for (const c of completed) {
    const row: CandleBodyLevelMatch = {
      candleNumber: Math.floor((c.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
      openTime: new Date(c.openTime).toISOString(),
      ist: new Date(c.openTime + 19_800_000).toISOString().slice(11, 16),
      open: c.open,
      close: c.close,
      high: c.high,
      low: c.low,
    };
    if (c.low > level) above.push(row);
    else if (c.high < level) below.push(row);
    else touch.push(row);
  }
  return { above, touch, below };
}

export function formatQualifyCandle(
  q: CandleBodyLevelMatch,
  levelName: string,
  level: number,
): string {
  const ist = q.ist || new Date(Date.parse(q.openTime) + 19_800_000).toISOString().slice(11, 16);
  return (
    `Reference candle #${q.candleNumber} (${ist} IST): range ${q.low}–${q.high} touches ${levelName} ${level}` +
    ` (body ${q.open}→${q.close}).`
  );
}


/**
 * What made passesPD15MBelowTCFilter fail: which rule, which candle, and the
 * wick references that candle was judged against.
 */
interface PD15MBelowTCFailure {
  rule: "floor" | "freshHighAboveTC" | "wickAtExtremeHigh" | "wickAtS2";
  candle: OHLC;
  previousHighestWick: number | null;
  previousLowestWick: number | null;
  refCeilingCandle?: OHLC | null;
  extremeHigh?: number;
  s2?: number;
}

/**
 * Core walk shared by passesPD15MBelowTCFilter and explainPD15MBelowTCFailure.
 * `completed` must already be filtered and sorted by time.
 *
 * Reference Candle Principle:
 * - Pivot-Ceiling reference rule (Pivot, CONSOLIDATE-B and MOMENTUM-B): full-session.
 *   refCeilingHigh = maximum high-wick among ALL wick-spanning-Pivot candles (later Pivot wick can
 *   replace an earlier one when its high is higher). Only then are full-body-above-Pivot
 *   candles tested (low > refCeilingHigh fails). If no Pivot-spanning candle exists
 *   but candles fully above Pivot existed, the session fails on the first such candle.
 *   The level under test arrives as `tc` (historical parameter name) and is the Pivot.
 * - Floor rule (lower of PL / S1, CONSOLIDATE-B ONLY): full-session (mirrors CON-A Pivot floor).
 *   refFloorLow = minimum low-wick among ALL wick-spanning-floor candles
 *   (candle.low ≤ floor ≤ candle.high). Only then are candle BODIES below the floor
 *   tested (max(open, close) < refFloorLow fails). If no
 *   floor-spanning candle exists but bodies fully below the floor existed, the
 *   session fails on the first such candle. MOMENTUM-B has no floor rule.
 * - Extreme High rule (when supplied): any completed candle whose high or low is
 *   at/above the higher of PH / R1 fails CONSOLIDATE-B and MOMENTUM-B. This includes
 *   the wick of a Pivot reference candle.
 * - S2 wick rule (CONSOLIDATE-B only, when supplied): any completed candle
 *   whose high or low is at/below S2 fails.
 */
function findPD15MBelowTCFailure(
  completed: OHLC[],
  tc: number,
  floor: number | undefined,
  s2?: number,
  extremeHigh?: number,
): PD15MBelowTCFailure | null {
  const useS2 = floor !== undefined && s2 !== undefined && Number.isFinite(s2);
  const useExtremeHigh = extremeHigh !== undefined && Number.isFinite(extremeHigh);

  // Full-session TC ceiling: max high among ALL wick-spanning-TC candles.
  let refCeilingHigh: number | null = null;
  let refCeilingCandle: OHLC | null = null;
  for (const candle of completed) {
    if (
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.high) &&
      candle.low <= tc &&
      candle.high >= tc
    ) {
      if (refCeilingHigh === null || candle.high > refCeilingHigh) {
        refCeilingHigh = candle.high;
        refCeilingCandle = candle;
      }
    }
  }

  // Full-session PL/S1 floor (CON-B only): min low among ALL wick-spanning-floor.
  let refFloorLow: number | null = null;
  if (floor !== undefined) {
    for (const candle of completed) {
      if (
        Number.isFinite(candle.low) &&
        Number.isFinite(candle.high) &&
        candle.low <= floor &&
        candle.high >= floor
      ) {
        if (refFloorLow === null || candle.low < refFloorLow) {
          refFloorLow = candle.low;
        }
      }
    }
  }

  let firstBodyAboveTc: OHLC | null = null;
  let firstBodyBelowFloor: OHLC | null = null;

  for (let i = 0; i < completed.length; i++) {
    const candle = completed[i];
    const bodyLow = Math.min(candle.open, candle.close);
    const bodyHigh = Math.max(candle.open, candle.close);

    // Ceiling check (Pivot): candle BODY above it (min(open,close) > level) vs final refCeilingHigh (wick-based)
    if (Number.isFinite(Math.min(candle.open, candle.close)) && Math.min(candle.open, candle.close) > tc) {
      if (!firstBodyAboveTc) firstBodyAboveTc = candle;
      if (refCeilingHigh !== null && Math.min(candle.open, candle.close) > refCeilingHigh) {
        return {
          rule: "freshHighAboveTC",
          candle,
          previousHighestWick: refCeilingHigh,
          previousLowestWick: refFloorLow,
          refCeilingCandle,
        };
      }
    }

    // Floor check (PL/S1): candle BODY entirely below floor (max(open,close) < floor) vs the
    // final refFloorLow (the reference itself stays wick-range based).
    if (floor !== undefined && Number.isFinite(bodyHigh) && bodyHigh < floor) {
      if (!firstBodyBelowFloor) firstBodyBelowFloor = candle;
      if (refFloorLow !== null && bodyHigh < refFloorLow) {
        return {
          rule: "floor",
          candle,
          previousHighestWick: refCeilingHigh,
          previousLowestWick: refFloorLow,
          refCeilingCandle,
        };
      }
    }

    if (useExtremeHigh && extremeHigh !== undefined && (
      (Number.isFinite(candle.high) && candle.high >= extremeHigh) ||
      (Number.isFinite(candle.low) && candle.low >= extremeHigh)
    )) {
      return {
        rule: "wickAtExtremeHigh",
        candle,
        previousHighestWick: refCeilingHigh,
        previousLowestWick: refFloorLow,
        refCeilingCandle,
        extremeHigh,
        s2,
      };
    }

    if (useS2 && s2 !== undefined && (
      (Number.isFinite(candle.high) && candle.high <= s2) ||
      (Number.isFinite(candle.low) && candle.low <= s2)
    )) {
      return {
        rule: "wickAtS2",
        candle,
        previousHighestWick: refCeilingHigh,
        previousLowestWick: refFloorLow,
        refCeilingCandle,
        extremeHigh,
        s2,
      };
    }
  }

  // Bodies fully above TC but no TC-spanning reference in the whole session
  if (refCeilingHigh === null && firstBodyAboveTc) {
    return {
      rule: "freshHighAboveTC",
      candle: firstBodyAboveTc,
      previousHighestWick: null,
      previousLowestWick: refFloorLow,
      refCeilingCandle: null,
    };
  }

  // Bodies fully below floor but no floor-spanning reference in the whole session
  if (floor !== undefined && refFloorLow === null && firstBodyBelowFloor) {
    return {
      rule: "floor",
      candle: firstBodyBelowFloor,
      previousHighestWick: refCeilingHigh,
      previousLowestWick: null,
      refCeilingCandle,
    };
  }

  return null;
}

function completedBelowTCCandles(
  candles: OHLC[],
  startTime: number,
  now: number
): OHLC[] {
  return candles
    .filter(
      (candle) =>
        Number.isFinite(candle.openTime) &&
        candle.openTime >= startTime &&
        candle.openTime + CANDLE_INTERVAL_MS <= now &&
        Number.isFinite(candle.open) &&
        Number.isFinite(candle.close) &&
        Number.isFinite(candle.high) &&
        Number.isFinite(candle.low)
    )
    .sort((a, b) => a.openTime - b.openTime);
}

/**
 * CONSOLIDATE-B mirrors CONSOLIDATE-A's two sides. Above Pivot (Pivot-Ceiling
 * reference rule): full-session max high among wick-spanning-Pivot candles. Below PL/S1: full-session min low among
 * wick-spanning-floor candles. Both B filters also check the Extreme High (higher of PH/R1); S2 wicks
 * apply only when the CON-B floor is supplied.
 */
export function passesPD15MBelowTCFilter(
  candles: OHLC[],
  tc: number,
  startTime: number,
  now: number,
  floor?: number,
  s2?: number,
  extremeHigh?: number,
): boolean | null {
  if (!Number.isFinite(tc)) return null;
  if (floor !== undefined && !Number.isFinite(floor)) return null;

  const completed = completedBelowTCCandles(candles, startTime, now);
  if (completed.length === 0) return null;

  return findPD15MBelowTCFailure(completed, tc, floor, s2, extremeHigh) === null;
}

/**
 * Debug helper for PD15MBelowTC / CONSOLIDATE-B: runs the same walk as
 * passesPD15MBelowTCFilter but reports WHICH candle and rule made it fail
 * (null when it passes or can't be evaluated). Never affects results.
 */
export function explainPD15MBelowTCFailure(
  candles: OHLC[],
  tc: number,
  startTime: number,
  now: number,
  floor?: number,
  s2?: number,
  extremeHigh?: number,
): {
  rule: "floor" | "freshHighAboveTC" | "wickAtExtremeHigh" | "wickAtS2";
  openTime: string;
  open: number;
  close: number;
  /** The failing candle's own wick range (fail rules compare these, not the body). */
  high: number;
  low: number;
  tc: number;
  floor?: number;
  previousHighestWick: number | null;
  previousLowestWick: number | null;
  /** 1-based 15m candle number within the session (1 = the 00:00 UTC / 05:30 IST candle). */
  candleNumber: number;
  /** Candle number whose high set previousHighestWick (first one that reached it), or null. */
  previousHighestWickCandle: number | null;
  extremeHigh?: number;
  s2?: number;
} | null {
  if (!Number.isFinite(tc)) return null;
  const effectiveFloor =
    floor !== undefined && Number.isFinite(floor) ? floor : undefined;
  const completed = completedBelowTCCandles(candles, startTime, now);
  const failure = findPD15MBelowTCFailure(completed, tc, effectiveFloor, s2, extremeHigh);
  if (!failure) return null;
  const numberOf = (c: OHLC) => Math.floor((c.openTime - startTime) / CANDLE_INTERVAL_MS) + 1;
  const wickCandle =
    failure.refCeilingCandle ??
    (failure.previousHighestWick === null
      ? undefined
      : completed.find(
          (c) => c.openTime < failure.candle.openTime && c.high === failure.previousHighestWick,
        ));
  return {
    rule: failure.rule,
    openTime: new Date(failure.candle.openTime).toISOString(),
    candleNumber: Math.floor((failure.candle.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
    open: failure.candle.open,
    close: failure.candle.close,
    high: failure.candle.high,
    low: failure.candle.low,
    tc,
    floor,
    previousHighestWick: failure.previousHighestWick,
    previousLowestWick: failure.previousLowestWick,
    previousHighestWickCandle: wickCandle ? numberOf(wickCandle) : null,
    extremeHigh: failure.extremeHigh,
    s2: failure.s2,
  };
}

export interface PD15MBelowTCPassInfo {
  candles: number;
  /** Candle numbers whose whole body was above TC but under an earlier wick high (excused). */
  excusedAboveTc: number[];
  /** Candle number of the wick-spanning floor candle that set the min-low reference, or null. */
  floorRefCandle: number | null;
  floorRef: number | null;
  floor?: number;
  tc: number;
  highestHigh: number | null;
  lowestLow: number | null;
}

/** Why a session PASSED the CONSOLIDATE-B / MOMENTUM-B walk (same filtering as passesPD15MBelowTCFilter). */
export function explainPD15MBelowTCPass(
  candles: OHLC[],
  tc: number,
  startTime: number,
  now: number,
  floor?: number,
): PD15MBelowTCPassInfo | null {
  if (!Number.isFinite(tc)) return null;
  const completed = completedBelowTCCandles(candles, startTime, now);
  if (completed.length === 0) return null;
  const numberOf = (c: OHLC) => Math.floor((c.openTime - startTime) / CANDLE_INTERVAL_MS) + 1;
  let refCeilingHigh: number | null = null;
  let lowestLow: number | null = null;
  const pendingExcused: OHLC[] = [];
  const excused: number[] = [];
  let floorRefCandle: number | null = null;
  let floorRef: number | null = null;
  let highestHigh: number | null = null;
  for (let i = 0; i < completed.length; i++) {
    const c = completed[i];
    const bodyLow = Math.min(c.open, c.close);
    const bodyHigh = Math.max(c.open, c.close);

    const wickInTc = Number.isFinite(c.low) && Number.isFinite(c.high) && c.low <= tc && c.high >= tc;
    if (wickInTc) {
      if (refCeilingHigh === null || (Number.isFinite(c.high) && c.high > refCeilingHigh)) {
        refCeilingHigh = c.high;
      }
    } else if (Number.isFinite(c.low) && c.low > tc) {
      pendingExcused.push(c);
    }

    if (floor !== undefined) {
      const wickInFloor = Number.isFinite(c.low) && Number.isFinite(c.high) && c.low <= floor && c.high >= floor;
      if (wickInFloor) {
        if (floorRef === null || (Number.isFinite(c.low) && c.low < floorRef)) {
          floorRef = c.low;
          floorRefCandle = numberOf(c);
        }
      }
    }

    highestHigh = highestHigh === null ? c.high : Math.max(highestHigh, c.high);
    lowestLow = lowestLow === null ? c.low : Math.min(lowestLow, c.low);
  }

  if (refCeilingHigh !== null) {
    for (const c of pendingExcused) {
      const bodyLow = Math.min(c.open, c.close);
      if (bodyLow <= refCeilingHigh) {
        excused.push(numberOf(c));
      }
    }
  }

  return {
    candles: completed.length,
    excusedAboveTc: excused.sort((a, b) => a - b),
    floorRefCandle,
    floorRef,
    floor,
    tc,
    highestHigh: highestHigh ?? refCeilingHigh,
    lowestLow,
  };
}

/**
 * Opt-in logging: in the browser console run
 *   localStorage.debugPD15M = "SANDUSDT"   (comma list, or "*" for all)
 * then re-run the backtest/screener to see why a symbol failed PD15MBelowTC.
 */
function shouldDebugPD15M(symbol: string): boolean {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem("debugPD15M") : null;
    if (!raw) return false;
    const list = raw.split(",").map((x) => x.trim().toUpperCase());
    return list.includes("*") || list.includes(symbol.toUpperCase());
  } catch {
    return false;
  }
}

export function passesPrevious15MBFilter(
  candles: OHLC[],
  bc: number,
  startTime: number,
  now: number,
  floor?: number
): boolean | null {
  if (!Number.isFinite(bc)) return null;
  // `floor` is optional so callers that only care about BC keep working; when
  // supplied it must be a real number or the session can't be evaluated.
  if (floor !== undefined && !Number.isFinite(floor)) return null;

  const completed = candles.filter(
    (candle) =>
      Number.isFinite(candle.openTime) &&
      candle.openTime >= startTime &&
      candle.openTime + CANDLE_INTERVAL_MS <= now &&
      Number.isFinite(candle.open) &&
      Number.isFinite(candle.close)
  );
  if (completed.length === 0) return null;

  // A session passes unless any candle body is wholly above the previous BC,
  // or wholly below the floor (lower of previous PL / S1). Only bodies count:
  // a wick beyond either level does not fail the session.
  return !completed.some(
    (candle) =>
      (candle.open > bc && candle.close > bc) ||
      (floor !== undefined && candle.open < floor && candle.close < floor),
  );
}

async function fetchJson(url: string): Promise<unknown | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timeout);
      if (response.ok) return await response.json();
      if (response.status !== 429 && response.status < 500) return null;
    } catch {
      clearTimeout(timeout);
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
  }
  return null;
}

function parseBinanceCandles(payload: unknown): OHLC[] {
  if (!Array.isArray(payload)) return [];
  return payload
    .filter((row): row is unknown[] => Array.isArray(row) && row.length >= 6)
    .map((row) => ({
      openTime: Number(row[0]),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
    }));
}

function parseDeltaCandles(payload: unknown): OHLC[] {
  if (!payload || typeof payload !== "object") return [];
  const body = payload as {
    result?: unknown[] | { candles?: unknown[] };
    candles?: unknown[];
  };
  const rows = Array.isArray(body.result)
    ? body.result
    : body.result && !Array.isArray(body.result) && Array.isArray(body.result.candles)
      ? body.result.candles
      : Array.isArray(body.candles)
        ? body.candles
        : [];
  return rows
    .filter((row): row is Record<string, unknown> => !!row && typeof row === "object")
    .map((row) => ({
      openTime: Number(row.time) * (Number(row.time) > 1e10 ? 1 : 1000),
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      volume: Number(row.volume),
    }));
}

const sessionCandleCache = new Map<string, Promise<OHLC[] | null>>();
const MAX_SESSION_CANDLE_CACHE_ENTRIES = 20_000;

function fetchUpexCandles(
  candidate: Pick<UpexCandidate, "symbol" | "source">,
  startTime: number,
  endTime: number
): Promise<OHLC[] | null> {
  const key = `${candidate.source}:${candidate.symbol}:${startTime}:${endTime}`;
  const cached = sessionCandleCache.get(key);
  if (cached) return cached;

  const fetchRequest = (async (): Promise<OHLC[] | null> => {
    if (candidate.source === "binance") {
      const payload = await fetchJson(
        `https://fapi.binance.com/fapi/v1/klines?symbol=${encodeURIComponent(candidate.symbol)}` +
          `&interval=15m&startTime=${startTime}&endTime=${endTime}&limit=100`
      );
      return payload === null ? null : parseBinanceCandles(payload);
    }

    const payload = await fetchJson(
      `${DELTA_BASE}/history/candles?symbol=${encodeURIComponent(candidate.symbol)}` +
        `&resolution=15m&start=${Math.floor(startTime / 1000)}&end=${Math.floor(endTime / 1000)}`
    );
    return payload === null ? null : parseDeltaCandles(payload);
  })().catch((error: unknown) => {
    sessionCandleCache.delete(key);
    throw error;
  });
  const request = fetchRequest.then((candles) => {
    if (candles === null) sessionCandleCache.delete(key);
    return candles;
  });
  if (sessionCandleCache.size > MAX_SESSION_CANDLE_CACHE_ENTRIES) {
    const oldestKey = sessionCandleCache.keys().next().value;
    if (oldestKey) sessionCandleCache.delete(oldestKey);
  }
  sessionCandleCache.set(key, request);
  return request;
}

export interface CPRBOCandidate {
  symbol: string;
  source: "binance" | "delta";
  tc: number;
  bc: number;
  pivot?: number;
  prevHigh: number;
  prevLow: number;
}

/** CPRBO level selection: INCPR uses the previous CPR's outer TC/BC; otherwise today's TC/Pivot/BC. */
export function getCPRBOLevels(
  today: { tc: number; bc: number; pivot: number },
  previous: { tc: number; bc: number },
  insideCPR: boolean,
): { tc: number; bc: number; pivot?: number } {
  return insideCPR
    ? { tc: previous.tc, bc: previous.bc }
    : { tc: today.tc, bc: today.bc, pivot: today.pivot };
}

/** True when a session-boundary candle's real body touches/crosses each selected CPR boundary. */
export function cprboBodyTouchesCPRBoundary(
  candle: Pick<OHLC, "open" | "close">,
  tc: number,
  bc: number,
  pivot?: number,
): boolean {
  if (
    !Number.isFinite(candle.open) ||
    !Number.isFinite(candle.close) ||
    !Number.isFinite(tc) ||
    !Number.isFinite(bc) ||
    (pivot !== undefined && !Number.isFinite(pivot))
  ) return false;
  const bodyLow = Math.min(candle.open, candle.close);
  const bodyHigh = Math.max(candle.open, candle.close);
  const touches = (level: number) => bodyLow <= level && bodyHigh >= level;
  return touches(tc) || (pivot !== undefined && touches(pivot)) || touches(bc);
}

function candleBodyTouchesLevel(candle: Pick<OHLC, "open" | "close">, level: number): boolean {
  if (!Number.isFinite(candle.open) || !Number.isFinite(candle.close) || !Number.isFinite(level)) return false;
  const bodyLow = Math.min(candle.open, candle.close);
  const bodyHigh = Math.max(candle.open, candle.close);
  return bodyLow <= level && bodyHigh >= level;
}

/**
 * Fetch the previous session's last two and today's first two completed 15m candles.
 * CPRBO uses prior CPR TC/BC for an InsideCPR pair; otherwise today's CPR
 * TC/Pivot/BC. PDHBO and PDLBO check PrevHigh and PrevLow.
 */
export async function findSessionBoundaryMatches(
  candidates: CPRBOCandidate[],
  startTime: number,
  onProgress?: (done: number, total: number) => void,
): Promise<{ cprbo: Set<string>; pdhbo: Set<string>; pdlbo: Set<string>; unavailable: number }> {
  const cprbo = new Set<string>();
  const pdhbo = new Set<string>();
  const pdlbo = new Set<string>();
  let unavailable = 0;
  for (let offset = 0; offset < candidates.length; offset += MAX_CONCURRENT_REQUESTS) {
    const batch = candidates.slice(offset, offset + MAX_CONCURRENT_REQUESTS);
    const results = await Promise.all(batch.map(async (candidate) => {
      try {
        const candleTimes = [
          startTime - 2 * CANDLE_INTERVAL_MS,
          startTime - CANDLE_INTERVAL_MS,
          startTime,
          startTime + CANDLE_INTERVAL_MS,
        ];
        const candles = await fetchUpexCandles(candidate, candleTimes[0], candleTimes[3] + CANDLE_INTERVAL_MS - 1);
        return { candidate, candles: candleTimes.map((time) => candles?.find((candle) => candle.openTime === time)).filter((candle): candle is OHLC => !!candle) };
      } catch {
        return { candidate, candles: [] as OHLC[] };
      }
    }));
    for (const { candidate, candles } of results) {
      if (candles.length === 0) {
        unavailable++;
        continue;
      }
      const key = `${candidate.source}:${candidate.symbol}`;
      if (candles.some((candle) => cprboBodyTouchesCPRBoundary(candle, candidate.tc, candidate.bc, candidate.pivot))) cprbo.add(key);
      if (candles.some((candle) => candleBodyTouchesLevel(candle, candidate.prevHigh))) pdhbo.add(key);
      if (candles.some((candle) => candleBodyTouchesLevel(candle, candidate.prevLow))) pdlbo.add(key);
    }
    onProgress?.(Math.min(offset + batch.length, candidates.length), candidates.length);
  }
  return { cprbo, pdhbo, pdlbo, unavailable };
}

export async function findCPRBOSymbols(
  candidates: CPRBOCandidate[],
  startTime: number,
  onProgress?: (done: number, total: number) => void,
): Promise<{ symbols: Set<string>; unavailable: number }> {
  const result = await findSessionBoundaryMatches(candidates, startTime, onProgress);
  return { symbols: result.cprbo, unavailable: result.unavailable };
}

export async function findPDHBOSymbols(
  candidates: CPRBOCandidate[],
  startTime: number,
): Promise<{ symbols: Set<string>; unavailable: number }> {
  const result = await findSessionBoundaryMatches(candidates, startTime);
  return { symbols: result.pdhbo, unavailable: result.unavailable };
}

export async function findPDLBOSymbols(
  candidates: CPRBOCandidate[],
  startTime: number,
): Promise<{ symbols: Set<string>; unavailable: number }> {
  const result = await findSessionBoundaryMatches(candidates, startTime);
  return { symbols: result.pdlbo, unavailable: result.unavailable };
}

/**
 * First completed candle whose high or low reaches `level` (at/below or at/above),
 * with its 1-based session candle number; null when none does.
 */
export function findWickReachingLevel(
  candles: OHLC[],
  startTime: number,
  now: number,
  level: number,
  side: "atOrBelow" | "atOrAbove",
): { candleNumber: number; high: number; low: number } | null {
  if (!Number.isFinite(level)) return null;
  for (const c of completedInsideSessionCandles(candles, startTime, now)) {
    const hit = side === "atOrBelow" ? c.high <= level || c.low <= level : c.high >= level || c.low >= level;
    if (hit) {
      return {
        candleNumber: Math.floor((c.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
        high: c.high,
        low: c.low,
      };
    }
  }
  return null;
}

/**
 * The floor-rule reference candle (CON-B / VOL-A): among completed candles whose range
 * spans `floor` (low <= floor <= high), the one with the lowest low. Null when none spans it.
 */
export function findFloorReferenceCandle(
  candles: OHLC[],
  floor: number,
  startTime: number,
  now: number,
): { candleNumber: number; low: number; high: number } | null {
  if (!Number.isFinite(floor)) return null;
  let best: OHLC | null = null;
  for (const c of completedInsideSessionCandles(candles, startTime, now)) {
    if (c.low <= floor && c.high >= floor && (best === null || c.low < best.low)) best = c;
  }
  return best
    ? {
        candleNumber: Math.floor((best.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
        low: best.low,
        high: best.high,
      }
    : null;
}

export interface FloorRuleFailureBreakdown {
  refCandle: { candleNumber: number; low: number; high: number } | null;
  failCandle: {
    candleNumber: number;
    open: number;
    close: number;
    high: number;
    low: number;
    bodyHigh: number;
    bodyLow: number;
  } | null;
}

/**
 * Explains min(S1,PL) floor rule failure (used by CON-B, VOL-A, MOM-B guard).
 * Identifies the reference candle (lowest low among candles spanning `floor`)
 * and the first candle whose body breaks below that reference low (or below `floor` if no candle spanned it).
 */
export function explainFloorRuleFailure(
  candles: OHLC[],
  floor: number,
  startTime: number,
  now: number,
): FloorRuleFailureBreakdown | null {
  if (!Number.isFinite(floor)) return null;
  const completed = completedInsideSessionCandles(candles, startTime, now);
  if (completed.length === 0) return null;

  let bestRef: OHLC | null = null;
  for (const c of completed) {
    if (c.low <= floor && c.high >= floor) {
      if (bestRef === null || c.low < bestRef.low) bestRef = c;
    }
  }

  const refLow = bestRef ? bestRef.low : null;
  let failCandle: OHLC | null = null;

  for (const c of completed) {
    const bodyHigh = Math.max(c.open, c.close);
    if (bodyHigh < floor) {
      if (refLow !== null) {
        if (bodyHigh < refLow) {
          failCandle = c;
          break;
        }
      } else {
        failCandle = c;
        break;
      }
    }
  }

  if (!failCandle) return null;

  const numberOf = (c: OHLC) => Math.floor((c.openTime - startTime) / CANDLE_INTERVAL_MS) + 1;

  return {
    refCandle: bestRef
      ? {
          candleNumber: numberOf(bestRef),
          low: bestRef.low,
          high: bestRef.high,
        }
      : null,
    failCandle: {
      candleNumber: numberOf(failCandle),
      open: failCandle.open,
      close: failCandle.close,
      high: failCandle.high,
      low: failCandle.low,
      bodyHigh: Math.max(failCandle.open, failCandle.close),
      bodyLow: Math.min(failCandle.open, failCandle.close),
    },
  };
}

/**
 * The Pivot-ceiling reference candle (CON-B / MOM-B / VOL-B): among completed candles whose range
 * spans `pivot` (low <= pivot <= high), the one with the highest high. Null when none spans it.
 */
export function findPivotReferenceCandle(
  candles: OHLC[],
  pivot: number,
  startTime: number,
  now: number,
): { candleNumber: number; ist: string; low: number; high: number } | null {
  if (!Number.isFinite(pivot)) return null;
  let best: OHLC | null = null;
  for (const c of completedInsideSessionCandles(candles, startTime, now)) {
    if (c.low <= pivot && c.high >= pivot && (best === null || c.high > best.high)) best = c;
  }
  return best
    ? {
        candleNumber: Math.floor((best.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
        ist: new Date(best.openTime + 19_800_000).toISOString().slice(11, 16),
        low: best.low,
        high: best.high,
      }
    : null;
}

/**
 * The Pivot-floor reference candle (CON-A / MOM-A / VOL-A): among completed candles whose range
 * spans `pivot` (low <= pivot <= high), the one with the lowest low. Null when none spans it.
 */
export function findPivotFloorReferenceCandle(
  candles: OHLC[],
  pivot: number,
  startTime: number,
  now: number,
): { candleNumber: number; ist: string; low: number; high: number } | null {
  if (!Number.isFinite(pivot)) return null;
  let best: OHLC | null = null;
  for (const c of completedInsideSessionCandles(candles, startTime, now)) {
    if (c.low <= pivot && c.high >= pivot && (best === null || c.low < best.low)) best = c;
  }
  return best
    ? {
        candleNumber: Math.floor((best.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
        ist: new Date(best.openTime + 19_800_000).toISOString().slice(11, 16),
        low: best.low,
        high: best.high,
      }
    : null;
}

/**
 * MOM-A / MOM-B exclusivity guard (same rule Pattern Statistics applies):
 * MOM-A needs the CON-A ceiling rule max(R1,PH) to fail OR a wick at/above R2 (CON-A's R2 rule);
 * MOM-B needs the CON-B floor rule min(S1,PL) to fail OR a wick at/below S2 (CON-B's S2 rule).
 * A guard that cannot be evaluated is not enough evidence, so the result is null
 * (unavailable) rather than a pass.
 */
function applyMomentumGuard(
  raw: boolean | null,
  candles: OHLC[],
  candidate: UpexCandidate,
  startTime: number,
  endTime: number,
): boolean | null {
  if (raw !== true) return raw;
  if (candidate.momentumGuardCeiling !== undefined) {
    if (
      candidate.momentumGuardR2 !== undefined &&
      findWickReachingLevel(candles, startTime, endTime, candidate.momentumGuardR2, "atOrAbove")
    ) {
      return true;
    }
    const ceilingPass = Number.isFinite(candidate.momentumGuardCeiling)
      ? passesVolBFilter(candles, candidate.momentumGuardCeiling, startTime, endTime)
      : null;
    return ceilingPass === false ? true : ceilingPass === true ? false : null;
  }
  if (candidate.momentumGuardFloor !== undefined) {
    if (
      candidate.momentumGuardS2 !== undefined &&
      findWickReachingLevel(candles, startTime, endTime, candidate.momentumGuardS2, "atOrBelow")
    ) {
      return true;
    }
    const floorPass = Number.isFinite(candidate.momentumGuardFloor)
      ? passesVolAFilter(candles, candidate.momentumGuardFloor, startTime, endTime)
      : null;
    return floorPass === false ? true : floorPass === true ? false : null;
  }
  return raw;
}

async function findSymbolsForSession(
  candidates: UpexCandidate[],
  startTime: number,
  endTime: number,
  onProgress?: (done: number, total: number) => void,
  evaluate: (
    candles: OHLC[],
    bc: number,
    startTime: number,
    now: number,
    floor?: number,
    expansionLevel?: number,
    s2?: number,
    extremeHigh?: number,
  ) => boolean | null = passesUpexFilter,
  /**
   * "p" / "pp": persist zone scores to the live localStorage zone cache.
   * "memory": compute and return them in `zones` only (backtest: many sessions
   * run concurrently, so they must never touch the single-session live cache).
   */
  zoneCache: "p" | "pp" | "memory" | "none" = "none",
): Promise<{
  included: Set<string>;
  unavailable: number;
  outcomes: Map<string, boolean | null>;
  zones: Map<string, ConsolidateZoneScore>;
}> {
  const included = new Set<string>();
  const outcomes = new Map<string, boolean | null>();
  const zones = new Map<string, ConsolidateZoneScore>();
  let unavailable = 0;

  for (let offset = 0; offset < candidates.length; offset += MAX_CONCURRENT_REQUESTS) {
    const batch = candidates.slice(offset, offset + MAX_CONCURRENT_REQUESTS);
    const zoneBatch = new Map<string, ConsolidateZoneScore>();
    const results = await Promise.all(
      batch.map(async (candidate) => {
        const candles = await fetchUpexCandles(candidate, startTime, endTime);
        if (!candles) {
          return { candidate, passes: null as boolean | null, zone: null as ConsolidateZoneScore | null };
        }
        const rawPasses =
          evaluate === passesPD15MBelowTCFilter
            ? evaluate(
                candles,
                candidate.bc,
                startTime,
                endTime,
                candidate.floor,
                candidate.s2,
                candidate.extremeHigh,
              )
            : evaluate(
                candles,
                candidate.referenceFloor ?? candidate.bc,
                startTime,
                endTime,
                candidate.ceiling !== undefined ? candidate.ceiling : candidate.floor,
                candidate.ceiling !== undefined ? candidate.r2 : undefined,
                candidate.extremeLow,
              );
        const passes = applyMomentumGuard(rawPasses, candles, candidate, startTime, endTime);
        let zone: ConsolidateZoneScore | null = null;
        if (zoneCache !== "none") {
          const zoneBc = candidate.ceiling !== undefined ? candidate.bc : undefined;
          const zoneCeiling = candidate.ceiling;
          const zoneTc = candidate.tc;
          const zoneFloor = candidate.floor;
          if (
            zoneBc !== undefined &&
            zoneCeiling !== undefined &&
            zoneTc !== undefined &&
            zoneFloor !== undefined &&
            Number.isFinite(zoneBc) &&
            Number.isFinite(zoneCeiling) &&
            Number.isFinite(zoneTc) &&
            Number.isFinite(zoneFloor)
          ) {
            zone = countConsolidateZoneCandles(
              candles,
              zoneBc,
              zoneCeiling,
              zoneTc,
              zoneFloor,
              startTime,
              endTime,
              candidate.pivot,
            );
          }
        }
        return { candidate, passes, zone };
      })
    );

    for (const { candidate, passes, zone } of results) {
      const symbolKey = `${candidate.source}:${candidate.symbol}`;
      outcomes.set(symbolKey, passes);
      if (passes === true) included.add(symbolKey);
      else if (passes === null) unavailable++;
      if (zone) {
        zoneBatch.set(symbolKey, zone);
        zones.set(symbolKey, zone);
      }
    }
    if (zoneCache === "p" || zoneCache === "pp") {
      mergeAndSaveZoneScores(
        zoneCache === "pp"
          ? PREVIOUS_15M_PP_CONSOLIDATE_ZONE_CACHE_KEY
          : PREVIOUS_15M_CONSOLIDATE_ZONE_CACHE_KEY,
        startTime,
        zoneBatch,
      );
    }
    onProgress?.(Math.min(offset + batch.length, candidates.length), candidates.length);
  }

  return { included, unavailable, outcomes, zones };
}

export interface PreviousUpexScanResults {
  included: Set<string>;
  unavailable: number;
  outcomes: Map<string, boolean | null>;
  /**
   * Candle1 Reference Check Rule: symbols where the VOL-B base condition passed
   * but no subsequent candle body cleared Candle 1 High → reclassified as MOM-B.
   */
  momBFromVolBIncluded?: Set<string>;
  /**
   * Candle1 Reference Check Rule: symbols where the VOL-A base condition passed
   * but no subsequent candle body broke below Candle 1 Low → reclassified as MOM-A.
   */
  momAFromVolAIncluded?: Set<string>;
  /**
   * Candle1 Reference Check on VOL-C: later body fully above Candle 1 High
   * → reclassified as CON-CA (else keep VOL-C). Stored in momAFromVolC set for cache compatibility.
   */
  momAFromVolCIncluded?: Set<string>;
  /**
   * Candle1 Reference Check on VOL-C: later body fully below Candle 1 Low
   * → reclassified as CON-CB (else keep VOL-C). Stored in momBFromVolC set for cache compatibility.
   */
  momBFromVolCIncluded?: Set<string>;
  /** VOL-A symbols classified by the R2-touch exception. */
  r2VolAIncluded?: Set<string>;
  /** VOL-B symbols classified by the S2-touch exception. */
  s2VolBIncluded?: Set<string>;
}

export function findUpexSymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<{ included: Set<string>; unavailable: number }> {
  return findSymbolsForSession(candidates, upexSessionStartUtcMs(now), now, onProgress);
}

export function findPreviousConsolidateASymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  return findSymbolsForSession(
    candidates,
    startTime,
    endTime,
    onProgress,
    passesUpexFilter,
    "p",
  );
}

export function previousConsolidateACandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  // pivot included so results cached before the pivot split re-scan once and gain above/below counts.
  return `${sessionStart}|${candidate.source}:${candidate.symbol}:${candidate.bc}:${candidate.referenceFloor ?? ""}:${candidate.ceiling}:${candidate.r2}:${candidate.extremeLow ?? ""}:${candidate.pivot ?? ""}`;
}

export function loadPreviousConsolidateAResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_CONSOLIDATE_A_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      parsed.sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !parsed.results ||
      typeof parsed.results !== "object"
    ) {
      return new Map();
    }

    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(parsed.results)) {
      if (typeof value === "boolean") {
        results.set(key, value);
      }
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousConsolidateAResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_CONSOLIDATE_A_CACHE_KEY, payload);
}

/**
 * PP-CONSOLIDATE-A: same CONSOLIDATE-A body rules on the day-before-previous
 * session (PPDay). Pass `now` = end of that session (typically previous session
 * start) so the walk uses [PPDay start, PDay start).
 *
 * Reuses passesUpexFilter via findPreviousConsolidateASymbols with an adjusted
 * `now` so the session window is one day earlier.
 */
export function findPPConsolidateASymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  return findSymbolsForSession(
    candidates,
    startTime,
    endTime,
    onProgress,
    passesUpexFilter,
    "pp",
  );
}

export function previousPPConsolidateACandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return previousConsolidateACandidateCacheKey(sessionStart, candidate);
}

export function loadPreviousPPConsolidateAResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_PP_CONSOLIDATE_A_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: unknown }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousPPConsolidateAResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_PP_CONSOLIDATE_A_CACHE_KEY, payload);
}

/**
 * PP-CONSOLIDATE-B: same CONSOLIDATE-B rules on the day-before-previous
 * session (PPDay). Pass `now` = end of that session (typically previous session
 * start) so the walk uses [PPDay start, PDay start).
 *
 * Reuses passesPD15MBelowTCFilter via findPD15MBelowTCSymbols with an adjusted
 * `now` so the session window is one day earlier.
 */
export function findPPConsolidateBSymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  return findPD15MBelowTCSymbols(candidates, onProgress, now);
}

/**
 * PP-MOMENTUM-A: same MOMENTUM-A rules (Pivot reference floor + Extreme Low check, no PH/R1
 * ceiling or R2 check) on PPDay.
 * Pass `now` = end of that session (PDay start) so the walk uses [PPDay, PDay).
 */
export function findPPMomentumASymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  return findPreviousUpexSymbols(candidates, onProgress, now);
}

export function previousPPMomentumACandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return previousUpexCandidateCacheKey(sessionStart, candidate);
}

export function loadPreviousPPMomentumAResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_PP_MOMENTUM_A_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: unknown }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousPPMomentumAResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_PP_MOMENTUM_A_CACHE_KEY, payload);
}

/**
 * PP-MOMENTUM-B: same MOMENTUM-B rules (Pivot-Ceiling reference and Extreme High checks, no PL/S1 floor
 * or S2 check) on PPDay.
 */
export function findPPMomentumBSymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  return findPD15MMomentumBelowSymbols(candidates, onProgress, now);
}

export function previousPPMomentumBCandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return previous15MMomentumCandidateCacheKey(sessionStart, candidate);
}

export function loadPreviousPPMomentumBResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_PP_MOMENTUM_B_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: unknown }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousPPMomentumBResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_PP_MOMENTUM_B_CACHE_KEY, payload);
}



/**
 * PP-VOLATILE-R1S1: INSIDE max(R1,PH)–min(S1,PL) on PPDay.
 * Pass `now` = end of that session (PDay start).
 */
export async function findPPInsideR1S1Symbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  // `now` is the end of the PP session (P-day start). Same classify path as P VOL-C.
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const result = await findInsideR1S1ForSession(candidates, startTime, endTime, onProgress);
  if (result.momAFromVolCIncluded) {
    const map = new Map<string, boolean | null>();
    for (const [key, outcome] of result.outcomes) {
      map.set(key, result.momAFromVolCIncluded.has(key) ? true : outcome !== null ? false : null);
    }
    savePreviousPPVolCMomAResults(startTime, map);
  }
  if (result.momBFromVolCIncluded) {
    const map = new Map<string, boolean | null>();
    for (const [key, outcome] of result.outcomes) {
      map.set(key, result.momBFromVolCIncluded.has(key) ? true : outcome !== null ? false : null);
    }
    savePreviousPPVolCMomBResults(startTime, map);
  }
  return result;
}

export function previousPPInsideR1S1CandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return previousInsideR1S1CandidateCacheKey(sessionStart, candidate);
}

export function loadPreviousPPInsideR1S1Results(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_PP_INSIDE_R1S1_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: unknown }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousPPInsideR1S1Results(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_PP_INSIDE_R1S1_CACHE_KEY, payload);
}


export function previousPPConsolidateBCandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return previous15MTCCandidateCacheKey(sessionStart, candidate);
}

export function loadPreviousPPConsolidateBResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_PP_CONSOLIDATE_B_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: unknown }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousPPConsolidateBResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_PP_CONSOLIDATE_B_CACHE_KEY, payload);
}



export function findPreviousUpexSymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  return findSymbolsForSession(candidates, startTime, endTime, onProgress);
}

export function findPD15MBelowSymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  return findSymbolsForSession(
    candidates,
    startTime,
    endTime,
    onProgress,
    passesPrevious15MBFilter,
  );
}

export function previousUpexCandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return `${sessionStart}|${candidate.source}:${candidate.symbol}:${candidate.bc}:${candidate.referenceFloor ?? ""}:${candidate.extremeLow ?? ""}:${candidate.momentumGuardCeiling ?? ""}:${candidate.momentumGuardR2 ?? ""}`;
}

export function loadPreviousUpexResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_UPEX_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      parsed.sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !parsed.results ||
      typeof parsed.results !== "object"
    ) {
      return new Map();
    }

    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(parsed.results)) {
      if (typeof value === "boolean") {
        results.set(key, value);
      }
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousUpexResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_UPEX_CACHE_KEY, payload);
}

export function findPD15MBelowTCSymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  return findSymbolsForSession(
    candidates,
    startTime,
    endTime,
    onProgress,
    passesPD15MBelowTCFilter,
  );
}

export function previous15MTCCandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return `${sessionStart}|${candidate.source}:${candidate.symbol}:${candidate.bc}:${candidate.floor}:${candidate.s2}:${candidate.extremeHigh ?? ""}`;
}

export function loadPD15MTCBelowResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_TC_B_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      parsed.sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !parsed.results ||
      typeof parsed.results !== "object"
    ) {
      return new Map();
    }

    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(parsed.results)) {
      if (typeof value === "boolean") {
        results.set(key, value);
      }
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePD15MBelowTCResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_TC_B_CACHE_KEY, payload);
}

/**
 * MOMENTUM-B: the same previous-session Pivot-Ceiling reference and Extreme High checks as
 * CONSOLIDATE-B, but WITHOUT the PL/S1 floor or S2 checks.
 * Has its own results cache so it never mixes with CONSOLIDATE-B's.
 */
export function findPD15MMomentumBelowSymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now()
): Promise<PreviousUpexScanResults> {
  return findPD15MBelowTCSymbols(
    candidates.map((candidate) => ({ ...candidate, floor: undefined })),
    onProgress,
    now,
  );
}

export function previous15MMomentumCandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return `${sessionStart}|${candidate.source}:${candidate.symbol}:${candidate.bc}:${candidate.extremeHigh ?? ""}:${candidate.momentumGuardFloor ?? ""}:${candidate.momentumGuardS2 ?? ""}`;
}

export function loadPD15MMomentumBelowResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_MOMENTUM_B_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      parsed.sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !parsed.results ||
      typeof parsed.results !== "object"
    ) {
      return new Map();
    }

    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(parsed.results)) {
      if (typeof value === "boolean") {
        results.set(key, value);
      }
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePD15MMomentumBelowResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_MOMENTUM_B_CACHE_KEY, payload);
}

/**
 * INSIDE-R1S1 / P-VOLATILE-R1S1 / PP-VOLATILE-R1S1 — previous session stays
 * inside max(R1, PH) … min(S1, PL) using the **same reference-candle logic as CON**.
 *
 * Levels (fixed for the session):
 *   floor   = min(S1, PL)   — wick-span on this line sets the floor reference
 *   ceiling = max(R1, PH)   — wick-span on this line sets the ceiling reference
 *
 * 1. Full-session refs:
 *    - refFloorLow    = min low  among candles with low ≤ floor ≤ high
 *    - refCeilingHigh = max high among candles with low ≤ ceiling ≤ high
 * 2. Fail (whole candle beyond the *reference wick*, same as CON):
 *    - body high < floor AND body high < refFloorLow  (or no floor ref but candle fully below floor)
 *    - body low > ceiling AND body low > refCeilingHigh (or no ceiling ref but candle fully above ceiling)
 *
 * A soft wick through the level that still leaves high ≥ refFloorLow (or low ≤ refCeilingHigh)
 * does **not** fail — that is the CON reference relaxation.
 *
 * Returns null when there are no usable completed candles.
 */
export function completedInsideSessionCandles(
  candles: OHLC[],
  startTime: number,
  now: number,
): OHLC[] {
  return candles
    .filter(
      (candle) =>
        Number.isFinite(candle.openTime) &&
        candle.openTime >= startTime &&
        candle.openTime + CANDLE_INTERVAL_MS <= now &&
        Number.isFinite(candle.open) &&
        Number.isFinite(candle.close) &&
        Number.isFinite(candle.low) &&
        Number.isFinite(candle.high),
    )
    .sort((a, b) => a.openTime - b.openTime);
}

/**
 * Raw floor-side check for the VOL-C band rule. A VOL-A result additionally
 * requires the ceiling-side rule to fail.
 */
export function passesVolAFilter(
  candles: OHLC[],
  floor: number,
  startTime: number,
  now: number,
): boolean | null {
  if (!Number.isFinite(floor)) return null;

  const completed = completedInsideSessionCandles(candles, startTime, now);
  if (completed.length === 0) return null;

  // Full-session floor ref: min low among wick-spanning floor (min S1/PL).
  let refFloorLow: number | null = null;
  for (const candle of completed) {
    if (candle.low <= floor && candle.high >= floor) {
      if (refFloorLow === null || candle.low < refFloorLow) refFloorLow = candle.low;
    }
  }

  let sawBelowFloor = false;
  for (const candle of completed) {
    // Candle BODY fully below floor line → test against session floor reference
    // (the reference candle itself is chosen by wick range).
    const bodyHigh = Math.max(candle.open, candle.close);
    if (bodyHigh < floor) {
      sawBelowFloor = true;
      if (refFloorLow !== null && bodyHigh < refFloorLow) return false;
    }
  }

  if (refFloorLow === null && sawBelowFloor) return false;
  return true;
}

/**
 * Raw ceiling-side check for the VOL-C band rule. A VOL-B result additionally
 * requires the floor-side rule to fail.
 */
export function passesVolBFilter(
  candles: OHLC[],
  ceiling: number,
  startTime: number,
  now: number,
): boolean | null {
  if (!Number.isFinite(ceiling)) return null;

  const completed = completedInsideSessionCandles(candles, startTime, now);
  if (completed.length === 0) return null;

  // Full-session ceiling ref: max high among wick-spanning ceiling (max R1/PH).
  let refCeilingHigh: number | null = null;
  for (const candle of completed) {
    if (candle.low <= ceiling && candle.high >= ceiling) {
      if (refCeilingHigh === null || candle.high > refCeilingHigh) {
        refCeilingHigh = candle.high;
      }
    }
  }

  let sawAboveCeiling = false;
  for (const candle of completed) {
    // Candle BODY above ceiling line → test against session ceiling reference (reference chosen by wick range).
    if (Math.min(candle.open, candle.close) > ceiling) {
      sawAboveCeiling = true;
      if (refCeilingHigh !== null && Math.min(candle.open, candle.close) > refCeilingHigh) return false;
    }
  }

  if (refCeilingHigh === null && sawAboveCeiling) return false;
  return true;
}

export function passesInsideR1S1Filter(
  candles: OHLC[],
  floor: number,
  ceiling: number,
  startTime: number,
  now: number,
  r2?: number,
  s2?: number,
  pivotA?: number,
  pivotB?: number,
): boolean | null {
  if (!Number.isFinite(floor) || !Number.isFinite(ceiling)) return null;
  if (floor > ceiling) return null;

  const a = passesVolAFilter(candles, floor, startTime, now);
  const b = passesVolBFilter(candles, ceiling, startTime, now);
  if (a === null || b === null) return null;
  if (!a || !b) return false;

  const completed = completedInsideSessionCandles(candles, startTime, now);
  if (Number.isFinite(r2) && completed.some((candle) => candle.high >= r2!)) return false;
  if (Number.isFinite(s2) && completed.some((candle) => candle.low <= s2!)) return false;

  if (pivotA !== undefined && Number.isFinite(pivotA)) {
    const conAFloorFailure = explainUpexFailure(
      candles, pivotA, startTime, now, undefined, undefined, undefined,
    );
    if (conAFloorFailure === null) {
      // CON-A/MOM-A Floor rule (Pivot Reference Candle rule) passed → VOL-C fails
      return false;
    }
  }

  if (pivotB !== undefined && Number.isFinite(pivotB)) {
    const conBCeilingFailure = explainPD15MBelowTCFailure(
      candles, pivotB, startTime, now, undefined, undefined, undefined,
    );
    if (conBCeilingFailure === null) {
      // CON-B/MOM-B Ceiling rule (Pivot Reference Candle rule) passed → VOL-C fails
      return false;
    }
  }

  return true;
}

/**
 * VOL-A requires its floor rule to pass and, when supplied, CON-A's Pivot-floor
 * rule to fail. It does not require the opposite R1/PH ceiling check to fail.
 */
export function passesVolAExclusiveFilter(
  candles: OHLC[],
  floor: number,
  _ceiling: number,
  startTime: number,
  now: number,
  pivot?: number,
): boolean | null {
  if (!Number.isFinite(floor)) {
    return null;
  }
  const floorPass = passesVolAFilter(candles, floor, startTime, now);
  if (floorPass === false) return false;
  if (floorPass === true) {
    if (pivot !== undefined && Number.isFinite(pivot)) {
      const conAFloorFailure = explainUpexFailure(
        candles, pivot, startTime, now, undefined, undefined, undefined,
      );
      if (conAFloorFailure === null) {
        // CON-A/MOM-A Floor rule (Pivot Reference Candle rule) passed → VOL-A fails
        return false;
      }
    }
    return true;
  }
  return null;
}

/**
 * Candle1 Reference Check Rule — applied to a session that has already passed
 * the VOL-A base condition (floor passes and CON-A's Pivot-floor rule fails).
 *
 * Candle 1 = first completed 15m candle of the session (by openTime).
 *
 * Sub-classification:
 *   "volA" → base passes AND at least one subsequent candle's body
 *            (max(open,close)) is fully below Candle 1 Low.
 *            (Volatility breakdown confirmed.) An R2 wick does NOT decide.
 *   "momA" → base passes BUT no later body is below Candle 1 Low. (Floor-pivot
 *            reference is discarded; Candle 1 Low is the effective floor
 *            reference — reclassified as MOM-A.)
 *   false  → VOL-A base condition fails.
 *   null   → insufficient data (no completed candles).
 */
export function classifyVolAByCandle1Rule(
  candles: OHLC[],
  floor: number,
  ceiling: number,
  startTime: number,
  now: number,
  pivot?: number,
  r2?: number,
): "volA" | "momA" | false | null {
  const base = passesVolAExclusiveFilter(candles, floor, ceiling, startTime, now, pivot);
  if (base !== true) return base; // false or null

  const completed = completedInsideSessionCandles(candles, startTime, now);
  if (completed.length === 0) return null;

  // An R2 wick qualifies both VOL-A and MOM-A, so it never decides on its own;
  // the Candle1 Reference Check below is the sole VOL-A vs MOM-A discriminator.
  void r2;

  // Candle 1 = first completed candle (completedInsideSessionCandles sorts by openTime).
  const candle1Low = completed[0].low;

  // Candle1 Reference Check: does any subsequent candle's body break below Candle 1 Low?
  const hasBodyBelowCandle1Low = completed
    .slice(1)
    .some((c) => Math.max(c.open, c.close) < candle1Low);

  return hasBodyBelowCandle1Low ? "volA" : "momA";
}

/**
 * VOL-B requires its ceiling rule to pass, either a failed CON-B S1/PL
 * reference-floor rule or an S2 wick, and (when supplied) a failed CON-B
 * Pivot-ceiling rule.
 */
export function passesVolBExclusiveFilter(
  candles: OHLC[],
  floor: number,
  ceiling: number,
  startTime: number,
  now: number,
  pivot?: number,
  s2?: number,
): boolean | null {
  if (!Number.isFinite(ceiling)) {
    return null;
  }
  const completed = completedInsideSessionCandles(candles, startTime, now);
  if (completed.length === 0) return null;

  const floorPass = Number.isFinite(floor)
    ? passesVolAFilter(candles, floor, startTime, now)
    : null;
  const s2Wick = s2 !== undefined && Number.isFinite(s2)
    ? findWickReachingLevel(candles, startTime, now, s2, "atOrBelow") !== null
    : false;
  if (!s2Wick && floorPass !== false) return floorPass === true ? false : null;

  const ceilingPass = passesVolBFilter(candles, ceiling, startTime, now);
  if (ceilingPass === false) return false;
  if (ceilingPass === true) {
    if (pivot !== undefined && Number.isFinite(pivot)) {
      const conBCeilingFailure = explainPD15MBelowTCFailure(
        candles, pivot, startTime, now, undefined, undefined, undefined,
      );
      if (conBCeilingFailure === null) {
        // CON-B Ceiling rule (Pivot Reference Candle rule) passed → VOL-B fails
        return false;
      }
    }
    return true;
  }
  return null;
}

/**
 * Candle1 Reference Check Rule — applied to a session that has already passed
 * the VOL-B base condition (ceiling passes, the CON-B floor-failure/S2 gate
 * passes, and CON-B's Pivot-ceiling rule fails).
 *
 * Candle 1 = first completed 15m candle of the session (by openTime).
 *
 * Sub-classification:
 *   "volB" → base passes AND at least one subsequent candle's body
 *            (min(open,close)) is fully above Candle 1 High.
 *            (Volatility breakout confirmed.)
 *   "momB" → base passes BUT no subsequent candle body clears Candle 1 High.
 *            (Ceiling-pivot reference is discarded; Candle 1 High is the
 *            effective ceiling reference — reclassified as MOM-B.)
 *   false  → VOL-B base condition fails.
 *   null   → insufficient data (no completed candles).
 */
export function classifyVolBByCandle1Rule(
  candles: OHLC[],
  floor: number,
  ceiling: number,
  startTime: number,
  now: number,
  pivot?: number,
  s2?: number,
): "volB" | "momB" | false | null {
  const base = passesVolBExclusiveFilter(candles, floor, ceiling, startTime, now, pivot, s2);
  if (base !== true) return base; // false or null

  const completed = completedInsideSessionCandles(candles, startTime, now);
  if (completed.length === 0) return null;

  // Candle 1 = first completed candle (completedInsideSessionCandles sorts by openTime).
  const candle1High = completed[0].high;

  // Candle1 Reference Check: does any subsequent candle's body clear Candle 1 High?
  const hasBodyAboveCandle1High = completed
    .slice(1)
    .some((c) => Math.min(c.open, c.close) > candle1High);

  // S2 can satisfy VOL-B's floor-or-S2 eligibility gate, but Candle 1 still
  // distinguishes VOL-B from its MOM-B reclassification.
  return hasBodyAboveCandle1High ? "volB" : "momB";
}

/** Why INSIDE / P-VOLATILE failed under CON-style reference rules. */
export type InsideR1S1Failure = {
  candleNumber: number;
  openTime: number;
  high: number;
  low: number;
  /** max(open, close) of the failing candle — the floor side is body-based. */
  bodyHigh?: number;
  /** min(open, close) of the failing candle — the ceiling side is body-based. */
  bodyLow?: number;
  brokeCeiling: boolean;
  brokeFloor: boolean;
  floor: number;
  ceiling: number;
  refFloorLow: number | null;
  refCeilingHigh: number | null;
};

/**
 * Candle1 Reference Check Rule for VOL-C (both floor + ceiling band held).
 *
 * Candle 1 = first completed 15m of the session.
 *
 * After the VOL-C base band passes:
 *   "conCB" → later body fully below Candle 1 Low, and none fully above Candle 1 High
 *   "conCA" → later body fully above Candle 1 High, and none fully below Candle 1 Low
 *   "volC" → neither side, or both sides broke (keep VOL-C)
 *
 * One-sided Candle1 breaks reclassify to CON (not MOM), for both P- and PP- paths.
 */
export function classifyVolCByCandle1Rule(
  candles: OHLC[],
  floor: number,
  ceiling: number,
  startTime: number,
  now: number,
  r2?: number,
  s2?: number,
  pivotA?: number,
  pivotB?: number,
): "volC" | "conCA" | "conCB" | false | null {
  const base = passesInsideR1S1Filter(
    candles, floor, ceiling, startTime, now, r2, s2, pivotA, pivotB,
  );
  if (base !== true) return base === null ? null : false;

  const completed = completedInsideSessionCandles(candles, startTime, now);
  if (completed.length === 0) return null;
  // No subsequent candle → cannot reclassify; keep VOL-C.
  if (completed.length === 1) return "volC";

  const candle1Low = completed[0].low;
  const candle1High = completed[0].high;
  const later = completed.slice(1);

  const bodyBelowCandle1Low = later.some(
    (c) => Math.max(c.open, c.close) < candle1Low,
  );
  const bodyAboveCandle1High = later.some(
    (c) => Math.min(c.open, c.close) > candle1High,
  );

  // One-sided only → CON-CA / CON-CB (distinct from normal CON-A / CON-B):
  //   CON-CB = later body fully below Candle 1 Low, none fully above Candle 1 High
  //   CON-CA = later body fully above Candle 1 High, none fully below Candle 1 Low
  // If both sides break (or neither), keep VOL-C.
  if (bodyBelowCandle1Low && !bodyAboveCandle1High) return "conCB";
  if (bodyAboveCandle1High && !bodyBelowCandle1Low) return "conCA";
  return "volC";
}


export function explainInsideR1S1Failure(
  candles: OHLC[],
  floor: number,
  ceiling: number,
  startTime: number,
  now: number,
): InsideR1S1Failure | null {
  if (!Number.isFinite(floor) || !Number.isFinite(ceiling) || floor > ceiling) return null;
  const completed = completedInsideSessionCandles(candles, startTime, now);
  if (completed.length === 0) return null;

  let refFloorLow: number | null = null;
  for (const candle of completed) {
    if (candle.low <= floor && candle.high >= floor) {
      if (refFloorLow === null || candle.low < refFloorLow) refFloorLow = candle.low;
    }
  }
  let refCeilingHigh: number | null = null;
  for (const candle of completed) {
    if (candle.low <= ceiling && candle.high >= ceiling) {
      if (refCeilingHigh === null || candle.high > refCeilingHigh) {
        refCeilingHigh = candle.high;
      }
    }
  }

  let firstBelow: OHLC | null = null;
  let firstAbove: OHLC | null = null;

  for (const candle of completed) {
    const bodyHigh = Math.max(candle.open, candle.close);
    if (bodyHigh < floor) {
      if (!firstBelow) firstBelow = candle;
      if (
        (refFloorLow !== null && bodyHigh < refFloorLow) ||
        refFloorLow === null
      ) {
        return {
          candleNumber: Math.floor((candle.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
          openTime: candle.openTime,
          high: candle.high,
          low: candle.low,
          bodyHigh,
          brokeCeiling: false,
          brokeFloor: true,
          floor,
          ceiling,
          refFloorLow,
          refCeilingHigh,
        };
      }
    }
    if (Math.min(candle.open, candle.close) > ceiling) {
      if (!firstAbove) firstAbove = candle;
      if (
        (refCeilingHigh !== null && Math.min(candle.open, candle.close) > refCeilingHigh) ||
        refCeilingHigh === null
      ) {
        return {
          candleNumber: Math.floor((candle.openTime - startTime) / CANDLE_INTERVAL_MS) + 1,
          openTime: candle.openTime,
          high: candle.high,
          low: candle.low,
          bodyLow: Math.min(candle.open, candle.close),
          brokeCeiling: true,
          brokeFloor: false,
          floor,
          ceiling,
          refFloorLow,
          refCeilingHigh,
        };
      }
    }
  }

  // passesInside would have returned true; no failure to explain.
  return null;
}

export function formatInsideR1S1FailureNote(f: InsideR1S1Failure): string {
  const parts: string[] = [];
  if (f.brokeFloor) {
    if (f.refFloorLow === null) {
      parts.push(
        `body high ${f.bodyHigh ?? f.high} fully below floor min(S1,PL) ${f.floor} (no floor reference candle in session)`,
      );
    } else {
      parts.push(
        `body high ${f.bodyHigh ?? f.high} below floor min(S1,PL) ${f.floor} under low-wick reference ${f.refFloorLow}`,
      );
    }
  }
  if (f.brokeCeiling) {
    if (f.refCeilingHigh === null) {
      parts.push(
        `body low ${f.bodyLow ?? f.low} fully above ceiling max(R1,PH) ${f.ceiling} (no ceiling reference candle in session)`,
      );
    } else {
      parts.push(
        `body low ${f.bodyLow ?? f.low} above ceiling max(R1,PH) ${f.ceiling} over high-wick reference ${f.refCeilingHigh}`,
      );
    }
  }
  return (
    `P-VOLATILE-R1S1 FAIL: candle #${f.candleNumber} — ` + parts.join("; ") + `.`
  );
}

/**
 * Batch scan for INSIDE-R1S1. Candidates must carry floor + ceiling
 * (getPrevious15MBFloor / getPrevious15MACeiling). `candidate.bc` is unused
 * for the pass rule but still required by UpexCandidate.
 */
export async function findInsideR1S1Symbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now(),
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const result = await findInsideR1S1ForSession(candidates, startTime, endTime, onProgress);
  // Persist Candle1 reclassifications from VOL-C → CON-CA / CON-CB (legacy VolCMom cache keys).
  if (result.momAFromVolCIncluded) {
    const map = new Map<string, boolean | null>();
    for (const [key, outcome] of result.outcomes) {
      map.set(key, result.momAFromVolCIncluded.has(key) ? true : outcome !== null ? false : null);
    }
    savePreviousVolCMomAResults(startTime, map);
  }
  if (result.momBFromVolCIncluded) {
    const map = new Map<string, boolean | null>();
    for (const [key, outcome] of result.outcomes) {
      map.set(key, result.momBFromVolCIncluded.has(key) ? true : outcome !== null ? false : null);
    }
    savePreviousVolCMomBResults(startTime, map);
  }
  return result;
}

async function findInsideR1S1ForSession(
  candidates: UpexCandidate[],
  startTime: number,
  endTime: number,
  onProgress?: (done: number, total: number) => void,
): Promise<PreviousUpexScanResults> {
  const included = new Set<string>();
  const outcomes = new Map<string, boolean | null>();
  const momAFromVolCIncluded = new Set<string>();
  const momBFromVolCIncluded = new Set<string>();
  let unavailable = 0;

  for (let offset = 0; offset < candidates.length; offset += MAX_CONCURRENT_REQUESTS) {
    const batch = candidates.slice(offset, offset + MAX_CONCURRENT_REQUESTS);
    const results = await Promise.all(
      batch.map(async (candidate) => {
        const floor = candidate.floor;
        const ceiling = candidate.ceiling;
        if (floor === undefined || ceiling === undefined) {
          return { candidate, classification: null as "volC" | "conCA" | "conCB" | false | null };
        }
        const candles = await fetchUpexCandles(candidate, startTime, endTime);
        if (!candles) return { candidate, classification: null as "volC" | "conCA" | "conCB" | false | null };
        return {
          candidate,
          classification: classifyVolCByCandle1Rule(
            candles,
            floor,
            ceiling,
            startTime,
            endTime,
            candidate.r2,
            candidate.s2,
            candidate.referenceFloor ?? candidate.bc,
            candidate.conBPivot,
          ),
        };
      }),
    );

    for (const { candidate, classification } of results) {
      const symbolKey = `${candidate.source}:${candidate.symbol}`;
      if (classification === "volC") {
        outcomes.set(symbolKey, true);
        included.add(symbolKey);
      } else if (classification === "conCA") {
        outcomes.set(symbolKey, false);
        momAFromVolCIncluded.add(symbolKey); // CON-CA from VOL-C (cache key legacy name)
      } else if (classification === "conCB") {
        outcomes.set(symbolKey, false);
        momBFromVolCIncluded.add(symbolKey); // CON-CB from VOL-C (cache key legacy name)
      } else {
        outcomes.set(symbolKey, classification); // false or null
        if (classification === null) unavailable++;
      }
    }
    onProgress?.(Math.min(offset + batch.length, candidates.length), candidates.length);
  }

  return { included, unavailable, outcomes, momAFromVolCIncluded, momBFromVolCIncluded };
}

export function previousInsideR1S1CandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return `${sessionStart}|${candidate.source}:${candidate.symbol}:${candidate.floor}:${candidate.ceiling}:${candidate.r2 ?? ""}:${candidate.s2 ?? ""}:${candidate.referenceFloor ?? candidate.bc ?? ""}:${candidate.conBPivot ?? ""}`;
}

export function loadPreviousInsideR1S1Results(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_INSIDE_R1S1_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: number }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousInsideR1S1Results(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_INSIDE_R1S1_CACHE_KEY, payload);
}

export function previousVolACandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return `${sessionStart}|${candidate.source}:${candidate.symbol}:${candidate.floor}:${candidate.bc}:${candidate.r2 ?? ""}`;
}

export function loadPreviousVolAResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_VOL_A_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: number }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousVolAResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_VOL_A_CACHE_KEY, payload);
}

export async function findVolASymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now(),
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const result = await findVolAForSession(candidates, startTime, endTime, onProgress);
  // Side-effect: persist the Candle1 Reference Check MOM-A subset to its own cache.
  if (result.momAFromVolAIncluded) {
    const momAMap = new Map<string, boolean | null>();
    for (const [key, outcome] of result.outcomes) {
      momAMap.set(key, result.momAFromVolAIncluded.has(key) ? true : outcome !== null ? false : null);
    }
    savePreviousVolAMomAResults(startTime, momAMap);
  }
  saveR2VolAResults(PREVIOUS_15M_VOL_A_R2_CACHE_KEY, startTime, result);
  return result;
}

function loadR2VolAResults(cacheKey: string, sessionStart: number): Map<string, boolean> {
  try {
    const parsed = JSON.parse(localStorage.getItem(cacheKey) ?? "null") as {
      sessionStart?: number;
      results?: Record<string, unknown>;
    } | null;
    if (parsed?.sessionStart !== sessionStart || !parsed.results) return new Map();
    return new Map(
      Object.entries(parsed.results).filter((entry): entry is [string, boolean] =>
        typeof entry[1] === "boolean",
      ),
    );
  } catch {
    return new Map();
  }
}

function saveR2VolAResults(
  cacheKey: string,
  sessionStart: number,
  result: PreviousUpexScanResults,
): void {
  const merged = loadR2VolAResults(cacheKey, sessionStart);
  for (const [symbolKey] of result.outcomes) {
    merged.set(symbolKey, result.r2VolAIncluded?.has(symbolKey) === true);
  }
  safeSetItem(cacheKey, JSON.stringify({ sessionStart, results: Object.fromEntries(merged) }));
}

export function loadPreviousVolAR2Results(sessionStart: number): Map<string, boolean> {
  return loadR2VolAResults(PREVIOUS_15M_VOL_A_R2_CACHE_KEY, sessionStart);
}

async function findVolAForSession(
  candidates: UpexCandidate[],
  startTime: number,
  endTime: number,
  onProgress?: (done: number, total: number) => void,
): Promise<PreviousUpexScanResults> {
  const included = new Set<string>();
  const momAFromVolAIncluded = new Set<string>();
  const r2VolAIncluded = new Set<string>();
  const outcomes = new Map<string, boolean | null>();
  let unavailable = 0;

  for (let offset = 0; offset < candidates.length; offset += MAX_CONCURRENT_REQUESTS) {
    const batch = candidates.slice(offset, offset + MAX_CONCURRENT_REQUESTS);
    const results = await Promise.all(
      batch.map(async (candidate) => {
        const floor = candidate.floor;
        if (floor === undefined) {
          return { candidate, classification: null as "volA" | "momA" | false | null };
        }
        const candles = await fetchUpexCandles(candidate, startTime, endTime);
        if (!candles) return { candidate, classification: null as "volA" | "momA" | false | null };
        const classification = classifyVolAByCandle1Rule(
          candles, floor, candidate.ceiling ?? Number.NaN, startTime, endTime, candidate.bc, candidate.r2,
        );
        const r2Touched =
          Number.isFinite(candidate.r2) &&
          completedInsideSessionCandles(candles, startTime, endTime).some(
            (c) => c.high >= candidate.r2! || c.low >= candidate.r2!,
          );
        return {
          candidate,
          classification,
          r2VolA: classification === "volA" && r2Touched,
        };
      }),
    );

    for (const { candidate, classification, r2VolA } of results) {
      const symbolKey = `${candidate.source}:${candidate.symbol}`;
      if (classification === "volA") {
        outcomes.set(symbolKey, true);
        included.add(symbolKey);
        if (r2VolA) r2VolAIncluded.add(symbolKey);
      } else if (classification === "momA") {
        outcomes.set(symbolKey, false);
        momAFromVolAIncluded.add(symbolKey);
      } else {
        outcomes.set(symbolKey, classification); // false or null
        if (classification === null) unavailable++;
      }
    }
    onProgress?.(Math.min(offset + batch.length, candidates.length), candidates.length);
  }

  return { included, unavailable, outcomes, momAFromVolAIncluded, r2VolAIncluded };
}

// ── Candle1 Reference Check Rule: MOM-A-from-VOL-A caches ───────────────────

export function loadPreviousVolAMomAResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_VOL_A_MOMA_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: number }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousVolAMomAResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const existing = loadPreviousVolAMomAResults(sessionStart);
  for (const [k, v] of results) {
    existing.set(k, v);
  }
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...existing].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_VOL_A_MOMA_CACHE_KEY, payload);
}

export function loadPreviousPPVolAMomAResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_PP_VOL_A_MOMA_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: number }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousPPVolAMomAResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const existing = loadPreviousPPVolAMomAResults(sessionStart);
  for (const [k, v] of results) {
    existing.set(k, v);
  }
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...existing].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_PP_VOL_A_MOMA_CACHE_KEY, payload);
}

export function previousVolBCandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  // VOL-B depends on both its CON-B Pivot ceiling reference and the floor/S2 gate.
  return `${sessionStart}|${candidate.source}:${candidate.symbol}:${candidate.ceiling}:${candidate.floor ?? ""}:${candidate.s2 ?? ""}:${candidate.bc ?? ""}`;
}

function loadS2VolBResults(cacheKey: string, sessionStart: number): Map<string, boolean> {
  try {
    const parsed = JSON.parse(localStorage.getItem(cacheKey) ?? "null") as {
      sessionStart?: number;
      results?: Record<string, unknown>;
    } | null;
    if (parsed?.sessionStart !== sessionStart || !parsed.results) return new Map();
    return new Map(
      Object.entries(parsed.results).filter((entry): entry is [string, boolean] =>
        typeof entry[1] === "boolean",
      ),
    );
  } catch {
    return new Map();
  }
}

function saveS2VolBResults(
  cacheKey: string,
  sessionStart: number,
  result: PreviousUpexScanResults,
): void {
  const merged = loadS2VolBResults(cacheKey, sessionStart);
  for (const [symbolKey] of result.outcomes) {
    merged.set(symbolKey, result.s2VolBIncluded?.has(symbolKey) === true);
  }
  safeSetItem(cacheKey, JSON.stringify({ sessionStart, results: Object.fromEntries(merged) }));
}

export function loadPreviousVolBS2Results(sessionStart: number): Map<string, boolean> {
  return loadS2VolBResults(PREVIOUS_15M_VOL_B_S2_CACHE_KEY, sessionStart);
}

export function loadPreviousPPVolBS2Results(sessionStart: number): Map<string, boolean> {
  return loadS2VolBResults(PREVIOUS_15M_PP_VOL_B_S2_CACHE_KEY, sessionStart);
}

export function loadPreviousVolBResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_VOL_B_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: number }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousVolBResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_VOL_B_CACHE_KEY, payload);
}

export async function findVolBSymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now(),
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const result = await findVolBForSession(candidates, startTime, endTime, onProgress);
  // Side-effect: persist the Candle1 Reference Check MOM-B subset to its own cache.
  if (result.momBFromVolBIncluded) {
    const momBMap = new Map<string, boolean | null>();
    for (const [key, outcome] of result.outcomes) {
      momBMap.set(key, result.momBFromVolBIncluded.has(key) ? true : outcome !== null ? false : null);
    }
    savePreviousVolBMomBResults(startTime, momBMap);
  }
  saveS2VolBResults(PREVIOUS_15M_VOL_B_S2_CACHE_KEY, startTime, result);
  return result;
}

async function findVolBForSession(
  candidates: UpexCandidate[],
  startTime: number,
  endTime: number,
  onProgress?: (done: number, total: number) => void,
): Promise<PreviousUpexScanResults> {
  const included = new Set<string>();
  const momBFromVolBIncluded = new Set<string>();
  const s2VolBIncluded = new Set<string>();
  const outcomes = new Map<string, boolean | null>();
  let unavailable = 0;

  for (let offset = 0; offset < candidates.length; offset += MAX_CONCURRENT_REQUESTS) {
    const batch = candidates.slice(offset, offset + MAX_CONCURRENT_REQUESTS);
    const results = await Promise.all(
      batch.map(async (candidate) => {
        const ceiling = candidate.ceiling;
        if (ceiling === undefined) {
          return { candidate, classification: null as "volB" | "momB" | false | null, s2VolB: false };
        }
        const candles = await fetchUpexCandles(candidate, startTime, endTime);
        if (!candles) return { candidate, classification: null as "volB" | "momB" | false | null, s2VolB: false };
        const classification = classifyVolBByCandle1Rule(
          candles, candidate.floor ?? Number.NaN, ceiling, startTime, endTime, candidate.bc, candidate.s2,
        );
        const s2VolB =
          classification === "volB" &&
          candidate.s2 !== undefined &&
          findWickReachingLevel(candles, startTime, endTime, candidate.s2, "atOrBelow") !== null;
        return {
          candidate,
          classification,
          s2VolB,
        };
      }),
    );

    for (const { candidate, classification, s2VolB } of results) {
      const symbolKey = `${candidate.source}:${candidate.symbol}`;
      if (classification === "volB") {
        outcomes.set(symbolKey, true);
        included.add(symbolKey);
        if (s2VolB) s2VolBIncluded.add(symbolKey);
      } else if (classification === "momB") {
        outcomes.set(symbolKey, false);
        momBFromVolBIncluded.add(symbolKey);
      } else {
        outcomes.set(symbolKey, classification); // false or null
        if (classification === null) unavailable++;
      }
    }
    onProgress?.(Math.min(offset + batch.length, candidates.length), candidates.length);
  }

  return { included, unavailable, outcomes, momBFromVolBIncluded, s2VolBIncluded };
}

// ── Candle1 Reference Check Rule: MOM-B-from-VOL-B caches ───────────────────


// ── Candle1 Reference Check Rule: CON-CA/CON-CB from VOL-C ───────────────────

function loadVolCMomResults(cacheKey: string, sessionStart: number): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: unknown }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

function saveVolCMomResults(
  cacheKey: string,
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const existing = loadVolCMomResults(cacheKey, sessionStart);
  for (const [k, v] of results) existing.set(k, v);
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...existing].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(cacheKey, payload);
}

export function loadPreviousVolCMomAResults(sessionStart: number): Map<string, boolean | null> {
  return loadVolCMomResults(PREVIOUS_15M_VOL_C_MOMA_CACHE_KEY, sessionStart);
}
export function savePreviousVolCMomAResults(sessionStart: number, results: Map<string, boolean | null>): void {
  saveVolCMomResults(PREVIOUS_15M_VOL_C_MOMA_CACHE_KEY, sessionStart, results);
}
export function loadPreviousPPVolCMomAResults(sessionStart: number): Map<string, boolean | null> {
  return loadVolCMomResults(PREVIOUS_15M_PP_VOL_C_MOMA_CACHE_KEY, sessionStart);
}
export function savePreviousPPVolCMomAResults(sessionStart: number, results: Map<string, boolean | null>): void {
  saveVolCMomResults(PREVIOUS_15M_PP_VOL_C_MOMA_CACHE_KEY, sessionStart, results);
}
export function loadPreviousVolCMomBResults(sessionStart: number): Map<string, boolean | null> {
  return loadVolCMomResults(PREVIOUS_15M_VOL_C_MOMB_CACHE_KEY, sessionStart);
}
export function savePreviousVolCMomBResults(sessionStart: number, results: Map<string, boolean | null>): void {
  saveVolCMomResults(PREVIOUS_15M_VOL_C_MOMB_CACHE_KEY, sessionStart, results);
}
export function loadPreviousPPVolCMomBResults(sessionStart: number): Map<string, boolean | null> {
  return loadVolCMomResults(PREVIOUS_15M_PP_VOL_C_MOMB_CACHE_KEY, sessionStart);
}
export function savePreviousPPVolCMomBResults(sessionStart: number, results: Map<string, boolean | null>): void {
  saveVolCMomResults(PREVIOUS_15M_PP_VOL_C_MOMB_CACHE_KEY, sessionStart, results);
}

export function loadPreviousVolBMomBResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_VOL_B_MOMB_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: number }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousVolBMomBResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const existing = loadPreviousVolBMomBResults(sessionStart);
  for (const [k, v] of results) {
    existing.set(k, v);
  }
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...existing].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_VOL_B_MOMB_CACHE_KEY, payload);
}

export function loadPreviousPPVolBMomBResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_PP_VOL_B_MOMB_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: number }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousPPVolBMomBResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const existing = loadPreviousPPVolBMomBResults(sessionStart);
  for (const [k, v] of results) {
    existing.set(k, v);
  }
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...existing].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_PP_VOL_B_MOMB_CACHE_KEY, payload);
}

export function previousPPVolACandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return previousVolACandidateCacheKey(sessionStart, candidate);
}

export function loadPreviousPPVolAResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_PP_VOL_A_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: number }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousPPVolAResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_PP_VOL_A_CACHE_KEY, payload);
}

export async function findPPVolASymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now(),
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const result = await findVolAForSession(candidates, startTime, endTime, onProgress);
  // Side-effect: persist the PP Candle1 Reference Check MOM-A subset.
  if (result.momAFromVolAIncluded) {
    const momAMap = new Map<string, boolean | null>();
    for (const [key, outcome] of result.outcomes) {
      momAMap.set(key, result.momAFromVolAIncluded.has(key) ? true : outcome !== null ? false : null);
    }
    savePreviousPPVolAMomAResults(startTime, momAMap);
  }
  saveR2VolAResults(PREVIOUS_15M_PP_VOL_A_R2_CACHE_KEY, startTime, result);
  return result;
}

export function loadPreviousPPVolAR2Results(sessionStart: number): Map<string, boolean> {
  return loadR2VolAResults(PREVIOUS_15M_PP_VOL_A_R2_CACHE_KEY, sessionStart);
}

export function previousPPVolBCandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  // The PP-VOL-B result also depends on the PP-day Pivot reference used by
  // the CON-B ceiling rule; invalidate cached outcomes when that value changes.
  return `${previousVolBCandidateCacheKey(sessionStart, candidate)}:${candidate.bc}`;
}

export function loadPreviousPPVolBResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_PP_VOL_B_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      (parsed as { sessionStart: number }).sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !(parsed as { results: unknown }).results ||
      typeof (parsed as { results: unknown }).results !== "object"
    ) {
      return new Map();
    }
    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(
      (parsed as { results: Record<string, unknown> }).results,
    )) {
      if (typeof value === "boolean") results.set(key, value);
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePreviousPPVolBResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_PP_VOL_B_CACHE_KEY, payload);
}

export async function findPPVolBSymbols(
  candidates: UpexCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = Date.now(),
): Promise<PreviousUpexScanResults> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const result = await findVolBForSession(candidates, startTime, endTime, onProgress);
  // Side-effect: persist the PP Candle1 Reference Check MOM-B subset.
  if (result.momBFromVolBIncluded) {
    const momBMap = new Map<string, boolean | null>();
    for (const [key, outcome] of result.outcomes) {
      momBMap.set(key, result.momBFromVolBIncluded.has(key) ? true : outcome !== null ? false : null);
    }
    savePreviousPPVolBMomBResults(startTime, momBMap);
  }
  saveS2VolBResults(PREVIOUS_15M_PP_VOL_B_S2_CACHE_KEY, startTime, result);
  return result;
}

export function previous15MBCandidateCacheKey(
  sessionStart: number,
  candidate: UpexCandidate,
): string {
  return `${sessionStart}|${candidate.source}:${candidate.symbol}:${candidate.bc}:${candidate.floor}`;
}

export function loadPrevious15MBResults(
  sessionStart: number,
): Map<string, boolean | null> {
  try {
    const raw = localStorage.getItem(PREVIOUS_15M_B_CACHE_KEY);
    if (!raw) return new Map();
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("sessionStart" in parsed) ||
      parsed.sessionStart !== sessionStart ||
      !("results" in parsed) ||
      !parsed.results ||
      typeof parsed.results !== "object"
    ) {
      return new Map();
    }

    const results = new Map<string, boolean | null>();
    for (const [key, value] of Object.entries(parsed.results)) {
      if (typeof value === "boolean") {
        results.set(key, value);
      }
    }
    return results;
  } catch {
    return new Map();
  }
}

export function savePrevious15MBResults(
  sessionStart: number,
  results: Map<string, boolean | null>,
): void {
  const payload = JSON.stringify({
    sessionStart,
    results: Object.fromEntries(
      [...results].filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
  });
  safeSetItem(PREVIOUS_15M_B_CACHE_KEY, payload);
}

const previousUpexPassCache = new Map<string, Promise<boolean | null>>();
const previous15MBPassCache = new Map<string, Promise<boolean | null>>();
const pd15MBelowTCPassCache = new Map<string, Promise<boolean | null>>();

/** Cache key shared by findPD15MBelowTCPass and the failure-note lookup. */
function pd15MBelowTCKey(candidate: UpexCandidate, startTime: number): string {
  return `${startTime}:${candidate.source}:${candidate.symbol}:${candidate.bc}:${candidate.floor}:${candidate.s2 ?? ""}:${candidate.extremeHigh ?? ""}:${candidate.momentumGuardFloor ?? ""}:${candidate.momentumGuardS2 ?? ""}`;
}

type PD15MBelowTCFailureInfo = NonNullable<ReturnType<typeof explainPD15MBelowTCFailure>>;

/**
 * Why each PD15MBelowTC evaluation last failed (same key as the pass cache),
 * or "noCandles" when the 15m data was unavailable. Read by
 * getPD15MBelowTCFailureNote so the Backtest View cell can say WHY
 * P-CONSOLIDATE-B didn't light up without opening the console.
 */
const pd15MBelowTCFailureCache = new Map<string, PD15MBelowTCFailureInfo | "noCandles">();
const pd15MBelowTCPassInfoCache = new Map<string, PD15MBelowTCPassInfo>();

/** Readable "why it passed" note for a CONSOLIDATE-B / MOMENTUM-B pass (await findPD15MBelowTCPass first). */
export function getPD15MBelowTCPassNote(
  candidate: UpexCandidate,
  now: number,
  tcName = "Pivot",
): { label: string; detail: string } | null {
  const info = pd15MBelowTCPassInfoCache.get(
    pd15MBelowTCKey(candidate, previousUpexSessionStartUtcMs(now)),
  );
  if (!info) return null;
  const parts: string[] = [`${info.candles} candles`];
  parts.push(
    info.excusedAboveTc.length === 0
      ? `no candle fully above ${tcName} ${info.tc}`
      : `candles fully above ${tcName} ${info.tc} only at #${info.excusedAboveTc.join(", #")} (low stayed at or under the ${tcName} Pivot-Ceiling reference wick high)`,
  );
  if (info.floor !== undefined) {
    parts.push(
      info.floorRefCandle === null
        ? `no candle fully below floor ${info.floor}`
        : `floor ${info.floor} touched at #${info.floorRefCandle}, low-wick reference ${info.floorRef}, never broken`,
    );
  }
  if (info.highestHigh !== null && info.lowestLow !== null) {
    parts.push(`session range ${info.lowestLow}–${info.highestHigh}`);
  }
  return { label: `${tcName} ${info.tc}`, detail: parts.join(" · ") };
}

/**
 * Human-readable reason the previous-session CONSOLIDATE-B / MOMENTUM-B check
 * failed for `candidate` (same candidate you passed to findPD15MBelowTCPass —
 * `await` that first). `tcName` labels the ceiling in use ("PDay TC" or
 * "PPDay TC"). Returns null when no failure was recorded (it passed, or the
 * check never ran).
 */
export function getPD15MBelowTCFailureNote(
  candidate: UpexCandidate,
  now: number,
  tcName = "Pivot",
): { label: string; detail: string } | null {
  const failure = pd15MBelowTCFailureCache.get(
    pd15MBelowTCKey(candidate, previousUpexSessionStartUtcMs(now)),
  );
  if (!failure) return null;
  if (failure === "noCandles") {
    return { label: "no 15m data", detail: "Previous-session 15m candles were unavailable, so the check could not run." };
  }
  return formatPD15MBelowTCFailureNote(failure, tcName);
}

/**
 * Human-readable CON-B / MOM-B failure note from an explainPD15MBelowTCFailure
 * result. Shared by the Backtest View cell and Pattern Statistics so both say
 * the same thing. Fail rules compare the candle's whole wick range, not its body.
 */
export function formatPD15MBelowTCFailureNote(
  failure: NonNullable<ReturnType<typeof explainPD15MBelowTCFailure>>,
  tcName = "Pivot",
): { label: string; detail: string } {
  const ist = new Date(Date.parse(failure.openTime) + 19_800_000).toISOString().slice(11, 16);
  const hhmm = `#${failure.candleNumber} (${ist} IST)`;
  const body = `${failure.open}→${failure.close}`;
  const range = `${failure.low}–${failure.high}`;
  switch (failure.rule) {
    case "freshHighAboveTC":
      return {
        label: `Pivot-Ceiling reference: fresh high > ${tcName} · candle #${failure.candleNumber}`,
        detail:
          `${hhmm} candle ${range} (body ${body}) has its body above ${tcName} ${failure.tc} (Pivot-Ceiling reference rule): ` +
          (failure.previousHighestWick === null
            ? `no candle touched ${tcName}, so there is no high-wick reference.`
            : `body low ${Math.min(failure.open, failure.close)} > earlier high ${failure.previousHighestWick}` +
              (failure.previousHighestWickCandle ? ` (candle #${failure.previousHighestWickCandle})` : "") +
              "."),
      };
    case "wickAtExtremeHigh":
      return {
        label: `wick ≥ Extreme High · candle #${failure.candleNumber}`,
        detail: `candle ${hhmm} wick ${range} reached Extreme High (higher of PH/R1) ${failure.extremeHigh ?? "—"} — both CONSOLIDATE-B and MOMENTUM-B fail.`,
      };
    case "wickAtS2":
      return {
        label: `wick ≤ S2 · candle #${failure.candleNumber}`,
        detail: `candle ${hhmm} wick ${range} reached S2 ${failure.s2 ?? "—"} — CONSOLIDATE-B fails.`,
      };
    case "floor":
      return {
        label: `body below floor reference · candle #${failure.candleNumber}`,
        detail:
          `candle ${hhmm} ${range} (body ${body}) has its body below the PL/S1 floor ${failure.floor ?? "—"}: ` +
          (failure.previousLowestWick === null
            ? `no candle touched the floor, so there is no low-wick reference.`
            : `body high ${Math.max(failure.open, failure.close)} < low-wick reference ${failure.previousLowestWick} (lowest low among candles touching the floor).`),
      };
  }
}
const previousConsolidateAPassCache = new Map<string, Promise<boolean | null>>();
const MAX_PREVIOUS_UPEX_CACHE_ENTRIES = 20_000;

/**
 * Evaluate one symbol's previous-session candles for a historical/current
 * session boundary. Successful pass/fail results are cached for date sweeps;
 * unavailable candle data is not cached so a later retry can recover.
 */
export function findPreviousUpexPass(
  candidate: UpexCandidate,
  now: number
): Promise<boolean | null> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const key =
    `${startTime}:${candidate.source}:${candidate.symbol}:${candidate.bc}:${candidate.referenceFloor ?? ""}:${candidate.extremeLow ?? ""}:${candidate.momentumGuardCeiling ?? ""}:${candidate.momentumGuardR2 ?? ""}`;
  const cached = previousUpexPassCache.get(key);
  if (cached) return cached;

  const request = findSymbolsForSession([candidate], startTime, endTime).then(
    ({ included, unavailable }) => {
      if (unavailable > 0) {
        previousUpexPassCache.delete(key);
        return null;
      }
      if (previousUpexPassCache.size > MAX_PREVIOUS_UPEX_CACHE_ENTRIES) {
        const oldestKey = previousUpexPassCache.keys().next().value;
        if (oldestKey) previousUpexPassCache.delete(oldestKey);
      }
      return included.has(`${candidate.source}:${candidate.symbol}`);
    },
    (error: unknown) => {
      previousUpexPassCache.delete(key);
      throw error;
    }
  );
  previousUpexPassCache.set(key, request);
  return request;
}

/**
 * Previous-session CONSOLIDATE-A pass for a single symbol (the per-symbol
 * counterpart of findPreviousConsolidateASymbols). `candidate.bc` is retained
 * for zone scores; `candidate.referenceFloor` is the Pivot reference floor.
 * `candidate.ceiling` is the higher of previous PH / R1
 * (see getPrevious15MACeiling). Own cache so results never collide with the
 * ceiling-less MOMENTUM-A results from findPreviousUpexPass.
 */
export function findPreviousConsolidateAPass(
  candidate: UpexCandidate,
  now: number,
  /** Write zone midpoint scores into P or PP zone cache (default P-day). */
  zoneCache: "p" | "pp" | "none" = "p",
): Promise<boolean | null> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const key =
    `${startTime}:${candidate.source}:${candidate.symbol}:${candidate.bc}:${candidate.referenceFloor ?? ""}:${candidate.ceiling}:${candidate.r2}:${candidate.extremeLow ?? ""}:${zoneCache}`;
  const cached = previousConsolidateAPassCache.get(key);
  if (cached) return cached;

  const request = findSymbolsForSession(
    [candidate],
    startTime,
    endTime,
    undefined,
    passesUpexFilter,
    zoneCache,
  ).then(
    ({ included, unavailable }) => {
      if (unavailable > 0) {
        previousConsolidateAPassCache.delete(key);
        return null;
      }
      if (previousConsolidateAPassCache.size > MAX_PREVIOUS_UPEX_CACHE_ENTRIES) {
        const oldestKey = previousConsolidateAPassCache.keys().next().value;
        if (oldestKey) previousConsolidateAPassCache.delete(oldestKey);
      }
      return included.has(`${candidate.source}:${candidate.symbol}`);
    },
    (error: unknown) => {
      previousConsolidateAPassCache.delete(key);
      throw error;
    }
  );
  previousConsolidateAPassCache.set(key, request);
  return request;
}

export interface ConsolidateAPassWithZone {
  pass: boolean | null;
  /** Body-midpoint zone counts for the session, or null when floor/tc were not supplied. */
  zone: ConsolidateZoneScore | null;
}

const previousConsolidateAZonePassCache = new Map<string, Promise<ConsolidateAPassWithZone>>();

/**
 * CON-A pass + zone midpoint counts for one symbol/session, entirely in memory
 * (no localStorage). Used by the backtest: it evaluates many sessions in
 * parallel, so it can neither share the live single-session zone cache nor
 * read scores back from it. `candidate` must carry floor + tc for a zone.
 */
export function findPreviousConsolidateAPassWithZone(
  candidate: UpexCandidate,
  now: number,
): Promise<ConsolidateAPassWithZone> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const symbolKey = `${candidate.source}:${candidate.symbol}`;
  const key =
    `${startTime}:${symbolKey}:${candidate.bc}:${candidate.referenceFloor ?? ""}:${candidate.ceiling}:${candidate.r2}:${candidate.extremeLow ?? ""}:${candidate.floor}:${candidate.tc}:${candidate.pivot ?? ""}`;
  const cached = previousConsolidateAZonePassCache.get(key);
  if (cached) return cached;

  const request = findSymbolsForSession(
    [candidate],
    startTime,
    endTime,
    undefined,
    passesUpexFilter,
    "memory",
  ).then(
    ({ included, unavailable, zones }): ConsolidateAPassWithZone => {
      if (unavailable > 0) {
        previousConsolidateAZonePassCache.delete(key);
        return { pass: null, zone: null };
      }
      if (previousConsolidateAZonePassCache.size > MAX_PREVIOUS_UPEX_CACHE_ENTRIES) {
        const oldestKey = previousConsolidateAZonePassCache.keys().next().value;
        if (oldestKey) previousConsolidateAZonePassCache.delete(oldestKey);
      }
      return { pass: included.has(symbolKey), zone: zones.get(symbolKey) ?? null };
    },
    (error: unknown) => {
      previousConsolidateAZonePassCache.delete(key);
      throw error;
    },
  );
  previousConsolidateAZonePassCache.set(key, request);
  return request;
}

const previousInsideR1S1PassCache = new Map<
  string,
  Promise<{ volC: boolean | null; momA: boolean; momB: boolean }>
>();

/**
 * Previous-session INSIDE-R1S1 (VOL-C) pass + Candle-1 CON-CA/CON-CB reclass
 * (fields still named momA/momB for call-site compatibility; values mean CON).
 * reclassification for one symbol (max R1/PH – min S1/PL).
 * Independent of CON-A / CON-B.
 */
export function findInsideR1S1DetailPass(
  candidate: UpexCandidate,
  now: number,
): Promise<{ volC: boolean | null; momA: boolean; momB: boolean }> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const floor = candidate.floor;
  const ceiling = candidate.ceiling;
  const key =
    `${startTime}:${candidate.source}:${candidate.symbol}:${floor}:${ceiling}:${candidate.r2 ?? ""}:${candidate.s2 ?? ""}:${candidate.referenceFloor ?? candidate.bc ?? ""}:${candidate.conBPivot ?? ""}`;
  const cached = previousInsideR1S1PassCache.get(key);
  if (cached) return cached;

  const request = findInsideR1S1ForSession(
    [candidate],
    startTime,
    endTime,
  ).then(
    ({ included, unavailable, momAFromVolCIncluded, momBFromVolCIncluded }) => {
      const symKey = `${candidate.source}:${candidate.symbol}`;
      if (unavailable > 0) {
        previousInsideR1S1PassCache.delete(key);
        return { volC: null, momA: false, momB: false };
      }
      if (previousInsideR1S1PassCache.size > MAX_PREVIOUS_UPEX_CACHE_ENTRIES) {
        const oldestKey = previousInsideR1S1PassCache.keys().next().value;
        if (oldestKey) previousInsideR1S1PassCache.delete(oldestKey);
      }
      return {
        volC: included.has(symKey),
        momA: momAFromVolCIncluded?.has(symKey) ?? false,
        momB: momBFromVolCIncluded?.has(symKey) ?? false,
      };
    },
    (error: unknown) => {
      previousInsideR1S1PassCache.delete(key);
      throw error;
    },
  );
  previousInsideR1S1PassCache.set(key, request);
  return request;
}

export function findInsideR1S1Pass(
  candidate: UpexCandidate,
  now: number,
): Promise<boolean | null> {
  return findInsideR1S1DetailPass(candidate, now).then((r) => r.volC);
}

const previousVolAPassCache = new Map<string, Promise<{ volA: boolean | null; momA: boolean; r2VolA: boolean }>>();

export function findVolADetailPass(
  candidate: UpexCandidate,
  now: number,
): Promise<{ volA: boolean | null; momA: boolean; r2VolA: boolean }> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const floor = candidate.floor;
  const ceiling = candidate.ceiling;
  const key = `${startTime}:${candidate.source}:${candidate.symbol}:${floor}:${candidate.bc}:${candidate.r2 ?? ""}`;
  const cached = previousVolAPassCache.get(key);
  if (cached) return cached;

  const request = findVolAForSession(
    [candidate],
    startTime,
    endTime,
  ).then(
    ({ included, unavailable, momAFromVolAIncluded, r2VolAIncluded }) => {
      const symKey = `${candidate.source}:${candidate.symbol}`;
      if (unavailable > 0) {
        previousVolAPassCache.delete(key);
        return { volA: null, momA: false, r2VolA: false };
      }
      if (previousVolAPassCache.size > MAX_PREVIOUS_UPEX_CACHE_ENTRIES) {
        const oldestKey = previousVolAPassCache.keys().next().value;
        if (oldestKey) previousVolAPassCache.delete(oldestKey);
      }
      return {
        volA: included.has(symKey),
        momA: momAFromVolAIncluded?.has(symKey) ?? false,
        r2VolA: r2VolAIncluded?.has(symKey) ?? false,
      };
    },
    (error: unknown) => {
      previousVolAPassCache.delete(key);
      throw error;
    },
  );
  previousVolAPassCache.set(key, request);
  return request;
}

export function findVolAPass(
  candidate: UpexCandidate,
  now: number,
): Promise<boolean | null> {
  return findVolADetailPass(candidate, now).then((r) => r.volA);
}

export function findVolAMomAPass(
  candidate: UpexCandidate,
  now: number,
): Promise<boolean> {
  return findVolADetailPass(candidate, now).then((r) => r.momA);
}

const previousVolBPassCache = new Map<string, Promise<{ volB: boolean | null; momB: boolean; s2VolB: boolean }>>();

export function findVolBDetailPass(
  candidate: UpexCandidate,
  now: number,
): Promise<{ volB: boolean | null; momB: boolean; s2VolB: boolean }> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const ceiling = candidate.ceiling;
  const key = `${startTime}:${candidate.source}:${candidate.symbol}:${ceiling}:${candidate.floor ?? ""}:${candidate.bc}:${candidate.s2 ?? ""}`;
  const cached = previousVolBPassCache.get(key);
  if (cached) return cached;

  const request = findVolBForSession(
    [candidate],
    startTime,
    endTime,
  ).then(
    ({ included, unavailable, momBFromVolBIncluded, s2VolBIncluded }) => {
      const symKey = `${candidate.source}:${candidate.symbol}`;
      if (unavailable > 0) {
        previousVolBPassCache.delete(key);
        return { volB: null, momB: false, s2VolB: false };
      }
      if (previousVolBPassCache.size > MAX_PREVIOUS_UPEX_CACHE_ENTRIES) {
        const oldestKey = previousVolBPassCache.keys().next().value;
        if (oldestKey) previousVolBPassCache.delete(oldestKey);
      }
      return {
        volB: included.has(symKey),
        momB: momBFromVolBIncluded?.has(symKey) ?? false,
        s2VolB: s2VolBIncluded?.has(symKey) ?? false,
      };
    },
    (error: unknown) => {
      previousVolBPassCache.delete(key);
      throw error;
    },
  );
  previousVolBPassCache.set(key, request);
  return request;
}

export function findVolBPass(
  candidate: UpexCandidate,
  now: number,
): Promise<boolean | null> {
  return findVolBDetailPass(candidate, now).then((r) => r.volB);
}

export function findVolBMomBPass(
  candidate: UpexCandidate,
  now: number,
): Promise<boolean> {
  return findVolBDetailPass(candidate, now).then((r) => r.momB);
}


export function findPD15MBelowPass(
  candidate: UpexCandidate,
  now: number
): Promise<boolean | null> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const key =
    `${startTime}:${candidate.source}:${candidate.symbol}:${candidate.bc}:${candidate.floor}:${candidate.s2}`;
  const cached = previous15MBPassCache.get(key);
  if (cached) return cached;

  const request = findSymbolsForSession(
    [candidate],
    startTime,
    endTime,
    undefined,
    passesPrevious15MBFilter,
  ).then(
    ({ included, unavailable }) => {
      if (unavailable > 0) {
        previous15MBPassCache.delete(key);
        return null;
      }
      if (previous15MBPassCache.size > MAX_PREVIOUS_UPEX_CACHE_ENTRIES) {
        const oldestKey = previous15MBPassCache.keys().next().value;
        if (oldestKey) previous15MBPassCache.delete(oldestKey);
      }
      return included.has(`${candidate.source}:${candidate.symbol}`);
    },
    (error: unknown) => {
      previous15MBPassCache.delete(key);
      throw error;
    }
  );
  previous15MBPassCache.set(key, request);
  return request;
}

/**
 * Previous-day 15m "Below TC" pass for a single symbol (CONSOLIDATE-B).
 * Pass `candidate.bc` = the previous day's Pivot (the Pivot-Ceiling reference;
 * the field name is historical, it is simply the level under test). Passes unless a completed 15m candle in
 * the previous session has its whole body above that level AND makes a new
 * high versus earlier candles, or has its whole body below `candidate.floor`
 * (lower of previous PL / S1) when one is supplied (see
 * passesPD15MBelowTCFilter).
 * Own cache so Pivot-ceiling results never collide with the BC-based P-15M-B results.
 */
export function findPD15MBelowTCPass(
  candidate: UpexCandidate,
  now: number
): Promise<boolean | null> {
  const endTime = upexSessionStartUtcMs(now);
  const startTime = previousUpexSessionStartUtcMs(now);
  const key = pd15MBelowTCKey(candidate, startTime);
  const cached = pd15MBelowTCPassCache.get(key);
  if (cached) return cached;

  const request = findSymbolsForSession(
    [candidate],
    startTime,
    endTime,
    undefined,
    (candles, tc, st, now_, floor) => {
      const passes = passesPD15MBelowTCFilter(
        candles, tc, st, now_, floor, candidate.s2, candidate.extremeHigh,
      );
      if (passes === false) {
        const failure = explainPD15MBelowTCFailure(
          candles, tc, st, now_, floor, candidate.s2, candidate.extremeHigh,
        );
        if (failure) pd15MBelowTCFailureCache.set(key, failure);
        if (shouldDebugPD15M(candidate.symbol)) {
          console.info(
            `[PD15MBelowTC] ${candidate.source}:${candidate.symbol} FAILED`,
            failure
          );
        }
      } else if (passes === true) {
        pd15MBelowTCFailureCache.delete(key);
        const info = explainPD15MBelowTCPass(candles, tc, st, now_, floor);
        if (info) pd15MBelowTCPassInfoCache.set(key, info);
      }
      return passes;
    },
  ).then(
    ({ included, unavailable }) => {
      if (unavailable > 0) {
        pd15MBelowTCPassCache.delete(key);
        pd15MBelowTCFailureCache.set(key, "noCandles");
        return null;
      }
      if (pd15MBelowTCPassCache.size > MAX_PREVIOUS_UPEX_CACHE_ENTRIES) {
        const oldestKey = pd15MBelowTCPassCache.keys().next().value;
        if (oldestKey) pd15MBelowTCPassCache.delete(oldestKey);
      }
      return included.has(`${candidate.source}:${candidate.symbol}`);
    },
    (error: unknown) => {
      pd15MBelowTCPassCache.delete(key);
      throw error;
    }
  );
  pd15MBelowTCPassCache.set(key, request);
  return request;
}

/* ---------------------------------------------------------------------------
 * RECLAIM-S / RECLAIM-R — live, CURRENT-session failed-break flags.
 *
 * Unlike the P-CONSOLIDATE / P-MOMENTUM checks above (which judge the PREVIOUS
 * session once per day), these describe how TODAY is playing out: price broke
 * through one or more of today's S1..S4 (or R1..R4) levels and has since come
 * back inside them — a round trip / failed break.
 *
 *  - pierced   = how many levels (counted outward from S1 / R1) a completed
 *                15m candle has broken so far this session (see
 *                RECLAIM_BREAK_MODE). Needs candles, so it is fetched per
 *                15m window and can only grow within a session.
 *  - recrossed = how many of those pierced levels the CURRENT price is back
 *                inside. Computed from the live price at render time, so it
 *                updates on every tick with no refetch.
 *
 * A row gets the RECLAIM badge / filter once recrossed >= RECLAIM_MIN_RECROSSED.
 * Shown as "RECLAIM-S 2/3" = 3 levels pierced, price back above 2 of them.
 * ------------------------------------------------------------------------- */

/**
 * What counts as a level being "pierced" by a completed 15m candle:
 *  - "body"  : the WHOLE body is beyond the level (open AND close) — same
 *              convention as the previous-session checks above (default).
 *  - "close" : the candle's close is beyond the level.
 *  - "wick"  : the candle's high/low touched beyond the level.
 * "wick" >= "close" >= "body" in sensitivity (wick shows the deepest depth).
 */
export type ReclaimBreakMode = "body" | "close" | "wick";
export const RECLAIM_BREAK_MODE: ReclaimBreakMode = "body";
/** Minimum number of pierced levels price must be back inside for the badge / filter. */
export const RECLAIM_MIN_RECROSSED = 2;

/** Wait this long after a 15m boundary before treating the new window as settled. */
const RECLAIM_SETTLE_MS = 5_000;

/**
 * Start (UTC ms) of the trading session containing `now`: the most recent
 * 00:00 UTC (= 05:30 IST), i.e. the same daily candle boundary the CPR levels
 * are built on (same as upexSessionStartUtcMs).
 */
export function currentSessionStartUtcMs(now = Date.now()): number {
  return Math.floor(now / DAY_MS) * DAY_MS;
}

/**
 * Open time (UTC ms) of the forming 15m candle, i.e. the end of the last
 * completed one, lagged by RECLAIM_SETTLE_MS so a just-closed candle is final
 * before it is evaluated. Changes once every 15 minutes.
 */
export function currentReclaimWindowMs(now = Date.now()): number {
  return Math.floor((now - RECLAIM_SETTLE_MS) / CANDLE_INTERVAL_MS) * CANDLE_INTERVAL_MS;
}

type Four = [number, number, number, number];

/** Today's support / resistance ladders, shallowest first: [s1..s4], [r1..r4]. */
export interface ReclaimLevels {
  s: Four;
  r: Four;
}

export function reclaimLevelsFromCPR(cpr: {
  s1: number; s2: number; s3: number; s4: number;
  r1: number; r2: number; r3: number; r4: number;
}): ReclaimLevels {
  return {
    s: [cpr.s1, cpr.s2, cpr.s3, cpr.s4],
    r: [cpr.r1, cpr.r2, cpr.r3, cpr.r4],
  };
}

export interface ReclaimCandidate {
  symbol: string;
  source: FifteenMinuteSource;
  levels: ReclaimLevels;
}

export interface ReclaimDepth {
  /** Support levels pierced so far this session (0..4, counted from S1). */
  sPierced: number;
  /** Resistance levels pierced so far this session (0..4, counted from R1). */
  rPierced: number;
}

/**
 * Cheap necessary condition for any candle to have pierced S1 or R1, from the
 * row's live daily high/low (and price). Every break mode needs at least a wick
 * beyond the level, so a row whose day range never left [S1, R1] can be skipped
 * without a candle request. Unknown high/low -> true (fetch to be safe).
 */
export function mayHavePiercedFirstLevel(row: {
  todayCPR: { s1: number; r1: number };
  currentPrice: number;
  todayHigh?: number;
  todayLow?: number;
}): boolean {
  const { s1, r1 } = row.todayCPR;
  const lo = row.todayLow;
  const hi = row.todayHigh;
  if (lo === undefined || hi === undefined || !Number.isFinite(lo) || !Number.isFinite(hi)) {
    return true;
  }
  const px = row.currentPrice;
  return lo <= s1 || hi >= r1 || (Number.isFinite(px) && (px <= s1 || px >= r1));
}

/**
 * Walk the session's COMPLETED 15m candles and return how many S / R levels
 * have been pierced (see ReclaimBreakMode). `now` bounds "completed": a candle
 * counts only when openTime + 15m <= now.
 */
export function computeReclaimDepth(
  candles: OHLC[],
  levels: ReclaimLevels,
  startTime: number,
  now: number,
  mode: ReclaimBreakMode = RECLAIM_BREAK_MODE
): ReclaimDepth {
  let sPierced = 0;
  let rPierced = 0;
  for (const candle of candles) {
    if (
      !Number.isFinite(candle.openTime) ||
      candle.openTime < startTime ||
      candle.openTime + CANDLE_INTERVAL_MS > now ||
      !Number.isFinite(candle.open) ||
      !Number.isFinite(candle.close) ||
      !Number.isFinite(candle.high) ||
      !Number.isFinite(candle.low)
    ) {
      continue;
    }
    // The value that has to be beyond a level for that level to count as
    // pierced: body mode needs the WHOLE body beyond it (so the body's near
    // edge), close mode the close, wick mode the extreme.
    const sRef =
      mode === "body" ? Math.max(candle.open, candle.close)
      : mode === "close" ? candle.close
      : candle.low;
    const rRef =
      mode === "body" ? Math.min(candle.open, candle.close)
      : mode === "close" ? candle.close
      : candle.high;
    while (sPierced < 4 && sRef < levels.s[sPierced]) sPierced++;
    while (rPierced < 4 && rRef > levels.r[rPierced]) rPierced++;
  }
  return { sPierced, rPierced };
}

/**
 * Fetch the current session's completed 15m candles for each candidate and
 * compute its pierced depth. `now` should be currentReclaimWindowMs(): the
 * request window is then identical for every call inside one 15m window, so
 * the shared per-session candle cache de-duplicates repeat requests. A symbol
 * whose candles could not be fetched is counted as unavailable (and omitted
 * from `depths`); a symbol with candles but nothing pierced yet gets 0 / 0.
 */
export async function findReclaimDepths(
  candidates: ReclaimCandidate[],
  onProgress?: (done: number, total: number) => void,
  now = currentReclaimWindowMs()
): Promise<{ depths: Map<string, ReclaimDepth>; unavailable: number }> {
  const windowEnd = Math.floor(now / CANDLE_INTERVAL_MS) * CANDLE_INTERVAL_MS;
  const startTime = currentSessionStartUtcMs(windowEnd);
  const depths = new Map<string, ReclaimDepth>();
  let unavailable = 0;

  for (let offset = 0; offset < candidates.length; offset += MAX_CONCURRENT_REQUESTS) {
    const batch = candidates.slice(offset, offset + MAX_CONCURRENT_REQUESTS);
    const results = await Promise.all(
      batch.map(async (candidate) => {
        // Nothing can be completed before the first 15m window of a session.
        if (windowEnd <= startTime) {
          return { candidate, depth: { sPierced: 0, rPierced: 0 } as ReclaimDepth | null };
        }
        const candles = await fetchUpexCandles(candidate, startTime, windowEnd);
        return {
          candidate,
          depth: candles ? computeReclaimDepth(candles, candidate.levels, startTime, windowEnd) : null,
        };
      })
    );
    for (const { candidate, depth } of results) {
      if (depth === null) unavailable++;
      else depths.set(`${candidate.source}:${candidate.symbol}`, depth);
    }
    onProgress?.(Math.min(offset + batch.length, candidates.length), candidates.length);
  }
  return { depths, unavailable };
}

/** One side (S = failed breakdown, R = failed breakout) of a row's live RECLAIM state. */
export interface ReclaimSideState {
  side: "S" | "R";
  mode: ReclaimBreakMode;
  /** Levels pierced this session (1..4), counted from S1 / R1. */
  pierced: number;
  /** Of those, how many the current price is back inside (0..pierced). */
  recrossed: number;
  /** Values of the pierced levels, shallowest first. */
  levels: number[];
  price: number;
  /** Day low (S) / day high (R) when it lies beyond the first level. */
  extreme?: number;
  /** % of the way from `extreme` back to the first level (>= 100 = first level fully reclaimed). */
  retracePct?: number;
  /** recrossed >= RECLAIM_MIN_RECROSSED — drives the badge and the filter. */
  qualifies: boolean;
}

function reclaimSideState(
  side: "S" | "R",
  ladder: Four,
  pierced: number,
  price: number,
  dayExtreme: number | undefined
): ReclaimSideState | null {
  if (pierced <= 0 || !Number.isFinite(price)) return null;
  const levels = ladder.slice(0, Math.min(pierced, 4));
  const recrossed = levels.filter((lvl) => (side === "S" ? price > lvl : price < lvl)).length;
  const first = ladder[0];
  let extreme: number | undefined;
  let retracePct: number | undefined;
  if (dayExtreme !== undefined && Number.isFinite(dayExtreme)) {
    const span = side === "S" ? first - dayExtreme : dayExtreme - first;
    if (span > 0) {
      extreme = dayExtreme;
      retracePct = Math.round(((side === "S" ? price - dayExtreme : dayExtreme - price) / span) * 100);
    }
  }
  return {
    side,
    mode: RECLAIM_BREAK_MODE,
    pierced: levels.length,
    recrossed,
    levels,
    price,
    extreme,
    retracePct,
    qualifies: recrossed >= RECLAIM_MIN_RECROSSED,
  };
}

/**
 * Live RECLAIM state for a row from its pierced depth (fetched per 15m window)
 * and its current price / day range (live). Pure and cheap — call it at
 * render / filter time.
 */
export function getReclaimStates(
  row: {
    todayCPR: {
      s1: number; s2: number; s3: number; s4: number;
      r1: number; r2: number; r3: number; r4: number;
    };
    currentPrice: number;
    todayHigh?: number;
    todayLow?: number;
  },
  depth: ReclaimDepth | undefined
): { s: ReclaimSideState | null; r: ReclaimSideState | null } {
  if (!depth) return { s: null, r: null };
  const { s, r } = reclaimLevelsFromCPR(row.todayCPR);
  return {
    s: reclaimSideState("S", s, depth.sPierced, row.currentPrice, row.todayLow),
    r: reclaimSideState("R", r, depth.rPierced, row.currentPrice, row.todayHigh),
  };
}
