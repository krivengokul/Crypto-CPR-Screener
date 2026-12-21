export interface SignalOutcomeInput {
  direction: string;
  entry: number;
  target: number;
  sl: number;
  timestamp: number;
}

export interface SignalOutcomeCandle {
  high: number;
  low: number;
}

export interface SignalOutcome {
  status: "ACTIVE" | "PASS" | "FAIL" | "EXPIRED";
  highestPriceSince: number;
  lowestPriceSince: number;
  outcomeNotes: string;
  evaluatedAt: number;
  exitPrice?: number;
}

/**
 * Active signal window end (UTC ms):
 * - Same-day only (`carryT1 = false`): expires at 00:00 UTC of T+1 (05:30 IST).
 * - Carry T+1 (`carryT1 = true`): stays open through T+1 and expires at 00:00 UTC of T+2.
 */
export function signalWindowEndMs(entryTimestamp: number, carryT1: boolean = true): number {
  const d = new Date(entryTimestamp);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + (carryT1 ? 2 : 1));
}

/**
 * Journal carry window (UTC days): when `carryT1` is true, a signal entered on
 * day T may stay ACTIVE through T+1 (expires at 00:00 UTC of T+2). When
 * `carryT1` is false, it expires at 00:00 UTC of T+1 (05:30 IST rollover).
 */
export function isPastSignalCarryWindow(
  entryTimestamp: number,
  now: number = Date.now(),
  carryT1: boolean = true,
): boolean {
  if (!Number.isFinite(entryTimestamp)) return false;
  return now >= signalWindowEndMs(entryTimestamp, carryT1);
}

export function evaluateSignalCandles(
  signal: SignalOutcomeInput,
  candles: SignalOutcomeCandle[],
  now = Date.now(),
  carryT1: boolean = true,
): SignalOutcome {
  let highest = signal.entry;
  let lowest = signal.entry;
  let status: SignalOutcome["status"] = "ACTIVE";
  let outcomeNotes = "Trade active and within parameters";
  let exitPrice = signal.entry;

  const isUp = signal.direction === "Up" || signal.direction === "LONG";
  const isDown = signal.direction === "Down" || signal.direction === "SHORT";

  for (const candle of candles) {
    if (candle.high > highest) highest = candle.high;
    if (candle.low < lowest) lowest = candle.low;

    if (isUp) {
      if (candle.low <= signal.sl) {
        status = "FAIL";
        exitPrice = signal.sl;
        outcomeNotes = `Stopped out at $${signal.sl.toFixed(4)}`;
        break;
      } else if (candle.high >= signal.target) {
        status = "PASS";
        exitPrice = signal.target;
        outcomeNotes = `Target achieved at $${signal.target.toFixed(4)}`;
        break;
      }
    } else if (isDown) {
      if (candle.high >= signal.sl) {
        status = "FAIL";
        exitPrice = signal.sl;
        outcomeNotes = `Stopped out at $${signal.sl.toFixed(4)}`;
        break;
      } else if (candle.low <= signal.target) {
        status = "PASS";
        exitPrice = signal.target;
        outcomeNotes = `Target achieved at $${signal.target.toFixed(4)}`;
        break;
      }
    }
  }

  // Extremes safety net: if any candle reached TP, PASS even when the
  // chronological SL-first walk left status ACTIVE (gaps / sparse bars).
  if (status === "ACTIVE") {
    if (isUp && highest >= signal.target) {
      status = "PASS";
      exitPrice = signal.target;
      outcomeNotes = `Target achieved at $${signal.target.toFixed(4)}`;
    } else if (isDown && lowest <= signal.target) {
      status = "PASS";
      exitPrice = signal.target;
      outcomeNotes = `Target achieved at $${signal.target.toFixed(4)}`;
    } else if (isUp && lowest <= signal.sl) {
      status = "FAIL";
      exitPrice = signal.sl;
      outcomeNotes = `Stopped out at $${signal.sl.toFixed(4)}`;
    } else if (isDown && highest >= signal.sl) {
      status = "FAIL";
      exitPrice = signal.sl;
      outcomeNotes = `Stopped out at $${signal.sl.toFixed(4)}`;
    }
  }

  // Active may carry through T+1 only when `carryT1` is enabled; otherwise it
  // expires at 00:00 UTC of T+1 (05:30 IST rollover).
  if (status === "ACTIVE" && isPastSignalCarryWindow(signal.timestamp, now, carryT1)) {
    status = "EXPIRED";
    outcomeNotes = carryT1
      ? "Expired after T+1 without hitting target or stop"
      : "Expired at 05:30 IST rollover without hitting target or stop";
  }

  return {
    status,
    highestPriceSince: highest,
    lowestPriceSince: lowest,
    outcomeNotes,
    evaluatedAt: now,
    exitPrice: status !== "ACTIVE" ? exitPrice : undefined,
  };
}

