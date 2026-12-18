import { useEffect, useMemo, useState } from "react";
import { getView, shortLevelLabel } from "@/lib/views";
import { VIEW_LABEL_BY_ID } from "@/lib/ViewsSidebar";
import { buildBacktestOptions } from "@/lib/backtest";
import {
  chartLinkRecordsFromLocalCache,
  findHistoricalChartLinks,
  getAllChartLinkRecords,
  type HistoricalChartLink,
  type StoredChartLinkRecord,
} from "@/lib/chartLinks";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Crosshair,
  Hash,
  Shield,
  Tag,
  Target,
} from "lucide-react";

export interface ScreenerLegendFocusToast {
  /** Crossed coin symbol, e.g. "BTCUSDT" (shown in white above the View code). */
  symbol?: string;
  /** Exchange of the toast row (binance / delta / coindcx) for chart-link match. */
  source?: string;
  /** View / pattern id (toast View code). */
  signalCode: string;
  /** View direction — colors View *name* green (Up) or bright pink (Down); viewcode stays grey. */
  direction?: "Up" | "Down" | string;
  /** Exclusive previous-day class, e.g. "P-CONSOLIDATE-B" or "—". */
  pDayText: string;
  /**
   * Optional previous-of-previous flags, shown on the line under PDay.
   * e.g. "PP-CONSOLIDATE-A", "PP-CONSOLIDATE-B", or both joined with " + ".
   */
  ppDayText?: string;
  /** Composite GapBadge, e.g. "RH-GapAB" — shown as Gap: above MATCH. */
  gapBadge?: string;
  /** Level-check score, e.g. "11/13" or "—". */
  matchText: string;
  /** Per-symbol trade status for the focused View (same as STATUS column). */
  status?: "pass" | "fail" | "active" | "activedown" | "ready" | null;
  /**
   * Session R4/S4 extreme (same as Screener symbol cell). When set, Card 3
   * shows PASS · R4 / PASS · S4 instead of a generic Pass/Ready badge.
   */
  sessionExtreme?: "R4" | "S4" | "R4+S4" | null;
}

export interface ScreenerLegendProps {
  activeSignal: string;
  /** @deprecated CPR Inside sub-filters removed; kept optional for callers. */
  showInsideCPRTiCOLo?: boolean;
  /**
   * When an entry-cross toast focuses a row, Card 2 shows SignalCode +
   * PDay + MATCH. Card 1 shows the View name and its chart-link cameras.
   */
  focusToast?: ScreenerLegendFocusToast | null;
}


function formatChartDate(entryDate?: string, savedAt?: string): string {
  const raw = entryDate || (savedAt ? savedAt.slice(0, 10) : "");
  if (!raw) return "";
  const d = new Date(raw + (raw.length === 10 ? "T00:00:00.000Z" : ""));
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "2-digit" });
}

/**
 * Every id that may have been stored as lastViewKey for this View.
 *
 * For concrete / Created Views (kind === "view") we keep the list tight
 * (exact key + label only) so Legend Card 2 cameras do not leak
 * attachments from parent patterns or sibling Views.
 *
 * Broader aliases (parent chain + Backtest composite paths) are kept
 * only for pure pattern / category nodes.
 */
