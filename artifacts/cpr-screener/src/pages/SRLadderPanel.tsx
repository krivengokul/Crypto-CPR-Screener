import { useState, useEffect, useMemo, memo, isValidElement, type ReactNode } from "react";
import { Link2, Loader2 } from "lucide-react";
import { getPC, type CPRLevels, type CPRResult } from "@/lib/cpr";
import { fmt, openChartInNewTab } from "./ScreenerUtils";
import { SRLadderDiffPanel, type LevelCheckCondition } from "./SRLadderDiff";
import {
  getChartLink,
  setChartLink,
  removeChartLink,
  findChartLink,
  getAllChartLinks,
  useChartLinks,
  type StoredChartLink,
  saveToLocalCache,
} from "@/lib/chartLinks";

/**
 * Small inline control for attaching a TradingView snapshot link to a
 * specific row (rowKey), rendered inside SRLadderPanel/SRLadderRow so
 * it's automatically available anywhere that panel is used (BacktestPanel
 * today, Screener once wired up later). Chart links are stored at the
 * symbol-date level (${rowKey}) so saving a chart under Top 15 Gainers
 * or any other pattern makes it immediately visible across all patterns.
 *
 * Backed by Firestore (chartLinks.ts) — reads/writes are async, so this
 * tracks its own loading state rather than resolving the saved link
 * synchronously on first render.
 */