/**
 * Has the live price already reached (or passed) this signal's target or
 * stop? Long: price >= target passes, price <= sl fails. Short: price <=
 * target passes, price >= sl fails. Used to trigger an outcome check without
 * waiting for the user to press Auto-Check.
 */
export function livePriceCrossedBoundary(
  signal: Pick<SignalOutcomeInput, "direction" | "target" | "sl">,
  livePrice: number | undefined
): boolean {
  if (livePrice === undefined || !Number.isFinite(livePrice) || livePrice <= 0) return false;
  const isUp = signal.direction === "Up" || signal.direction === "LONG";
  const isDown = signal.direction === "Down" || signal.direction === "SHORT";
  if (isUp) return livePrice >= signal.target || livePrice <= signal.sl;
  if (isDown) return livePrice <= signal.target || livePrice >= signal.sl;
  return false;
}

/**
 * Session R4 / S4 extreme reached — independent of Views.
 * PASS when *today's* session high (or last price) is at/above R4, or low
 * (or last price) at/below S4. Callers must feed todayHigh/todayLow from the
 * forming UTC daily candle only — never the prior completed day candle.
 */
export function sessionReachedR4OrS4(r: {
  currentPrice?: number;
  todayHigh?: number;
  todayLow?: number;
  todayExtremesDay?: string;
  todayCPR?: { r4?: number; s4?: number } | null;
}): boolean {
  return sessionR4OrS4Hit(r) !== null;
}

/** Which extreme was hit (both possible). */
export function sessionR4OrS4Hit(r: {
  currentPrice?: number;
  todayHigh?: number;
  todayLow?: number;
  todayExtremesDay?: string;
  todayCPR?: { r4?: number; s4?: number } | null;
}): "R4" | "S4" | "R4+S4" | null {
  const r4 = r.todayCPR?.r4;
  const s4 = r.todayCPR?.s4;
  const px = r.currentPrice;
  // Prefer stored session extremes, but never treat high as below last price
  // (missed live ticks / rescan gaps would otherwise hide a real R4 tag).
  //
  // CRITICAL: only trust todayHigh/todayLow when stamped with *today's* UTC
  // session day. If todayExtremesDay is missing, those fields may still hold
  // a prior session (or a bad scan) low — that caused false PASS · S4 on LIT
  // and XMR while price sat above PL/S1. Last price can still prove a touch.
  const extremesAreCurrent = r.todayExtremesDay === sessionDayKey();
  const hiRaw = extremesAreCurrent ? r.todayHigh : undefined;
  const loRaw = extremesAreCurrent ? r.todayLow : undefined;
  const hi =
    Number.isFinite(hiRaw) && Number.isFinite(px) && (px as number) > 0
      ? Math.max(hiRaw as number, px as number)
      : hiRaw;
  const lo =
    Number.isFinite(loRaw) && Number.isFinite(px) && (px as number) > 0
      ? Math.min(loRaw as number, px as number)
      : loRaw;

  // Reject garbage extremes (0, inverted range, or non-positive).
  // Stale/wrong todayLow (e.g. prior session low) was causing false PASS · S4
  // while price sat above PDH / R1 (seen on XMR etc.).
  // The inversion is judged on the RAW stored values: widening the high up to
  // last price (above) would otherwise hide a stale low > high pair.
  const rawInverted =
    Number.isFinite(hiRaw) && Number.isFinite(loRaw) && (loRaw as number) > (hiRaw as number);
  const validHi =
    !rawInverted &&
    Number.isFinite(hi) && (hi as number) > 0 &&
    (!Number.isFinite(px) || (hi as number) >= (px as number) * 0.5);
  // Low must sit on the right side of last price, and not be an absurd
  // fraction of price (rejects 0.x garbage lows that still pass lo <= px*1.02).
  const validLo =
    !rawInverted &&
    Number.isFinite(lo) && (lo as number) > 0 &&
    (!Number.isFinite(hi) || (lo as number) <= (hi as number)) &&
    (!Number.isFinite(px) ||
      ((lo as number) <= (px as number) * 1.02 &&
        (lo as number) >= (px as number) * 0.35));

  const hitR4 =
    Number.isFinite(r4) &&
    ((validHi && (hi as number) >= (r4 as number)) ||
      (Number.isFinite(px) && (px as number) > 0 && (px as number) >= (r4 as number)));

  // S4: (1) stamped todayLow at/below S4, or (2) last price actually at/below S4.
  // Recovery after a *real* tag still counts via latchSessionR4OrS4 while live stays true.
  // Do not accept an unstamped / prior-day low as proof of today's S4.
  const hitS4 =
    Number.isFinite(s4) &&
    ((validLo && (lo as number) <= (s4 as number)) ||
      (Number.isFinite(px) &&
        (px as number) > 0 &&
        (px as number) <= (s4 as number)));

  if (hitR4 && hitS4) return "R4+S4";
  if (hitR4) return "R4";
  if (hitS4) return "S4";
  return null;
}