export function viewKeyAliases(viewKey?: string): string[] {
  const raw = (viewKey || "").trim();
  if (!raw) return [];
  const aliases = new Set<string>();
  const add = (s?: string | null) => {
    const t = (s || "").trim();
    if (t) aliases.add(t);
  };

  add(raw);
  const resolved = getView(raw);
  const leafKey = resolved?.key || raw;
  add(leafKey);
  add(resolved?.label);

  // Strict mode for concrete Views — no parent / path leakage.
  const isConcreteView = resolved?.kind === "view";
  if (isConcreteView) {
    return [...aliases];
  }

  // Parent pattern chain (only for pattern / category nodes)
  const parents: string[] = [];
  const seen = new Set<string>();
  let cur: string | undefined = resolved?.parentKey;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    parents.push(cur);
    add(cur);
    cur = getView(cur)?.parentKey;
  }

  try {
    const opts = buildBacktestOptions();
    for (const o of opts) {
      if (o.kind === "view" && (o.viewKey === leafKey || o.viewKey === raw)) {
        add(o.viewKey);
        add(o.patternKey);
        add(o.value);
      }
      if (o.kind === "pattern") {
        const last = o.value.split("::").pop() || "";
        const owns =
          (o.patternKey && (o.patternKey === leafKey || parents.includes(o.patternKey))) ||
          last === leafKey ||
          parents.includes(last);
        if (!owns) continue;
        add(o.value);
        add(o.patternKey);
        const parts = o.value.split("::");
        // Intermediate paths (skip bare category-only n=1)
        for (let n = 2; n <= parts.length; n++) {
          add(parts.slice(0, n).join("::"));
        }
        for (const seg of parts) add(seg);
      }
    }
  } catch {
    /* registry unavailable — key/label still apply */
  }

  return [...aliases];
}

