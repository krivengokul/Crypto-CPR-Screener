import { Suspense, lazy, useState, useEffect, useMemo, useRef, type MouseEvent as ReactMouseEvent } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Screener from "@/pages/Screener";
import { setBackgroundRefreshPaused } from "@/lib/backgroundPause";
import { CPR_LIVE_PRICE_REFRESH_EVENT } from "@/hooks/useLivePriceRefresh";
import { type SignalDeskSymbol, type FocusSymbol, buildPills, computeSignalLevels } from "@/lib/signalDeskUtils";
import type { CPRResultWithSource, ActiveTab } from "@/pages/ScreenerUtils";
import { passesPattern, getChartUrl, openChartInNewTab } from "@/pages/ScreenerUtils";
import {
  readHideTradfiWeekend,
  shouldHideTradfiCommodRow,
} from "@/lib/weekendMarketFilter";
import {
  autoSaveQualifiedSignals,
  fetchSavedSignalsFromCloud,
  isSignalCompletedToday,
  SIGNALS_JOURNAL_UPDATED_EVENT,
  updateSignalOutcomeInCloud,
  evaluateSignalOutcome,
  type LoggedSignal,
} from "@/lib/signalTracker";
import { LiveEntryCrossMonitor, type EntryCrossCandidate } from "@/lib/liveEntryCrossMonitor";
import {
  playEntryCrossAlert,
  unlockAlertAudio,
} from "@/lib/alertSound";
import {
  postAlertWebhook,
  buildEntryCrossWebhookPayload,
  getLastAlertWebhookError,
} from "@/lib/alertWebhook";
import { sessionReachedTarget } from "@/lib/signalOutcome";
import { resolveSignalStatus } from "@/lib/signalStatus";
import {
  cprSessionDayKey,
  getTPlusOneSignals,
  isPastTPlusOneWindow,
} from "@/lib/signalCarryForward";
import {
  removeCarryForJournalOutcomes,
  listValidCarryRecords,
  removeCarryById,
} from "@/lib/signalCarry";
import { toast } from "@/hooks/use-toast";
import { BuildFooter } from "@/components/BuildFooter";
import { CurrentTimeStamp } from "@/components/CurrentTimeStamp";
import { PendingWorkflowCommandDialog } from "@/components/PendingWorkflowCommandDialog";
import ViewsSidebar, { SCREENER_PATTERN_IDS, VIEW_LABEL_BY_ID, type SidebarMode } from "@/lib/ViewsSidebar";
import { getView, isViewCarryT1Enabled } from "@/lib/views";
import { Menu } from "lucide-react";

const BacktestPanel = lazy(() => import("@/pages/BacktestPanel"));
const SignalDesk = lazy(() => import("@/pages/SignalDesk"));
const PatternStats = lazy(() => import("@/pages/PatternStats"));
const SignalsJournal = lazy(() => import("./pages/SignalsJournal"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const FuturesCalculator = lazy(() => import("./pages/FuturesCalculator"));

function PageFallback() {
  return (
    <div className="flex min-h-[240px] items-center justify-center text-xs text-muted-foreground">
      Loading view…
    </div>
  );
}

const queryClient = new QueryClient();
const SIDEBAR_KEY = "cpr-sidebar-collapsed";
const MODE_KEY = "cpr-sidebar-mode";

function getSavedCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "true";
  } catch {
    return false;
  }
}

function getSavedMode(): SidebarMode {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    return stored === "backtest"
      ? "backtest"
      : stored === "signals"
        ? "signals"
        : stored === "stats"
          ? "stats"
          : stored === "journal"
            ? "journal"
            : stored === "settings"
              ? "settings"
              : stored === "calculator"
                ? "calculator"
                : "scanner";
  } catch {
    return "scanner";
  }
}

function ComingSoon({ label }: { label: string }) {
  return (
    <div className="flex-1 flex items-center justify-center h-full min-h-screen">
      <div className="text-center">
        <div className="text-lg font-semibold text-foreground mb-2">{label}</div>
        <div className="text-muted-foreground text-sm">Pattern coming soon</div>
      </div>
    </div>
  );
}