/**
 * Has the target been reached at any point this session? True if the live
 * price is at/through the target OR today's session high (Up) / low (Down)
 * got there. Without the session extreme, a coin that hit the target and then
 * retraced (pump-and-crash) falls back to "Ready" even though the trade has
 * already played out. Session high/low are optional: when missing (results
 * cached before they were stored) this behaves exactly like
 * livePriceReachedTarget.
 */

export function sessionReachedTarget(
  direction: string,
  target: number,
  sessionHigh: number | undefined,
  sessionLow: number | undefined,
  livePrice: number | undefined
): boolean {
  if (livePriceReachedTarget(direction, target, livePrice)) return true;
  if (!Number.isFinite(target)) return false;
  if (direction === "Up" || direction === "LONG") {
    return sessionHigh !== undefined && Number.isFinite(sessionHigh) && sessionHigh >= target;
  }
  if (direction === "Down" || direction === "SHORT") {
    return sessionLow !== undefined && Number.isFinite(sessionLow) && sessionLow > 0 && sessionLow <= target;
  }
  return false;
}

export function livePriceReachedTarget(
  direction: string,
  target: number,
  livePrice: number | undefined
): boolean {
  if (
    livePrice === undefined ||
    !Number.isFinite(livePrice) ||
    livePrice <= 0 ||
    !Number.isFinite(target)
  ) return false;

  if (direction === "Up" || direction === "LONG") return livePrice >= target;
  if (direction === "Down" || direction === "SHORT") return livePrice <= target;
  return false;
}


/** UTC session day key — same rollover as scan session (UTC date). */
function sessionDayKey(atMs: number = Date.now()): string {
  return new Date(atMs).toISOString().slice(0, 10);
}

const STICKY_PASS_PREFIX = "cpr_session_pass_v2_";
const STICKY_R4S4_PREFIX = "cpr_session_r4s4_v2_";

/**
 * Once a View's target has been tagged for a symbol, keep that View Pass for
 * the rest of the UTC day even if live price retraces or todayHigh is briefly
 * missing after a rescan. Scoped to the exact symbol + View: one View's Pass
 * must never make another View of the same symbol read Pass. Cleared
 * automatically on the next UTC day (the key includes the date).
 */
export function hasStickySessionPass(symbol: string, viewId?: string | null): boolean {
  if (typeof localStorage === "undefined" || !symbol || !viewId) return false;
  try {
    return localStorage.getItem(`${STICKY_PASS_PREFIX}${sessionDayKey()}_${symbol}_${viewId}`) === "1";
  } catch {
    return false;
  }
}

export function markStickySessionPass(symbol: string, viewId?: string | null): void {
  if (typeof localStorage === "undefined" || !symbol || !viewId) return;
  try {
    localStorage.setItem(`${STICKY_PASS_PREFIX}${sessionDayKey()}_${symbol}_${viewId}`, "1");
  } catch {
    /* quota / private mode */
  }
}

/** Latch a terminal session pass for one View so later rescans cannot revive Active. */
export function latchViewSessionPass(
  symbol: string,
  viewId: string | null | undefined,
  passed: boolean,
): boolean {
  if (passed) markStickySessionPass(symbol, viewId);
  return passed || hasStickySessionPass(symbol, viewId);
}