/** Camera badges for historical TradingView snapshots (same affordance as BacktestPanel). */
export function HistoricalChartCameras({
  viewKey,
  symbol,
  source,
  // ~1 trading month of snapshots (was 3 — older View attachments never appeared)
  limit = 40,
  emptyText,
  /** When true (default for Card 1), include today's UTC attachments. */
  includeToday = true,
}: {
  viewKey?: string;
  symbol?: string;
  source?: string;
  limit?: number;
  /** Shown instead of nothing when the View has no saved chart links. */
  emptyText?: string;
  includeToday?: boolean;
}) {
  // Seed from local cache immediately (Backtest saves here); refresh from Firestore.
  const [records, setRecords] = useState<StoredChartLinkRecord[]>(() =>
    chartLinkRecordsFromLocalCache(),
  );

  useEffect(() => {
    let cancelled = false;
    // Re-read local cache when View changes (storage may have updated in Backtest).
    setRecords(chartLinkRecordsFromLocalCache());
    getAllChartLinkRecords()
      .then((recs) => {
        if (!cancelled) setRecords(recs);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewKey, symbol, source]);

  const aliases = useMemo(() => viewKeyAliases(viewKey), [viewKey]);

  const links = useMemo(
    () =>
      findHistoricalChartLinks({
        records,
        viewKey: viewKey || "",
        viewKeys: aliases,
        symbol,
        source,
        excludeToday: !includeToday,
        limit,
      }),
    [records, viewKey, aliases, symbol, source, limit, includeToday],
  );

  if (!viewKey) return null;
  if (links.length === 0) {
    return emptyText ? <div className="text-[11px] text-muted-foreground">{emptyText}</div> : null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1 min-w-0">
      {links.map((link) => (
        <HistoricalCameraBadge key={`${link.id}-${link.url}`} link={link} />
      ))}
    </div>
  );
}

function HistoricalCameraBadge({ link }: { link: HistoricalChartLink }) {
  const label = formatChartDate(link.entryDate, link.savedAt);
  const title = [
    "Historical chart snapshot",
    link.symbol ? `Symbol: ${link.symbol}` : null,
    label ? `Day: ${label}` : null,
    link.viewKey ? `View: ${link.viewKey}` : null,
    "Click to open in new tab",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-0.5 h-4 max-w-[4.5rem] rounded px-1 bg-sky-500/20 text-sky-400 hover:bg-sky-500/35 hover:text-sky-200 border border-sky-500/40 hover:border-sky-300 transition-all shrink-0 cursor-pointer shadow-sm shadow-sky-950/40"
      title={title}
    >
      <Camera className="w-2.5 h-2.5 shrink-0" />
      {label ? (
        <span className="text-[9px] font-mono leading-none truncate">{label}</span>
      ) : null}
    </a>
  );
}


/**
 * Card 1 (left) — View name on the first row, then every saved chart-link
 * camera for that View from the second row on (wraps onto further rows).
 * Replaces the old category-overview copy; the cameras used to sit next to
 * MATCH in Card 2.
 */
function ViewCamerasCard({ viewKey }: { viewKey: string }) {
  if (!viewKey) {
    return <div className="text-[11px] text-muted-foreground">Select a category or View</div>;
  }
  const view = getView(viewKey);
  const name = view?.label || VIEW_LABEL_BY_ID[viewKey] || viewKey;
  const nameColor =
    view?.direction === "Up"
      ? "text-emerald-400"
      : view?.direction === "Down"
        ? "text-[#ff6bb5]"
        : "text-slate-200";
  return (
    <div className="space-y-1.5 min-w-0">
      <div className={`text-xs font-bold leading-tight truncate ${nameColor}`} title={name}>
        {name}
      </div>
      {/* Capped height so many cameras scroll inside the card instead of stretching the legend row. */}
      <div className="max-h-[7.5rem] overflow-y-auto pr-0.5">
        <HistoricalChartCameras
          viewKey={viewKey}
          limit={40}
          emptyText="No chart snapshots saved for this View yet."
        />
      </div>
    </div>
  );
}

/**
 * Card 3 — when a View (or any left-nav leaf) is selected, replace the old
 * hardcoded bias/time copy with a compact trade sheet: name, code, direction,
 * entry / target / stoploss level labels from the View registry.
 */
function SessionExtremeBadge({ extreme }: { extreme: "R4" | "S4" | "R4+S4" }) {
  if (extreme === "R4+S4") {
    return (
      <span className="inline-flex w-fit items-center gap-0.5">
        <span
          className="inline-flex shrink-0 items-center rounded border border-emerald-500/50 bg-emerald-500/15 px-1 py-0 text-[9px] font-mono font-semibold leading-tight text-emerald-400"
          title="Session reached R4"
        >
          PASS · R4
        </span>
        <span
          className="inline-flex shrink-0 items-center rounded border border-[#ff6bb5]/50 bg-[#ff6bb5]/15 px-1 py-0 text-[9px] font-mono font-semibold leading-tight text-[#ff6bb5]"
          title="Session reached S4"
        >
          PASS · S4
        </span>
      </span>
    );
  }
  const isS4 = extreme === "S4";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded border px-1 py-0 text-[9px] font-mono font-semibold leading-tight ${
        isS4
          ? "border-[#ff6bb5]/50 bg-[#ff6bb5]/15 text-[#ff6bb5]"
          : "border-emerald-500/50 bg-emerald-500/15 text-emerald-400"
      }`}
      title={`Session reached ${extreme}`}
    >
      PASS · {extreme}
    </span>
  );
}

function StatusBadge({
  status,
  isDown,
  sessionExtreme,
}: {
  status?: "pass" | "fail" | "active" | "activedown" | "ready" | null;
  isDown?: boolean;
  sessionExtreme?: "R4" | "S4" | "R4+S4" | null;
}) {
  // Same priority as Screener symbol cell: R4/S4 extreme wins over View status.
  if (sessionExtreme) {
    return <SessionExtremeBadge extreme={sessionExtreme} />;
  }
  if (!status) return null;
  if (status === "pass") {
    return (
      <span
        className={`inline-flex shrink-0 items-center rounded border px-1 py-0 text-[9px] font-mono font-semibold leading-tight ${
          isDown
            ? "border-[#ff6bb5]/40 bg-[#ff6bb5]/10 text-[#ff6bb5]"
            : "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
        }`}
        title="Target reached"
      >
        Pass
      </span>
    );
  }
  if (status === "fail") {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded border px-1 py-0 text-[9px] font-mono font-semibold leading-tight"
        style={{
          color: "#f87171",
          borderColor: "rgba(248, 113, 113, 0.45)",
          backgroundColor: "rgba(248, 113, 113, 0.15)",
        }}
        title="Stop loss hit"
      >
        Fail
      </span>
    );
  }
  if (status === "activedown") {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded border border-[#ff6bb5]/40 bg-[#ff6bb5]/10 px-1 py-0 text-[9px] font-mono font-semibold leading-tight text-[#ff6bb5] animate-pulse"
        title="2PLow<2CPR + <PP-Low + <PDL"
      >
        Active
      </span>
    );
  }
  if (status === "active") {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded border border-lime-500/40 bg-lime-500/10 px-1 py-0 text-[9px] font-mono font-semibold leading-tight text-lime-400 animate-pulse"
        title="Entry touched"
      >
        Active
      </span>
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center rounded border border-sky-500/30 bg-sky-500/10 px-1 py-0 text-[9px] font-mono font-semibold leading-tight text-sky-300"
      title="Entry not yet touched"
    >
      Ready
    </span>
  );
}

function SelectedViewTradeCard({
  activeSignal,
  symbol,
  status,
  sessionExtreme,
}: {
  activeSignal: string;
  symbol?: string;
  status?: "pass" | "fail" | "active" | "activedown" | "ready" | null;
  sessionExtreme?: "R4" | "S4" | "R4+S4" | null;
}) {
  const view = activeSignal ? getView(activeSignal) : undefined;
  // Symbol row focus works even with no matching View / empty left-nav signal.
  if (!activeSignal && !symbol) {
    return (
      <div className="text-[11px] text-muted-foreground">
        Select a View in the left nav to see entry, target, and stoploss.
      </div>
    );
  }

  const name = view?.label || activeSignal || "—";
  const code = view?.key || activeSignal || "—";
  const direction = view?.direction;
  const entryLvl = shortLevelLabel(view?.entryLabel) || view?.entryLabel || "—";
  const targetLvl = shortLevelLabel(view?.targetLabel) || view?.targetLabel || "—";
  const stopLvl = shortLevelLabel(view?.stoplossLabel) || view?.stoplossLabel || "—";
  const isUp = direction === "Up";
  const isDown = direction === "Down";
  const dirColor = isUp
    ? "text-emerald-400"
    : isDown
      ? "text-[#ff6bb5]"
      : "text-slate-400";

  return (
    <div className="space-y-1.5 min-w-0">
      <div className="flex items-start gap-1.5 min-w-0">
        {symbol ? null : <Tag className={`w-3 h-3 mt-0.5 shrink-0 ${dirColor}`} aria-hidden />}
        <div className="min-w-0 flex-1">
          {symbol ? (
            // A row is focused: symbol + STATUS badge (same meaning as STATUS column).
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="text-xs font-bold font-mono text-white leading-tight truncate" title={symbol}>
                {symbol}
              </div>
              <StatusBadge
                status={sessionExtreme ? "pass" : (status ?? "ready")}
                isDown={isDown}
                sessionExtreme={sessionExtreme}
              />
            </div>
          ) : (
            <div className={`text-[11px] font-semibold leading-tight truncate ${dirColor}`} title={name}>
              {name}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 min-w-0">
        <Hash className="w-3 h-3 shrink-0 text-slate-500" aria-hidden />
        <span className="font-mono text-[10px] text-slate-300 truncate" title={code}>
          {code}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 border-t border-border/60 text-[10px]">
        <span className={`inline-flex items-center gap-0.5 font-semibold uppercase tracking-wide ${dirColor}`}>
          {isUp ? (
            <ArrowUp className="w-3 h-3 shrink-0" aria-hidden />
          ) : isDown ? (
            <ArrowDown className="w-3 h-3 shrink-0" aria-hidden />
          ) : null}
          {direction || "—"}
        </span>
        <span className="inline-flex items-center gap-0.5 text-slate-300">
          <Crosshair className="w-3 h-3 shrink-0 text-slate-500" aria-hidden />
          <span className="text-muted-foreground">Entry</span>
          <strong className="font-mono text-foreground">{entryLvl}</strong>
        </span>
        <span className="inline-flex items-center gap-0.5 text-emerald-400/90">
          <Target className="w-3 h-3 shrink-0" aria-hidden />
          <span className="text-muted-foreground">Target</span>
          <strong className="font-mono text-emerald-400">{targetLvl}</strong>
        </span>
        <span className="inline-flex items-center gap-0.5 text-rose-400/90">
          <Shield className="w-3 h-3 shrink-0" aria-hidden />
          <span className="text-muted-foreground">SL</span>
          <strong className="font-mono text-rose-400">{stopLvl}</strong>
        </span>
      </div>
      {symbol && !view ? (
        <div className="text-[10px] text-muted-foreground">
          No matching View — category / levels from left nav when available.
        </div>
      ) : !view?.getEntry && !view?.getTarget && activeSignal ? (
        <div className="text-[10px] text-muted-foreground">
          This View has no entry/target defined in the registry.
        </div>
      ) : null}
    </div>
  );
}

/**
 * PDay value colors — same palette as the Active View (SignalDesk
 * exclusivePDayBadge): CON-B pink, MOM-B violet, CON-A green, MOM-A cyan,
 * P-VOLATILE-R1S1 lime. Keep in sync with SignalDesk.tsx.
 */
const PDAY_COLORS: Record<string, string> = {
  "P-CON-B": "#ff6bb5",
  "P-MOM-B": "#a78bfa",
  "P-MOMENTUM-B": "#a78bfa",
  "P-CON-A": "#03b07c",
  "P-MOM-A": "#22d3ee",
  "P-MOMENTUM-A": "#22d3ee",
  "P-VOL-C": "#a3e635",
  "P-VOL-C ✗": "#ff637e",
  "P-VOL-R1S1": "#a3e635",
  "P-VOL-R1S1 ✗": "#ff637e",
  "P-VOL-A": "#a3e635",
  "P-VOL-A ✗": "#ff637e",
  "P-VOL-B": "#a3e635",
  "P-VOL-B ✗": "#ff637e",
};

/** PP-day badge colors (match table row badges). */
const PPDAY_COLORS: Record<string, string> = {
  "PP-CON-A": "#2dd4bf",
  "PP-CON-B": "#f472b6",
  "PP-MOM-A": "#22d3ee",
  "PP-MOMENTUM-A": "#22d3ee",
  "PP-MOM-B": "#a78bfa",
  "PP-MOMENTUM-B": "#a78bfa",
  "PP-VOL-C": "#a3e635",
  "PP-VOL-C ✗": "#ff637e",
  "PP-VOL-R1S1": "#a3e635",
  "PP-VOL-R1S1 ✗": "#ff637e",
  "PP-VOL-A": "#a3e635",
  "PP-VOL-A ✗": "#ff637e",
  "PP-VOL-B": "#a3e635",
  "PP-VOL-B ✗": "#ff637e",
};

/** True when Card 2 has nothing useful to show (hide the whole panel). */
function isEmptyFocusToast(ft?: ScreenerLegendFocusToast | null): boolean {
  if (!ft) return true;
  // Row selection is enough (Card 2/3) even when the symbol matches no View.
  if (ft.symbol && ft.symbol.trim()) return false;
  const noCode = !ft.signalCode || ft.signalCode === "—";
  const noPDay = !ft.pDayText || ft.pDayText === "—";
  const noMatch = !ft.matchText || ft.matchText === "—";
  const noPp = !ft.ppDayText;
  return noCode && noPDay && noMatch && noPp;
}

/**
 * Card 2 (middle) — only the toast-focused row's PDay + MATCH.
 * All previous pattern-description copy was removed by design.
 * Caller should not render this card when isEmptyFocusToast(focusToast).
 */
function FocusToastCard({ focusToast }: { focusToast: ScreenerLegendFocusToast }) {
  const isUp = focusToast.direction === "Up";
  const isDown = focusToast.direction === "Down";
  // View *name* follows direction; View *code* stays neutral (grey) for readability.
  const nameColor = isUp
    ? "text-emerald-400"
    : isDown
      ? "text-[#ff6bb5]"
      : "text-slate-200";
  const viewKey =
    focusToast.signalCode && focusToast.signalCode !== "—"
      ? focusToast.signalCode
      : undefined;
  const viewName = (viewKey && getView(viewKey)?.label) || viewKey || "";
  return (
    <div className="space-y-1 min-w-0">
      {viewName && (
        <div
          className={`text-xs font-bold leading-tight truncate ${nameColor}`}
          title={viewName}
        >
          {viewName}
        </div>
      )}
      <div
        className="text-[11px] font-mono leading-tight text-slate-400 truncate"
        title={focusToast.signalCode}
      >
        {focusToast.signalCode || "—"}
      </div>
      {/* Price Action: PDay + PPDay on one line */}
      <div className="text-xs font-semibold font-mono leading-tight flex flex-wrap items-center gap-x-1.5">
        <span className="text-muted-foreground">Price Action:</span>
        <span
          className={PDAY_COLORS[focusToast.pDayText] ? undefined : "text-slate-200"}
          style={PDAY_COLORS[focusToast.pDayText] ? { color: PDAY_COLORS[focusToast.pDayText] } : undefined}
        >
          {focusToast.pDayText || "—"}
        </span>
        {focusToast.ppDayText ? (
          <>
            <span className="text-slate-500">·</span>
            {focusToast.ppDayText.split(" + ").map((part, i) => (
              <span key={part}>
                {i > 0 ? <span className="text-slate-500"> + </span> : null}
                <span style={{ color: PPDAY_COLORS[part] ?? "#94a3b8" }}>{part}</span>
              </span>
            ))}
          </>
        ) : null}
      </div>
      {/* Gap badge above MATCH */}
      {focusToast.gapBadge ? (
        <div className="text-xs font-semibold font-mono leading-tight">
          <span className="text-muted-foreground">Gap:</span>{" "}
          <span
            className={
              focusToast.gapBadge.startsWith("R")
                ? "text-emerald-400"
                : focusToast.gapBadge.startsWith("S")
                  ? "text-[#ff6bb5]"
                  : "text-amber-300"
            }
          >
            {focusToast.gapBadge}
          </span>
        </div>
      ) : null}
      <div className="text-xs font-semibold font-mono leading-tight">
        <span className="text-muted-foreground">MATCH:</span>
        <span className="text-sky-300">{focusToast.matchText}</span>
      </div>
    </div>
  );
}

/**
 * The 3-card legend grid shown above the controls row.
 * Card 1 (was 3): selected View trade sheet (symbol, status, entry/target/stop).
 * Card 2 (was 1): View name + chart-link cameras.
 * Card 3 (was 2): toast-focused row SignalCode + PDay + MATCH.
 */
export default function ScreenerLegend(props: ScreenerLegendProps) {
  const { focusToast } = props;
  // The toast-focused row's View wins; otherwise the left-nav selection.
  // Trade sheet + cameras both fill in from this same View.
  const focusedViewCode =
    focusToast?.signalCode && focusToast.signalCode !== "—" ? focusToast.signalCode : "";
  const shownView = focusedViewCode || props.activeSignal;

  const showFocusCard = !isEmptyFocusToast(focusToast);

  return (
    <div
      data-screener-legend
      className={`grid grid-cols-1 gap-2 mb-3 ${
        showFocusCard ? "sm:grid-cols-3" : "sm:grid-cols-2"
      }`}
    >
      {/* Card 1: selected View — symbol, status, direction, entry / target / stop */}
      <div className="rounded-lg border border-border bg-card p-3">
        <SelectedViewTradeCard
          activeSignal={shownView}
          symbol={focusToast?.symbol}
          status={focusToast?.status}
          sessionExtreme={focusToast?.sessionExtreme}
        />
      </div>

      {/* Card 2: View name (row 1) + chart-link cameras (row 2 onward) */}
      <div className="rounded-lg border border-border bg-card p-3">
        <ViewCamerasCard viewKey={shownView} />
      </div>

      {/* Card 3: toast-focused row — only when a real focus/toast has data */}
      {showFocusCard && focusToast ? (
        <div className="rounded-lg border border-border bg-card p-3">
          <FocusToastCard focusToast={focusToast} />
        </div>
      ) : null}
    </div>
  );
}