// Screener-handled IDs come from the registry-backed ViewsSidebar export,
// plus a small list of legacy IDs not present in the registry.

function App() {
  // Empty string = no left-nav pattern selected. On first load / refresh we
  // want the screener to open on "Show All" (Binance tab, unfiltered
  // results) rather than pre-selecting a specific pattern like Little
  // Above. "" isn't a real pattern id, so ViewsSidebar won't highlight
  // any nav item, and the Screener render check below special-cases it to
  // still render the Screener (with its own showAll-defaults-true state)
  // instead of the ComingSoon placeholder.
  const [activeSignal, setActiveSignal] = useState("");
  const [scanKey, setScanKey] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(getSavedCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mode, setMode] = useState<SidebarMode>(getSavedMode);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  /** Screener reports true while Binance/Delta/CoinDCX scan is in flight. */
  const [isScanning, setIsScanning] = useState(false);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  // Backtest page: pause the (hidden) Screener's live-price/breakout polling and
  // 1s countdown re-renders so clicks and typing stay responsive. They resume
  // on leaving Backtest, with an immediate live-price refresh to catch up.
  useEffect(() => {
    if (mode !== "backtest") return;
    setBackgroundRefreshPaused(true);
    return () => {
      setBackgroundRefreshPaused(false);
      window.dispatchEvent(new Event(CPR_LIVE_PRICE_REFRESH_EVENT));
    };
  }, [mode]);
  // NEW: top-level pattern -> matching count, reported up by Screener,
  // passed down into ViewsSidebar for the "(41)" labels.
  const [patternCounts, setPatternCounts] = useState<Record<string, number>>({});
  const [signalSymbols, setSignalSymbols] = useState<SignalDeskSymbol[]>([]);
  // Full CPR rows (with tc/bc/pattern flags) for whatever Screener just
  // scanned — this is what SignalDesk's auto-save-to-Journal effect needs
  // to build activeSignalSymbols. Without this, SignalDesk only ever gets
  // `symbols` (the lightweight card projection), activeSignalSymbols stays
  // permanently empty, and the real autoSaveQualifiedSignals() call never
  // fires even though the cards still render fine via the symbols-only
  // fallback path.
  const [signalResults, setSignalResults] = useState<CPRResultWithSource[]>([]);
  const [journalSignals, setJournalSignals] = useState<LoggedSignal[]>([]);
  const resolvingCarrySignalsRef = useRef<Set<string>>(new Set());
  const checkedCarryHistoryRef = useRef<Set<string>>(new Set());
  // NEW: single shared Binance/Delta/Combined source, now driving BOTH the
  // Live Screener's own tab AND Signal Desk's Binance/Delta/All toggle —
  // they used to be two independent pieces of state, which is why
  // switching sources in Signal Desk never updated the left-nav sidebar's
  // per-pattern counts (those come from Screener's onCounts, scoped to
  // whichever tab Screener itself had active). "combined" <-> "all" is
  // just a naming difference between the two components' own toggles —
  // mapped at the two call sites below, not renamed in either file.
  const [dataSource, setDataSource] = useState<ActiveTab>("binance");

  // Symbol SignalDesk should scroll to (toast click / deep-link query params).
  const [focusSymbol, setFocusSymbol] = useState<FocusSymbol | null>(null);

  // Deep-link from entry-cross toast: ?mode=signals&symbol=X&source=Y&patternId=Z
  // opens SignalDesk focused on that card (used when the toast opens a new tab).
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const modeParam = params.get("mode");
      if (modeParam === "signals" || modeParam === "journal" || modeParam === "settings" || modeParam === "calculator" || modeParam === "stats" || modeParam === "backtest" || modeParam === "scanner") {
        setMode(modeParam as SidebarMode);
        try { localStorage.setItem(MODE_KEY, modeParam); } catch { /* ignore */ }
      }
      const symbol = params.get("symbol");
      const source = params.get("source") as FocusSymbol["source"] | null;
      const patternId = params.get("patternId") || undefined;
      if (symbol && (source === "binance" || source === "delta" || source === "coindcx" || source === "nifty")) {
        setFocusSymbol({ symbol, source, patternId });
        if (patternId) setActiveSignal(patternId);
        if (!modeParam) {
          setMode("signals");
          try { localStorage.setItem(MODE_KEY, "signals"); } catch { /* ignore */ }
        }
      }
      // Clean the URL so a refresh doesn't re-apply the deep-link forever.
      if (modeParam || symbol) {
        const url = new URL(window.location.href);
        url.searchParams.delete("mode");
        url.searchParams.delete("symbol");
        url.searchParams.delete("source");
        url.searchParams.delete("patternId");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      }
    } catch { /* ignore */ }
  }, []);

  // Browsers require a user gesture before they allow audio playback. Unlock
  // once on the first interaction so later websocket crossings can alert.
  useEffect(() => {
    const unlock = () => {
      unlockAlertAudio();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Auto-scan on first page load
  useEffect(() => {
    setScanKey((k) => k + 1);
  }, []);

  // Bumped whenever the Journal changes (local outcome updates, other tabs,
  // cloud sync) so the candidate list is rebuilt and PASS/FAIL setups drop out
  // immediately instead of waiting for the next scan.
  const [journalRevision, setJournalRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const bump = () => setJournalRevision((n) => n + 1);
    const mergeJournalSignals = (incoming: LoggedSignal[]) => {
      removeCarryForJournalOutcomes(incoming);
      setJournalSignals((previous) => {
        const byId = new Map(previous.map((signal) => [signal.id, signal]));
        incoming.forEach((signal) =>
          byId.set(signal.id, { ...byId.get(signal.id), ...signal }),
        );
        return Array.from(byId.values());
      });
    };
    const syncCloud = () => {
      void fetchSavedSignalsFromCloud().then((signals) => {
        if (!cancelled) {
          mergeJournalSignals(signals);
          bump();
        }
      });
    };
    syncCloud();
    const timer = window.setInterval(syncCloud, 60_000);
    const updateJournalSignals = (event: Event) => {
      const rows = (event as CustomEvent<{ signals?: LoggedSignal[] }>).detail?.signals;
      if (rows?.length) mergeJournalSignals(rows);
      bump();
    };
    window.addEventListener(SIGNALS_JOURNAL_UPDATED_EVENT, updateJournalSignals);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(SIGNALS_JOURNAL_UPDATED_EVENT, updateJournalSignals);
    };
  }, []);

  useEffect(() => {
    const now = Date.now();
    const dayKey = cprSessionDayKey(now);
    if (!dayKey) return;
    const liveRows = new Map(
      signalResults.map((row) => [`${row.source}:${row.symbol.toUpperCase()}`, row]),
    );
    const allowSignalCarryT1 = (signal: LoggedSignal) =>
      isViewCarryT1Enabled(signal.patternId, signal.patternName);
    const carries = getTPlusOneSignals(journalSignals, now, allowSignalCarryT1);
    const carriedIds = new Set(carries.map((signal) => signal.id));
    for (const signal of journalSignals) {
      if (
        signal.status !== "ACTIVE" ||
        resolvingCarrySignalsRef.current.has(signal.id)
      ) {
        continue;
      }

      const allowCarryT1 = allowSignalCarryT1(signal);
      if (isPastTPlusOneWindow(signal, now, allowCarryT1)) {
        if (!checkedCarryHistoryRef.current.has(signal.id)) {
          checkedCarryHistoryRef.current.add(signal.id);
          void evaluateSignalOutcome(signal)
            .then((outcome) => {
              resolvingCarrySignalsRef.current.add(signal.id);
              const resolved =
                outcome?.status === "PASS" ||
                outcome?.status === "FAIL" ||
                outcome?.status === "EXPIRED"
                  ? outcome
                  : {
                      status: "EXPIRED" as const,
                      outcomeNotes: allowCarryT1
                        ? "T+1 window ended at the 05:30 IST CPR session rollover without TP or SL."
                        : "Same-day (T) window ended at the 05:30 IST CPR session rollover without TP or SL.",
                    };
              void updateSignalOutcomeInCloud(signal.id, {
                ...resolved,
                evaluatedAt: Date.now(),
              });
              setJournalRevision((revision) => revision + 1);
            })
            .catch(() => {
              resolvingCarrySignalsRef.current.add(signal.id);
              void updateSignalOutcomeInCloud(signal.id, {
                status: "EXPIRED",
                evaluatedAt: Date.now(),
                outcomeNotes: allowCarryT1
                  ? "T+1 window ended at the 05:30 IST CPR session rollover without TP or SL."
                  : "Same-day (T) window ended at the 05:30 IST CPR session rollover without TP or SL.",
              });
              setJournalRevision((revision) => revision + 1);
            });
        }
        continue;
      }

      if (!carriedIds.has(signal.id)) continue;
      const row = liveRows.get(`${signal.source}:${signal.symbol.toUpperCase()}`);
      if (!checkedCarryHistoryRef.current.has(signal.id)) {
        checkedCarryHistoryRef.current.add(signal.id);
        void evaluateSignalOutcome(signal, row?.currentPrice)
          .then((outcome) => {
            if (
              outcome?.status === "PASS" ||
              outcome?.status === "FAIL" ||
              outcome?.status === "EXPIRED"
            ) {
              resolvingCarrySignalsRef.current.add(signal.id);
              void updateSignalOutcomeInCloud(signal.id, {
                ...outcome,
                evaluatedAt: Date.now(),
              });
            }
            setJournalRevision((revision) => revision + 1);
          })
          .catch((error: unknown) => {
            console.warn("Could not verify T+1 signal history", signal.symbol, error);
            setJournalRevision((revision) => revision + 1);
          });
        continue;
      }
      if (!row) continue;

      const extremesAreCurrent = row.todayExtremesDay === dayKey;
      const status = resolveSignalStatus({
        direction: signal.direction,
        entry: signal.entry,
        target: signal.target,
        stop: signal.sl,
        livePrice: row.currentPrice,
        sessionHigh: extremesAreCurrent ? row.todayHigh : undefined,
        sessionLow: extremesAreCurrent ? row.todayLow : undefined,
        journalStatus: "ACTIVE",
      });
      if (status !== "pass" && status !== "fail") continue;

      resolvingCarrySignalsRef.current.add(signal.id);
      const outcome = status === "pass" ? "PASS" : "FAIL";
      void updateSignalOutcomeInCloud(signal.id, {
        status: outcome,
        exitPrice: outcome === "PASS" ? signal.target : signal.sl,
        evaluatedAt: now,
        outcomeNotes:
          outcome === "PASS"
            ? `T+1 target achieved at $${signal.target.toFixed(4)}.`
            : `T+1 stop hit at $${signal.sl.toFixed(4)}.`,
      });
    }
  }, [journalSignals, signalResults, journalRevision]);

  // Carry rows only live while neither TP nor SL has been touched. The live
  // checks miss a touch that happened earlier (price retraced, or it was
  // yesterday's session), so verify each carry once against price history
  // since its first match and drop it on PASS/FAIL.
  const verifiedCarryRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (signalResults.length === 0) return;
    for (const c of listValidCarryRecords(Date.now(), journalSignals)) {
      if (c.source !== "binance" || verifiedCarryRef.current.has(c.id)) continue;
      verifiedCarryRef.current.add(c.id);
      const live = signalResults.find(
        (r) => r.source === c.source && r.symbol.toUpperCase() === c.symbol.toUpperCase(),
      );
      const probe: LoggedSignal = {
        id: c.id,
        symbol: c.symbol,
        source: "binance",
        timeframe: "Daily / 1D",
        direction: c.direction,
        type: `${c.viewLabel} Setup`,
        patternName: c.viewLabel,
        patternId: c.viewKey,
        entry: c.entry,
        currentPrice: live?.currentPrice ?? c.entry,
        target: c.target,
        sl: c.sl,
        rr: "",
        cprStatus: "",
        timestamp: c.entryTimestamp,
        dateStr: "",
        status: "ACTIVE",
      };
      void evaluateSignalOutcome(probe, live?.currentPrice)
        .then((outcome) => {
          if (outcome?.status === "PASS" || outcome?.status === "FAIL") {
            removeCarryById(c.id);
          }
        })
        .catch(() => {
          verifiedCarryRef.current.delete(c.id);
        });
    }
  }, [signalResults, journalSignals, journalRevision]);

  // Derive eligible setups from the scan, then use exchange trade streams to
  // catch their entry crossing. This prevents the next 15-second REST refresh
  // from being mislabeled as the time of entry.
  const entryCrossCandidates = useMemo(() => {
    if (signalResults.length === 0) return [] as EntryCrossCandidate[];
    const carryKeys = new Set(
      getTPlusOneSignals(journalSignals, Date.now(), (signal) =>
        isViewCarryT1Enabled(signal.patternId, signal.patternName),
      )
        .filter((signal) => signal.status === "ACTIVE")
        .map(
          (signal) =>
            `${signal.source}:${signal.symbol.toUpperCase()}:${signal.patternId || signal.patternName}`,
        ),
    );
    const hideTradfiWeekend = readHideTradfiWeekend();
    const livePool = signalResults.filter(
      (r) => !shouldHideTradfiCommodRow(r.assetClass, hideTradfiWeekend),
    );
    const pills = buildPills(livePool);
    const activeMap = new Map<string, CPRResultWithSource>();
    for (const v of pills) {
      for (const r of livePool) {
        const key = `${r.source}:${r.symbol.toUpperCase()}`;
        if (!activeMap.has(key) && passesPattern(r, v.id)) activeMap.set(key, r);
      }
    }
    const candidates: EntryCrossCandidate[] = [];
    for (const [key, r] of activeMap) {
      if (r.source === "coindcx" || r.source === "nifty") continue; // no live entry-cross for CoinDCX / mock NIFTY
      const levels = computeSignalLevels(r, pills);
      if (!levels || !Number.isFinite(levels.price) || !Number.isFinite(r.currentPrice)) continue;
      candidates.push({
        key,
        symbol: r.symbol,
        source: r.source,
        direction: levels.direction,
        entry: levels.price,
        initialPrice: r.currentPrice,
        sessionHigh: r.todayHigh,
        sessionLow: r.todayLow,
        payload: {
          symbol: r.symbol,
          source: r.source,
          timeframe: "Daily / 1D",
          direction: levels.direction,
          type: `${levels.patternLabel} Setup`,
          patternName: levels.patternLabel,
          patternId: levels.patternId,
          entry: levels.price,
          currentPrice: r.currentPrice,
          target: levels.targetPrice,
          targetLevel: levels.targetLevel,
          sl: levels.stopPrice,
          stopLevel: levels.stoplossLevel,
          entryLevel: levels.entryLevel,
          rr: `1:${levels.rrRatio}`,
          cprStatus: `${levels.patternLabel} (Target ${levels.targetLevel})`,
          timestamp: 0,
          dateStr: "",
          status: "ACTIVE",
        },
      });
    }
    // Drop setups already PASS/FAIL/EXPIRED today, or whose target was
    // already hit this session — no more alerts or Journal writes for them.
    return candidates.filter((c) => {
      if (
        carryKeys.has(
          `${c.source}:${c.symbol.toUpperCase()}:${c.payload.patternId || c.payload.patternName}`,
        )
      ) {
        return false;
      }
      if (isSignalCompletedToday(
          c.symbol,
          c.direction,
          c.payload.patternName,
          c.source,
          c.payload.patternId,
        )) {
        return false;
      }
      const row = signalResults.find(
        (r) => r.source === c.source && r.symbol.toUpperCase() === c.symbol.toUpperCase(),
      );
      if (
        row &&
        sessionReachedTarget(
          c.direction,
          c.payload.target,
          row.todayHigh,
          row.todayLow,
          row.currentPrice,
        )
      ) {
        return false;
      }
      return true;
    });
  }, [signalResults, journalRevision, journalSignals]);

  const entryMonitorRef = useRef<LiveEntryCrossMonitor | null>(null);
  const activeCarryKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    activeCarryKeysRef.current = new Set(
      getTPlusOneSignals(journalSignals, Date.now(), (signal) =>
        isViewCarryT1Enabled(signal.patternId, signal.patternName),
      )
        .filter((signal) => signal.status === "ACTIVE")
        .map(
          (signal) =>
            `${signal.source}:${signal.symbol.toUpperCase()}:${signal.patternId || signal.patternName}`,
        ),
    );
  }, [journalSignals]);
  useEffect(() => {
    const monitor = new LiveEntryCrossMonitor((candidate, price, timestamp) => {
      if (
        activeCarryKeysRef.current.has(
          `${candidate.source}:${candidate.symbol.toUpperCase()}:${candidate.payload.patternId || candidate.payload.patternName}`,
        )
      ) {
        return;
      }
      // Re-check at fire time: Journal may have marked PASS/FAIL since the
      // candidate list was last built, or price may already have hit target.
      if (isSignalCompletedToday(
        candidate.symbol,
        candidate.direction,
        candidate.payload.patternName,
        candidate.source,
        candidate.payload.patternId,
      )) {
        return;
      }
      // Stale wake / late print: target already reached — no entry toast.
      const tgt = candidate.payload.target;
      if (
        Number.isFinite(price) &&
        Number.isFinite(tgt) &&
        (candidate.direction === "Up" ? price >= tgt : price <= tgt)
      ) {
        return;
      }
      if (
        Number.isFinite(price) &&
        Number.isFinite(candidate.entry) &&
        (candidate.direction === "Up" ? price < candidate.entry : price > candidate.entry)
      ) {
        // Price print is not actually on the active side of entry.
        return;
      }

      playEntryCrossAlert();

      const dir = candidate.direction === "Up" ? "LONG" : "SHORT";
      const isUp = candidate.direction === "Up";
      // Border + symbol: green for Up, bright pink for Down (match app Down palette).
      const dirBorder = isUp ? "border-emerald-500/60" : "border-[#ff6bb5]/70";
      const dirText = isUp ? "text-emerald-400" : "text-[#ff6bb5]";
      const crossLabel = isUp ? "CROSSED ABOVE ENTRY" : "CROSSED BELOW ENTRY";
      const crossClass = isUp ? "text-lime-400" : "text-[#ff9dce]";
      const px = Number.isFinite(price) ? price.toPrecision(6) : String(price);
      const entry = Number.isFinite(candidate.entry)
        ? candidate.entry.toPrecision(6)
        : String(candidate.entry);

      // Auto-focus the crossed symbol when already on Signal Desk or Screener.
      // Never switch modes (stay on Backtest / Journal / Stats if those are open).
      const focusAlertTarget = () => {
        const mode = modeRef.current;
        if (mode !== "signals" && mode !== "scanner") return;
        const patternId = candidate.payload.patternId || undefined;
        // Pin the left-nav View on Signal Desk *and* Screener so Card 3 of
        // ScreenerLegend (SelectedViewTradeCard) shows this View's entry /
        // target / stoploss. Screener also searches + scrolls the row.
        if (patternId) setActiveSignal(patternId);
        setFocusSymbol({
          symbol: candidate.symbol,
          source: candidate.source,
          patternId,
        });
      };

      const viewLabel = candidate.payload.patternName || "";
      const viewCode = candidate.payload.patternId || "";
      // Entry level name from View def (e.g. R1, TC); fall back to first segment of view code.
      const entryLevel =
        getView(viewCode)?.entryLabel ||
        (viewCode.includes("-") ? viewCode.split("-")[0] : "") ||
        "Entry";

      // Auto-focus as soon as the toast appears (no click required).
      focusAlertTarget();

      toast({
        title: "Entry crossed — Alert",
        description: (
          <div className="space-y-0.5 text-sm leading-snug">
            <div>
              <span className={`font-semibold ${dirText}`}>{candidate.symbol}</span> -- {dir}
            </div>
            <div>
              <span className="text-slate-400">Price:</span>{" "}
              <span className="font-mono text-slate-100">{px}</span>
              {"  "}
              <span className={`font-semibold tracking-wide ${crossClass}`}>{crossLabel}</span>
            </div>
            <div>
              <span className="text-slate-400">Entry:</span>{" "}
              <span className="font-semibold text-white">{entryLevel}</span>
              {" "}
              <span className="font-mono text-slate-100">({entry})</span>
            </div>
            <div>
              <span className="text-slate-400">View:</span>{" "}
              <span className="text-slate-100">{viewLabel || "—"}</span>
            </div>
            <div>
              <span className="text-slate-400">View code:</span>{" "}
              <span className="font-mono text-[11px] text-slate-200">{viewCode || "—"}</span>
            </div>
          </div>
        ),
        duration: 12_000,
        className: `cursor-pointer ${dirBorder}`,
        // Body click → open TradingView chart for this symbol in a new tab
        // (same URL as the chart icon on Screener / SignalDesk rows).
        // Works from any page (scanner, signals, journal, etc.).
        // Ignore the X close control (and its icon).
        onClick: (e: ReactMouseEvent) => {
          const el = e.target as HTMLElement | null;
          if (el?.closest?.("[toast-close], [data-radix-toast-close]")) return;
          const url = getChartUrl(candidate.symbol, candidate.source);
          // Full navigation (about:blank → location) so TradingView finishes
          // loading the same way as pressing Enter in the address bar.
          openChartInNewTab(url);
        },
      });

      // Always pair toast with Telegram: prefer fetch (see alertWebhook.ts).
      // Surface a short follow-up toast if the Hook URL is missing or the
      // Worker/Telegram path fails, so a silent miss is visible in the UI.
      void (async () => {
        const ok = await postAlertWebhook(
          buildEntryCrossWebhookPayload({
            symbol: candidate.symbol,
            source: candidate.source,
            direction: candidate.direction,
            price,
            entry: candidate.entry,
            entryLevel:
              (candidate.payload as { entryLevel?: string }).entryLevel || entryLevel,
            target: candidate.payload.target,
            targetLevel: (candidate.payload as { targetLevel?: string }).targetLevel,
            stop: candidate.payload.sl,
            stopLevel: (candidate.payload as { stopLevel?: string }).stopLevel,
            riskReward: candidate.payload.rr,
            viewLabel,
            viewCode,
            timestamp,
          }),
        );
        if (!ok) {
          toast({
            title: "Telegram alert failed",
            description: `${candidate.symbol}: ${getLastAlertWebhookError() || "check Hook URL / Cloudflare Worker (see console)."}`,
            duration: 8_000,
          });
        }
      })();

      void autoSaveQualifiedSignals([{
        ...candidate.payload,
        currentPrice: price,
        timestamp,
        dateStr: new Date(timestamp).toLocaleString(),
        entryTimeSource: "exchange_trade" as const,
      }]);
    });
    entryMonitorRef.current = monitor;
    return () => {
      monitor.stop();
      entryMonitorRef.current = null;
    };
  }, []);

  useEffect(() => {
    entryMonitorRef.current?.update(entryCrossCandidates);
  }, [entryCrossCandidates]);

  const handleToggle = () => {
    setSidebarCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch { /* ignore */ }
      return next;
    });
  };

  const handleSignalSelect = (id: string) => {
    setActiveSignal(id);
  };

  const handleModeChange = (next: SidebarMode) => {
    setMode(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch { /* ignore */ }
  };

  const activeSignalLabel = VIEW_LABEL_BY_ID[activeSignal] ?? activeSignal;

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="flex min-h-screen bg-background">
          <ViewsSidebar
            activeSignal={activeSignal}
            onSelect={handleSignalSelect}
            collapsed={sidebarCollapsed}
            onToggle={handleToggle}
            mobileOpen={mobileOpen}
            onMobileClose={() => setMobileOpen(false)}
            mode={mode}
            onModeChange={handleModeChange}
            counts={patternCounts}
            hideTree={mode === "scanner" && isScanning}
          />
          {/* Column: scrollable pages + real footer at the bottom-right of this column */}
          <div className="relative flex min-h-screen min-w-0 flex-1 flex-col">
            {/* Top status strip (mirrors the footer): centre = scan status, right = current date/time */}
            <header
              className="grid w-full shrink-0 select-none grid-cols-3 items-center gap-2 py-1.5 pl-14 pr-3 text-[10px] leading-none md:pl-3 md:pr-4"
              style={{ borderBottom: "1px solid #1e2d3d", background: "rgba(13, 20, 34, 0.6)" }}
              aria-label="Status"
            >
              <div />
              <div
                className="justify-self-center whitespace-nowrap text-center font-sans text-[11px] tracking-wide"
                style={{ color: "#8ba3bc" }}
                title="Time of the last completed scan feeding this view"
              >
                {mode === "scanner" && scanStatus ? (
                  <>
                    <span style={{ color: "#3fb950", fontSize: 10 }}>● </span>
                    {scanStatus}
                  </>
                ) : null}
              </div>
              <div className="justify-self-end">
                <CurrentTimeStamp />
              </div>
            </header>
            <main className="min-w-0 flex-1 overflow-auto">
              <button
                className="md:hidden fixed top-3 left-3 z-30 flex items-center justify-center w-9 h-9 rounded-lg transition-colors"
                style={{ background: "#161b22", border: "1px solid #1e2d3d", color: "#8ba3bc" }}
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Screener stays mounted at all times — only visually hidden when
                  not the active view — so switching modes/patterns never remounts
                  it and never re-triggers the scanKey effect / loses scan state. */}
              <div style={{ display: mode === "scanner" ? "block" : "none" }}>
                {activeSignal === "" || SCREENER_PATTERN_IDS.has(activeSignal) ? (
                  <Screener
                    activeSignal={activeSignal}
                    scanKey={scanKey}
                    onCounts={setPatternCounts}
                    onSignalSymbols={setSignalSymbols}
                    onResults={setSignalResults}
                    activeTab={dataSource}
                    onActiveTabChange={setDataSource}
                    onActiveSignalChange={setActiveSignal}
                    // Only pass when Screener is the visible page so it does
                    // not consume focusSymbol while SignalDesk is active.
                    focusSymbol={mode === "scanner" ? focusSymbol : null}
                    onFocusSymbolConsumed={() => setFocusSymbol(null)}
                    onScanStatus={setScanStatus}
                    onScanningChange={setIsScanning}
                    journalSignals={journalSignals}
                  />
                ) : (
                  <ComingSoon label={activeSignalLabel} />
                )}
              </div>

              {mode === "backtest" && (
                <Suspense fallback={<PageFallback />}>
                  <div className="w-full px-1 py-8 sm:px-2">
                    <BacktestPanel />
                  </div>
                </Suspense>
              )}

              {mode === "signals" && (
                <Suspense fallback={<PageFallback />}>
                  <SignalDesk
                    symbols={signalSymbols}
                    results={signalResults}
                    activeSignal={activeSignal}
                    activeSignalLabel={activeSignalLabel}
                    counts={patternCounts}
                    onSelectSignal={handleSignalSelect}
                    onNavigateToScreener={(signalId) => {
                      setActiveSignal(signalId);
                      handleModeChange("scanner");
                    }}
                    sourceFilter={
                      dataSource === "combined" || dataSource === "delta" || dataSource === "coindcx"
                        ? "binance"
                        : dataSource
                    }
                    onSourceFilterChange={(next) => setDataSource(next === "all" ? "combined" : next)}
                    focusSymbol={focusSymbol}
                    onFocusSymbolConsumed={() => setFocusSymbol(null)}
                  />
                </Suspense>
              )}

              {mode === "stats" && (
                <Suspense fallback={<PageFallback />}>
                  <PatternStats />
                </Suspense>
              )}

              {mode === "journal" && (
                <Suspense fallback={<PageFallback />}>
                  <SignalsJournal />
                </Suspense>
              )}

              {mode === "settings" && (
                <Suspense fallback={<PageFallback />}>
                  <SettingsPage />
                </Suspense>
              )}

              {mode === "calculator" && (
                <Suspense fallback={<PageFallback />}>
                  <FuturesCalculator />
                </Suspense>
              )}
            </main>
            <BuildFooter />
          </div>
        </div>
        <PendingWorkflowCommandDialog />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
} 

export default App;
