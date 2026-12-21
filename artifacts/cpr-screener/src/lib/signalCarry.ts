/**
 * Live Screener → T+1 carry for Active Views (Ready = match only).
 *
 * When a View matches on the live scan and TP/SL is not yet hit, we persist a
 * carry row (local). On T+1 the left nav + Signal Desk still surface that
 * View/symbol even if today's CPR no longer matches. From T+2 the row is
 * pruned. Journal is downstream (Desk saves) — this module never reads Journal.
 */

import { isPastSignalCarryWindow } from "./signalOutcome";
import { isDeskSource } from "./deskSources";
import { getBinanceAssetClass } from "./binance";
import { getTradFiDisplay } from "./tradfiDisplay";
import { readHideTradfiWeekend, shouldHideTradfiCommodRow } from "./weekendMarketFilter";
import { isViewCarryT1Enabled } from "./views/registry";
import {
  filterCompletedCarryRecords,
  isCarryRecordCompleted,
  type JournalCarryOutcome,
} from "./signalCarryForward";

const STORAGE_KEY = "cpr_signal_carry_v1";
export const SIGNAL_CARRY_RESOLVED_EVENT = "cpr_signal_carry_resolved";

/** Resolve older carry rows too: use the scan's Binance map, then the known display table. */
function resolveCarryAssetClass(
  symbol: string,
  stored?: string | null,
): "COMMOD" | "TRADFI" | undefined {
  if (stored === "COMMOD" || stored === "TRADFI") return stored;
  const fromScan = getBinanceAssetClass(symbol);
  if (fromScan) return fromScan;
  const display = getTradFiDisplay(symbol);
  if (!display) return undefined;
  return display.kind === "commodity" ? "COMMOD" : "TRADFI";
}

export type SignalCarryRecord = {
  /** `${source}:${symbol}:${viewKey}` */
  id: string;
  source: string;
  symbol: string;
  viewKey: string;
  viewLabel: string;
  direction: "Up" | "Down";
  entry: number;
  target: number;
  sl: number;
  /** UTC YYYY-MM-DD of the session day the match was first stored */
  entryDay: string;
  entryTimestamp: number;
  targetLevel?: string;
  entryLevel?: string;
  stoplossLevel?: string;
  /** Retained so Week-off filtering still works after a reload. */
  assetClass?: "COMMOD" | "TRADFI";
  updatedAt: number;
};

function utcDayKey(ms: number = Date.now()): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function carryId(source: string, symbol: string, viewKey: string): string {
  return `${source}:${symbol.toUpperCase()}:${viewKey}`;
}

function readAll(): SignalCarryRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r) =>
        r &&
        typeof r.id === "string" &&
        typeof r.viewKey === "string" &&
        typeof r.symbol === "string" &&
        typeof r.entryTimestamp === "number",
    ) as SignalCarryRecord[];
  } catch {
    return [];
  }
}

function writeAll(rows: SignalCarryRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  } catch {
    /* quota / private mode */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("cpr_signal_carry_updated"));
  }
}

export function livePriceHitTpOrSl(
  direction: "Up" | "Down" | string,
  entry: number,
  target: number,
  sl: number,
  livePrice: number | undefined,
): boolean {
  if (livePrice === undefined || !Number.isFinite(livePrice) || livePrice <= 0) return false;
  const isUp = direction === "Up" || direction === "LONG";
  const isDown = direction === "Down" || direction === "SHORT";
  if (isUp) return livePrice >= target || livePrice <= sl;
  if (isDown) return livePrice <= target || livePrice >= sl;
  return false;
}

/** Live row fields needed to see whether a carry's TP/SL has been touched. */
export type CarryLiveRow = {
  source: string;
  symbol: string;
  currentPrice?: number;
  todayHigh?: number;
  todayLow?: number;
  /** Extremes only count when stamped with the current UTC session day. */
  todayExtremesDay?: string;
};

function liveRowHitTpOrSl(
  c: { direction: "Up" | "Down"; entry: number; target: number; sl: number },
  row: CarryLiveRow,
  now: number,
): boolean {
  if (livePriceHitTpOrSl(c.direction, c.entry, c.target, c.sl, row.currentPrice)) return true;
  if (row.todayExtremesDay !== utcDayKey(now)) return false;
  const hi = row.todayHigh;
  const lo = row.todayLow;
  const hasHi = hi !== undefined && Number.isFinite(hi) && hi > 0;
  const hasLo = lo !== undefined && Number.isFinite(lo) && lo > 0;
  if (c.direction === "Up") return (hasHi && hi! >= c.target) || (hasLo && lo! <= c.sl);
  return (hasLo && lo! <= c.target) || (hasHi && hi! >= c.sl);
}

