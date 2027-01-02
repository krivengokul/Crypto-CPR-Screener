import { memo, useState, useEffect, useMemo, useRef, useCallback, type CSSProperties } from "react";
import {
  LoggedSignal,
  fetchSavedSignalsFromCloud,
  deleteSavedSignalFromCloud,
  evaluateSignalOutcome,
  updateSignalOutcomeInCloud,
  clearAllSignalsFromCloud,
  purgeLegacyExchangeSignals,
  SIGNALS_JOURNAL_UPDATED_EVENT,
} from "@/lib/signalTracker";
import { LEGACY_EXCHANGE_PURGE_FLAG } from "@/lib/journalPurge";
import {
  calculateGrossReturnPct,
  summarizePaperTrades,
} from "@/lib/paperTrading";
import { fmt, getChartUrl, openChartInNewTab, hasKnownChartMapping } from "@/pages/ScreenerUtils";
import { fetchBinanceFuturesPrices } from "@/lib/binance";
import { VIEWS, getView } from "@/lib/views";
import { formatTradFiSubtitle } from "@/lib/tradfiDisplay";
import { getBinanceAssetClass } from "@/lib/binance";
import { livePriceCrossedBoundary } from "@/lib/signalOutcome";

import {
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Trash2,
  Download,
  AlertCircle,
  Database,
  Search,
  ExternalLink,
} from "lucide-react";


// Light-glass plum-magenta selected state for the Journal status tabs. Same
// structure as the Backtest exchange group (flush tabs in a bordered rounded
// container, translucent tinted selected tab), just tinted with the plum
// magenta glass color: a faint white gloss over the top half on a translucent
// magenta body, with a soft inner rim.
const GLASS_MAGENTA_STYLE: CSSProperties = {
  background:
    "linear-gradient(to bottom, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.05) 48%, rgba(255,255,255,0) 50%), " +
    "linear-gradient(to bottom, rgba(190,60,160,0.38) 0%, rgba(140,20,105,0.30) 55%, rgba(200,90,175,0.34) 100%)",
  boxShadow:
    "inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -1px 3px rgba(255,150,220,0.25)",
};