type R4S4Hit = "R4" | "S4" | "R4+S4";

/**
 * Session R4 / S4 display tag for the UTC day.
 *
 * Only shows a tag when the *live* scan confirms a touch (session high/price
 * ≥ R4 or low/price ≤ S4 from *today's* forming extremes). We still merge
 * R4+S4 across the day when both have been confirmed live at some point, but
 * we never keep a prior latch after live returns null — that was painting
 * false PASS · R4 from stale/yesterday highs after a bad scan.
 */
export function latchSessionR4OrS4(symbol: string, live: R4S4Hit | null): R4S4Hit | null {
  if (!symbol) return live;
  if (typeof localStorage === "undefined") return live;
  const key = `${STICKY_R4S4_PREFIX}${sessionDayKey()}_${symbol}`;
  try {
    if (!live) {
      // Live scan no longer sees a touch — clear sticky so bad data cannot stick.
      localStorage.removeItem(key);
      return null;
    }
    const prev = localStorage.getItem(key) ?? "";
    const hasR4 = prev.includes("R4") || live.includes("R4");
    const hasS4 = prev.includes("S4") || live.includes("S4");
    const merged: R4S4Hit = hasR4 && hasS4 ? "R4+S4" : hasR4 ? "R4" : "S4";
    if (merged !== prev) localStorage.setItem(key, merged);
    return merged;
  } catch {
    return live;
  }
}

/**
 * Drop stored session extremes that cannot be trusted: non-positive values, or
 * an inverted high/low pair (low above high = stale values from a prior
 * session). Comparisons against the last price are unnecessary here: if an
 * extreme was off the wrong side of price, the live price itself already
 * decides the entry touch.
 */
function saneSessionExtremes(
  hiRaw: number | undefined,
  loRaw: number | undefined,
): { hi?: number; lo?: number } {
  const hiOk = typeof hiRaw === "number" && Number.isFinite(hiRaw) && hiRaw > 0;
  const loOk = typeof loRaw === "number" && Number.isFinite(loRaw) && loRaw > 0;
  if (hiOk && loOk && (loRaw as number) > (hiRaw as number)) return {};
  return { hi: hiOk ? hiRaw : undefined, lo: loOk ? loRaw : undefined };
}

/**
 * Has the entry line been touched at any point this session? Same rule as
 * hasTouchedEntry (Up: price >= entry, Down: price <= entry, other directions
 * have no entry line so count as touched), widened with the session extremes:
 * a trade that reached its entry and then retraced is still ENTERED (Up:
 * sessionHigh >= entry, Down: sessionLow <= entry). Without this an entered
 * trade flips back to Ready as price retraces, and a stop-out that follows is
 * never evaluated.
 */
export function entryTouchedThisSession(
  direction: string,
  entry: number,
  livePrice: number,
  sessionHigh?: number,
  sessionLow?: number,
): boolean {
  if (direction !== "Up" && direction !== "Down") return true;
  if (direction === "Up" && livePrice >= entry) return true;
  if (direction === "Down" && livePrice <= entry) return true;
  if (!Number.isFinite(entry)) return false;
  const { hi, lo } = saneSessionExtremes(sessionHigh, sessionLow);
  return direction === "Up" ? hi !== undefined && hi >= entry : lo !== undefined && lo <= entry;
}

/**
 * Effective session high for status checks — never below last price.
 */
export function effectiveSessionHigh(
  todayHigh: number | undefined,
  currentPrice: number | undefined,
): number | undefined {
  const vals = [todayHigh, currentPrice].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0,
  );
  return vals.length ? Math.max(...vals) : undefined;
}

export function effectiveSessionLow(
  todayLow: number | undefined,
  currentPrice: number | undefined,
): number | undefined {
  const vals = [todayLow, currentPrice].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0,
  );
  return vals.length ? Math.min(...vals) : undefined;
}

export interface PriceFilterRowShape {
  currentPrice?: number;
  prevCPR?: { prevHigh?: number; tc?: number } | null;
  todayCPR?: { prevHigh?: number; tc?: number } | null;
}

/**
 * 2PHigh > 2CPR:
 *   min(PDH, PP-High) > max(prev TC, today TC)
 */