/**
 * Remove carries whose TP or SL was touched (live price OR today's session
 * high/low) — a finished PASS/FAIL signal must never carry to T+1, even when
 * price has since retraced and the Journal has not caught up.
 */
export function resolveCarryAgainstLive(
  rows: readonly CarryLiveRow[],
  now: number = Date.now(),
): void {
  const stored = readAll();
  if (stored.length === 0 || rows.length === 0) return;
  const byKey = new Map(rows.map((r) => [`${r.source}:${r.symbol.toUpperCase()}`, r]));
  const next = stored.filter((c) => {
    const row = byKey.get(`${c.source}:${c.symbol.toUpperCase()}`);
    return !(row && liveRowHitTpOrSl(c, row, now));
  });
  if (next.length === stored.length) return;
  writeAll(next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SIGNAL_CARRY_RESOLVED_EVENT));
  }
}

/** Remove one carry row (e.g. its TP/SL was reached in price history). */
export function removeCarryById(id: string): void {
  const rows = readAll();
  const next = rows.filter((r) => r.id !== id);
  if (next.length === rows.length) return;
  writeAll(next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SIGNAL_CARRY_RESOLVED_EVENT));
  }
}

/** Drop rows past T+1 carry window (or non-Carry T+1 Views past 05:30 IST). */
export function pruneExpiredCarry(
  now: number = Date.now(),
  allowCarryView: (r: Pick<SignalCarryRecord, "viewKey" | "viewLabel">) => boolean = (r) =>
    isViewCarryT1Enabled(r.viewKey, r.viewLabel),
): SignalCarryRecord[] {
  const kept = readAll().filter(
    (r) => allowCarryView(r) && !isPastSignalCarryWindow(r.entryTimestamp, now, true),
  );
  writeAll(kept);
  return kept;
}

/** Valid carry rows still inside T..T+1 window for Views with Carry T+1 enabled. */
export function listValidCarryRecords(
  now: number = Date.now(),
  journalSignals: readonly JournalCarryOutcome[] = [],
  allowCarryView: (r: Pick<SignalCarryRecord, "viewKey" | "viewLabel">) => boolean = (r) =>
    isViewCarryT1Enabled(r.viewKey, r.viewLabel),
): SignalCarryRecord[] {
  return filterCompletedCarryRecords(readAll(), journalSignals).filter((r) => {
    if (!isDeskSource(r.source)) return false;
    if (!allowCarryView(r)) return false;
    if (isPastSignalCarryWindow(r.entryTimestamp, now, true)) return false;
    // Same Week filter as the live pool: hidden TRADFI/COMMOD symbols must not
    // be counted or shown via carry either.
    if (r.source === "binance") {
      const assetClass = resolveCarryAssetClass(r.symbol, r.assetClass);
      if (shouldHideTradfiCommodRow(assetClass, readHideTradfiWeekend())) return false;
    }
    return true;
  });
}

export function removeCarryForJournalOutcomes(
  signals: readonly JournalCarryOutcome[],
): void {
  const rows = readAll();
  const next = filterCompletedCarryRecords(rows, signals);
  if (next.length === rows.length) return;
  writeAll(next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SIGNAL_CARRY_RESOLVED_EVENT));
  }
}

/**
 * Upsert Ready matches from the live scan. Keeps original entryDay/timestamp
 * if the same id already exists so T+1 still refers to the first match day.
 * Removes a row when live price has already hit TP/SL.
 */