function priceKey(source: LoggedSignal["source"], symbol: string): string {
  return source + ":" + symbol.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

/**
 * Stable string of the source:symbol keys that still need live prices
 * (ACTIVE signals only — PASS/FAIL rows never need a live price to resolve).
 * Being a primitive string, it only changes when the *set* of tracked symbols
 * changes, so the polling effect is not torn down by unrelated signal updates
 * (cloud sync, deletes, outcome writes).
 */
function activePriceKeys(signals: LoggedSignal[]): string {
  return Array.from(
    new Set(
      signals
        .filter((s) => s.status === "ACTIVE")
        .map((s) => priceKey(s.source, s.symbol))
    )
  )
    .sort()
    .join("|");
}

// Pattern-label -> view key, built once. Replaces a VIEWS.find() scan
// (thousands of entries) that ran for every row on every render. `find`
// returned the first match, so the first occurrence wins here too.
let viewKeyByLabel: Map<string, string> | null = null;
function viewKeyForLabel(label: string): string | undefined {
  if (!viewKeyByLabel) {
    viewKeyByLabel = new Map();
    for (const view of VIEWS) {
      if (view.kind === "view" && !viewKeyByLabel.has(view.label)) {
        viewKeyByLabel.set(view.label, view.key);
      }
    }
  }
  return viewKeyByLabel.get(label);
}

const LIVE_PRICE_POLL_MS = 45_000;

const JournalRow = memo(function JournalRow({
  item,
  livePrice,
  onDelete,
}: {
  item: LoggedSignal;
  livePrice: number;
  onDelete: (id: string) => void;
}) {
  const isUp = item.direction === "Up" || (item.direction as string) === "LONG";
  const isDown = item.direction === "Down" || (item.direction as string) === "SHORT";
  const isPass = item.status === "PASS";
  const isFail = item.status === "FAIL";
  const isActive = item.status === "ACTIVE";
  const grossReturnPct = calculateGrossReturnPct(item);
  // Down views use bright pink (not rose) for favorable / below-entry live price.
  const livePriceStyle: CSSProperties | undefined = Number.isFinite(livePrice)
    ? isUp
      ? livePrice > item.entry
        ? { color: "#34d399" }
        : livePrice < item.sl
          ? { color: "#ff6bb5" }
          : { color: "#ffffff" }
      : isDown
        ? livePrice < item.entry
          ? { color: "#ff6bb5" }
          : livePrice > item.sl
            ? { color: "#34d399" }
            : { color: "#ffffff" }
        : { color: "#ffffff" }
    : { color: "#ffffff" };
  const autoSavedDate =
    item.outcomeNotes?.match(/^Auto-saved setup \((\d{4}-\d{2}-\d{2})\)\./)?.[1] ??
    (Number.isFinite(item.timestamp) && Number.isFinite(new Date(item.timestamp).getTime())
      ? new Date(item.timestamp).toISOString().slice(0, 10)
      : "unknown date");
  const viewCode = item.patternId ?? viewKeyForLabel(item.patternName);

  return (
    <tr className="hover:bg-[#121d2e] transition font-mono">
      <td className="py-2.5 px-3 whitespace-nowrap">
        <div className="flex flex-col items-start">
          <div className="flex items-center gap-1 font-bold text-white">
            <span>{item.symbol}</span>
            {hasKnownChartMapping(item.symbol, item.source) ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openChartInNewTab(getChartUrl(item.symbol, item.source));
                }}
                className="text-muted-foreground hover:text-primary transition-colors shrink-0"
                title="Open on TradingView"
              >
                <ExternalLink className="w-3 h-3" />
              </button>
            ) : (
              <span
                className="text-muted-foreground/30 cursor-not-allowed inline-flex shrink-0"
                title="Not available on TradingView"
              >
                <ExternalLink className="w-3 h-3" />
              </span>
            )}
          </div>
          <span className="mt-0.5 text-[10px] font-mono text-slate-400">
            {item.entryTimeSource === "exchange_trade"
              ? item.dateStr
              : "Entry time unverified"}
          </span>
          {(() => {
            const tradfi = formatTradFiSubtitle(item.symbol);
            const ac = getBinanceAssetClass(item.symbol);
            const line =
              tradfi ??
              (ac === "COMMOD" ? "COMMODITY" : ac === "TRADFI" ? "STOCK" : "CRYPTO");
            const named = Boolean(tradfi);
            return (
              <span
                className={
                  named
                    ? "mt-0.5 text-[10px] leading-none text-sky-300/90 font-sans font-medium"
                    : "mt-0.5 text-[10px] leading-none text-slate-500 font-sans font-medium"
                }
                title={line}
              >
                {line}
              </span>
            );
          })()}
        </div>
      </td>
      <td className="py-2.5 px-3 whitespace-nowrap">
        <div
          className={`font-medium ${isUp ? "text-emerald-400" : isDown ? "" : "text-slate-300"}`}
          style={isDown ? { color: "#ff6bb5" } : undefined}
        >
          {item.patternName}
        </div>
        {(() => {
          const view = (item.patternId && getView(item.patternId)) || (viewCode ? getView(viewCode) : undefined)
            || VIEWS.find((v) => v.kind === "view" && v.label === item.patternName);
          if (!view) return null;
          const fullOn = view.requireFullMatch === true;
          const prevOn = view.requirePrevFullMatch === true;
          const carryOn = view.carryT1 === true;
          return (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono">
              <span className={fullOn ? "text-emerald-400" : "text-slate-500"} title="13/13 Level Check required for this View">
                13/13: {fullOn ? "ON" : "OFF"}
              </span>
              <span className={prevOn ? "text-emerald-400" : "text-slate-500"} title="P-13/13 (prev vs prev-prev) required for this View">
                P-13/13: {prevOn ? "ON" : "OFF"}
              </span>
              <span className={carryOn ? "text-orange-400" : "text-slate-500"} title="Carry active trades across 05:30 IST into T+1">
                T+1: {carryOn ? "ON" : "OFF"}
              </span>
            </div>
          );
        })()}
        {viewCode && (
          <div className="mt-0.5 text-[10px] font-mono text-slate-400">
            {viewCode}
          </div>
        )}
      </td>
      <td className="py-2.5 px-3 font-bold whitespace-nowrap" style={livePriceStyle}>
        {fmt(livePrice)}
      </td>
      <td className="py-2.5 px-3 font-bold whitespace-nowrap">
        <div className="space-y-0.5">
          {isDown ? (
            <>
              <div className="text-rose-400" title="Stop loss">
                <span className="text-xs mr-1 text-rose-500">◎</span>{fmt(item.sl)}
              </div>
              <div className="text-sky-300">{fmt(item.entry)}</div>
              <div style={{ color: "#ff6bb5" }} title="Target">
                <span className="text-xs mr-1" style={{ color: "#ff6bb5" }}>◎</span>{fmt(item.target)}
              </div>
            </>
          ) : (
            <>
              <div className="text-emerald-400">
                <span className="text-xs mr-1 text-emerald-500">◎</span>{fmt(item.target)}
              </div>
              <div className="text-sky-300">{fmt(item.entry)}</div>
              <div className="text-rose-400">{fmt(item.sl)}</div>
            </>
          )}
        </div>
      </td>
      <td className="py-2.5 px-3 text-cyan-300 font-bold whitespace-nowrap">{item.rr}</td>
      <td className={`py-2.5 px-3 font-bold whitespace-nowrap ${
        grossReturnPct === null
          ? "text-slate-500"
          : grossReturnPct >= 0
            ? "text-emerald-400"
            : "text-rose-400"
      }`}>
        {grossReturnPct === null
          ? "—"
          : `${grossReturnPct >= 0 ? "+" : ""}${grossReturnPct.toFixed(2)}%`}
      </td>
      <td className="py-2.5 px-3 text-center whitespace-nowrap">
        <span
          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
            isPass && isUp
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/50 shadow-[0_0_8px_rgba(16,185,129,0.3)]"
              : isPass && isDown
              ? "border shadow-[0_0_8px_rgba(255,107,181,0.35)]"
              : isPass
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/50 shadow-[0_0_8px_rgba(16,185,129,0.3)]"
              : isFail
              ? "bg-red-500/20 text-red-400 border border-red-500/50"
              : isActive
              ? "bg-amber-500/20 text-amber-400 border border-amber-500/40"
              : "bg-slate-700/40 text-slate-400 border border-slate-600"
          }`}
          style={
            isPass && isDown
              ? {
                  color: "#ff6bb5",
                  borderColor: "rgba(255,107,181,0.55)",
                  background: "rgba(255,107,181,0.15)",
                }
              : undefined
          }
        >
          {isPass ? (
            <CheckCircle2 className="w-3 h-3" />
          ) : isFail ? (
            <XCircle className="w-3 h-3" />
          ) : (
            <Clock className="w-3 h-3" />
          )}
          {item.status}
        </span>
      </td>
      <td className="py-2.5 px-3 text-slate-300 font-sans text-[11px] max-w-xs">
        {isActive ? (
          <div className="space-y-0.5">
            <div>Auto-saved setup ({autoSavedDate}).</div>
            <div>Awaiting TP/SL</div>
          </div>
        ) : (
          item.outcomeNotes || "—"
        )}
      </td>
      <td className="py-2.5 px-3 text-right">
        <button
          onClick={() => onDelete(item.id)}
          className="p-1 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded transition cursor-pointer"
          title="Delete signal"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </td>
    </tr>
  );
});

export default function SignalsJournal() {
  const [signals, setSignals] = useState<LoggedSignal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [evalProgress, setEvalProgress] = useState<{ done: number; total: number } | null>(null);
  const [filterStatus, setFilterStatus] = useState<"ALL" | "ACTIVE" | "PASS" | "FAIL">("ALL");
  // The Journal is intentionally Binance-only. Other exchange records remain stored,
  // but are excluded from the table, stats, exports, and Journal actions.
  const binanceSignals = useMemo(
    () => signals.filter((signal) => signal.source === "binance"),
    [signals],
  );
  const [searchTerm, setSearchTerm] = useState("");

  const loadSignals = async (showRefreshIndicator = false) => {
    // Keep the existing table mounted during live Journal updates. The loading
    // placeholder is only for the first load; background syncs and manual
    // refreshes update rows in place without a page-sized flash.
    if (showRefreshIndicator) setRefreshing(true);
    try {
      const data = await fetchSavedSignalsFromCloud();
      setSignals(data);
    } finally {
      setLoading(false);
      if (showRefreshIndicator) setRefreshing(false);
    }
  };

  useEffect(() => {
    void (async () => {
      await loadSignals();
      // One-time cleanup: the Journal is Binance-only, so permanently delete
      // this browser's older Delta / CoinDCX records. The flag is only set
      // after a successful delete, so a failed/offline run retries next time.
      try {
        if (localStorage.getItem(LEGACY_EXCHANGE_PURGE_FLAG)) return;
        await purgeLegacyExchangeSignals();
        localStorage.setItem(LEGACY_EXCHANGE_PURGE_FLAG, new Date().toISOString());
        await loadSignals();
      } catch {
        /* retry on next visit */
      }
    })();
  }, []);

  useEffect(() => {
    const refreshJournal = (event: Event) => {
      const rows = (event as CustomEvent<{ signals?: LoggedSignal[] }>).detail?.signals;
      if (rows?.length) {
        setSignals((previous) => {
          const byId = new Map(previous.map((signal) => [signal.id, signal]));
          rows.forEach((signal) => byId.set(signal.id, { ...byId.get(signal.id), ...signal }));
          return Array.from(byId.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        });
      }
      // Reconcile with Firestore in the background after applying the local
      // row immediately; loadSignals keeps the current table mounted.
      void loadSignals();
    };
    window.addEventListener(SIGNALS_JOURNAL_UPDATED_EVENT, refreshJournal);
    return () => window.removeEventListener(SIGNALS_JOURNAL_UPDATED_EVENT, refreshJournal);
  }, []);

  const activeKeys = useMemo(() => activePriceKeys(binanceSignals), [binanceSignals]);

  useEffect(() => {
    if (!activeKeys) {
      setLivePrices((previous) => (Object.keys(previous).length === 0 ? previous : {}));
      return;
    }

    // Only Binance signals are included in activeKeys.
    const binanceSymbols = activeKeys
      .split("|")
      .map((key) => key.slice(key.indexOf(":") + 1))
      .filter(Boolean);

    let cancelled = false;
    let running = false;
    let lastRefreshAt = 0;
    let visibilityTimer: number | undefined;

    const refreshLivePrices = async () => {
      // No point polling while the tab is in the background; the
      // visibilitychange handler below catches up as soon as it is shown.
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (running) return; // never stack overlapping polls on a slow network
      running = true;
      lastRefreshAt = Date.now();
      try {
        const next: Record<string, number> = {};
        const tasks: Promise<void>[] = [];

        if (binanceSymbols.length > 0) {
          tasks.push(
            fetchBinanceFuturesPrices(binanceSymbols).then((prices) => {
              prices.forEach((price, symbol) => {
                next[priceKey("binance", symbol)] = price;
              });
            })
          );
        }

        await Promise.allSettled(tasks);
        if (!cancelled) {
          setLivePrices((previous) => ({ ...previous, ...next }));
        }
      } finally {
        running = false;
      }
    };

    void refreshLivePrices();
    const interval = window.setInterval(() => void refreshLivePrices(), LIVE_PRICE_POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRefreshAt < 20_000) return;
      if (visibilityTimer !== undefined) window.clearTimeout(visibilityTimer);
      visibilityTimer = window.setTimeout(() => {
        if (!cancelled) void refreshLivePrices();
      }, 250);
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      if (visibilityTimer !== undefined) window.clearTimeout(visibilityTimer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // activeKeys is a stable string: the interval is NOT restarted by every
    // change to the signals array, only when the tracked symbol set changes.
  }, [activeKeys]);

  const handleClearAll = async () => {
    if (binanceSignals.length === 0) return;
    const confirm = window.confirm("Are you sure you want to clear all Binance signals from your journal?");
    if (!confirm) return;
    setLoading(true);
    setError(null);
    try {
      await clearAllSignalsFromCloud(binanceSignals.map((s) => s.id));
      await loadSignals();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Cloud delete failed. Your saved signals were not deleted.");
      await loadSignals();
    } finally {
      setLoading(false);
    }
  };

  // High-speed parallel evaluation with live progress and immediate state updates
  const handleEvaluateAll = async () => {
    const activeSignals = binanceSignals.filter((s) => s.status === "ACTIVE");
    if (activeSignals.length === 0) return;

    setEvaluating(true);
    setEvalProgress({ done: 0, total: activeSignals.length });

    try {
      const CONCURRENCY = 6;
      let completedCount = 0;

      for (let i = 0; i < activeSignals.length; i += CONCURRENCY) {
        const batch = activeSignals.slice(i, i + CONCURRENCY);
        const batchResults = await Promise.all(
          batch.map(async (sig) => {
            const update = await evaluateSignalOutcome(sig, livePrices[priceKey(sig.source, sig.symbol)]);
            if (update && update.status !== sig.status) {
              await updateSignalOutcomeInCloud(sig.id, update);
              return { id: sig.id, update };
            }
            return null;
          })
        );

        // Update local React state immediately for this batch
        setSignals((prev) =>
          prev.map((item) => {
            const match = batchResults.find((r) => r && r.id === item.id);
            if (match && match.update) {
              return { ...item, ...match.update };
            }
            return item;
          })
        );

        completedCount += batch.length;
        setEvalProgress({ done: Math.min(completedCount, activeSignals.length), total: activeSignals.length });
      }
    } finally {
      setEvaluating(false);
      setEvalProgress(null);
    }
  };

  // Auto-resolve: as soon as a live price has reached an ACTIVE signal's
  // target or stop, run the outcome check instead of waiting for the user to
  // press Auto-Check. Each signal is auto-checked at most once per page load
  // so a check that can't resolve it (e.g. history fetch failed) can't loop.
  const autoCheckedRef = useRef<Set<string>>(new Set());
  const evaluateInFlight = useRef(false);
  useEffect(() => {
    if (evaluating || evaluateInFlight.current) return;
    const crossed = binanceSignals.filter(
      (s) =>
        s.status === "ACTIVE" &&
        !autoCheckedRef.current.has(s.id) &&
        livePriceCrossedBoundary(s, livePrices[priceKey(s.source, s.symbol)])
    );
    if (crossed.length === 0) return;
    crossed.forEach((s) => autoCheckedRef.current.add(s.id));
    evaluateInFlight.current = true;
    void handleEvaluateAll().finally(() => {
      evaluateInFlight.current = false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [binanceSignals, livePrices, evaluating]);

  // Stable identity so memoised rows are not re-rendered by unrelated state.
  // loadSignals only touches state setters + imports, so no stale closure.
  const handleDelete = useCallback(async (id: string) => {
    setError(null);
    try {
      await deleteSavedSignalFromCloud(id);
      setSignals((prev) => prev.filter((s) => s.id !== id));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Cloud delete failed. Your saved signal was not deleted.");
      await loadSignals();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExportCSV = () => {
    if (binanceSignals.length === 0) return;
    const headers = [
      "ID",
      "Date",
      "Symbol",
      "Source",
      "Direction",
      "Pattern",
      "Entry",
      "Target",
      "StopLoss",
      "R/R",
      "Status",
      "Gross Return (%)",
      "Outcome Notes",
    ];
    const rows = binanceSignals.map((s) => [
      s.id,
      s.dateStr,
      s.symbol,
      s.source,
      s.direction,
      s.patternName,
      s.entry,
      s.target,
      s.sl,
      s.rr,
      s.status,
      calculateGrossReturnPct(s)?.toFixed(2) ?? "",
      `"${s.outcomeNotes || ""}"`,
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `binance_signals_journal_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filtered = useMemo(() => {
    return binanceSignals.filter((s) => {
      if (filterStatus !== "ALL" && s.status !== filterStatus) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          s.symbol.toLowerCase().includes(q) ||
          s.patternName.toLowerCase().includes(q) ||
          s.dateStr.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [binanceSignals, filterStatus, searchTerm]);

  const stats = useMemo(() => summarizePaperTrades(binanceSignals), [binanceSignals]);

  return (
    <div className="flex-1 flex flex-col h-full bg-[#080d15] text-slate-100 overflow-hidden select-none">
      {/* Header Banner */}
      <div className="p-4 border-b border-[#1e2d3d] bg-[#0c131f] flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center shadow-md">
            <Database className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-white tracking-wide">
                BINANCE SIGNAL JOURNAL &amp; PAPER-TRADE TRACKER
              </h1>
              <span className="text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full">
                SIMULATION ONLY
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Signals are auto-saved; run Auto-Check to resolve target/stop outcomes. Gross price returns exclude sizing, fees, and slippage.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        {error && (
        <div role="alert" className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          Cloud delete failed: {error}
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => void loadSignals(true)}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-lg bg-[#162130] hover:bg-[#1e2f47] border border-[#22354a] disabled:opacity-50 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
            title="Reload signals from Firestore"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleEvaluateAll}
            disabled={evaluating || binanceSignals.length === 0}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shadow transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${evaluating ? "animate-spin" : ""}`} />
            <span>
              {evalProgress
                ? `Checking (${evalProgress.done}/${evalProgress.total})...`
                : "Auto-Check Pass / Fail"}
            </span>
          </button>

          <button
            onClick={handleClearAll}
            disabled={loading || binanceSignals.length === 0}
            className="px-2.5 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-800/40 disabled:opacity-50 text-rose-300 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
            title="Clear all Binance signals"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear Binance</span>
          </button>

          <button
            onClick={handleExportCSV}
            disabled={binanceSignals.length === 0}
            className="px-3 py-1.5 rounded-lg bg-[#162130] hover:bg-[#1e2f47] border border-[#22354a] disabled:opacity-50 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Metrics Summary Strip */}
      <div className="px-4 py-3 bg-[#0a101b] border-b border-[#1b263b] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3 shrink-0">
        <div className="bg-[#121a28] border border-[#1e2d3d] p-2.5 rounded-lg">
          <div className="text-[10px] uppercase font-mono text-slate-400">Total Saved</div>
          <div className="text-lg font-black text-white font-mono">{stats.total}</div>
        </div>

        <div className="bg-[#121a28] border border-emerald-500/30 p-2.5 rounded-lg">
          <div className="text-[10px] uppercase font-mono text-emerald-400 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Target Hit (Pass)
          </div>
          <div className="text-lg font-black text-emerald-400 font-mono">{stats.pass}</div>
        </div>

        <div className="bg-[#121a28] border border-red-500/30 p-2.5 rounded-lg">
          <div className="text-[10px] uppercase font-mono text-red-400 flex items-center gap-1">
            <XCircle className="w-3 h-3" /> Stopped Out (Fail)
          </div>
          <div className="text-lg font-black text-red-400 font-mono">{stats.fail}</div>
        </div>

        <div className="bg-[#121a28] border border-amber-500/30 p-2.5 rounded-lg">
          <div className="text-[10px] uppercase font-mono text-amber-400 flex items-center gap-1">
            <Clock className="w-3 h-3" /> Active / Open
          </div>
          <div className="text-lg font-black text-amber-400 font-mono">{stats.active}</div>
        </div>

        <div className="bg-[#121a28] border border-slate-500/30 p-2.5 rounded-lg">
          <div className="text-[10px] uppercase font-mono text-slate-400">Expired</div>
          <div className="text-lg font-black text-slate-300 font-mono">{stats.expired}</div>
        </div>

        <div className="bg-[#121a28] border border-cyan-500/30 p-2.5 rounded-lg">
          <div className="text-[10px] uppercase font-mono text-cyan-400">Win Rate</div>
          <div className="text-lg font-black text-cyan-300 font-mono">
            {stats.winRatePct === null ? "—" : `${stats.winRatePct.toFixed(1)}%`}
          </div>
        </div>

        <div className="bg-[#121a28] border border-violet-500/30 p-2.5 rounded-lg">
          <div className="text-[10px] uppercase font-mono text-violet-300">Avg. Gross Return</div>
          <div className={`text-lg font-black font-mono ${
            stats.averageGrossReturnPct === null
              ? "text-slate-400"
              : stats.averageGrossReturnPct >= 0
                ? "text-emerald-400"
                : "text-rose-400"
          }`}>
            {stats.averageGrossReturnPct === null
              ? "—"
              : `${stats.averageGrossReturnPct >= 0 ? "+" : ""}${stats.averageGrossReturnPct.toFixed(2)}%`}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="px-4 py-2 border-b border-[#1b263b] bg-[#0d1422] flex items-center justify-between gap-3 shrink-0">
        <div className="relative flex-1 max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search Binance signals..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#151e2c] border border-[#22354a] rounded-md pl-8 pr-3 py-1 text-xs text-white placeholder:text-slate-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="flex rounded-md overflow-hidden border border-[#22354a] bg-[#151e2c] mr-3">
            {(["ALL", "ACTIVE", "PASS", "FAIL"] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                style={filterStatus === status ? GLASS_MAGENTA_STYLE : undefined}
                className={`px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                  filterStatus === status
                    ? "text-pink-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Signals Table */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="h-48 flex flex-col items-center justify-center text-slate-400 gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-blue-500" />
            <span className="text-xs">Loading Binance signals journal...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center border border-dashed border-[#1e2d3d] rounded-xl text-slate-400 text-center p-6">
            <AlertCircle className="w-8 h-8 text-slate-500 mb-2" />
            <p className="text-sm font-semibold text-slate-300">No Binance signals in journal</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm">
              Binance market signals generated from the <strong>Signals</strong> desk are automatically saved to this journal!
            </p>
          </div>
        ) : (
          <div className="border border-[#1e2d3d] rounded-xl overflow-hidden bg-[#0d1422]">
            <table className="w-full text-left text-xs border-collapse font-sans select-text">
              <thead className="bg-[#121b2b] text-slate-400 border-b border-[#1e2d3d] font-mono uppercase text-[10px]">
                <tr>
                  <th className="py-2.5 px-3">Symbol</th>
                  <th className="py-2.5 px-3">Signal</th>
                  <th className="py-2.5 px-3">Live Price</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">SL-Entry-TP</th>
                  <th className="py-2.5 px-3">R/R</th>
                  <th className="py-2.5 px-3" title="Gross price return from entry to recorded TP/SL exit; excludes fees and slippage.">Paper Return</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3">Outcome / Notes</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b263b]">
                {filtered.map((item) => (
                  <JournalRow
                    key={item.id}
                    item={item}
                    livePrice={livePrices[priceKey(item.source, item.symbol)] ?? item.currentPrice}
                    onDelete={handleDelete}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