export function matches2PHighGt2Cpr(r: PriceFilterRowShape): boolean {
  const pdh = r.todayCPR?.prevHigh;
  const ppHigh = r.prevCPR?.prevHigh;
  const prevTc = r.prevCPR?.tc;
  const todayTc = r.todayCPR?.tc;
  if (
    !Number.isFinite(pdh) ||
    !Number.isFinite(ppHigh) ||
    !Number.isFinite(prevTc) ||
    !Number.isFinite(todayTc)
  ) {
    return false;
  }
  return Math.min(pdh as number, ppHigh as number) > Math.max(prevTc as number, todayTc as number);
}

/** Price is currently strictly above yesterday's High (PDH). */
export function matchesAbovePdh(r: PriceFilterRowShape): boolean {
  const pdh = r.todayCPR?.prevHigh;
  const px = r.currentPrice;
  return Number.isFinite(pdh) && Number.isFinite(px) && (px as number) > (pdh as number);
}

/** Price is currently strictly above previous-to-previous High (PP-High). */
export function matchesAbovePpHigh(r: PriceFilterRowShape): boolean {
  const ppHigh = r.prevCPR?.prevHigh;
  const px = r.currentPrice;
  return Number.isFinite(ppHigh) && Number.isFinite(px) && (px as number) > (ppHigh as number);
}

/**
 * Combined 3-filter breakout rule (`2PHigh>2CPR` + `>PP-High` + `>PDH`):
 * rows matching all three qualify for the Active lime badge even when
 * none of those Price filters are selected.
 */
export function matchesPriceBreakoutActive(r: PriceFilterRowShape): boolean {
  return matches2PHighGt2Cpr(r) && matchesAbovePpHigh(r) && matchesAbovePdh(r);
}

export interface PriceBreakdownRowShape {
  currentPrice?: number;
  prevCPR?: { prevLow?: number; bc?: number } | null;
  todayCPR?: { prevLow?: number; bc?: number } | null;
}

/**
 * 2PLow < 2CPR:
 *   max(PDL, PP-Low) < min(prev BC, today BC)
 * PDL = todayCPR.prevLow, PP-Low = prevCPR.prevLow.
 */
export function matches2PLowLt2Cpr(r: PriceBreakdownRowShape): boolean {
  const pdl = r.todayCPR?.prevLow;
  const ppLow = r.prevCPR?.prevLow;
  const prevBc = r.prevCPR?.bc;
  const todayBc = r.todayCPR?.bc;
  if (
    !Number.isFinite(pdl) ||
    !Number.isFinite(ppLow) ||
    !Number.isFinite(prevBc) ||
    !Number.isFinite(todayBc)
  ) {
    return false;
  }
  return Math.max(pdl as number, ppLow as number) < Math.min(prevBc as number, todayBc as number);
}

/** Price is currently strictly below yesterday's Low (PDL). */
export function matchesBelowPdl(r: PriceBreakdownRowShape): boolean {
  const pdl = r.todayCPR?.prevLow;
  const px = r.currentPrice;
  return Number.isFinite(pdl) && Number.isFinite(px) && (px as number) < (pdl as number);
}

/** Price is currently strictly below previous-to-previous Low (PP-Low). */
export function matchesBelowPpLow(r: PriceBreakdownRowShape): boolean {
  const ppLow = r.prevCPR?.prevLow;
  const px = r.currentPrice;
  return Number.isFinite(ppLow) && Number.isFinite(px) && (px as number) < (ppLow as number);
}

/**
 * Combined 3-filter breakdown rule (`2PLow<2CPR` + `<PP-Low` + `<PDL`):
 * rows matching all three qualify for the pink Active badge/tab even when
 * none of those Price filters are selected. Mirror of matchesPriceBreakoutActive.
 */
export function matchesPriceBreakdownActive(r: PriceBreakdownRowShape): boolean {
  return matches2PLowLt2Cpr(r) && matchesBelowPpLow(r) && matchesBelowPdl(r);
}

export interface TwoCprInHhLlRowShape {
  prevCPR?: { prevHigh?: number; prevLow?: number; bc?: number; tc?: number } | null;
  todayCPR?: { prevHigh?: number; prevLow?: number; bc?: number; tc?: number } | null;
}

/**
 * 2CPR-IN-HHLL:
 *   • Previous CPR is fully inside the band between PDH and PP-High
 *     (min(prevBC, prevTC) ≥ min(PDH, PP-High) and max ≤ max(PDH, PP-High)).
 *   • Today's CPR is fully inside the band between PDL and PP-Low
 *     (min(todayBC, todayTC) ≥ min(PDL, PP-Low) and max ≤ max(PDL, PP-Low)).
 * PDH = todayCPR.prevHigh, PP-High = prevCPR.prevHigh,
 * PDL = todayCPR.prevLow,  PP-Low  = prevCPR.prevLow.
 */
