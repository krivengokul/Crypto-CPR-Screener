// src/lib/signalTracker.ts

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";
import { getDb, ensureSignedIn } from "@/lib/firebase";
import { isViewCarryT1Enabled } from "@/lib/views";
import {
  evaluateSignalCandles,
  isPastSignalCarryWindow,
  signalWindowEndMs,
  type SignalOutcomeCandle,
} from "./signalOutcome";
import { pickLegacyExchangeSignalIds, isJournalSource } from "./journalPurge";

export interface LoggedSignal {
  id: string;
  symbol: string;
  source: "binance" | "delta" | "coindcx";
  timeframe: string;
  direction: "Up" | "Down" | "NEUTRAL" | "LONG" | "SHORT";
  type: string;
  patternName: string;
  patternId?: string;
  entry: number;
  entryLevel?: string;
  currentPrice: number;
  target: number;
  targetLevel?: string;
  sl: number;
  stopLevel?: string;
  rr: string;
  cprStatus: string;
  timestamp: number;
  dateStr: string;
  /** Missing on rows created before entry times came from exchange trades. */
  entryTimeSource?: "exchange_trade";
  status: "ACTIVE" | "PASS" | "FAIL" | "EXPIRED";
  outcomeNotes?: string;
  evaluatedAt?: number;
  highestPriceSince?: number;
  lowestPriceSince?: number;
  exitPrice?: number;
  uid?: string;
}

const SIGNALS_COLLECTION = "signalsJournal";
const SIGNALS_LOCAL_KEY = "cpr_signals_journal_cache";
export const SIGNALS_JOURNAL_UPDATED_EVENT = "cpr-signals-journal-updated";

/** Journal rows use Up/Down and LONG/SHORT interchangeably. */
function normalizeSignalDirection(d: unknown): string {
  const x = String(d ?? "").trim().toUpperCase();
  if (x === "UP" || x === "LONG") return "UP";
  if (x === "DOWN" || x === "SHORT") return "DOWN";
  return x;
}

/**
 * True when today's Journal already has a terminal outcome (PASS/FAIL/EXPIRED)
 * for this symbol+direction+pattern. Once resolved for the day, ignore further
 * entry-cross alerts and auto-saves for that setup.
 *
 * Matching is tolerant: direction is normalised (Up/LONG, Down/SHORT) and the
 * pattern may match by display name or by patternId, so a PASS row is found
 * even when the stored label/direction spelling differs slightly.
 */
export function isSignalCompletedToday(
  symbol: string,
  direction: string,
  patternName: string,
  source?: string,
  patternId?: string,
): boolean {
  const todayKey = new Date().toISOString().slice(0, 10);
  const patternSlug = patternName.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase();
  const deterministicId = `${symbol}-${direction}-${patternSlug}-${todayKey}`;
  const sym = symbol.toUpperCase();
  const dir = normalizeSignalDirection(direction);
  const local = getLocalSignalsCache();

  for (const s of local) {
    if (s.status !== "PASS" && s.status !== "FAIL" && s.status !== "EXPIRED") continue;
    if (s.id === deterministicId) return true;
    if (s.symbol?.toUpperCase() !== sym) continue;
    if (source && s.source !== source) continue;
    if (normalizeSignalDirection(s.direction) !== dir) continue;

    const samePattern =
      s.patternName === patternName ||
      (!!patternId && !!s.patternId && s.patternId === patternId) ||
      (!!s.patternId && s.patternId === patternName) ||
      (!!patternId && s.patternName === patternId);
    if (!samePattern) continue;

    if (
      Number.isFinite(s.timestamp) &&
      new Date(s.timestamp).toISOString().slice(0, 10) === todayKey
    ) {
      return true;
    }
  }
  return false;
}

function notifySignalsJournalUpdated(signals: LoggedSignal[]) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SIGNALS_JOURNAL_UPDATED_EVENT, { detail: { signals } }));
  }
}

function signalDocId(uid: string, signalId: string): string {
  return `${uid}::${signalId}`;
}