export function syncCarryFromLiveMatches(
  matches: Array<{
    source: string;
    symbol: string;
    viewKey: string;
    viewLabel: string;
    direction: "Up" | "Down";
    entry: number;
    target: number;
    sl: number;
    currentPrice?: number;
    todayHigh?: number;
    todayLow?: number;
    todayExtremesDay?: string;
    targetLevel?: string;
    entryLevel?: string;
    stoplossLevel?: string;
    assetClass?: "COMMOD" | "TRADFI";
  }>,
  now: number = Date.now(),
  journalSignals: readonly JournalCarryOutcome[] = [],
  allowCarryView: (r: Pick<SignalCarryRecord, "viewKey" | "viewLabel">) => boolean = (r) =>
    isViewCarryT1Enabled(r.viewKey, r.viewLabel),
): void {
  const hideTradfiWeekend = readHideTradfiWeekend();
  let rows = filterCompletedCarryRecords(readAll(), journalSignals).filter((r) =>
    allowCarryView(r) &&
    !isPastSignalCarryWindow(r.entryTimestamp, now, true) &&
    !shouldHideTradfiCommodRow(
      resolveCarryAssetClass(r.symbol, r.assetClass),
      hideTradfiWeekend,
    ),
  );
  const byId = new Map(rows.map((r) => [r.id, r]));

  for (const m of matches) {
    if (!isDeskSource(m.source) || !m.viewKey || !m.symbol) continue;
    if (!allowCarryView({ viewKey: m.viewKey, viewLabel: m.viewLabel || m.viewKey })) continue;
    if (!Number.isFinite(m.entry) || !Number.isFinite(m.target) || !Number.isFinite(m.sl)) continue;

    const id = carryId(m.source, m.symbol, m.viewKey);
    const assetClass = resolveCarryAssetClass(m.symbol, m.assetClass);
    if (shouldHideTradfiCommodRow(assetClass, hideTradfiWeekend)) {
      byId.delete(id);
      continue;
    }
    const existing = byId.get(id);
    const candidate = {
      source: m.source,
      symbol: m.symbol.toUpperCase(),
      viewKey: m.viewKey,
      viewLabel: m.viewLabel || m.viewKey,
      entryDay: existing?.entryDay ?? utcDayKey(now),
    };
    if (isCarryRecordCompleted(candidate, journalSignals)) {
      byId.delete(id);
      continue;
    }
    // Judge TP/SL against the levels the carry actually trades: the stored
    // first-day levels when it already exists (today's CPR levels differ on T+1).
    const lv = existing ?? m;
    if (liveRowHitTpOrSl(lv, m, now)) {
      byId.delete(id);
      continue;
    }

    if (existing) {
      byId.set(id, {
        ...existing,
        viewLabel: m.viewLabel || existing.viewLabel,
        // Keep first-day entry/target/sl so T+1 still trades the original levels.
        updatedAt: now,
        targetLevel: m.targetLevel ?? existing.targetLevel,
        entryLevel: m.entryLevel ?? existing.entryLevel,
        stoplossLevel: m.stoplossLevel ?? existing.stoplossLevel,
        assetClass: assetClass ?? existing.assetClass,
      });
    } else {
      byId.set(id, {
        id,
        source: m.source,
        symbol: m.symbol.toUpperCase(),
        viewKey: m.viewKey,
        viewLabel: m.viewLabel || m.viewKey,
        direction: m.direction,
        entry: m.entry,
        target: m.target,
        sl: m.sl,
        entryDay: utcDayKey(now),
        entryTimestamp: now,
        targetLevel: m.targetLevel,
        entryLevel: m.entryLevel,
        stoplossLevel: m.stoplossLevel,
        assetClass,
        updatedAt: now,
      });
    }
  }

  // Drop any remaining rows whose live price (if provided in a later pass) —
  // also prune expired again.
  rows = Array.from(byId.values()).filter(
    (r) => allowCarryView(r) && !isPastSignalCarryWindow(r.entryTimestamp, now, true),
  );
  writeAll(rows);
}

/** Apply live prices to open carries: remove those that already hit TP/SL. */
export function applyLivePricesToCarry(
  priceByKey: Record<string, number>,
  now: number = Date.now(),
  allowCarryView: (r: Pick<SignalCarryRecord, "viewKey" | "viewLabel">) => boolean = (r) =>
    isViewCarryT1Enabled(r.viewKey, r.viewLabel),
): void {
  const rows = readAll().filter(
    (r) => allowCarryView(r) && !isPastSignalCarryWindow(r.entryTimestamp, now, true),
  );
  const next = rows.filter((r) => {
    const px = priceByKey[`${r.source}:${r.symbol}`] ?? priceByKey[r.symbol];
    if (livePriceHitTpOrSl(r.direction, r.entry, r.target, r.sl, px)) return false;
    return true;
  });
  writeAll(next);
}

/** Per-view carry counts (valid window only). */
export function carryCountsByViewKey(now: number = Date.now()): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of listValidCarryRecords(now)) {
    counts[r.viewKey] = (counts[r.viewKey] || 0) + 1;
  }
  return counts;
}

/**
 * Merge live scan counts with carry: for each view, unique symbols =
 * today's matches ∪ carry symbols still in window.
 * `liveSymbolSets` maps viewKey → Set of symbols matched today.
 */
export function mergeLiveAndCarryCounts(
  liveSymbolSets: Record<string, Set<string>>,
  now: number = Date.now(),
): Record<string, number> {
  const merged: Record<string, Set<string>> = {};
  for (const [viewKey, set] of Object.entries(liveSymbolSets)) {
    merged[viewKey] = new Set(set);
  }
  for (const r of listValidCarryRecords(now)) {
    if (!merged[r.viewKey]) merged[r.viewKey] = new Set();
    merged[r.viewKey].add(r.symbol.toUpperCase());
  }
  const counts: Record<string, number> = {};
  for (const [viewKey, set] of Object.entries(merged)) {
    if (set.size > 0) counts[viewKey] = set.size;
  }
  return counts;
}

export function subscribeSignalCarry(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => listener();
  window.addEventListener("cpr_signal_carry_updated", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("cpr_signal_carry_updated", handler);
    window.removeEventListener("storage", handler);
  };
}