export function matches2CprInHhLl(r: TwoCprInHhLlRowShape): boolean {
  const pdh = r.todayCPR?.prevHigh;
  const ppHigh = r.prevCPR?.prevHigh;
  const prevBc = r.prevCPR?.bc;
  const prevTc = r.prevCPR?.tc;
  const pdl = r.todayCPR?.prevLow;
  const ppLow = r.prevCPR?.prevLow;
  const todayBc = r.todayCPR?.bc;
  const todayTc = r.todayCPR?.tc;
  if (
    !Number.isFinite(pdh) ||
    !Number.isFinite(ppHigh) ||
    !Number.isFinite(prevBc) ||
    !Number.isFinite(prevTc) ||
    !Number.isFinite(pdl) ||
    !Number.isFinite(ppLow) ||
    !Number.isFinite(todayBc) ||
    !Number.isFinite(todayTc)
  ) {
    return false;
  }
  const hhLo = Math.min(pdh as number, ppHigh as number);
  const hhHi = Math.max(pdh as number, ppHigh as number);
  const prevCprLo = Math.min(prevBc as number, prevTc as number);
  const prevCprHi = Math.max(prevBc as number, prevTc as number);
  if (prevCprLo < hhLo || prevCprHi > hhHi) return false;

  const llLo = Math.min(pdl as number, ppLow as number);
  const llHi = Math.max(pdl as number, ppLow as number);
  const todayCprLo = Math.min(todayBc as number, todayTc as number);
  const todayCprHi = Math.max(todayBc as number, todayTc as number);
  if (todayCprLo < llLo || todayCprHi > llHi) return false;

  return true;
}

/**
 * PCPR-LL-HH (mirror of 2CPR-IN-HHLL):
 *   • Previous CPR is fully inside the band between PDL and PP-Low
 *     (min(prevBC, prevTC) ≥ min(PDL, PP-Low) and max ≤ max(PDL, PP-Low)).
 *   • Today's CPR is fully inside the band between PDH and PP-High
 *     (min(todayBC, todayTC) ≥ min(PDH, PP-High) and max ≤ max(PDH, PP-High)).
 * PDH = todayCPR.prevHigh, PP-High = prevCPR.prevHigh,
 * PDL = todayCPR.prevLow,  PP-Low  = prevCPR.prevLow.
 */
export function matchesPcprLlHh(r: TwoCprInHhLlRowShape): boolean {
  const pdh = r.todayCPR?.prevHigh;
  const ppHigh = r.prevCPR?.prevHigh;
  const prevBc = r.prevCPR?.bc;
  const prevTc = r.prevCPR?.tc;
  const pdl = r.todayCPR?.prevLow;
  const ppLow = r.prevCPR?.prevLow;
  const todayBc = r.todayCPR?.bc;
  const todayTc = r.todayCPR?.tc;
  if (
    !Number.isFinite(pdh) ||
    !Number.isFinite(ppHigh) ||
    !Number.isFinite(prevBc) ||
    !Number.isFinite(prevTc) ||
    !Number.isFinite(pdl) ||
    !Number.isFinite(ppLow) ||
    !Number.isFinite(todayBc) ||
    !Number.isFinite(todayTc)
  ) {
    return false;
  }
  // Prev CPR inside PDL ↔ PP-Low
  const llLo = Math.min(pdl as number, ppLow as number);
  const llHi = Math.max(pdl as number, ppLow as number);
  const prevCprLo = Math.min(prevBc as number, prevTc as number);
  const prevCprHi = Math.max(prevBc as number, prevTc as number);
  if (prevCprLo < llLo || prevCprHi > llHi) return false;

  // Today CPR inside PDH ↔ PP-High
  const hhLo = Math.min(pdh as number, ppHigh as number);
  const hhHi = Math.max(pdh as number, ppHigh as number);
  const todayCprLo = Math.min(todayBc as number, todayTc as number);
  const todayCprHi = Math.max(todayBc as number, todayTc as number);
  if (todayCprLo < hhLo || todayCprHi > hhHi) return false;

  return true;
}