function getLocalSignalsCache(): LoggedSignal[] {
  try {
    const raw = localStorage.getItem(SIGNALS_LOCAL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalSignalsCache(signals: LoggedSignal[]) {
  try {
    // Keep the most recent 1000 signals to avoid localStorage quotas
    const sorted = [...signals].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 1000);
    localStorage.setItem(SIGNALS_LOCAL_KEY, JSON.stringify(sorted));
  } catch {
    // ignore
  }
}

function mergeSignals(existing: LoggedSignal[], incoming: LoggedSignal[]): LoggedSignal[] {
  const map = new Map<string, LoggedSignal>();
  for (const s of existing) {
    map.set(s.id, s);
  }
  for (const s of incoming) {
    const prev = map.get(s.id);
    if (!prev) {
      map.set(s.id, s);
    } else {
      // If previous has already completed (PASS/FAIL/EXPIRED), retain its outcome
      if (prev.status === "PASS" || prev.status === "FAIL" || prev.status === "EXPIRED") {
        map.set(s.id, { ...s, ...prev });
      } else if (prev.entryTimeSource === "exchange_trade" && s.entryTimeSource !== "exchange_trade") {
        // Don't let a stale cloud copy replace a locally cached exact trade time.
        map.set(s.id, { ...s, ...prev });
      } else {
        map.set(s.id, { ...prev, ...s });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export async function saveSignalToCloud(
  signal: Omit<LoggedSignal, "id">,
  customId?: string
): Promise<string> {
  const signalId = customId || `${signal.symbol}-${signal.direction}-${Date.now()}`;
  // The Journal is Binance-only: Delta / CoinDCX signals are not saved.
  if (!isJournalSource(signal.source)) return signalId;
  const fullSignal: LoggedSignal = {
    ...signal,
    id: signalId,
  };

  // 1. Immediately cache locally
  const current = getLocalSignalsCache();
  saveLocalSignalsCache(mergeSignals(current, [fullSignal]));

  try {
    const uid = await ensureSignedIn();
    const db = getDb();
    const docRef = doc(db, SIGNALS_COLLECTION, signalDocId(uid, signalId));

    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as LoggedSignal;
      if (existing.status === "PASS" || existing.status === "FAIL" || existing.status === "EXPIRED") {
        return signalId;
      }
    }

    const data: LoggedSignal & { updatedAt: any } = {
      ...fullSignal,
      uid,
      updatedAt: serverTimestamp(),
    };

    await setDoc(docRef, data, { merge: true });
    return signalId;
  } catch {
    // Stored locally; cloud sync will happen when online
    return signalId;
  }
}

/**
 * Has this candidate's live price actually reached its entry line yet?
 * Active View / pattern membership only tells you the SETUP matched — it
 * says nothing about whether price has actually crossed the level you'd
 * enter at. Bullish (Up) setups trigger once price reaches or breaks ABOVE
 * their entry line (target is an R-level above, stop is S1 further below);
 * bearish (Down) setups trigger once price reaches or breaks BELOW their
 * entry line (target is an S-level below, stop is R1 further above) — see
 * computeSignalLevels' doc comment in SignalDesk.tsx. Exported so callers
 * (SignalDesk.tsx, App.tsx) can gate on this BEFORE deciding a candidate
 * counts as "submitted today", not just performAutoSave below — otherwise
 * a candidate seen once while still short of entry would get marked
 * submitted and never re-checked for the rest of the day.
 */
export function hasTouchedEntry(
  direction: string,
  entry: number,
  currentPrice: number
): boolean {
  if (direction === "Up") return currentPrice >= entry;
  if (direction === "Down") return currentPrice <= entry;
  // Other direction values (LONG/SHORT/NEUTRAL) carry no BC/TC entry line
  // from computeSignalLevels — nothing defined to gate on here.
  return true;
}

async function performAutoSave(
  signals: Omit<LoggedSignal, "id">[]
): Promise<number> {
  // Belt-and-suspenders: callers are expected to have already filtered on
  // hasTouchedEntry before marking anything "submitted" (see its doc
  // comment), but re-check here too so this function is safe on its own
  // for any future caller that doesn't.
  signals = signals.filter(
    (sig) =>
      // The Journal is Binance-only: Delta / CoinDCX signals are not saved.
      isJournalSource(sig.source) &&
      hasTouchedEntry(sig.direction, sig.entry, sig.currentPrice)
  );
  if (signals.length === 0) return 0;

  const todayKey = new Date().toISOString().slice(0, 10);
  const localList = getLocalSignalsCache();
  const localMap = new Map(localList.map((s) => [s.id, s]));

  const newSignals: LoggedSignal[] = [];
  const upgradedSignals: LoggedSignal[] = [];
  const matchedSignals: LoggedSignal[] = [];
  for (const sig of signals) {
    const patternSlug = sig.patternName.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase();
    const deterministicId = `${sig.symbol}-${sig.direction}-${patternSlug}-${todayKey}`;
    const existing = localMap.get(deterministicId);
    // Once PASS/FAIL/EXPIRED for the day, never re-log or re-touch this setup.
    if (existing && (existing.status === "PASS" || existing.status === "FAIL" || existing.status === "EXPIRED")) {
      continue;
    }
    if (!existing) {
      const fullSig: LoggedSignal = {
        ...sig,
        id: deterministicId,
        dateStr: new Date(sig.timestamp).toLocaleString(),
        status: sig.status || "ACTIVE",
        outcomeNotes: `Auto-saved setup (${todayKey}). Awaiting TP ($${sig.target.toFixed(4)}) or SL ($${sig.sl.toFixed(4)}) outcome.`,
      };
      newSignals.push(fullSig);
      localMap.set(deterministicId, fullSig);
    } else if (
      sig.entryTimeSource === "exchange_trade" &&
      existing.status === "ACTIVE" &&
      existing.entryTimeSource !== "exchange_trade"
    ) {
      const upgraded = {
        ...existing,
        currentPrice: sig.currentPrice,
        timestamp: sig.timestamp,
        dateStr: new Date(sig.timestamp).toLocaleString(),
        entryTimeSource: "exchange_trade" as const,
      };
      upgradedSignals.push(upgraded);
      localMap.set(deterministicId, upgraded);
    } else {
      // Keep the Journal's visible row in sync even when this setup already
      // has its one-per-day record and therefore does not create a duplicate.
      matchedSignals.push(existing);
    }
  }

  // Save to local cache first
  if (newSignals.length > 0 || upgradedSignals.length > 0) {
    saveLocalSignalsCache(Array.from(localMap.values()));
  }
  if (newSignals.length > 0 || upgradedSignals.length > 0 || matchedSignals.length > 0) {
    notifySignalsJournalUpdated([...newSignals, ...upgradedSignals, ...matchedSignals]);
  }

  // Attempt Firestore sync
  try {
    const uid = await ensureSignedIn();
    const db = getDb();

    // Query existing docs for this user
    const q = query(
      collection(db, SIGNALS_COLLECTION),
      where("uid", "==", uid)
    );
    const existingSnap = await getDocs(q);
    const existingDocs = new Map<string, LoggedSignal>();
    existingSnap.forEach((d) => existingDocs.set(d.id, d.data() as LoggedSignal));

    let savedCount = 0;
    const BATCH_SIZE = 400;

    for (let i = 0; i < signals.length; i += BATCH_SIZE) {
      const chunk = signals.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      let hasWrites = false;

      for (const sig of chunk) {
        const patternSlug = sig.patternName.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase();
        const deterministicId = `${sig.symbol}-${sig.direction}-${patternSlug}-${todayKey}`;
        const fullDocId = signalDocId(uid, deterministicId);

        const existing = existingDocs.get(fullDocId);
        if (existing) {
          if (existing.status === "PASS" || existing.status === "FAIL" || existing.status === "EXPIRED") {
            continue;
          }
          if (
            sig.entryTimeSource === "exchange_trade" &&
            existing.status === "ACTIVE" &&
            existing.entryTimeSource !== "exchange_trade"
          ) {
            const docRef = doc(db, SIGNALS_COLLECTION, fullDocId);
            batch.update(docRef, {
              currentPrice: sig.currentPrice,
              timestamp: sig.timestamp,
              dateStr: new Date(sig.timestamp).toLocaleString(),
              entryTimeSource: "exchange_trade",
              updatedAt: serverTimestamp(),
            });
            hasWrites = true;
            savedCount++;
          }
          continue;
        }

        const docRef = doc(db, SIGNALS_COLLECTION, fullDocId);
        const data: LoggedSignal & { createdAt: any; updatedAt: any } = {
          ...sig,
          id: deterministicId,
          uid,
          dateStr: new Date(sig.timestamp).toLocaleString(),
          status: sig.status || "ACTIVE",
          outcomeNotes: `Auto-saved setup (${todayKey}). Awaiting TP ($${sig.target.toFixed(4)}) or SL ($${sig.sl.toFixed(4)}) outcome.`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        batch.set(docRef, data);
        existingDocs.set(fullDocId, data);
        hasWrites = true;
        savedCount++;
      }

      if (hasWrites) {
        await batch.commit();
      }
    }

    return savedCount > 0 ? savedCount : newSignals.length + upgradedSignals.length;
  } catch {
    // When offline or Firestore backend unavailable, return locally saved count
    return newSignals.length + upgradedSignals.length;
  }
}

/**
 * Smart Auto-Save:
 * Uses deterministic ID per symbol/direction/pattern/day.
 * CRITICAL: If a signal already exists, DO NOT overwrite it or reset its status!
 */
export async function autoSaveQualifiedSignals(
  signals: Omit<LoggedSignal, "id">[]
): Promise<number> {
  if (!signals || signals.length === 0) return 0;

  try {
    return await performAutoSave(signals);
  } catch (err: any) {
    const msg = err?.message || String(err);
    if (msg.includes("closing") || msg.includes("Closing")) {
      try {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("pageshow"));
        }
        await new Promise((r) => setTimeout(r, 600));
        return await performAutoSave(signals);
      } catch {
        return 0;
      }
    }
    return 0;
  }
}

export async function fetchSavedSignalsFromCloud(): Promise<LoggedSignal[]> {
  const localList = getLocalSignalsCache();

  try {
    const uid = await ensureSignedIn();
    const db = getDb();
    const q = query(
      collection(db, SIGNALS_COLLECTION),
      where("uid", "==", uid)
    );
    const snapshot = await getDocs(q);
    const cloudList: LoggedSignal[] = [];

    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as LoggedSignal;
      cloudList.push(data);
    });

    const merged = mergeSignals(localList, cloudList);
    saveLocalSignalsCache(merged);
    return merged;
  } catch {
    // Offline / Firestore unavailable: return local cached signals
    return localList;
  }
}

export async function deleteSavedSignalFromCloud(id: string): Promise<void> {
  // 1. Remove from local cache immediately
  const localList = getLocalSignalsCache().filter((s) => s.id !== id);
  saveLocalSignalsCache(localList);

  const uid = await ensureSignedIn();
  const db = getDb();
  const docRef = doc(db, SIGNALS_COLLECTION, signalDocId(uid, id));
  await deleteDoc(docRef);
}

export async function clearAllSignalsFromCloud(signalIds: string[]): Promise<void> {
  if (!signalIds || signalIds.length === 0) return;

  // 1. Clear from local cache immediately
  const toDelete = new Set(signalIds);
  const remaining = getLocalSignalsCache().filter((s) => !toDelete.has(s.id));
  saveLocalSignalsCache(remaining);

  const uid = await ensureSignedIn();
  const db = getDb();
  const BATCH_SIZE = 400;

  for (let i = 0; i < signalIds.length; i += BATCH_SIZE) {
    const chunk = signalIds.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    for (const id of chunk) {
      const docRef = doc(db, SIGNALS_COLLECTION, signalDocId(uid, id));
      batch.delete(docRef);
    }
    await batch.commit();
  }
}

/**
 * One-time cleanup for the Binance-only Journal: permanently deletes this
 * user's saved Delta and CoinDCX records (Firestore + local cache). Returns how
 * many were deleted. Throws if the Firestore delete fails, so the caller can
 * leave its "done" flag unset and retry next time.
 */
export async function purgeLegacyExchangeSignals(): Promise<number> {
  const all = await fetchSavedSignalsFromCloud();
  const ids = pickLegacyExchangeSignalIds(all);
  if (ids.length === 0) return 0;
  await clearAllSignalsFromCloud(ids);
  return ids.length;
}

export async function updateSignalOutcomeInCloud(
  id: string,
  update: Partial<LoggedSignal>
): Promise<void> {
  // 1. Update local cache immediately
  const localList = getLocalSignalsCache().map((s) => (s.id === id ? { ...s, ...update } : s));
  saveLocalSignalsCache(localList);
  const updatedRow = localList.find((s) => s.id === id);
  if (updatedRow) notifySignalsJournalUpdated([updatedRow]);

  try {
    const uid = await ensureSignedIn();
    const db = getDb();
    const docRef = doc(db, SIGNALS_COLLECTION, signalDocId(uid, id));

    const cleanUpdate: Record<string, any> = { updatedAt: serverTimestamp() };
    for (const [key, val] of Object.entries(update)) {
      if (val !== undefined) {
        cleanUpdate[key] = val;
      }
    }

    await updateDoc(docRef, cleanUpdate);
  } catch {
    // non-blocking
  }
}

/** Deterministic Journal id for (symbol, direction, pattern) on a UTC day. */
export function buildTodaySignalId(
  symbol: string,
  direction: string,
  patternName: string,
  dayKey: string = new Date().toISOString().slice(0, 10),
): string {
  const patternSlug = patternName.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase();
  return `${symbol}-${direction}-${patternSlug}-${dayKey}`;
}

/** Today's journal row for this setup, if any (local cache). */
export function getTodayLoggedSignal(
  symbol: string,
  direction: string,
  patternName: string,
  source?: string,
): LoggedSignal | undefined {
  const id = buildTodaySignalId(symbol, direction, patternName);
  const local = getLocalSignalsCache();
  const byId = local.find((s) => s.id === id);
  if (byId) return byId;
  const todayKey = new Date().toISOString().slice(0, 10);
  return local.find(
    (s) =>
      s.symbol?.toUpperCase() === symbol.toUpperCase() &&
      normalizeSignalDirection(s.direction) === normalizeSignalDirection(direction) &&
      s.patternName === patternName &&
      (!source || s.source === source) &&
      Number.isFinite(s.timestamp) &&
      new Date(s.timestamp).toISOString().slice(0, 10) === todayKey,
  );
}

/**
 * Persist a live Pass/Fail onto today's Journal row (ACTIVE → PASS/FAIL).
 * No-op if no row, already terminal, or status is not PASS/FAIL.
 */
export async function persistLiveJournalOutcome(args: {
  symbol: string;
  direction: string;
  patternName: string;
  source?: string;
  signalId?: string;
  status: "PASS" | "FAIL";
  exitPrice?: number;
  notes?: string;
}): Promise<boolean> {
  const existing = args.signalId
    ? getLocalSignalsCache().find((signal) => signal.id === args.signalId)
    : getTodayLoggedSignal(
        args.symbol,
        args.direction,
        args.patternName,
        args.source,
      );
  if (!existing) return false;
  if (
    existing.symbol.toUpperCase() !== args.symbol.toUpperCase() ||
    (args.source && existing.source !== args.source)
  ) {
    return false;
  }
  if (
    existing.status === "PASS" ||
    existing.status === "FAIL" ||
    existing.status === "EXPIRED"
  ) {
    return false;
  }
  if (existing.status !== "ACTIVE") return false;

  await updateSignalOutcomeInCloud(existing.id, {
    status: args.status,
    exitPrice: args.exitPrice,
    evaluatedAt: Date.now(),
    outcomeNotes:
      args.notes ||
      (args.status === "PASS"
        ? `Target achieved (live sync).`
        : `Stop hit (live sync).`),
  });
  return true;
}

/**
 * Fast direct kline fetcher with fast timeout & Futures priority
 */
interface OutcomeCandle {
  high: number;
  low: number;
}

async function fetchKlinesFast(
  signal: LoggedSignal,
  maxEndTimeMs?: number,
): Promise<OutcomeCandle[] | null> {
  const startTime = Number.isFinite(signal.timestamp) ? signal.timestamp : Date.now() - 7 * 24 * 60 * 60 * 1000;
  const endTime = maxEndTimeMs !== undefined ? Math.min(Date.now(), maxEndTimeMs) : Date.now();
  if (startTime >= endTime) return null;

  if (signal.source === "delta") {
    try {
      const now = Math.floor(endTime / 1000);
      const start = Math.floor(startTime / 1000);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(
        `https://api.india.delta.exchange/v2/history/candles?symbol=${encodeURIComponent(signal.symbol)}&resolution=1h&start=${start}&end=${now}`,
        { signal: controller.signal, cache: "no-store" }
      );
      clearTimeout(timeoutId);
      if (!response.ok) return null;

      const body = await response.json();
      const rows: unknown[] = Array.isArray(body.result)
        ? body.result
        : Array.isArray(body.result?.candles)
          ? body.result.candles
          : Array.isArray(body.candles)
            ? body.candles
            : Array.isArray(body)
              ? body
              : [];
      return rows
        .map((row) => row as { time?: number; high?: number; low?: number })
        .sort((a, b) => Number(a.time) - Number(b.time))
        .map((candle) => ({ high: Number(candle.high), low: Number(candle.low) }))
        .filter((candle) => Number.isFinite(candle.high) && Number.isFinite(candle.low));
    } catch {
      return null;
    }
  }

  const cleanSymbol = signal.symbol.replace(/[\/_\-]/g, "").toUpperCase();
  const binanceSymbol = cleanSymbol.endsWith("USDT") ? cleanSymbol : `${cleanSymbol}USDT`;

  /** Pull 1h (then 15m) candles from entry → endTime, paginating past the 1000-bar cap. */
  async function fetchBinanceRange(interval: "1h" | "15m", bases: string[]): Promise<OutcomeCandle[]> {
    const out: OutcomeCandle[] = [];
    const seen = new Set<string>();
    for (const base of bases) {
      let cursor = startTime;
      let pages = 0;
      while (cursor < endTime && pages < 20) {
        pages += 1;
        const url =
          `${base}?symbol=${binanceSymbol}&interval=${interval}` +
          `&startTime=${cursor}&endTime=${endTime}&limit=1000`;
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 8000);
          const resp = await fetch(url, { signal: controller.signal, cache: "no-store" });
          clearTimeout(timeoutId);
          if (!resp.ok) break;
          const data = await resp.json();
          if (!Array.isArray(data) || data.length === 0) break;
          for (const k of data) {
            const openTime = Number(k[0]);
            const high = Number(k[2]);
            const low = Number(k[3]);
            if (!Number.isFinite(high) || !Number.isFinite(low)) continue;
            const key = `${openTime}:${high}:${low}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ high, low });
          }
          const lastOpen = Number(data[data.length - 1][0]);
          if (!Number.isFinite(lastOpen) || lastOpen <= cursor) break;
          // Next page starts after the last bar
          cursor = lastOpen + 1;
          if (data.length < 1000) break;
        } catch {
          break;
        }
      }
      if (out.length > 0) return out;
    }
    return out;
  }

  const futuresBases = [
    "https://fapi.binance.com/fapi/v1/klines",
  ];
  const spotBases = [
    "https://data-api.binance.vision/api/v3/klines",
    "https://api.binance.com/api/v3/klines",
  ];

  let candles = await fetchBinanceRange("1h", futuresBases);
  if (candles.length === 0) candles = await fetchBinanceRange("1h", spotBases);
  if (candles.length === 0) candles = await fetchBinanceRange("15m", futuresBases);
  if (candles.length === 0) candles = await fetchBinanceRange("15m", spotBases);
  return candles.length > 0 ? candles : null;
}

export async function evaluateSignalOutcome(
  signal: LoggedSignal,
  livePrice?: number
): Promise<Partial<LoggedSignal> | null> {
  if (signal.status !== "ACTIVE") return null;

  const carryT1 = isViewCarryT1Enabled(signal.patternId, signal.patternName);
  const now = Date.now();
  const windowEndMs = Number.isFinite(signal.timestamp)
    ? signalWindowEndMs(signal.timestamp, carryT1)
    : undefined;
  const withinWindow = windowEndMs === undefined || now < windowEndMs;

  try {
    const klines: SignalOutcomeCandle[] =
      (await fetchKlinesFast(signal, windowEndMs !== undefined ? windowEndMs - 1 : undefined)) ?? [];
    // Live price is a final synthetic candle only while inside the View's
    // active window (T for same-day Views, T..T+1 for Carry T+1 Views).
    if (withinWindow && livePrice !== undefined && Number.isFinite(livePrice) && livePrice > 0) {
      klines.push({ high: livePrice, low: livePrice });
    }
    if (klines.length === 0) {
      if (isPastSignalCarryWindow(signal.timestamp, now, carryT1)) {
        return {
          status: "EXPIRED",
          outcomeNotes: carryT1
            ? "Expired after T+1 without hitting target or stop"
            : "Expired at 05:30 IST rollover without hitting target or stop",
          evaluatedAt: now,
        };
      }
      return null;
    }

    const outcome = evaluateSignalCandles(signal, klines, now, carryT1);
    // If candle-walk stayed ACTIVE, resolve from extremes so an older row
    // that already hit TP (then pulled back) becomes PASS and stays terminal.
    if (outcome.status === "ACTIVE") {
      const isUp = signal.direction === "Up" || signal.direction === "LONG";
      const isDown = signal.direction === "Down" || signal.direction === "SHORT";
      const hi = outcome.highestPriceSince;
      const lo = outcome.lowestPriceSince;
      if (isUp && Number.isFinite(signal.target) && hi >= signal.target) {
        return {
          ...outcome,
          status: "PASS",
          exitPrice: signal.target,
          outcomeNotes: `Target achieved at $${Number(signal.target).toFixed(4)} (high since entry ${hi.toFixed(6)})`,
        };
      }
      if (isDown && Number.isFinite(signal.target) && lo <= signal.target) {
        return {
          ...outcome,
          status: "PASS",
          exitPrice: signal.target,
          outcomeNotes: `Target achieved at $${Number(signal.target).toFixed(4)} (low since entry ${lo.toFixed(6)})`,
        };
      }
      if (isUp && Number.isFinite(signal.sl) && lo <= signal.sl) {
        return {
          ...outcome,
          status: "FAIL",
          exitPrice: signal.sl,
          outcomeNotes: `Stopped out at $${Number(signal.sl).toFixed(4)} (low since entry ${lo.toFixed(6)})`,
        };
      }
      if (isDown && Number.isFinite(signal.sl) && hi >= signal.sl) {
        return {
          ...outcome,
          status: "FAIL",
          exitPrice: signal.sl,
          outcomeNotes: `Stopped out at $${Number(signal.sl).toFixed(4)} (high since entry ${hi.toFixed(6)})`,
        };
      }
    }
    return outcome;
  } catch (err) {
    console.warn("Evaluation error for", signal.symbol, err);
    return null;
  }
}