function ChartLinkControl({ viewKey, rowKey }: { viewKey: string; rowKey: string }) {
  const links = useChartLinks();
  const fromCache = useMemo(
    () => findChartLink(links, rowKey, viewKey),
    [links, rowKey, viewKey],
  );

  // Seed from localStorage immediately — no spinner when the link is already cached.
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<StoredChartLink | null>(() =>
    findChartLink(getAllChartLinks(), rowKey, viewKey),
  );
  const [loading, setLoading] = useState(
    () => !findChartLink(getAllChartLinks(), rowKey, viewKey),
  );
  const [saving, setSaving] = useState(false);

  // Stay in sync when cache updates (save from this control or elsewhere).
  useEffect(() => {
    if (fromCache) setSaved(fromCache);
  }, [fromCache]);

  useEffect(() => {
    let cancelled = false;
    const cached = findChartLink(getAllChartLinks(), rowKey, viewKey);
    if (cached) {
      setSaved(cached);
      setLoading(false);
    } else {
      // Only show the spinner when we have nothing local to show yet.
      setLoading(true);
    }
    // Background Firestore refresh — does not block the Attach / Chart UI.
    getChartLink(viewKey, rowKey)
      .then((link) => {
        if (cancelled) return;
        // Ensure symbol-cell camera (useChartLinks) sees the same link under rowKey.
        if (link?.url && rowKey) {
          saveToLocalCache(rowKey, link);
        }
        setSaved(link);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewKey, rowKey]);

  function openForm() {
    setUrl(saved?.url ?? "");
    setError("");
    setOpen(true);
  }

  async function confirm() {
    const trimmed = url.trim();
    if (!trimmed) {
      setError("Paste a TradingView snapshot link first.");
      return;
    }
    setSaving(true);
    setError("");
    const ok = await setChartLink(viewKey, rowKey, trimmed);
    if (!ok) {
      setSaving(false);
      setError("Couldn't save — check your connection and try again.");
      return;
    }
    // setChartLink already wrote localStorage — close edit mode immediately.
    // Do not wait on a second getChartLink (Firestore) or the form stays open.
    setSaved({
      url: trimmed,
      savedAt: new Date().toISOString(),
      lastViewKey: viewKey || "",
    });
    setOpen(false);
    setSaving(false);
  }

  async function clear() {
    setSaving(true);
    await removeChartLink(viewKey, rowKey);
    setSaving(false);
    setSaved(null);
    setOpen(false);
  }

  // Only when nothing is cached yet and Firestore is still resolving.
  if (loading && !saved) {
    return (
      <div className="inline-flex w-fit items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground">
        <Loader2 className="w-3 h-3 animate-spin" />
        Chart link
      </div>
    );
  }

  if (!open) {
    if (saved) {
      return (
        <div className="flex w-fit items-center overflow-hidden rounded-md">
          <button
            type="button"
            onClick={() => openChartInNewTab(saved.url)}
            className="inline-flex items-center gap-1 bg-blue-500/10 px-2 py-1 text-[11px] font-medium text-blue-300 hover:bg-blue-500/20"
            title={saved.url}
          >
            <Link2 className="w-3 h-3" />
            Chart
          </button>
          <button
            type="button"
            onClick={openForm}
            className="px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            title="Change chart link"
          >
            Edit Chart
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={openForm}
        className="inline-flex w-fit items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground"
        title="Attach a TradingView chart link to this View's read of this signal"
      >
        <Link2 className="w-3 h-3" />
        Attach chart
      </button>
    );
  }

  return (
    <div className="flex w-full min-w-[260px] max-w-[320px] flex-col gap-1.5 rounded-md border border-border bg-popover p-2 shadow-sm">
      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Chart link</span>
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="Paste TradingView snapshot URL"
        disabled={saving}
        className="w-full bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
      />
      {error && <span className="text-[10px] text-destructive">{error}</span>}
      <div className="flex justify-end gap-1.5 pt-0.5">
        {saved && (
          <button
            type="button"
            onClick={clear}
            disabled={saving}
            className="mr-auto rounded-md px-2 py-1 text-[11px] text-destructive hover:bg-destructive/10 disabled:opacity-50"
          >
            Remove
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={saving}
          className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void confirm()}
          disabled={saving}
          className="rounded-md bg-blue-500/20 px-2 py-1 text-[11px] font-medium text-blue-300 hover:bg-blue-500/30 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

/**
 * Shared S/R Ladder building blocks.
 *
 * Both the Screener results table (ScreenerTableRow) and the Backtest
 * results tables (BacktestPanel) render the exact same expandable
 * "click the symbol → ADK S/R ladder" panel, so the markup lives here
 * once and is imported by both.
 */

/** Minimal data an SR ladder panel needs. A full CPRResult satisfies it. */
export interface SRLadderData {
  todayCPR: CPRLevels;
  prevCPR: CPRLevels;
  ppCPR?: CPRLevels;
  /** Live/entry-day price. Omit to render the ladder without the price row. */
  currentPrice?: number;
  /** Previous-day close price — shown as the "Close" row in the PDay S/R ladder. */
  prevClose?: number;
  /** PDay-1 close price — shown as the "Close" row in the PDay-1 S/R ladder. */
  ppClose?: number;
  r4Distance?: number;
  s4Distance?: number;
}

/** Narrow a full CPRResult (or a backtest row) down to SRLadderData. */
export function toSRLadderData(
  r: Partial<CPRResult> & {
    todayCPR: CPRLevels;
    prevCPR: CPRLevels;
    ppCPR?: CPRLevels;
  },
  currentPriceOverride?: number,
  prevCloseOverride?: number,
  ppCloseOverride?: number
): SRLadderData {
  return {
    todayCPR: r.todayCPR,
    prevCPR: r.prevCPR,
    ppCPR: r.ppCPR,
    currentPrice: currentPriceOverride ?? (r as { currentPrice?: number }).currentPrice,
    prevClose: prevCloseOverride ?? (r as { prevClose?: number }).prevClose,
    ppClose: ppCloseOverride ?? (r as { ppClose?: number }).ppClose,
    r4Distance: (r as { r4Distance?: number }).r4Distance,
    s4Distance: (r as { s4Distance?: number }).s4Distance,
  };
}

/**
 * ADK-style S/R Ladder.
 *
 * Shows all CPR levels in the same order as "CPR by Ask Dinesh Kumar (ADK)":
 *   R4, R3, R2, PH (Previous High), R1, TC, Pivot, BC, PL (Previous Low), S1, S2, S3, S4
 *
 * The live price row is inserted at the correct position in the ladder.
 */
export function SRLadder({
  cpr,
  currentPrice,
  label,
  badge,
  pricePlain = false,
}: {
  cpr: CPRLevels;
  /** Omit when no price is known (e.g. historical backtest rows). */
  currentPrice?: number;
  label: string;
  /**
   * Optional pattern badge(s) for the day this ladder represents (e.g.
   * renderTodayPatternBadges(r) for "Today S/R", renderPrevPatternBadge(r)
   * for "PrevDay S/R"). Rendered inline, to the RIGHT of the header label. Omit when there's no pattern to show (e.g. "PDay-1
   * S/R" has no earlier CPR to compare against).
   */
  badge?: ReactNode;
  /**
   * When true, the row is rendered as "Close" (not "Price"), without the
   * emerald background, bold weight, or arrow indicator — plain white text
   * matching the other rows. Used for PDay S/R and PDay-1 S/R so the live
   * Today S/R price row keeps its own highlighted styling.
   */
  pricePlain?: boolean;
}) {
  const levels = [
    { key: "R4",    value: cpr.r4 },
    { key: "R3",    value: cpr.r3 },
    { key: "R2",    value: cpr.r2 },
    { key: "PH",    value: cpr.prevHigh },
    { key: "R1",    value: cpr.r1 },
    { key: "TC",    value: cpr.tc },
    { key: "Pivot", value: cpr.pivot },
    { key: "BC",    value: cpr.bc },
    { key: "PL",    value: cpr.prevLow },
    { key: "S1",    value: cpr.s1 },
    { key: "S2",    value: cpr.s2 },
    { key: "S3",    value: cpr.s3 },
    { key: "S4",    value: cpr.s4 },
    // PC (Previous Close, white). The PDay ladder (pricePlain) already shows
    // this same close as its plain price row (relabelled "PC" below), so PC
    // is only added as a level row on the other ladders to avoid a duplicate.
    ...(!pricePlain && Number.isFinite(getPC(cpr))
      ? [{ key: "PC", value: getPC(cpr) }]
      : []),
  ].sort((a, b) => b.value - a.value);

  type Row =
    | { type: "level"; key: string; value: number }
    | { type: "price" };

  const hasPrice = typeof currentPrice === "number" && isFinite(currentPrice);
  const rows: Row[] = [];
  let priceInserted = !hasPrice;
  for (const lvl of levels) {
    if (!priceInserted && (currentPrice as number) > lvl.value) {
      rows.push({ type: "price" });
      priceInserted = true;
    }
    rows.push({ type: "level", key: lvl.key, value: lvl.value });
  }
  if (!priceInserted) rows.push({ type: "price" });

  const rowColor = (key: string) => {
    if (key === "PC") return "text-white";
    if (key === "TC") return "text-sky-400";
    if (key === "Pivot") return "text-yellow-300";
    if (key === "BC") return "text-sky-400";
    if (key === "PH") return "text-fuchsia-500";
    if (key === "PL") return "text-fuchsia-500";
    if (key.startsWith("R")) return "text-green-400";
    return "text-[#ff6bb5]";
  };

  return (
    <div className="w-[160px] min-w-0">
      <div className="mb-1.5 flex flex-nowrap items-center gap-1.5 pl-2 text-left">
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
          {label}
        </p>
        {badge && (
          <span className="inline-flex shrink-0 translate-y-[-1px] items-center">
            {badge}
          </span>
        )}
      </div>
      {rows.map((row, i) =>
        row.type === "price" ? (
          <div
            key={`price-${i}`}
            className={`grid grid-cols-[3.5rem_auto] justify-start gap-1 w-fit text-white text-xs px-2 py-0.5 rounded my-0.5 ${
              pricePlain ? "" : "bg-emerald-700/70 font-bold"
            }`}
          >
            <span>{pricePlain ? "PC" : "▶ Price"}</span>
            <span className="font-mono">{fmt(currentPrice as number)}</span>
          </div>
        ) : (
          <div
            key={row.key}
            className={`grid grid-cols-[3.5rem_auto] justify-start gap-1 text-xs px-2 py-0.5 rounded ${rowColor(row.key)}`}
          >
             <span>{row.key}</span>
            <span className="font-mono">{fmt(row.value)}</span>
          </div>
        )
      )}
    </div>
  );
}

const MemoizedSRLadder = memo(SRLadder);

/** Ordered level keys, matching the ADK ladder order (top/highest to bottom/lowest). */
const LEVEL_KEYS = [
  "r4",
  "r3",
  "r2",
  "prevHigh",
  "r1",
  "tc",
  "pivot",
  "bc",
  "prevLow",
  "s1",
  "s2",
  "s3",
  "s4",
] as const;

/**
 * PC (Previous Close) is drawn on the Levels VIEW chart as an extra white
 * line, but it is deliberately NOT in LEVEL_KEYS: LEVEL_KEYS drives the
 * focus-band slice, and SRLadderDiff's level-check / view matching mirrors
 * the same 13 keys, so adding it there would shift indices and change
 * pattern matching. Keeping it a separate overlay makes it purely visual.
 */
const PC_KEY = "prevClose" as const;
const PC_LABEL = "PC";
const PC_COLOR = "#ffffff";

function levelLabel(key: (typeof LEVEL_KEYS)[number]): string {
  if (key === "prevHigh") return "PH";
  if (key === "prevLow") return "PL";
  if (key === "pivot") return "PV";
  return key.toUpperCase();
}

/**
 * The dark/saturated red used for every S1-S4 line-end label in the chart
 * (levelColor's fallback below). Named so it can be reused as the single
 * source of truth wherever else something needs to match that exact red —
 * e.g. the -B/-BB category badges (INNER_LABEL_TEXT_HEX below), which
 * previously rendered in the much lighter Tailwind red-400 (#f87171)
 * instead of this one.
 */
const S_LEVEL_PINK = "#ff6bb5";

/** Same color coding as SRLadder's rowColor, expressed as hex for SVG stroke/fill. */
function levelColor(key: (typeof LEVEL_KEYS)[number]): string {
  if (key === "tc") return "#38bdf8"; // sky-400 (swapped with PH/PL)
  if (key === "pivot") return "#fde047"; // yellow-300
  if (key === "bc") return "#38bdf8"; // sky-400 (swapped with PH/PL)
  if (key === "prevHigh") return "#FF00FF"; // fuchsia (swapped with BC)
  if (key === "prevLow") return "#FF00FF"; // fuchsia (swapped with BC)
  if (key.startsWith("r")) return "#4ade80"; // green-400
  // S1-S4 all share this same pink — no per-level variation.
  return S_LEVEL_PINK;
}

/**
 * Nudges vertically-overlapping SVG text labels apart while preserving
 * their top-to-bottom order, using minimal movement.
 *
 * Two-pass relaxation: a forward pass pushes each label down until it's
 * at least `minGap` below the previous one, then a backward pass pulls
 * labels back up wherever the forward pass over-corrected (e.g. a single
 * crowded cluster shouldn't drag every label below it downward). Returns
 * a Map from each entry's key to its adjusted y — the line/tick itself
 * should still be drawn at the true (un-adjusted) y; only the text uses
 * the adjusted value.
 */
function declutterLabelPositions(
  entries: { key: string; y: number }[],
  minGap: number
): Map<string, number> {
  const sorted = [...entries].sort((a, b) => a.y - b.y);
  const n = sorted.length;
  const adjusted = sorted.map((e) => e.y);

  for (let i = 1; i < n; i++) {
    adjusted[i] = Math.max(adjusted[i], adjusted[i - 1] + minGap);
  }
  for (let i = n - 2; i >= 0; i--) {
    adjusted[i] = Math.min(adjusted[i], adjusted[i + 1] - minGap);
  }

  const result = new Map<string, number>();
  sorted.forEach((e, i) => result.set(e.key, adjusted[i]));
  return result;
}

/**
 * Direction of the currently active View, used only to color the view-name
 * badge next to "Levels VIEW": green for an Up view, red for a Down view,
 * and a neutral slate color when the View has no direction set.
 */
export type ViewDirection = "Up" | "Down";

/**
 * Small pill showing the active View's name, colored by its direction.
 * Rendered inline next to the "Levels VIEW" header, right after the
 * pivotPatternBadge (e.g. "L4U4").
 */
function ViewNameBadge({ name, direction }: { name: string; direction?: ViewDirection }) {
  const isUp = direction === "Up" || (direction as string) === "up";
  const isDown = direction === "Down" || (direction as string) === "down";
  const styles =
    isUp
      ? "border-green-500/40 bg-green-500/10 text-green-400"
      : isDown
      ? "border-pink-500/40 bg-pink-500/10 text-[#ff6bb5]"
      : "border-slate-500/40 bg-slate-500/10 text-slate-300";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${styles}`}
      title={direction ? `View direction: ${isUp ? "Up" : "Down"}` : "View direction not set"}
    >
      {name}
    </span>
  );
}

/**
 * Line chart replacing the old PDay-1/Prev/Today CPR mini-cards.
 *
 * Plots the Prev Day and Today CPR ladders as horizontal lines on a shared
 * price axis (no live price, no candles) so the two days' R/S/PH/PL/CPR
 * levels can be compared at a glance, using the same color coding as the
 * S/R ladders. The middle band (PH through S1) is expanded vertically
 * because those levels are usually tightly clustered; the outer R/S levels
 * retain their own compact bands so their ordering remains visible too.
 */
/**
 * Extract plain text and a matching text color from a badge ReactNode so it
 * can be rendered as an SVG label directly over a level line, matching the
 * style of the other level labels (no box, just colored text).
 */
const INNER_LABEL_TEXT_HEX: Record<string, string> = {
  "green-400": "#4ade80",
  // HHLL-B, RRSS-B, SSLL-BB/OB, RRHH-BB/OB all use text-red-400 — matched
  // HHLL-B etc. still map red-400 class → S-level pink for visual consistency on the chart.
  "red-400": S_LEVEL_PINK,
  "blue-400": "#60a5fa",
  "orange-400": "#fb923c",
  "yellow-400": "#facc15",
  "slate-300": "#cbd5e1",
  // Added: HHLL-C uses purple-400, HHLL-E uses pink-400, and the "-Q"
  // (equal) variants of HHLL/RRSS use amber-400 — all three were missing
  // here, so extractInnerLabel matched the class but found no hex entry
  // and silently fell back to the default gray (#e5e7eb). That's why
  // HHLL-C's badge color wasn't showing up on the chart.
  "purple-400": "#c084fc",
  "pink-400": "#ff6bb5",
  "amber-400": "#fbbf24",
};

function extractInnerLabel(badge?: ReactNode): { text: string | null; color: string } {
  let text: string | null = null;
  let color = "#e5e7eb";
  if (isValidElement(badge)) {
    const badgeProps = badge.props as { children?: ReactNode; className?: string };
    if (typeof badgeProps.children === "string") text = badgeProps.children;
    const colorMatch = /text-([a-z]+-\d{3})/.exec(badgeProps.className ?? "");
    if (colorMatch && INNER_LABEL_TEXT_HEX[colorMatch[1]]) color = INNER_LABEL_TEXT_HEX[colorMatch[1]];
  }
  return { text, color };
}

function CPRLevelChartView({
  ppCPR,
  prevCPR,
  todayCPR,
  pivotPatternBadge,
  viewKey,
  chartViewKey,
  rowKey,
  ssllBadge,
  hhllBadge,
  rrssBadge,
  rrhhBadge,
  innerLevelLabels,
}: {
  /** PP-day (previous-to-previous) CPR — drawn as the leftmost segment, before the P segment. */
  ppCPR?: CPRLevels;
  prevCPR: CPRLevels;
  todayCPR: CPRLevels;
  /**
   * PivotPattern badge (e.g. renderPivotPatternBadge(r)) — previously shown
   * next to "Levels VIEW" (e.g. "B-B-BB-BB"). No longer rendered here per
   * request; still accepted so callers (SRLadderPanel) don't need to stop
   * passing it.
   */
  pivotPatternBadge?: ReactNode;
  /**
   * The View's key/id string (SRLadderPanel's own `viewKey` prop) — passed
   * straight through to ChartLinkControl so the chart-link is stored per
   * View. The ViewNameBadge/viewKey text display itself now lives in
   * SRLadderPanel's right-side toolbar instead of here; see the "Levels
   * VIEW" header below, which now shows ChartLinkControl in that spot.
   */
  viewKey?: string;
  /** Concrete View key stored with a chart link (never a category/pattern id). Falls back to viewKey. */
  chartViewKey?: string;
  /**
   * Row identity (symbol+date) ChartLinkControl needs to load/save its
   * saved chart link. Same `rowKey` SRLadderPanel/SRLadderRow already
   * receive. Omit to hide "Attach chart" (e.g. no row context yet).
   */
  rowKey?: string;
  /** SSLLCategory badge (e.g. renderSSLLCategoryBadge(r)) — rendered directly over the S1 line, right side (paired with hhllBadge on the left). Omit to hide it. */
  ssllBadge?: ReactNode;
  /** HHLLCategory badge (e.g. renderHHLLCategoryBadge(r)) — rendered directly over the S1 line, left side, before ssllBadge. Omit to hide it. */
  hhllBadge?: ReactNode;
  /** SSRRCategory ("RRSS-A/B/C/E/=") badge (e.g. renderSSRRCategoryBadge(r)) — rendered directly over the R1 line, pushed toward the left of the "today" segment so it doesn't crowd the S1-line pair. Omit to hide it. */
  rrssBadge?: ReactNode;
  /** RRHHCategory ("RRHH-AA/OA/BB/OB/C/E/RA/HA/=") badge (e.g. renderRRHHCategoryBadge(r)) — rendered directly over the R1 line, right side (paired with rrssBadge on the left), same layout pattern as hhllBadge/ssllBadge on S1. Omit to hide it. */
  rrhhBadge?: ReactNode;
  /**
   * Generic inner level labels rendered directly over the corresponding
   * "today" level line, at the shared center x. Keys match LEVEL_KEYS
   * (e.g. "s1", "prevHigh"). Rendered alongside ssllBadge/hhllBadge/rrssBadge
   * (not a replacement for them, even when keys collide).
   */
  innerLevelLabels?: Record<string, ReactNode>;
}) {
  // Keep the chart compact when it sits beside the ladders. The ladders
  // remain the readable, full-size value reference next to it.
  const height = 300;
  // Left-aligned: the "Levels VIEW" header hugs the left edge, so keep
  // leftMargin small and reserve just enough rightMargin for the "today"
  // labels, rather than splitting the leftover space evenly.
  // rightMargin is sized to the actual label text ("R4 2,602.77" etc. at
  // fontSize 9 monospace, ~60-65px) plus a small buffer — not the old
  // 110px, which left ~50px of dead canvas between the last label and the
  // "Today S/R" ladder next to it.
  // Three equal segments left→right: PP, P (prev day), Today. Each segment
  // is 63.75px — half of the old 127.5px per-day line length.
  // The leftmost (PP) segment carries the left value labels.
  const leftMargin = 36;
  const rightMargin = 82;
  const SEG = 63.75;
  const plotWidth = SEG * 3;
  const width = leftMargin + plotWidth + rightMargin; // ~309px
  const ppSegmentEnd = leftMargin + SEG;
  const prevSegmentEnd = leftMargin + SEG * 2;

  const allValues = LEVEL_KEYS.flatMap((k) => [
    prevCPR[k as keyof CPRLevels] as number,
    todayCPR[k as keyof CPRLevels] as number,
    ...(ppCPR ? [ppCPR[k as keyof CPRLevels] as number] : []),
  ]);
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const pad = (max - min) * 0.08 || Math.abs(max) * 0.01 || 1;
  const domainMin = min - pad;
  const domainMax = max + pad;
  // A linear scale makes the important middle levels nearly indistinguishable
  // when R2-R4 and S2-S4 are far away. Allocate most of the chart height to
  // PH, R1, TC, Pivot, BC, PL and S1, while keeping the outer levels visible.
  const focusKeys = LEVEL_KEYS.slice(3, 10);
  const focusValues = focusKeys.flatMap((k) => [
    prevCPR[k as keyof CPRLevels] as number,
    todayCPR[k as keyof CPRLevels] as number,
    ...(ppCPR ? [ppCPR[k as keyof CPRLevels] as number] : []),
  ]);
  const focusMin = Math.min(...focusValues);
  const focusMax = Math.max(...focusValues);
  const focusPad =
    (focusMax - focusMin) * 0.12 ||
    (max - min) * 0.02 ||
    Math.abs(focusMax) * 0.01 ||
    1;
  const focusDomainMin = focusMin - focusPad;
  const focusDomainMax = focusMax + focusPad;
  const topBand = height * 0.22;
  const middleBand = height * 0.56;
  const bottomBand = height - topBand - middleBand;

  const yFor = (v: number) => {
    if (v >= focusDomainMax) {
      const ratio =
        (v - focusDomainMax) / (domainMax - focusDomainMax || 1);
      return Math.max(0, topBand * (1 - ratio));
    }
    if (v <= focusDomainMin) {
      const ratio =
        (focusDomainMin - v) / (focusDomainMin - domainMin || 1);
      return Math.min(height, topBand + middleBand + bottomBand * ratio);
    }
    return (
      topBand +
      ((focusDomainMax - v) / (focusDomainMax - focusDomainMin || 1)) *
        middleBand
    );
  };

  // Text at fontSize 8/9 needs roughly 9-10px of vertical room to avoid
  // clashing (see the overlapping P-TC/P-BC/etc. labels this fixes).
  const ppPC = ppCPR ? getPC(ppCPR) : NaN;
  const prevPC = getPC(prevCPR);
  const todayPC = getPC(todayCPR);
  const hasPpPC = Number.isFinite(ppPC);
  const hasPrevPC = Number.isFinite(prevPC);
  const hasTodayPC = Number.isFinite(todayPC);
  const ppLabelY = declutterLabelPositions(
    [
      ...(ppCPR ? LEVEL_KEYS.map((k) => ({ key: k as string, y: yFor(ppCPR[k as keyof CPRLevels] as number) })) : []),
      ...(hasPpPC ? [{ key: PC_KEY as string, y: yFor(ppPC) }] : []),
    ],
    10
  );
  const todayLabelY = declutterLabelPositions(
    [
      ...LEVEL_KEYS.map((k) => ({ key: k as string, y: yFor(todayCPR[k as keyof CPRLevels] as number) })),
      ...(hasTodayPC ? [{ key: PC_KEY as string, y: yFor(todayPC) }] : []),
    ],
    11
  );

  // Inner label position: centered over the "today" (right-hand) line
  // segment specifically — not the chart's overall midpoint, which sat
  // right at the prev/today boundary and looked like it belonged to
  // neither day.
  const todaySegStart = prevSegmentEnd;
  const todaySegEnd = leftMargin + plotWidth;
  const todayLabelCenterX = todaySegStart + (todaySegEnd - todaySegStart) / 2;
  // renderSSLLCategoryBadge / renderHHLLCategoryBadge / renderSSRRCategoryBadge
  // return table-cell pills (colored background + border). On the chart we
  // want them to read exactly like the other level labels (PV, TC, ...) —
  // plain colored text, no box — so pull the label text and its color back
  // out of each badge.
  //
  // Layout (per feedback): HHLL- moved off PH and now sits on the S1 line
  // together with SSLL- — HHLL- left, SSLL- right, both "Over S1". RRSS-/
  // RRHH- mirror that same left/right pairing over R1: RRSS- left, RRHH-
  // right. Both pairs share the same left/right fractions (25%/75% across
  // the "today" segment) for a consistent look. Because each line now
  // carries two labels at once, a single "one label per level key" map
  // isn't enough — build a flat list of positioned entries instead so each
  // has its own x.
  type InnerLabelEntry = {
    renderKey: string;
    levelKey: string;
    badge: ReactNode;
    x: number;
    anchor?: "start" | "middle" | "end";
  };
  // Segments are now narrow (63.75px): pair labels hug the segment's left /
  // right edges (start / end anchored) instead of sitting at 25% / 75%.
  const leftLabelX = todaySegStart + 1;
  const rightLabelX = todaySegEnd - 1;
  const innerLabelEntries: InnerLabelEntry[] = [
    ...(hhllBadge ? [{ renderKey: "hhll", levelKey: "s1", badge: hhllBadge, x: leftLabelX, anchor: "start" as const }] : []),
    ...(ssllBadge ? [{ renderKey: "ssll", levelKey: "s1", badge: ssllBadge, x: rightLabelX, anchor: "end" as const }] : []),
    ...(rrssBadge ? [{ renderKey: "rrss", levelKey: "r1", badge: rrssBadge, x: leftLabelX, anchor: "start" as const }] : []),
    ...(rrhhBadge ? [{ renderKey: "rrhh", levelKey: "r1", badge: rrhhBadge, x: rightLabelX, anchor: "end" as const }] : []),
    ...Object.entries(innerLevelLabels ?? {}).map(([levelKey, badge]) => ({
      renderKey: `extra-${levelKey}`,
      levelKey,
      badge,
      x: todayLabelCenterX,
    })),
  ];

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex flex-nowrap items-center gap-1.5 pl-2 text-left">
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
          Levels VIEW
        </p>
        {/* Attach Chart moved here from the right-side toolbar — same
            ChartLinkControl, just relocated next to "Levels VIEW" so it
            sits where the ViewNameBadge/Viewcode used to. The
            ViewNameBadge/Viewcode text now lives in that toolbar instead
            (see SRLadderPanel's "Top Right Section"). */}
        {rowKey && <ChartLinkControl viewKey={chartViewKey ?? viewKey ?? ""} rowKey={rowKey} />}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[300px] w-full"
        preserveAspectRatio="none"
        aria-label="Previous day and today support and resistance levels"
      >
        {ppCPR &&
          LEVEL_KEYS.map((k) => {
            const ppv = ppCPR[k as keyof CPRLevels] as number;
            const y = yFor(ppv);
            const color = levelColor(k);
            return (
              <g key={`pp-${k}`}>
                <line
                  x1={leftMargin}
                  x2={ppSegmentEnd}
                  y1={y}
                  y2={y}
                  stroke={color}
                  strokeWidth={0.5}
                />
                <text
                  x={leftMargin - 4}
                  y={(ppLabelY.get(k) as number) + 3}
                  fontSize={8}
                  fontFamily="monospace"
                  fill={color}
                  textAnchor="end"
                >
                  {fmt(ppv)}
                </text>
              </g>
            );
          })}
        {LEVEL_KEYS.map((k) => {
          const pv = prevCPR[k as keyof CPRLevels] as number;
          const y = yFor(pv);
          const color = levelColor(k);
          return (
            <line
              key={`prev-${k}`}
              x1={ppSegmentEnd}
              x2={prevSegmentEnd}
              y1={y}
              y2={y}
              stroke={color}
              strokeWidth={0.5}
            />
          );
        })}
        {LEVEL_KEYS.map((k) => {
          const tv = todayCPR[k as keyof CPRLevels] as number;
          const y = yFor(tv);
          const color = levelColor(k);
          return (
            <g key={`today-${k}`}>
              <line
                x1={prevSegmentEnd}
                x2={leftMargin + plotWidth}
                y1={y}
                y2={y}
                stroke={color}
                strokeWidth={0.5}
              />
              <text
                x={leftMargin + plotWidth + 4}
                y={(todayLabelY.get(k) as number) + 3}
                fontSize={9}
                fontFamily="monospace"
                fill={color}
              >
                {levelLabel(k)} {fmt(tv)}
              </text>
            </g>
          );
        })}
        {hasPpPC && (
          <g key="pp-pc">
            <line
              x1={leftMargin}
              x2={ppSegmentEnd}
              y1={yFor(ppPC)}
              y2={yFor(ppPC)}
              stroke={PC_COLOR}
              strokeWidth={0.5}
            />
            <text
              x={leftMargin - 4}
              y={(ppLabelY.get(PC_KEY) as number) + 3}
              fontSize={8}
              fontFamily="monospace"
              fill={PC_COLOR}
              textAnchor="end"
            >
              {fmt(ppPC)}
            </text>
          </g>
        )}
        {hasPrevPC && (
          <line
            key="prev-pc"
            x1={ppSegmentEnd}
            x2={prevSegmentEnd}
            y1={yFor(prevPC)}
            y2={yFor(prevPC)}
            stroke={PC_COLOR}
            strokeWidth={0.5}
          />
        )}
        {hasTodayPC && (
          <g key="today-pc">
            <line
              x1={prevSegmentEnd}
              x2={leftMargin + plotWidth}
              y1={yFor(todayPC)}
              y2={yFor(todayPC)}
              stroke={PC_COLOR}
              strokeWidth={0.5}
            />
            <text
              x={leftMargin + plotWidth + 4}
              y={(todayLabelY.get(PC_KEY) as number) + 3}
              fontSize={9}
              fontFamily="monospace"
              fill={PC_COLOR}
            >
              {PC_LABEL} {fmt(todayPC)}
            </text>
          </g>
        )}
        {innerLabelEntries.map((entry) => {
          if (!LEVEL_KEYS.some((k) => k === entry.levelKey)) return null;
          const value = todayCPR[entry.levelKey as keyof CPRLevels] as number;
          if (!isFinite(value)) return null;
          const y = yFor(value);
          const label = extractInnerLabel(entry.badge);
          if (!label.text) return null;
          return (
            <text
              key={`inner-label-${entry.renderKey}`}
              x={entry.x}
              y={y + 3}
              fontSize={7.5}
              fontFamily="monospace"
              fontWeight="bold"
              fill={label.color}
              textAnchor={entry.anchor ?? "middle"}
            >
              {label.text}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

const CPRLevelChart = memo(CPRLevelChartView);

/**
 * The full expanded panel shown when a symbol row is clicked:
 * PDay S/R first, then the Prev-Day-vs-Today Levels VIEW chart, then
 * Today S/R, then — BacktestPanel only — Level Check right after it. This
 * order keeps each day's ladder close to its own lines in the chart so the
 * overlapping level values are easier to read. Reused by Screener and
 * BacktestPanel.
 *
 * The PDay-1 S/R ladder is currently hidden (not rendered), though
 * ppCPR/ppClose/pDay1PatternBadge are still accepted so it can be
 * reintroduced without re-threading data through callers.
 *
 * The "Attach chart" control sits right after the "Today S/R" ladder,
 * vertically nudged down to line up with the ladders' first data row
 * rather than their header text.
 *
 * Each day-specific ladder shows that day's own closing price as its
 * bottom row: labeled "Close" (plain white text) for PDay S/R's
 * previous-day close, and labeled "▶ Price" (bold, highlighted) for
 * Today S/R's live/entry-day price.
 */
export function SRLadderPanel({
  r,
  rowKey,
  viewKey,
  chartViewKey,
  todayPatternBadge,
  prevPatternBadge,
  pDay1PatternBadge,
  pivotPatternBadge,
  viewName,
  viewDirection,
  showLevelCheck = false,
  levelCheckConditions,
  prevLevelCheckConditions,
  copyViewControl,
  innerLevelBadges,
  gapBadges,
  gapCompositeBadge,
  ssllBadge,
  hhllBadge,
  rrssBadge,
  rrhhBadge,
  innerLevelLabels,
}: {
  r: SRLadderData;
  /**
   * Identifies this specific row (e.g. `${source}-${symbol}-${entryDate}`)
   * for chart-link storage. Omit to skip rendering the chart-link control
   * entirely (e.g. no stable row identity to key off of).
   */
  rowKey?: string;
  /**
   * Identifies the currently active Category/Pattern/View (BacktestPanel's
   * `selectedKey`), so a chart link is scoped to whichever View it was
   * attached under rather than shared globally per symbol/day. Falls back
   * to an empty-string scope if omitted.
   */
  viewKey?: string;
  /** Concrete View key stored with a chart link (never a category/pattern id). Falls back to viewKey. */
  chartViewKey?: string;
  /** Today's pattern badge(s) — e.g. renderTodayPatternBadges(r) — shown on the "Today S/R" ladder. */
  todayPatternBadge?: ReactNode;
  /** Prev day's own "p-xxxx" pattern badge — e.g. renderPrevPatternBadge(r) — shown on the "PDay S/R" ladder. */
  prevPatternBadge?: ReactNode;
  /** PDay-1's pattern badge, shown on the "PDay-1 S/R" ladder. Not currently computable (no ppp CPR to compare against) — reserved for future use. */
  pDay1PatternBadge?: ReactNode;
  /** PivotPattern badge (today vs prev HHLL x RRHH x SSLL combo) — e.g. renderPivotPatternBadge(r) — shown next to the "Levels VIEW" label. */
  pivotPatternBadge?: ReactNode;
  /** Name of the currently active View — shown as a badge next to pivotPatternBadge on "Levels VIEW". Omit to hide it. */
  viewName?: string;
  /** The active View's direction: "up" → green badge, "down" → red badge, omitted → neutral slate badge. No effect without viewName. */
  viewDirection?: ViewDirection;
  /**
   * Show the day-over-day "Level Check" column (compareSRLadders /
   * SRLadderDiffPanel), rendered right after Today S/R. Opt-in and
   * defaulted to false: the Screener's expanded ladder should stay
   * exactly as it was, while BacktestPanel's expanded ladder explicitly
   * passes true to surface it.
   */
  showLevelCheck?: boolean;
  /**
   * The current View's 13 Level Check conditions (BACKTEST_TARGETS'
   * levelCheckDefs), passed straight through to SRLadderDiffPanel. Omit
   * (or a View with none defined yet) and SRLadderDiffPanel shows "No
   * levelCheckDefs" instead of a checklist — see compareSRLadders in
   * SRLadderDiff.tsx. No effect unless showLevelCheck is also true.
   */
  levelCheckConditions?: LevelCheckCondition[];
  /** P-13/13: the View's Prev vs Prev-Prev Level Check defs; renders a second checklist below Level Check. */
  prevLevelCheckConditions?: LevelCheckCondition[];
  /**
   * BacktestPanel-only "Copy View" control, rendered directly under
   * the Level Check panel. Omit (the default) for Screener and for any
   * row where copying the current View doesn't make sense (no active
   * View selected). No effect unless showLevelCheck is also true.
   */
  copyViewControl?: ReactNode;
  /**
   * The LEVEL-column badges (renderLevelStatusRestBadges +
   * renderSSRRHHLLBadges) formerly shown in the Screener table's own
   * LEVEL column, now rendered underneath the "Today S/R" ladder instead —
   * same badge components, same colors, just relocated. Omit to render
   * nothing extra under Today S/R (e.g. BacktestPanel, which never had
   * these badges).
   */
  innerLevelBadges?: ReactNode;
  /**
   * The GAP-column badges (renderGapColumnBadges) formerly shown in a
   * standalone "GAP" table column (Screener + both BacktestPanel result
   * tables), now rendered underneath the "PDay S/R" ladder instead — same
   * badge component, same colors, just relocated under its own "GAP"
   * header. Omit to render nothing extra under PDay S/R.
   */
  gapBadges?: ReactNode;
  /** Compact row-level GapBadge, shown beside the GAP heading. */
  gapCompositeBadge?: ReactNode;
  /**
   * SSLLCategory badge (renderSSLLCategoryBadge(r)) — rendered directly
   * above the S1 line in the "Levels VIEW" chart, right side (paired with
   * hhllBadge on the left). Omit to hide it (e.g. BacktestPanel, which
   * never had this badge).
   */
  ssllBadge?: ReactNode;
  /**
   * HHLLCategory badge (e.g. renderHHLLCategoryBadge(r)) — rendered directly
   * above the S1 line in the "Levels VIEW" chart, left side, before
   * ssllBadge. Omit to hide it.
   */
  hhllBadge?: ReactNode;
  /**
   * SSRRCategory ("RRSS-A/B/C/E/=") badge (e.g. renderSSRRCategoryBadge(r)) —
   * rendered directly above the R1 line in the "Levels VIEW" chart, left
   * side (paired with rrhhBadge on the right). Omit to hide it.
   */
  rrssBadge?: ReactNode;
  /**
   * RRHHCategory badge (e.g. renderRRHHCategoryBadge(r)) — rendered directly
   * above the R1 line in the "Levels VIEW" chart, right side, after
   * rrssBadge. Omit to hide it.
   */
  rrhhBadge?: ReactNode;
  /**
   * Generic inner level labels rendered directly over the corresponding
   * "today" level line in the "Levels VIEW" chart, at the shared center x.
   * Keys match LEVEL_KEYS (e.g. "s1", "prevHigh"). Rendered alongside
   * ssllBadge/hhllBadge/rrssBadge/rrhhBadge, not a replacement for them.
   */
  innerLevelLabels?: Record<string, ReactNode>;
}) {
  const hasRightSection = Boolean(rowKey || showLevelCheck || copyViewControl || viewName);

  return (
    <div className="flex w-full min-w-0 items-start gap-2 overflow-x-auto border-b border-border/50 pb-3">
      {/* 1. Previous Day S/R */}
      <div className="flex w-[160px] shrink-0 flex-col gap-1.5">
        <MemoizedSRLadder cpr={r.prevCPR} currentPrice={r.prevClose} label="PDay S/R" badge={prevPatternBadge} pricePlain />
        {gapBadges && (
          <div className="flex flex-col gap-1 pl-2">
            <div className="flex items-center gap-1.5">
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">GAP</p>
              {gapCompositeBadge}
            </div>
            {gapBadges}
          </div>
        )}
      </div>

      {/* 2. CPR Level Chart */}
      {/* Width matches CPRLevelChart's own shrunk `width` (367px, was 452px
          — see the LINE_LENGTH_SCALE comment there): shrinking this wrapper
          by the same 85px is what actually shifts "Today S/R" and the
          Chart/Create View column left, rather than leaving the freed
          space as a dead gap and still overflowing horizontally. */}
      <div className="w-[309px] shrink-0">
        <CPRLevelChart
          ppCPR={r.ppCPR}
          prevCPR={r.prevCPR}
          todayCPR={r.todayCPR}
          pivotPatternBadge={pivotPatternBadge}
          viewKey={viewKey}
          chartViewKey={chartViewKey}
          rowKey={rowKey}
          ssllBadge={ssllBadge}
          hhllBadge={hhllBadge}
          rrssBadge={rrssBadge}
          rrhhBadge={rrhhBadge}
          innerLevelLabels={innerLevelLabels}
        />
      </div>

      {/* 3. Today S/R */}
      <div className="flex w-[160px] shrink-0 flex-col gap-1.5">
        <MemoizedSRLadder cpr={r.todayCPR} currentPrice={r.currentPrice} label="Today S/R" badge={todayPatternBadge} />
        {innerLevelBadges && (
          <div className="flex flex-col gap-1 pl-2">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">INNER LEVELS</p>
            {innerLevelBadges}
          </div>
        )}
      </div>

      {/* 4. Top Right Section: Actions (Attach Chart, Create/Copy View) & Level Check */}
      {hasRightSection && (
        <div className="flex min-w-[260px] max-w-[320px] shrink-0 flex-col gap-2.5 border-l border-border/40 pl-2">
          {/* Action buttons toolbar: View name/code & Create/Copy View.
              ChartLinkControl (Attach Chart) moved out of here and into
              CPRLevelChart, next to "Levels VIEW" — this toolbar now shows
              the ViewNameBadge/Viewcode that used to sit there instead.
              flex-col + pl-2 (matching SRLadderDiffPanel's own pl-2 on its
              "Level Check" label below) so the view name/code and the
              Edit View/Copy View buttons both start at the exact same left
              edge as "Level Check", regardless of whether they wrap. */}
          <div className="flex flex-col gap-1.5 pl-2">
            {viewName ? (
              // ViewNameBadge and its Viewcode stack in their own column so
              // the Viewcode lands directly under the badge.
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="inline-flex shrink-0 translate-y-[-1px] items-center">
                  <ViewNameBadge name={viewName} direction={viewDirection} />
                </span>
                {viewKey && (
                  <p className="truncate font-mono text-xs text-muted-foreground" title={viewKey}>
                    {viewKey}
                  </p>
                )}
              </div>
            ) : (
              viewKey && (
                <p className="truncate font-mono text-xs text-muted-foreground" title={viewKey}>
                  {viewKey}
                </p>
              )
            )}
            {copyViewControl}
          </div>

          {/* Level Check */}
          {showLevelCheck && (
            <div className="w-full pt-1 border-t border-border/30">
              <SRLadderDiffPanel prevCPR={r.prevCPR} todayCPR={r.todayCPR} conditions={levelCheckConditions} />
              {prevLevelCheckConditions && prevLevelCheckConditions.length > 0 && r.ppCPR ? (
                <div className="mt-3 pt-2 border-t border-border/30">
                  <SRLadderDiffPanel
                    prevCPR={r.ppCPR}
                    todayCPR={r.prevCPR}
                    conditions={prevLevelCheckConditions}
                    title="P-13/13 Level Check"
                    labelPrefixes={{ subject: "P-", band: "PP-" }}
                  />
                </div>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Table-row wrapper around SRLadderPanel, so callers can drop it straight
 * into a <tbody> under the row that was clicked.
 */
export function SRLadderRow({
  r,
  colSpan = 20,
  rowKey,
  viewKey,
  chartViewKey,
  todayPatternBadge,
  prevPatternBadge,
  pDay1PatternBadge,
  pivotPatternBadge,
  viewName,
  viewDirection,
  showLevelCheck = false,
  levelCheckConditions,
  prevLevelCheckConditions,
  copyViewControl,
  innerLevelBadges,
  gapBadges,
  gapCompositeBadge,
  ssllBadge,
  hhllBadge,
  rrssBadge,
  rrhhBadge,
  innerLevelLabels,
}: {
  r: SRLadderData;
  colSpan?: number;
  rowKey?: string;
  /** Same viewKey as SRLadderPanel — passed straight through. */
  viewKey?: string;
  /** Same chartViewKey as SRLadderPanel — passed straight through. */
  chartViewKey?: string;
  /** Today's pattern badge(s) — e.g. renderTodayPatternBadges(r) — shown on the "Today S/R" ladder. */
  todayPatternBadge?: ReactNode;
  /** Prev day's own "p-xxxx" pattern badge — e.g. renderPrevPatternBadge(r) — shown on the "PDay S/R" ladder. */
  prevPatternBadge?: ReactNode;
  /** PDay-1's pattern badge, shown on the "PDay-1 S/R" ladder. Not currently computable (no ppp CPR to compare against) — reserved for future use. */
  pDay1PatternBadge?: ReactNode;
  /** PivotPattern badge (today vs prev HHLL x RRHH x SSLL combo) — e.g. renderPivotPatternBadge(r) — shown next to the "Levels VIEW" label. */
  pivotPatternBadge?: ReactNode;
  /** Name of the currently active View — shown as a badge next to pivotPatternBadge on "Levels VIEW". Omit to hide it. */
  viewName?: string;
  /** The active View's direction: "up" → green badge, "down" → red badge, omitted → neutral slate badge. No effect without viewName. */
  viewDirection?: ViewDirection;
  /** Show the "Level Check" section, rendered right after Today S/R. Defaults to false — pass true only from BacktestPanel. See SRLadderPanel for details. */
  showLevelCheck?: boolean;
  /** The current View's 13 Level Check conditions. See SRLadderPanel for details. */
  levelCheckConditions?: LevelCheckCondition[];
  /** P-13/13: the View's Prev vs Prev-Prev Level Check defs; renders a second checklist below Level Check. */
  prevLevelCheckConditions?: LevelCheckCondition[];
  /** BacktestPanel-only "Copy View" control, rendered under Level Check. See SRLadderPanel for details. */
  copyViewControl?: ReactNode;
  /** LEVEL-column badges, rendered under "Today S/R". See SRLadderPanel for details. */
  innerLevelBadges?: ReactNode;
  /** GAP-column badges, rendered under "PDay S/R". See SRLadderPanel for details. */
  gapBadges?: ReactNode;
  /** Compact row-level GapBadge, shown beside the GAP heading. */
  gapCompositeBadge?: ReactNode;
  /** SSLLCategory badge, rendered over the S1 line in "Levels VIEW", right side. See SRLadderPanel for details. */
  ssllBadge?: ReactNode;
  /** HHLLCategory badge, rendered over the S1 line in "Levels VIEW", left side (before ssllBadge). See SRLadderPanel for details. */
  hhllBadge?: ReactNode;
  /** SSRRCategory ("RRSS-A/B/C/E/=") badge, rendered over the R1 line in "Levels VIEW", left side (before rrhhBadge). See SRLadderPanel for details. */
  rrssBadge?: ReactNode;
  /** RRHHCategory badge, rendered over the R1 line in "Levels VIEW", right side, after rrssBadge. See SRLadderPanel for details. */
  rrhhBadge?: ReactNode;
  /** Generic inner level labels, rendered over the corresponding "today" level line in "Levels VIEW". See SRLadderPanel for details. */
  innerLevelLabels?: Record<string, ReactNode>;
}) {
  return (
    <tr key={rowKey ? `${rowKey}-sr` : undefined} className="bg-muted/20 border-b border-border">
      <td colSpan={colSpan} className="px-3 py-4 sm:px-4">
        <SRLadderPanel
          r={r}
          rowKey={rowKey}
          viewKey={viewKey}
          chartViewKey={chartViewKey}
          todayPatternBadge={todayPatternBadge}
          prevPatternBadge={prevPatternBadge}
          pDay1PatternBadge={pDay1PatternBadge}
          pivotPatternBadge={pivotPatternBadge}
          viewName={viewName}
          viewDirection={viewDirection}
          showLevelCheck={showLevelCheck}
          levelCheckConditions={levelCheckConditions}
          prevLevelCheckConditions={prevLevelCheckConditions}
          copyViewControl={copyViewControl}
          innerLevelBadges={innerLevelBadges}
          gapBadges={gapBadges}
          gapCompositeBadge={gapCompositeBadge}
          ssllBadge={ssllBadge}
          hhllBadge={hhllBadge}
          rrssBadge={rrssBadge}
          rrhhBadge={rrhhBadge}
          innerLevelLabels={innerLevelLabels}
        />
      </td>
    </tr>
  );
}
