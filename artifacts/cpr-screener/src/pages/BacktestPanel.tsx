import { useState, useEffect, useRef, useMemo, useDeferredValue, Fragment } from "react";
import { upperCaseInput } from "@/lib/inputUtils";
import {
  CPR_WIDTH_FILTERS,
  CPR_TOUCH_FILTERS,
  CPR_PDHL_FILTERS,
  matchesCprTouchFilter,
  matchesPdhlFilter,
} from "@/lib/cprRowFilters";
import { setPendingWorkflowCommand } from "@/lib/pendingWorkflowCommand";
import {
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Search,
  Info,
  Calendar as CalendarIcon,
  Filter as FilterIcon,
  Camera,
  FlaskConical,
  X,
} from "lucide-react";
import {
  runBacktest,
  runCategoryScan,
  runPivotLevelBacktest,
  setBacktestSymbolOverride,
  copyBacktestView,
  createBacktestView,
  editBacktestView,
  resolveCreateViewKey,
  deriveLevelCheckDefs,
  levelCheckFullyMatches,
  prevLevelCheckFullyMatches,
  findTightestAdjacentBand,
  evaluateBacktestViewOutcome,
  getAttachPointOptions,
  findContainingNodeKey,
  selectTopByChange,
  PDHBO_CATEGORY_KEY,
  PDLBO_CATEGORY_KEY,
  PASS_R4_CATEGORY_KEY,
  PASS_S4_CATEGORY_KEY,
  SYMBOL_LIST_ONLY_CATEGORY_KEYS,
  type BacktestRow,
  type BacktestViewOutcome,
  type BacktestCPRSizeFilter,
  type CategoryScanRow,
  type BacktestSource,
  type AttachPointOption,
} from "@/lib/backtest";
import {
  buildViewTree,
  getSessionViewsVersion,
  subscribeSessionViews,
  childrenOf,
  getView,
  getViewCreatedAt,
  passesView,
  topLevelCategoryOf,
  VIEWS,
  ALL_GAP_BADGES,
  computeGapBadge,
  ALL_CANDLE_CHECKS,
  CANDLE_CHECK_OPTIONS,
  PP_CANDLE_CHECK_OPTIONS,
  splitCandleCheck,
  joinCandleCheck,
  candleCheckFromRow,
  matchesCandleCheck,
  PREV_CPR_SIZE_OPTIONS,
  TODAY_CPR_SIZE_OPTIONS,
  joinCPRSize,
  splitCPRSize,
  normalizeCPRSizeKey,
  patternSegmentForViewCode,
  parseComposedViewKey,
  ENTRY_OPTIONS,
  STOPLOSS_OPTIONS,
  TARGET_OPTIONS,
  type ViewTreeNode,
  type ViewDef,
  shortLevelLabel,
} from "@/lib/views";
import type { CPRSizeKey } from "@/lib/views/cprSizes";
import { exclusivePDayBadge, exclusivePPDayBadge } from "@/lib/candleExclusiveBadges";
import { computePatternDedupe } from "@/lib/views/patternDedupe";
import {
  passesPattern,
  matchesPatternFlag,
  fmt,
  getChartUrl,
  openChartInNewTab,
  hasKnownChartMapping,
  getWidthCategory,
  renderGapColumnBadges,
  renderPivotSizeCell,
  renderCentralPivotColumn,
  renderSSLLCategoryBadge,
  renderHHLLCategoryBadge,
  renderSSRRCategoryBadge,
  renderRRHHCategoryBadge,
  normalizeViewDirection,
  getRowDirection,
  renderPPandPBadgeColumns,
  PivotSizeInfo,
} from "./ScreenerUtils";
import {
  renderTodayPatternBadges,
  renderPrevPatternBadge,
  renderPatternColumnBadges,
  renderCombinedPatternLabel,
  getCombinedPatternCode,
  renderPivotPatternBadge,
  renderLevelColumnRestBadges,
  renderScreenerSymbolCategoryBadge,
  renderGapBadge,
  renderGapBadgeText,
} from "./ScreenerTableRow";
import { SRLadderRow, toSRLadderData, type ViewDirection } from "./SRLadderPanel";
import { getLadderMatchSummary, LEVEL_KEYS, type LevelCheckCondition, type LevelKey } from "./SRLadderDiff";
import { useChartLinks, findChartLink, preloadChartLinks, type StoredChartLink } from "@/lib/chartLinks";
import { isExpandedPatternPair, type CPRLevels, type CPRResult } from "@/lib/cpr";

// --- Small UTC date helpers (all dates in this panel are UTC ISO strings) ---

/** Duplicate-key alert: show View code and human View name when available. */
function formatDuplicateViewAlert(viewKey: string): string {
  const key = (viewKey || "").trim();
  const label = getView(key)?.label?.trim();
  const who =
    label && label !== key
      ? `"${key}" (${label})`
      : `"${key}"`;
  return (
    who +
    " already exists with the same 13/13 MATCH and Level Check conditions — change Entry, Pattern, Gap Badge, Target, Level Check conditions, or toggle 13/13 MATCH."
  );
}

function cprSizeSelectionTone(value: string): string {
  const size = value.toLowerCase().replace(/^p/, "");
  if (size === "mega") {
    return "border-pink-400/70 bg-pink-500/10 text-pink-300 focus:ring-pink-400";
  }
  if (size === "giant") {
    return "border-orange-400/70 bg-orange-500/10 text-orange-300 focus:ring-orange-400";
  }
  return "border-cyan-500/40 text-foreground focus:ring-cyan-500";
}


function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function fromISO(iso: string): Date {
  return new Date(iso + "T00:00:00.000Z");
}
function addDaysUTC(d: Date, n: number): Date {
  const c = new Date(d);
  c.setUTCDate(c.getUTCDate() + n);
  return c;
}
function startOfMonthUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
function daysInMonthUTC(d: Date): number {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}

// NOTE: the "TOP 15 GAINERS" / "TOP 15 LOSERS" ranking helper
// (selectTopByChange) now lives in lib/backtest.ts so Pattern Stats' census
// ranks them with the exact same rule. See its doc comment there.
function formatDisplay(iso: string): string {
  return fromISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

type ExpandedLadderRow = Pick<
  BacktestRow,
  "raw" | "closePrice" | "prevClose" | "ppClose"
>;

type ExpandedLadderPresentation = {
  ladder: ReturnType<typeof toSRLadderData>;
  todayPatternBadge: ReturnType<typeof renderTodayPatternBadges>;
  prevPatternBadge: ReturnType<typeof renderPrevPatternBadge>;
  pivotPatternBadge: ReturnType<typeof renderPivotPatternBadge>;
  innerLevelBadges: ReturnType<typeof renderLevelColumnRestBadges>;
  gapBadges: ReturnType<typeof renderGapColumnBadges>;
  gapCompositeBadge: ReturnType<typeof renderGapBadge>;
  ssllBadge: ReturnType<typeof renderSSLLCategoryBadge>;
  hhllBadge: ReturnType<typeof renderHHLLCategoryBadge>;
  rrssBadge: ReturnType<typeof renderSSRRCategoryBadge>;
  rrhhBadge: ReturnType<typeof renderRRHHCategoryBadge>;
};

const expandedLadderPresentationCache = new WeakMap<object, ExpandedLadderPresentation>();
const ladderMatchSummaryCache = new WeakMap<
  CPRResult,
  Map<LevelCheckCondition[] | undefined, ReturnType<typeof getLadderMatchSummary>>
>();

function getExpandedLadderPresentation(row: ExpandedLadderRow): ExpandedLadderPresentation {
  const cached = expandedLadderPresentationCache.get(row);
  if (cached) return cached;

  const presentation: ExpandedLadderPresentation = {
    ladder: toSRLadderData(
      row.raw,
      row.closePrice ?? undefined,
      row.prevClose ?? undefined,
      row.ppClose ?? undefined,
    ),
    todayPatternBadge: renderTodayPatternBadges(row.raw),
    prevPatternBadge: renderPrevPatternBadge(row.raw),
    pivotPatternBadge: renderPivotPatternBadge(row.raw),
    innerLevelBadges: renderLevelColumnRestBadges(row.raw),
    gapBadges: renderGapColumnBadges(row.raw),
    gapCompositeBadge: renderGapBadge(row.raw),
    ssllBadge: renderSSLLCategoryBadge(row.raw),
    hhllBadge: renderHHLLCategoryBadge(row.raw),
    rrssBadge: renderSSRRCategoryBadge(row.raw),
    rrhhBadge: renderRRHHCategoryBadge(row.raw),
  };
  expandedLadderPresentationCache.set(row, presentation);
  return presentation;
}

function getCachedLadderMatchSummary(
  row: CPRResult,
  conditions?: LevelCheckCondition[],
): ReturnType<typeof getLadderMatchSummary> {
  let summaries = ladderMatchSummaryCache.get(row);
  if (!summaries) {
    summaries = new Map();
    ladderMatchSummaryCache.set(row, summaries);
  }
  const cached = summaries.get(conditions);
  if (cached) return cached;

  const summary = getLadderMatchSummary(row.prevCPR, row.todayCPR, conditions);
  summaries.set(conditions, summary);
  return summary;
}

/**
 * Backtest-side pattern check for a selected View: same conditionKey redirect
 * as ScreenerUtils' passesPattern, but WITHOUT the 13/13 Level Check gate, so
 * choosing a View lists every symbol belonging to it regardless of its
 * Ladder Check score. (The live Screener keeps using passesPattern as-is.)
 */
/** Special picker key: no category/pattern filter — full universe (or symbol search). */
const ALL_VIEWS_KEY = "__all__";

function passesPatternNoLadder(r: CPRResult, pattern: string): boolean {
  const v = getView(pattern);
  if (!v) return false;
  if (v.conditionKey && v.conditionKey !== pattern) {
    return passesPatternNoLadder(r, v.conditionKey);
  }
  return passesView(r, pattern);
}

/** Return true when viewKey is nested under ancestorKey in the View tree. */
function isViewDescendant(viewKey: string, ancestorKey: string): boolean {
  const seen = new Set<string>();
  let current = getView(viewKey);
  while (current?.parentKey && !seen.has(current.key)) {
    if (current.parentKey === ancestorKey) return true;
    seen.add(current.key);
    current = getView(current.parentKey);
  }
  return false;
}

/**
 * Match the first concrete View under the currently selected Backtest node.
 * Scoping to the selected category/pattern avoids showing unrelated raw flag
 * names when a row happens to satisfy more than one View globally. Direction
 * is normalized via ScreenerUtils.tsx's own normalizeViewDirection — same
 * Up/Down source the Screener's VIEW column already colors by
 * (getMatchingSignals/renderMatchingSignals in ScreenerUtils.tsx /
 * ScreenerTableRow.tsx) — rather than re-deriving Up/Down here.
 *
 * EXCEPTION: TOP 15 GAINERS/LOSERS (SYMBOL_LIST_ONLY_CATEGORY_KEYS) are flat
 * ranked buckets — nothing in views.ts is ever nested under them, so the
 * normal descendant scoping always comes back empty and the VIEW column
 * showed "—" for every row. For just these two, search every View in the
 * tree instead: the whole point of a top-mover list is seeing which
 * (unrelated) pattern View a mover also happens to satisfy.
 */
export function matchingViewDef(raw: CPRResult, selectedKey: string): ViewDef | null {
  // ALL / symbol-list-only scopes are virtual keys (not real ViewDefs). Still
  // search every View so the View column can show a name when the user picks
  // "ALL — any pattern" or filters by symbol under that mode.
  const searchGlobally =
    selectedKey === ALL_VIEWS_KEY || SYMBOL_LIST_ONLY_CATEGORY_KEYS.has(selectedKey);

  const selected = getView(selectedKey);
  if (!selected && !searchGlobally) return null;

  const candidates = VIEWS
    .filter((view) =>
      view.kind === "view" &&
      (searchGlobally || view.key === selectedKey || isViewDescendant(view.key, selectedKey))
    )
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  // Backtest rows have already passed the selected category/subpattern.
  // Evaluate the child View's own predicate directly so a legacy View
  // whose parent metadata is incomplete cannot disappear from this column.
  const conditionMatches = (view: ViewDef): boolean => {
    const ownConditionMatches = view.condition ? view.condition(raw) : false;
    return ownConditionMatches || passesView(raw, view.key);
  };

  // Pass 1 (unchanged behaviour): same two-step grading as runBacktest —
  // after the base pattern condition, a View with levelCheckDefs also
  // requires its full 13/13 Level Check signature. Without this, a Copy
  // View (whose conditionKey just redirects to its parent pattern) matched
  // every row under that pattern and its name showed on all of them.
  const full = candidates.find(
    (view) =>
      conditionMatches(view) &&
      levelCheckFullyMatches(raw, view.levelCheckDefs) &&
      prevLevelCheckFullyMatches(raw, view.prevLevelCheckDefs)
  );
  if (full) return full;

  // Pass 2 (partial-match fallback): the Journal/live Screener record a
  // View from its condition alone, so a row can legitimately match a View
  // while scoring e.g. 11/13 on its Level Check. Rather than showing "—"
  // (and "LevelCheck UnDefined" in Ladder Check, which takes its defs from
  // the matched View), surface the View with the best partial ladder score.
  // Only Views with their OWN condition and no conditionKey redirect are
  // eligible — Copy Views redirect to their parent pattern, so their
  // condition matches every row under it and they'd flood the column again.
  // Views with requireFullMatch=true or requirePrevFullMatch=true never
  // appear here: only genuine 13/13 (Pass 1) can surface them.
  let best: ViewDef | null = null;
  let bestCount = -1;
  for (const view of candidates) {
    if (view.requireFullMatch === true || view.requirePrevFullMatch === true) continue;
    if (view.conditionKey || !view.condition || !view.levelCheckDefs?.length) continue;
    if (!conditionMatches(view)) continue;
    const summary = getCachedLadderMatchSummary(raw, view.levelCheckDefs);
    if (summary.matchingCount > bestCount) {
      best = view;
      bestCount = summary.matchingCount;
    }
  }
  return best;
}

/**
 * Walk the View tree DOWN from `rootKey` (the Category/Pattern/Subpattern
 * currently selected in the picker) to the deepest Pattern/Subpattern that
 * still matches this specific row — e.g. rootKey "insidecpr" (INCPR) with a
 * row that's also B-A-C-C / U4L4 resolves to "INCPR-B-A-C-C-U4L4", not
 * "insidecpr" itself. Without this, "Create View" opened from a row always
 * attached to whatever coarse node happened to be selected, producing a
 * View key like "TC-insidecpr-...-R4" instead of
 * "TC-INCPR-B-A-C-C-U4L4-...-R4", and left the attach-point dropdown
 * pointing at that same coarse node instead of the row's real subpattern.
 * Assumes rootKey itself already matches raw (true for any row visible
 * under a Pattern-scoped selection) — only descends into finer matches,
 * never validates rootKey itself, and stops at the first level with no
 * matching child (kind: "view" leaves are never descended into here).
 */
function deepestMatchingPattern(raw: CPRResult, rootKey: string): ViewDef {
  const root = getView(rootKey);
  if (!root) throw new Error(`deepestMatchingPattern: unknown key "${rootKey}"`);
  let current: ViewDef = root;
  for (;;) {
    const child: ViewDef | undefined = childrenOf(current.key).find(
      (c) => c.kind !== "view" && passesView(raw, c.key)
    );
    if (!child) return current;
    current = child;
  }
}

function matchingView(raw: CPRResult, selectedKey: string): { label: string; key: string; direction: ViewDirection | null } | null {
  const match = matchingViewDef(raw, selectedKey);
  if (!match) return null;
  return {
    label: match.label,
    key: match.key,
    direction: normalizeViewDirection(match.direction as string | undefined),
  };
}

/**
 * View key to store with a chart link. A Pattern selection is a composite path
 * ("category::pattern::sub"), which getView() can't resolve — so resolve the
 * row's View against the path's last Pattern key and save the real View key
 * (not the Pattern path) whenever one matches. With no match anywhere it
 * returns "" (unattributed) instead of the Pattern path.
 */
function chartLinkViewKey(raw: CPRResult, selectedKey: string, isViewOnly: boolean): string {
  // Always a concrete View key — never a category / pattern id or a composite
  // path — so Legend cameras (matched by View key) find the link later.
  if (isViewOnly || getView(selectedKey)?.kind === "view") return selectedKey;
  const scope = selectedKey.includes("::") ? selectedKey.split("::").pop() || selectedKey : selectedKey;
  // Prefer a View under the selected Pattern; else any View this row matches;
  // else leave it unattributed ("") rather than storing a Pattern id.
  return (matchingView(raw, scope) ?? matchingView(raw, ALL_VIEWS_KEY))?.key ?? "";
}

function hasViewsInScope(selectedKey: string): boolean {
  return selectedKey === ALL_VIEWS_KEY || SYMBOL_LIST_ONLY_CATEGORY_KEYS.has(selectedKey) ||
    VIEWS.some(
      (view) =>
        view.kind === "view" &&
        (view.key === selectedKey || isViewDescendant(view.key, selectedKey))
    );
}

async function addApplicableViewOutcomes<T extends Pick<CategoryScanRow, "symbol" | "source" | "entryDate" | "raw">>(
  rows: T[],
  scopeKey: string
): Promise<(T & { viewOutcome: BacktestViewOutcome | null })[]> {
  return Promise.all(
    rows.map(async (row) => {
      const view = matchingViewDef(row.raw, scopeKey);
      return {
        ...row,
        viewOutcome: await evaluateBacktestViewOutcome(row, view),
      };
    })
  );
}

/**
 * Same mutually exclusive P-filter buckets as Screener `candleBucket`.
 * Priority (exactly one badge):
 *   1. CON-B → P-CONSOLIDATE-B
 *   2. MOM-B → P-MOMENTUM-B
 *   3. CON-A → P-CONSOLIDATE-A
 *   4. MOM-A → P-MOMENTUM-A
 *   5. INSIDE (max R1/PH – min S1/PL; not CON-A/CON-B) → P-VOLATILE-R1S1
 */
function candleBucketFromFlags(
  raw: CPRResult,
): "inside-r1s1" | "consolidate-b" | "momentum-b" | "consolidate-a" | "momentum-a" | "vol-a" | "vol-b" | null {
  const label = exclusivePDayBadge(raw)?.text;
  if (!label) return null;
  if (label.startsWith("P-CON-B")) return "consolidate-b";
  if (label.startsWith("P-MOM-B")) return "momentum-b";
  if (label.startsWith("P-CON-A")) return "consolidate-a";
  if (label.startsWith("P-MOM-A")) return "momentum-a";
  if (label.startsWith("P-VOL-C")) return "inside-r1s1";
  if (label.startsWith("P-VOL-A")) return "vol-a";
  if (label.startsWith("P-VOL-B")) return "vol-b";
  return null;
}


/** PP-day exclusive badge: zone stamp when both CON sides pass (same as Screener). */
function ppDayBadgeFromFlags(raw: CPRResult): {
  label: string;
  color: string;
  title: string;
} | null {
  const badge = exclusivePPDayBadge(raw);
  if (!badge) return null;
  return {
    label: badge.text,
    color: String(badge.style?.color ?? "#cbd5e1"),
    title: `Rule-based ${badge.text} result from the shared P/PP badge classifier`,
  };
}

function renderCandleCheckBadges(raw: CPRResult) {
  const bucket = candleBucketFromFlags(raw);
  const pBadge = exclusivePDayBadge(raw);

  // Why P-CONSOLIDATE-B is missing: only worth showing when no badge is shown
  // at all, or the row fell through to P-MOMENTUM-B (CON-B's floor / S2 rule).
  const conBFailure =
    raw.PD15MBelowTCPass !== true && (bucket === null || bucket === "momentum-b")
      ? raw.PD15MBelowTCFailure
      : undefined;
  const conBFailureLine = conBFailure ? (
    <div
      className="font-mono text-[11px] whitespace-nowrap text-pink-300/80 cursor-help"
      title={conBFailure.detail}
    >
      P-CONSOLIDATE-B ✗ {conBFailure.label}
    </div>
  ) : null;

  const ppBadge = ppDayBadgeFromFlags(raw);
  const ppNode = ppBadge ? (
    <span
      className="font-mono text-xs font-bold uppercase tracking-widest whitespace-nowrap"
      style={{ color: ppBadge.color }}
      title={ppBadge.title}
    >
      {ppBadge.label}
    </span>
  ) : null;
  const pNode =
    bucket && pBadge ? (
      <span
        className={`${pBadge.className} whitespace-nowrap`}
        style={pBadge.style}
        title={`Rule-based P label: ${pBadge.text}`}
      >
        {pBadge.text}
      </span>
    ) : null;

  // PRICE ACTION: P- on row 1, PP- on row 2 (each with p/pp size badge).
  const columns = renderPPandPBadgeColumns(raw, ppNode, pNode);
  if (!columns && !conBFailureLine) return null;
  return (
    <div className="flex flex-col gap-0.5">
      {columns}
      {conBFailureLine}
    </div>
  );
}

/**
 * "View" column cell — matched View name colored by direction: green for
 * Up, rose for Down, plain text when the matched View has no direction set
 * (or no View matches at all, rendered as the usual muted em dash). Directly
 * under the View name, its Viewcode (match.key) is shown as a second,
 * quieter line — same font-mono text-xs text-muted-foreground styling as
 * the Viewcode line under the Screener's own VIEW column
 * (renderMatchingSignals in ScreenerUtils.tsx / ScreenerTableRow.tsx) and
 * under the expanded row's "Levels VIEW" ladder (SRLadderPanel.tsx), so the
 * same identifier reads the same way everywhere it appears.
 */
function renderMatchingViewName(raw: CPRResult, selectedKey: string) {
  const match = matchingView(raw, selectedKey);
  // Combined pattern code (e.g. B-B-BB-BB-L4U4) — moved here from the Pattern
  // column; PP/P candle badges live in PRICE ACTION; today size in CENTRAL PIVOT.
  const patternLabel = getCombinedPatternCode(raw).combined
    ? renderCombinedPatternLabel(raw)
    : null;

  if (!match && !patternLabel) {
    return <span className="text-muted-foreground">—</span>;
  }

  const colorClass =
    match?.direction === "Up"
      ? "text-green-400"
      : match?.direction === "Down"
        ? "text-[#ff6bb5]"
        : undefined;

  return (
    <div className="flex flex-col gap-0">
      {match ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={colorClass}>{match.label}</span>
          </div>
          <span
            className="truncate font-mono text-xs text-muted-foreground"
            title={match.key}
          >
            {match.key}
          </span>
        </>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
      {(patternLabel || renderGapBadgeText(raw)) && (
        <div className="mt-1 flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
          {patternLabel}
          {renderGapBadgeText(raw)}
        </div>
      )}
    </div>
  );
}

/**
 * NEW: "Copy View" — clones the current View's BacktestTargetDef
 * (including its levelCheckDefs) under a new key/label via
 * lib/backtest.ts's copyBacktestView, and drops it into the same spot in
 * the Backtest dropdown as the source. Collapsed to a single small
 * button by default; clicking it reveals the key/label fields inline
 * (no modal — matches this panel's existing inline-popover conventions,
 * e.g. DateField/PivotSizeInfo above) rather than opening automatically,
 * since it's an occasional action, not something to surface unprompted
 * on every expanded row.
 */
/**
 * Derives a fresh set of Level Check conditions for a specific symbol,
 * from a source View's existing levelCheckDefs (see LevelCheckCondition
 * in SRLadderDiff.tsx — {key, subject, bandKeys}).
 *
 * The source View's `key`/`subject` per condition are kept as-is — they
 * encode the View's actual intent (e.g. "today's TC checked against a
 * band drawn from yesterday's structure"), not something derived from
 * any one symbol's numbers. What gets recomputed is `bandKeys`: for this
 * symbol's real prevCPR/todayCPR, find which two levels (on the day
 * `subject` is NOT) genuinely bracket the subject's value, using the
 * same equality-aware lookup as Backtest, so the
 * new condition evaluates true for the symbol the copy was made from —
 * the same "13/13 matching" signature this symbol showed when you
 * expanded its row, just re-expressed as portable {key, subject,
 * bandKeys} data instead of pinned to this one day's literal numbers.
 *
 * There's no generic/fallback bracket: a symbol only reaches this flow
 * by already having passed the View's underlying pattern condition, and
 * `subject` was chosen by the View's author specifically so a valid
 * bracket always exists for a symbol satisfying that condition. If one
 * genuinely can't be found, that's a real inconsistency worth surfacing
 * loudly rather than papering over with a wrong condition — so this
 * throws instead of guessing.
 */
/**
 * Derives a fresh set of Level Check conditions for a specific symbol.
 *
 * With sourceConditions (the source View already has levelCheckDefs):
 * `key`/`subject` per condition are kept as-is — they encode the View's
 * actual intent (e.g. "today's TC checked against a band drawn from
 * yesterday's structure"), not something derived from any one symbol's
 * numbers. Only `bandKeys` gets recomputed, via the shared bracket lookup, so the new
 * condition evaluates true for the symbol the copy was made from.
 *
 * Without sourceConditions (the source View has none yet): there's no
 * existing `subject` to preserve, so one is chosen per key — try
 * "today" first (the more common convention: does today's level sit in
 * a band drawn from yesterday), falling back to "previous" if "today"
 * has no valid bracket for this symbol. Only if neither direction finds
 * one does this throw — genuinely unusual for a real market day, since
 * across the 13 candidate levels at least one bracket in one direction is
 * almost always findable.
 */
function deriveLevelCheckDefsForSymbol(
  sourceConditions: LevelCheckCondition[] | undefined,
  prevCPR: CPRLevels,
  todayCPR: CPRLevels
): LevelCheckCondition[] {
  if (sourceConditions && sourceConditions.length > 0) {
    return sourceConditions.map((cond) => {
      const subjectIsToday = cond.subject === "today";
      const subjectVal = (subjectIsToday ? todayCPR : prevCPR)[cond.key] as number;
      // The band always comes from the day `subject` is NOT — same
      // convention as compareSRLadders in SRLadderDiff.tsx.
      const bandCPR = subjectIsToday ? prevCPR : todayCPR;
      // The band is on the opposite day. Its same-named level is therefore
      // a distinct, valid candidate (for example today's S4 in EU2L4).
      const bandKeys = findTightestAdjacentBand(bandCPR, subjectVal);

      if (!bandKeys) {
        throw new Error(
          `Couldn't find a bracketing pair for "${cond.key}" (subject: ${cond.subject}) on this symbol — ` +
            `it may not actually satisfy this View's underlying pattern condition.`
        );
      }

      return { key: cond.key, subject: cond.subject, bandKeys };
    });
  }

  // Expanded pairs (EU2L4/EU3L4/EUTL3/EL2U4/...): today's structure expands on
  // prev's rather than sitting inside it. Grade all 13 ladder rungs uniformly
  // as 'did YESTERDAY's rung get absorbed into TODAY's new structure'
  // (subject: 'previous') instead of the mixed per-rung forward/reversed check.
  //
  // This branch intentionally comes after sourceConditions: an established
  // View's subject choices are part of that View's authored signature and
  // must be preserved when copying it. A View without levelCheckDefs gets
  // the expanded-pair signature here.
  if (isExpandedPatternPair(todayCPR, prevCPR)) {
    const derived: LevelCheckCondition[] = [];
    const skipped: LevelKey[] = [];

    for (const key of LEVEL_KEYS) {
      const prevVal = prevCPR[key] as number;
      const previousBracket = findTightestAdjacentBand(todayCPR, prevVal);
      if (previousBracket) {
        derived.push({ key, subject: "previous", bandKeys: previousBracket });
      } else {
        skipped.push(key);
      }
    }

    if (skipped.length > 0) {
      console.warn(
        `Level Check (expanded): no valid bracket for ${skipped.join(", ")} on this symbol with subject "previous" — ` +
          `derived ${derived.length}/${LEVEL_KEYS.length} conditions.`
      );
    }

    return derived;
  }

  // No source levelCheckDefs — build a from-scratch set over all 13
  // LEVEL_KEYS, picking whichever subject direction actually works.
  // Unlike the sourceConditions branch above, there's no prior
  // guarantee a bracket exists here (that guarantee comes from the
  // symbol already satisfying an established View's pattern condition —
  // there's no such View here yet). Extreme levels (r4, s4) are the most
  // likely to have no valid bracket in either direction on a given real
  // symbol/day. Rather than failing the whole copy over one such key,
  // skip it — the copy proceeds with whichever conditions could
  // genuinely be derived, same "report plainly, don't guess" spirit as
  // SRLadderDiffPanel's own "LevelCheck UnDefined" fallback.
  const derived: LevelCheckCondition[] = [];
  const skipped: LevelKey[] = [];

  for (const key of LEVEL_KEYS) {
    const todayBracket = findTightestAdjacentBand(prevCPR, todayCPR[key] as number);
    if (todayBracket) {
      derived.push({ key, subject: "today", bandKeys: todayBracket });
      continue;
    }

    const previousBracket = findTightestAdjacentBand(todayCPR, prevCPR[key] as number);
    if (previousBracket) {
      derived.push({ key, subject: "previous", bandKeys: previousBracket });
      continue;
    }

    skipped.push(key);
  }

  if (skipped.length > 0) {
    console.warn(
      `Level Check: no valid bracket for ${skipped.join(", ")} on this symbol in either direction — ` +
        `derived ${derived.length}/${LEVEL_KEYS.length} conditions.`
    );
  }

  return derived;
}

// Attach-point tree is stable for a session; cache once so Create/Edit/Copy
// View does not rebuild + re-render hundreds of <option>s on every open
// (that was the blank flash while the form "loaded all dropdowns").
let cachedAttachPointOptions: AttachPointOption[] | null = null;
function getCachedAttachPointOptions(): AttachPointOption[] {
  if (!cachedAttachPointOptions) {
    cachedAttachPointOptions = getAttachPointOptions();
  }
  return cachedAttachPointOptions;
}

/** Call after VIEWS tree mutations if attach points can change in-session. */
export function invalidateAttachPointOptionsCache() {
  cachedAttachPointOptions = null;
}

// Shared "attach under" dropdown for the Create/Copy View popovers.
// Renders every Category/Pattern/Subpattern node in BACKTEST_CATEGORIES
// (getAttachPointOptions — Views excluded, they're leaves) grouped by
// category via <optgroup>, with nested Patterns/Subpatterns indented
// beneath their category using the same "\u21B3" arrow treatment as the
// "Category / Pattern / Subpattern / View" picker above, so a person can
// file the new/copied View under any node in that same tree instead of
// the flat, unrelated Screener-sidebar bucket list this replaced.
function AttachPointSelect({
  value,
  onChange,
  disabled,
  ready = true,
}: {
  value: string;
  onChange: (key: string) => void;
  disabled?: boolean;
  /** When false, render a lightweight placeholder instead of the full tree. */
  ready?: boolean;
}) {
  const options = useMemo(() => (ready ? getCachedAttachPointOptions() : []), [ready]);
  const byCategory = useMemo(() => {
    const map = new Map<string, AttachPointOption[]>();
    for (const opt of options) {
      const list = map.get(opt.categoryLabel) ?? [];
      list.push(opt);
      map.set(opt.categoryLabel, list);
    }
    return map;
  }, [options]);

  if (!ready) {
    return (
      <select
        disabled
        aria-busy="true"
        title="Loading attach points…"
        className="w-full bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-muted-foreground focus:outline-none disabled:opacity-70"
      >
        <option>Loading attach points…</option>
      </select>
    );
  }

  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      title="Which Category, Pattern, or Subpattern this View should be nested under in the dropdown tree above — defaults to where it was created from."
      className="w-full bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
    >
      {[...byCategory.entries()].map(([categoryLabel, nodes]) => (
        <optgroup key={categoryLabel} label={categoryLabel}>
          {nodes.map((n) => (
            <option key={n.key} value={n.key}>
              {n.depth === 0 ? n.label : `${"\u2007\u2007".repeat(n.depth - 1)}\u21B3 ${n.label}`}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

/** Target dropdown choices per direction (PH / PL = previous day's high / low). */
const UP_TARGETS = ["PH", "R1", "R2", "R3", "R4", "PR4"];
const DOWN_TARGETS = ["PL", "S1", "S2", "S3", "S4", "PS4"];

/** Parses a View's targetLabel back into a Target dropdown value. */
function targetFromLabel(label: string | undefined, direction: "Up" | "Down" | undefined): string {
  const pr = label?.trim().match(/^(PR4|PS4)\b/)?.[1];
  if (pr) return pr;
  const pv = label?.trim().match(/^(PH|PL)\b/)?.[1];
  if (pv) return pv;
  const m = label?.match(/[RLS]\d/)?.[0];
  if (m) return m.startsWith("L") ? m.replace("L", "S") : m;
  return direction === "Down" ? "S4" : "R4";
}

/**
 * "Create View" — for a Pattern/Subpattern that has no BACKTEST_TARGETS
 * entry of its own yet (BacktestPanel's activePatternTarget undefined,
 * showing the "U4 (today's R4)" fallback description instead of a real
 * graded View). Unlike CopyViewControl, there's no existing entry to
 * clone — this attaches the fixed default recipe (target R4, entry TC,
 * stoploss S1) to the Pattern/Subpattern's own condition (via
 * conditionKey), with levelCheckDefs derived fresh from whichever
 * symbol's row this was opened from (backtest.ts's deriveLevelCheckDefs
 * — the canonical algorithm, not a re-implementation of it).
 */

/**
 * "Edit View" — allows editing an existing ViewDef (Direction, Entry, Target,
 * View Name, Attach Point, and Gap Badge). Like Create View, the View Key
 * is fully derived from the dropdowns (Entry/Pattern/Gap Badge/Target,
 * with the Pattern piece read off the ViewDef's own conditionKey — see
 * `patternKey` below) rather than typed, and — unlike Create View — that
 * derived key can differ from the View's current key, which renames/moves
 * it to the new key on save (see viewKey below and handleSave's newKey).
 * Reuses the EditCopyViewpatch.mjs AST patcher via editcopy-view.yml with isEdit=true,
 * which already supports sourceKey !== newKey (renaming/moving an existing
 * entry, including across category arrays) — see applyCopyViewPatch's
 * `if (isEdit)` branch there.
 */
function encodeBase64Json(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

function MatchCheckboxes({
  requireFullMatch,
  onRequireFullMatchChange,
  requirePrevFullMatch,
  onRequirePrevFullMatchChange,
  hasPrevPrevCPR,
  disabled,
  fullMatchTitle = "When ticked, this View only matches / fires when the row has a full 13/13 Level Check match.",
}: {
  requireFullMatch: boolean;
  onRequireFullMatchChange: (checked: boolean) => void;
  requirePrevFullMatch: boolean;
  onRequirePrevFullMatchChange: (checked: boolean) => void;
  hasPrevPrevCPR: boolean;
  disabled: boolean;
  fullMatchTitle?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label
        className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none"
        title={fullMatchTitle}
      >
        <input
          type="checkbox"
          checked={requireFullMatch}
          onChange={(e) => onRequireFullMatchChange(e.target.checked)}
          disabled={disabled}
          className="h-3.5 w-3.5 rounded border-cyan-500/40 accent-cyan-500"
        />
        <span>13/13 MATCH</span>
      </label>
      <label
        className={`flex items-center gap-1.5 text-[11px] text-muted-foreground select-none ${
          hasPrevPrevCPR ? "cursor-pointer" : "opacity-50 cursor-not-allowed"
        }`}
        title={
          hasPrevPrevCPR
            ? "When ticked, this View also checks Prev vs Prev Prev days CPR for a full 13/13 Level Check match."
            : "Prev Prev day CPR (ppCPR) is not available on this row."
        }
      >
        <input
          type="checkbox"
          checked={requirePrevFullMatch}
          onChange={(e) => onRequirePrevFullMatchChange(e.target.checked)}
          disabled={disabled || !hasPrevPrevCPR}
          className="h-3.5 w-3.5 rounded border-cyan-500/40 accent-cyan-500"
        />
        <span>P-13/13 MATCH</span>
      </label>
    </div>
  );
}

function CopyViewControl({
  sourceKey,
  sourceLabel,
  prevCPR,
  todayCPR,
  ppCPR,
  sourceConditions: _sourceConditions,
  initialOpen = false,
  rowCandleCheck,
  rowGapBadge,
  onClose,
  onCopied,
}: {
  sourceKey: string;
  sourceLabel: string;
  prevCPR: CPRLevels;
  todayCPR: CPRLevels;
  ppCPR?: CPRLevels | null;
  sourceConditions?: LevelCheckCondition[];
  initialOpen?: boolean;
  /** Selected symbol's PP+P candle check; wins over the source View's when non-empty. */
  rowCandleCheck?: string;
  rowGapBadge?: string;
  onClose?: () => void;
  onCopied: (newKey: string) => void;
}) {
  const sourceView = getView(sourceKey);
  const initialDirection: "Up" | "Down" = sourceView?.direction === "Down" ? "Down" : "Up";
  const initialEntry = (() => {
    const raw = sourceView?.entryLabel?.split(" ")[0];
    return ENTRY_OPTIONS.includes(raw ?? "") ? raw! : initialDirection === "Down" ? "BC" : "TC";
  })();
  const parsedKey = parseComposedViewKey(sourceKey);
  const initialTarget = targetFromLabel(sourceView?.targetLabel, initialDirection);
  const initialGapBadge = rowGapBadge?.trim() || (parsedKey.gapBadge ?? "");
  const initialCandleCheck = rowCandleCheck?.trim() || (sourceView?.candleCheck ?? parsedKey.candleCheck ?? "");
  const initialPrevCPRSize = normalizeCPRSizeKey(sourceView?.prevCPRSize ?? parsedKey.prevCPRSize) ?? "";
  const initialTodayCPRSize = normalizeCPRSizeKey(sourceView?.todayCPRSize ?? parsedKey.todayCPRSize) ?? "";

  const [open, setOpen] = useState(initialOpen);
  const [direction, setDirection] = useState<"Up" | "Down">(initialDirection);
  const [entry, setEntry] = useState(initialEntry);
  const initialStoploss = (() => {
    const raw = sourceView?.stoplossLabel?.split(" ")[0];
    return (STOPLOSS_OPTIONS as readonly string[]).includes(raw ?? "") ? raw! : (initialDirection === "Up" ? "S1" : "R1");
  })();
  const [stoploss, setStoploss] = useState(initialStoploss);
  const [target, setTarget] = useState(initialTarget);
  const [label, setLabel] = useState(sourceLabel);
  const [attachKey, setAttachKey] = useState(
    () => sourceView?.parentKey ?? findContainingNodeKey(sourceKey) ?? sourceKey
  );
  const [candleCheck, setCandleCheck] = useState(initialCandleCheck);
  const [prevCPRSize, setPrevCPRSize] = useState(initialPrevCPRSize);
  const [todayCPRSize, setTodayCPRSize] = useState(initialTodayCPRSize);
  const [gapBadge, setGapBadge] = useState(initialGapBadge);
  const [requireFullMatch, setRequireFullMatch] = useState(() => sourceView?.requireFullMatch === true);
  const [requirePrevFullMatch, setRequirePrevFullMatch] = useState(
    () => sourceView?.requirePrevFullMatch === true && !!ppCPR
  );
  const [error, setError] = useState("");
  const [command, setCommand] = useState<string | null>(null);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [levelCheckNote, setLevelCheckNote] = useState<string | null>(null);

  // Copy uses the same composed, readonly View code as Create/Edit. The
  // source View's condition remains the grading condition; these controls
  // choose the copied View's recipe and where it is attached.
  const viewKey = useMemo(() => {
    const trimmedGapBadge = gapBadge.trim();
    const trimmedCandleCheck = candleCheck.trim();
    const joinedSize = joinCPRSize(prevCPRSize, todayCPRSize);
    return [
      entry,
      trimmedCandleCheck || undefined,
      joinedSize || undefined,
      patternSegmentForViewCode(attachKey) || undefined,
      trimmedGapBadge || undefined,
      target,
    ].filter(Boolean).join("-");
  }, [entry, candleCheck, prevCPRSize, todayCPRSize, attachKey, gapBadge, target]);

  function openForm() {
    setDirection(initialDirection);
    setEntry(initialEntry);
    setTarget(initialTarget);
    setLabel(sourceLabel);
    setAttachKey(sourceView?.parentKey ?? findContainingNodeKey(sourceKey) ?? sourceKey);
    setCandleCheck(initialCandleCheck);
    setPrevCPRSize(initialPrevCPRSize);
    setTodayCPRSize(initialTodayCPRSize);
    setGapBadge(initialGapBadge);
    setRequireFullMatch(sourceView?.requireFullMatch === true);
    setRequirePrevFullMatch(sourceView?.requirePrevFullMatch === true && !!ppCPR);
    setError("");
    setCommand(null);
    setCreatedKey(null);
    setCopied(false);
    setLevelCheckNote(null);
    setOpen(true);
  }

  function confirm() {
    const trimmedLabel = label.trim() || viewKey;
    const trimmedGapBadge = gapBadge.trim();
    const trimmedCandleCheck = candleCheck.trim();
    const q = (s: string) => '"' + s.replace(/"/g, "") + '"';

    let derived: LevelCheckCondition[];
    try {
      // Always build Level Check from THIS row's prev/today CPR geometry
      // (not a remap of the source View's stored defs). That way Copy from a
      // pattern-row match captures how this symbol actually sits on the ladder.
      derived = deriveLevelCheckDefsForSymbol(undefined, prevCPR, todayCPR);
      const expectedCount = LEVEL_KEYS.length;
      if (derived.length < expectedCount) {
        setLevelCheckNote(
          "Derived " + derived.length + "/" + expectedCount + " Level Check conditions from this symbol's geometry — the rest had no valid bracket."
        );
      } else {
        setLevelCheckNote(
          "Level Check derived from this symbol's ladder geometry (" + derived.length + " conditions)."
        );
      }

      const trimmedPrevSize = prevCPRSize.trim();
      const trimmedTodaySize = todayCPRSize.trim();

      if (requirePrevFullMatch && !ppCPR) {
        setError("Prev Prev day CPR (ppCPR) is unavailable for this symbol.");
        return;
      }
      const prevDerived = requirePrevFullMatch && ppCPR
        ? deriveLevelCheckDefsForSymbol(sourceView?.prevLevelCheckDefs, ppCPR, prevCPR)
        : undefined;

      // Validate and resolve the key against existing VIEWS without mutating
      // the in-memory VIEWS array.
      const result = copyBacktestView(sourceKey, viewKey, trimmedLabel, attachKey, derived, requireFullMatch, {
        direction,
        target,
        entry,
        stoploss,
        gapBadge: trimmedGapBadge,
        candleCheck: trimmedCandleCheck,
        prevCPRSize: trimmedPrevSize || undefined,
        todayCPRSize: trimmedTodaySize || undefined,
        prevLevelCheckDefs: prevDerived,
        requirePrevFullMatch,
      });
      if (!result.ok) {
        setError(
          result.reason === "duplicate-key"
            ? formatDuplicateViewAlert(viewKey)
            : result.reason === "source-not-found"
            ? "Couldn't find the source View."
            : result.reason === "invalid-target"
            ? `"${target}" isn't a valid target for ${direction === "Up" ? "an Up" : "a Down"} View.`
            : result.reason === "invalid-gap-badge"
            ? `"${trimmedGapBadge}" isn't a known Gap Badge.`
            : result.reason === "invalid-candle-check"
            ? `"${trimmedCandleCheck}" isn't a known Candle Check.`
            : result.reason === "invalid-entry"
            ? `"${entry}" isn't a valid Entry.`
            : "Couldn't copy this View."
        );
        return;
      }

      // Key may have been disambiguated (-13 / -ANY / -LC\d+) when the same code exists
      // with opposite 13/13 MATCH or different Level Check conditions.
      const finalKey = result.cloned?.key ?? viewKey;

      setError("");
      const commandParts = [
        "gh workflow run editcopy-view.yml",
        "--repo krivengokul/Crypto-CPR-Screener",
        "-f sourceKey=" + q(sourceKey),
        "-f newKey=" + q(finalKey),
        "-f newLabel=" + q(trimmedLabel),
        "-f createdAt=" + q(result.cloned?.createdAt ?? new Date().toISOString()),
        "-f direction=" + q(direction),
        "-f entry=" + q(entry),
        "-f target=" + q(target),
        "-f attachKey=" + q(attachKey),
        ...(trimmedCandleCheck ? ["-f candleCheck=" + q(trimmedCandleCheck)] : []),
        ...(trimmedGapBadge ? ["-f gapBadge=" + q(trimmedGapBadge)] : []),
        ...(trimmedPrevSize ? ["-f prevCPRSize=" + q(trimmedPrevSize)] : []),
        ...(trimmedTodaySize ? ["-f todayCPRSize=" + q(trimmedTodaySize)] : []),
        "-f requireFullMatch=" + (requireFullMatch ? "true" : "false"),
        "-f levelCheckDefs=" + encodeBase64Json(derived),
        ...(requirePrevFullMatch ? ["-f requirePrevFullMatch=true"] : ["-f requirePrevFullMatch=false"]),
        ...(prevDerived ? ["-f prevLevelCheckDefs=" + encodeBase64Json(prevDerived)] : []),
      ];
      setCommand(commandParts.join(" "));
      setCreatedKey(finalKey);
    } catch (err) {
      setError(
        err instanceof Error
          ? "Couldn't derive Level Check conditions for this symbol: " + err.message
          : "Couldn't derive Level Check conditions for this symbol."
      );
    }
  }

  async function copyCommand() {
    if (!command) return;
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The command remains visible and selectable if clipboard access fails.
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={openForm}
        className="w-fit rounded-md border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground"
        title={'Duplicate "' + sourceLabel + '" with editable View settings'}
      >
        + Copy View
      </button>
    );
  }

  return (
    <div className="flex w-fit min-w-[300px] flex-col gap-1.5 rounded-md border border-border bg-popover p-2 text-left">
      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
        COPY VIEW FROM &quot;{sourceLabel}&quot;
      </span>
      <span className="text-[10px] text-muted-foreground">
        Entry {entry} · Stoploss {stoploss} — Level Check for this View
      </span>
      <div className="flex gap-1.5">
        <select
          value={direction}
          onChange={(e) => {
            const next = e.target.value as "Up" | "Down";
            setDirection(next);
            setEntry(next === "Up" ? "R1" : "S1");
            setStoploss(next === "Up" ? "S1" : "R1");
            setTarget(next === "Up" ? "R4" : "S4");
          }}
          disabled={!!command}
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          <option value="Up">Up</option>
          <option value="Down">Down</option>
        </select>
        <select
          value={entry}
          onChange={(e) => setEntry(e.target.value)}
          disabled={!!command}
          title="Which rung this copied View's entry reads off today's CPR."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {ENTRY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>Entry {opt}</option>
          ))}
        </select>
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          disabled={!!command}
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {(direction === "Up" ? UP_TARGETS : DOWN_TARGETS).map((t) => (
            <option key={t} value={t}>Target {t}</option>
          ))}
        </select>
      </div>
            <div className="flex gap-1.5">
        <select
          value={splitCandleCheck(candleCheck).pp}
          onChange={(e) =>
            setCandleCheck(joinCandleCheck(e.target.value, splitCandleCheck(candleCheck).p))
          }
          disabled={!!command}
          title="Optional previous-of-previous day 15m filter (PP-CON/MOM/VOLATILE)."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {PP_CANDLE_CHECK_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          value={splitCandleCheck(candleCheck).p}
          onChange={(e) =>
            setCandleCheck(joinCandleCheck(splitCandleCheck(candleCheck).pp, e.target.value))
          }
          disabled={!!command}
          title="Optional previous-day 15m CONSOLIDATE/MOMENTUM filter (CA/MA/CB/MB/VR)."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {CANDLE_CHECK_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

<input
        value={label}
        onChange={(e) => upperCaseInput(e, setLabel)}
        placeholder="View name"
        disabled={!!command}
        title="User-friendly display name for this copied View."
        className="w-full bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
      />
      <AttachPointSelect value={attachKey} onChange={setAttachKey} disabled={!!command} />
      <div className="flex gap-1.5">
        <select
          value={stoploss}
          onChange={(e) => setStoploss(e.target.value)}
          disabled={!!command}
          title="Which rung this View's stoploss reads off today's CPR."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {STOPLOSS_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              Stoploss {opt}
            </option>
          ))}
        </select>
        <select
        value={gapBadge}
        onChange={(e) => setGapBadge(e.target.value)}
        disabled={!!command}
        title="Optionally require this exact composite Gap Badge in the copied View."
        className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
      >
        <option value="">Any Gap Badge</option>
        {ALL_GAP_BADGES.map((badge) => <option key={badge} value={badge}>{badge}</option>)}
      </select>
      </div>
      <div className="flex gap-1.5">
        <select
          value={prevCPRSize}
          onChange={(e) => setPrevCPRSize(e.target.value)}
          disabled={!!command}
          title="Optional previous-day CPR size filter (pMicro/pTiny/pMini/pSmall/pMedium/pLarge/pMega/pGiant)."
          className={`flex-1 min-w-0 bg-background border rounded-md px-2 py-1 text-[11px] focus:outline-none focus:ring-1 disabled:opacity-50 ${cprSizeSelectionTone(prevCPRSize)}`}
        >
          {PREV_CPR_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          value={todayCPRSize}
          onChange={(e) => setTodayCPRSize(e.target.value)}
          disabled={!!command}
          title="Optional today's CPR size filter (Micro/Tiny/Mini/Small/Medium/Large/Mega/Giant)."
          className={`flex-1 min-w-0 bg-background border rounded-md px-2 py-1 text-[11px] focus:outline-none focus:ring-1 disabled:opacity-50 ${cprSizeSelectionTone(todayCPRSize)}`}
        >
          {TODAY_CPR_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <input
        value={viewKey}
        readOnly
        title="View code — generated from Entry, Pattern/Subpattern, Gap Badge, and Target. Change the dropdowns to make a unique code."
        className="w-full cursor-default bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] font-mono text-muted-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500"
      />
      {viewKey === sourceKey && (
        <span className="text-[10px] text-amber-400">
          {formatDuplicateViewAlert(viewKey)}
        </span>
      )}
      {error && <span className="text-[10px] text-destructive">{error}</span>}
      {levelCheckNote && <span className="text-[10px] text-amber-400">{levelCheckNote}</span>}
      {command && (
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-muted-foreground">
            Added for this session (Run Backtest works now). Run this in a terminal with <code>gh</code> installed to save it permanently:
          </span>
          <code className="w-full whitespace-pre-wrap break-all rounded-md bg-muted/40 px-2 py-1 text-[10px] text-foreground">{command}</code>
          <button
            type="button"
            onClick={copyCommand}
            className="self-end rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted/40 hover:text-foreground"
          >
            {copied ? "Copied!" : "Copy command"}
          </button>
        </div>
      )}
      <div className="flex items-end justify-between gap-1.5 pt-0.5">
        <MatchCheckboxes
          requireFullMatch={requireFullMatch}
          onRequireFullMatchChange={setRequireFullMatch}
          requirePrevFullMatch={requirePrevFullMatch}
          onRequirePrevFullMatchChange={setRequirePrevFullMatch}
          hasPrevPrevCPR={!!ppCPR}
          disabled={!!command}
        />
        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onClose?.();
              if (createdKey) onCopied(createdKey);
            }}
            className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted/40 hover:text-foreground"
          >
            {command ? "Done" : "Cancel"}
          </button>
          {!command && (
            <button
              type="button"
              onClick={confirm}
              className="rounded-md bg-cyan-500/20 px-2 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/30"
            >
              Copy View
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function EditViewControl({
  activeTarget,
  prevCPR,
  todayCPR,
  ppCPR,
  initialOpen = false,
  rowCandleCheck,
  rowGapBadge,
  onClose,
}: {
  activeTarget: ViewDef;
  prevCPR: CPRLevels;
  todayCPR: CPRLevels;
  ppCPR?: CPRLevels | null;
  initialOpen?: boolean;
  /** Selected symbol's PP+P candle check; wins over the View's stored one when non-empty. */
  rowCandleCheck?: string;
  rowGapBadge?: string;
  onClose?: () => void;
  onUpdated?: (newKey: string) => void;
  onSaved?: (oldKey: string, updated: ViewDef) => void;
}) {
  // parseComposedViewKey is still used below, but only for a best-effort
  // guess at an already-applied Gap Badge (see gapBadge's useState) — see
  // its doc comment for why that one field stays a guess.
  const parsedKey = useMemo(() => parseComposedViewKey(activeTarget.key), [activeTarget.key]);
  // (patternKey removed — viewKey now derives from the attach-point
  // dropdown's value (attachKey) instead of conditionKey, so the key is
  // always a fresh composition of the selected dropdowns.)

  const [open, setOpen] = useState(initialOpen);
  const [direction, setDirection] = useState<"Up" | "Down">(activeTarget.direction ?? "Up");
  const [entry, setEntry] = useState(() => {
    const raw = activeTarget.entryLabel?.split(" ")[0];
    return ENTRY_OPTIONS.includes(raw ?? "") ? raw! : (activeTarget.direction === "Down" ? "BC" : "TC");
  });
  const [target, setTarget] = useState(() => {
    // The regex can only ever match an R/S rung directly (bullish
    // labels read "U1 (today's R1)") or an L-prefixed one that stands
    // in for the matching S rung (bearish labels read "L1 (today's
    // S1)", and "L…" sorts before "S…" in the string so it's what the
    // regex finds first) — never a literal "U…" match, since U isn't
    // in the character class.
    return targetFromLabel(activeTarget.targetLabel, activeTarget.direction);
  });
  // FIX: Edit View referenced stoploss/setStoploss without declaring state
  // (Copy/Create already had this) → ReferenceError on open.
  const [stoploss, setStoploss] = useState(() => {
    const raw = activeTarget.stoplossLabel?.split(" ")[0];
    return (STOPLOSS_OPTIONS as readonly string[]).includes(raw ?? "")
      ? raw!
      : (activeTarget.direction === "Up" ? "S1" : "R1");
  });
  const [label, setLabel] = useState(activeTarget.label);
  const [attachKey, setAttachKey] = useState(() => activeTarget.parentKey ?? findContainingNodeKey(activeTarget.key) ?? activeTarget.key);
  // Preselected to whatever Gap Badge this View's own key already
  // encodes (via parsedKey) — previously this always started at "Any
  // Gap Badge" regardless of the View's actual filter, which both
  // misrepresented the current View and, combined with the key
  // previously never changing, meant a Gap-Badge View's badge could
  // never be edited at all. This is still a string-parsed guess — there's
  // no field on ViewDef that stores the badge directly, since a Gap-Badge
  // View's filter only lives baked into its `condition` closure — and can
  // miss on a key that doesn't follow the usual convention, same as
  // patternKey used to; unlike patternKey, there's no closure-free way to
  // recover it, so a miss here just starts the dropdown at "Any Gap
  // Badge" rather than corrupting anything.
  const [candleCheck, setCandleCheck] = useState(() => rowCandleCheck?.trim() || (activeTarget.candleCheck ?? parsedKey.candleCheck ?? ""));
  const [prevCPRSize, setPrevCPRSize] = useState(() => normalizeCPRSizeKey(activeTarget.prevCPRSize ?? parsedKey.prevCPRSize) ?? "");
  const [todayCPRSize, setTodayCPRSize] = useState(() => normalizeCPRSizeKey(activeTarget.todayCPRSize ?? parsedKey.todayCPRSize) ?? "");
  const [gapBadge, setGapBadge] = useState(() => rowGapBadge?.trim() || (parsedKey.gapBadge ?? ""));
  // 13/13 MATCH: when ticked, View only fires for rows with a full Level Check match.
  const [requireFullMatch, setRequireFullMatch] = useState(() => activeTarget.requireFullMatch === true);
  const [requirePrevFullMatch, setRequirePrevFullMatch] = useState(
    () => activeTarget.requirePrevFullMatch === true && !!ppCPR
  );
  const [error, setError] = useState("");
  const [command, setCommand] = useState<string | null>(null);

  // Fully derived from the CURRENT dropdown selections — never pulled
  // from stored keys or conditionKey. Composes as
  // "{Entry}-{Pattern}[-{Gap Badge}]-{Target}" where "Pattern" is the
  // attach-point dropdown's value (attachKey), so the View Key always
  // reflects what's selected on-screen and old keys get renamed to
  // the new format on save.
  const viewKey = useMemo(() => {
    const trimmedGapBadge = gapBadge.trim();
    const trimmedCandleCheck = candleCheck.trim();
    const joinedSize = joinCPRSize(prevCPRSize, todayCPRSize);
    return [
      entry,
      trimmedCandleCheck || undefined,
      joinedSize || undefined,
      patternSegmentForViewCode(attachKey) || undefined,
      trimmedGapBadge || undefined,
      target,
    ].filter(Boolean).join("-");
  }, [entry, candleCheck, prevCPRSize, todayCPRSize, attachKey, gapBadge, target]);

  function openForm() {
    setDirection(activeTarget.direction ?? "Up");
    setEntry(() => {
      const raw = activeTarget.entryLabel?.split(" ")[0];
      return ENTRY_OPTIONS.includes(raw ?? "") ? raw! : (activeTarget.direction === "Down" ? "BC" : "TC");
    });
    setTarget(() => {
      return targetFromLabel(activeTarget.targetLabel, activeTarget.direction);
    });
    setStoploss(() => {
      const raw = activeTarget.stoplossLabel?.split(" ")[0];
      return (STOPLOSS_OPTIONS as readonly string[]).includes(raw ?? "")
        ? raw!
        : (activeTarget.direction === "Up" ? "S1" : "R1");
    });
    setLabel(activeTarget.label);
    setAttachKey(activeTarget.parentKey ?? findContainingNodeKey(activeTarget.key) ?? activeTarget.key);
    setCandleCheck(rowCandleCheck?.trim() || (activeTarget.candleCheck ?? parsedKey.candleCheck ?? ""));
    setPrevCPRSize(normalizeCPRSizeKey(activeTarget.prevCPRSize ?? parsedKey.prevCPRSize) ?? "");
    setTodayCPRSize(normalizeCPRSizeKey(activeTarget.todayCPRSize ?? parsedKey.todayCPRSize) ?? "");
    setGapBadge(rowGapBadge?.trim() || (parsedKey.gapBadge ?? ""));
    setRequireFullMatch(activeTarget.requireFullMatch === true);
    setRequirePrevFullMatch(activeTarget.requirePrevFullMatch === true && !!ppCPR);
    setError("");
    setCommand(null);
    setOpen(true);
  }

  function handleSave() {
    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      setError("View label cannot be empty.");
      return;
    }

    // Same derivation as CopyViewControl's confirm(): re-derive this
    // symbol's Level Check conditions from the View's existing defs —
    // falling back to a from-scratch set over all 13 LEVEL_KEYS when it
    // has none — so editBacktestView's levelCheckDefs parameter actually
    // receives a fresh value for this symbol instead of silently keeping
    // the old (possibly empty) ones. prevCPR/todayCPR are already in
    // scope via this control's own props.
    let derived: LevelCheckCondition[];
    try {
      derived = deriveLevelCheckDefsForSymbol(activeTarget.levelCheckDefs, prevCPR, todayCPR);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Couldn't derive Level Check conditions for this symbol: ${err.message}`
          : "Couldn't derive Level Check conditions for this symbol."
      );
      return;
    }

    const trimmedCandleCheck = candleCheck.trim();
    const trimmedPrevSize = prevCPRSize.trim();
    const trimmedTodaySize = todayCPRSize.trim();

    if (requirePrevFullMatch && !ppCPR) {
      setError("Prev Prev day CPR (ppCPR) is unavailable for this symbol.");
      return;
    }
    let prevDerived: LevelCheckCondition[] | undefined;
    if (requirePrevFullMatch && ppCPR) {
      try {
        prevDerived = deriveLevelCheckDefsForSymbol(activeTarget.prevLevelCheckDefs, ppCPR, prevCPR);
      } catch (err) {
        setError(
          err instanceof Error
            ? `Couldn't derive P-13/13 conditions for this symbol: ${err.message}`
            : "Couldn't derive P-13/13 conditions for this symbol."
        );
        return;
      }
    }

    const res = editBacktestView(
      activeTarget.key,
      viewKey,
      trimmedLabel,
      direction,
      target,
      entry,
      attachKey,
      gapBadge,
      derived,
      trimmedCandleCheck,
      stoploss,
      requireFullMatch,
      trimmedPrevSize || undefined,
      trimmedTodaySize || undefined,
      prevDerived,
      requirePrevFullMatch,
    );

    if (!res.ok) {
      setError(
        res.reason === "duplicate-key"
          ? formatDuplicateViewAlert(viewKey)
          : res.reason === "invalid-target"
          ? `"${target}" isn't a valid target for ${direction === "Up" ? "an Up" : "a Down"} View.`
          : res.reason === "invalid-gap-badge"
          ? `"${gapBadge.trim()}" isn't a known Gap Badge.`
          : res.reason === "invalid-candle-check"
          ? `"${trimmedCandleCheck}" isn't a known Candle Check.`
          : res.reason === "invalid-entry"
          ? `"${entry}" isn't a valid Entry.`
          : "Couldn't find this View anymore — it may have been renamed or removed elsewhere."
      );
      return;
    }
    const b64 = encodeBase64Json(derived);
    const prevB64 = prevDerived ? encodeBase64Json(prevDerived) : "";

    const q = (s: string) => `"${s.replace(/"/g, "")}"`;
    const finalKey = res.updated?.key ?? viewKey;
    const createdAt = res.updated?.createdAt ?? getViewCreatedAt(activeTarget) ?? new Date().toISOString();
    const cmd = `gh workflow run editcopy-view.yml --repo krivengokul/Crypto-CPR-Screener -f sourceKey=${q(activeTarget.key)} -f newKey=${q(finalKey)} -f newLabel=${q(trimmedLabel)} -f createdAt=${q(createdAt)} -f isEdit=true -f direction=${q(direction)} -f entry=${q(entry)} -f stoploss=${q(stoploss)} -f target=${q(target)} -f attachKey=${q(attachKey)}${trimmedCandleCheck ? ` -f candleCheck=${q(trimmedCandleCheck)}` : ""}${gapBadge ? ` -f gapBadge=${q(gapBadge)}` : ""}${trimmedPrevSize ? ` -f prevCPRSize=${q(trimmedPrevSize)}` : ""}${trimmedTodaySize ? ` -f todayCPRSize=${q(trimmedTodaySize)}` : ""} -f requireFullMatch=${requireFullMatch ? "true" : "false"} -f levelCheckDefs=${b64} -f requirePrevFullMatch=${requirePrevFullMatch ? "true" : "false"}${prevB64 ? ` -f prevLevelCheckDefs=${prevB64}` : ""}`;
    setCommand(cmd);
    setPendingWorkflowCommand({
      title: "View update is ready to save",
      command: cmd,
    }, () => {
      setOpen(false);
      onClose?.();
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={openForm}
        className="w-fit rounded-md border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground"
        title={`Edit View "${activeTarget.label}"`}
      >
        Edit View
      </button>
    );
  }

  return (
    <div className="flex w-fit min-w-[300px] flex-col gap-1.5 rounded-md border border-border bg-popover p-2 text-left">
      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
        EDIT VIEW FOR &quot;{activeTarget.label}&quot;
      </span>
      <span className="text-[10px] text-muted-foreground">
        Entry {entry} · Stoploss {stoploss} — Level Check for this View
      </span>
      <div className="flex gap-1.5">
        <select
          value={direction}
          onChange={(e) => {
            const next = e.target.value as "Up" | "Down";
            setDirection(next);
            setEntry(next === "Up" ? "R1" : "S1");
            setStoploss(next === "Up" ? "S1" : "R1");
            setTarget(next === "Up" ? "R4" : "S4");
          }}
          disabled={!!command}
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          <option value="Up">Up</option>
          <option value="Down">Down</option>
        </select>
        <select
          value={entry}
          onChange={(e) => setEntry(e.target.value)}
          disabled={!!command}
          title="Which rung this View's entry reads off today's CPR."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {ENTRY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              Entry {opt}
            </option>
          ))}
        </select>
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          disabled={!!command}
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {(direction === "Up" ? UP_TARGETS : DOWN_TARGETS).map((t) => (
            <option key={t} value={t}>
              Target {t}
            </option>
          ))}
        </select>
      </div>
            <div className="flex gap-1.5">
        <select
          value={splitCandleCheck(candleCheck).pp}
          onChange={(e) =>
            setCandleCheck(joinCandleCheck(e.target.value, splitCandleCheck(candleCheck).p))
          }
          disabled={!!command}
          title="Optional previous-of-previous day 15m filter (PP-CON/MOM/VOLATILE)."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {PP_CANDLE_CHECK_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          value={splitCandleCheck(candleCheck).p}
          onChange={(e) =>
            setCandleCheck(joinCandleCheck(splitCandleCheck(candleCheck).pp, e.target.value))
          }
          disabled={!!command}
          title="Optional previous-day 15m CONSOLIDATE/MOMENTUM filter (CA/MA/CB/MB/VR)."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {CANDLE_CHECK_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

<input
        value={label}
        onChange={(e) => upperCaseInput(e, setLabel)}
        placeholder="View name"
        disabled={!!command}
        title="User-friendly display name for this View — shown in the dropdown tree, editable."
        className="w-full bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
      />
      <AttachPointSelect value={attachKey} onChange={setAttachKey} disabled={!!command} />
      <div className="flex gap-1.5">
        <select
          value={stoploss}
          onChange={(e) => setStoploss(e.target.value)}
          disabled={!!command}
          title="Which rung this View's stoploss reads off today's CPR."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {STOPLOSS_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              Stoploss {opt}
            </option>
          ))}
        </select>
        <select
        value={gapBadge}
        onChange={(e) => setGapBadge(e.target.value)}
        disabled={!!command}
        title="Optionally also require this exact composite Gap Badge."
        className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
      >
        <option value="">Any Gap Badge</option>
        {ALL_GAP_BADGES.map((badge) => (
          <option key={badge} value={badge}>
            {badge}
          </option>
        ))}
      </select>
      </div>
      <div className="flex gap-1.5">
        <select
          value={prevCPRSize}
          onChange={(e) => setPrevCPRSize(e.target.value)}
          disabled={!!command}
          title="Optional previous-day CPR size filter (pMicro/pTiny/pMini/pSmall/pMedium/pLarge/pMega/pGiant)."
          className={`flex-1 min-w-0 bg-background border rounded-md px-2 py-1 text-[11px] focus:outline-none focus:ring-1 disabled:opacity-50 ${cprSizeSelectionTone(prevCPRSize)}`}
        >
          {PREV_CPR_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          value={todayCPRSize}
          onChange={(e) => setTodayCPRSize(e.target.value)}
          disabled={!!command}
          title="Optional today's CPR size filter (Micro/Tiny/Mini/Small/Medium/Large/Mega/Giant)."
          className={`flex-1 min-w-0 bg-background border rounded-md px-2 py-1 text-[11px] focus:outline-none focus:ring-1 disabled:opacity-50 ${cprSizeSelectionTone(todayCPRSize)}`}
        >
          {TODAY_CPR_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <input
        value={viewKey}
        readOnly
        title="View key — auto-generated from Entry, Pattern/Subpattern (this View's own grading key), Gap Badge (if any), and Target, same as Create View. Not editable directly; changing any of those above will rename/move this View to the new key when saved."
        className="w-full cursor-default bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] font-mono text-muted-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
      />
      {viewKey !== activeTarget.key && (
        <span className="text-[10px] text-amber-400">
          Renaming &quot;{activeTarget.key}&quot; → &quot;{viewKey}&quot; on save.
        </span>
      )}
      {error && <span className="text-[10px] text-destructive">{error}</span>}
      <div className="flex items-end justify-between gap-1.5 pt-0.5">
        <MatchCheckboxes
          requireFullMatch={requireFullMatch}
          onRequireFullMatchChange={setRequireFullMatch}
          requirePrevFullMatch={requirePrevFullMatch}
          onRequirePrevFullMatchChange={setRequirePrevFullMatch}
          hasPrevPrevCPR={!!ppCPR}
          disabled={!!command}
          fullMatchTitle="When ticked, this View only matches / fires when the row has a full 13/13 Level Check match. Unticked: View fires on its pattern condition alone."
        />
        <div className="flex justify-end gap-1.5">
          {!command && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onClose?.();
              }}
              className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            >
              Cancel
            </button>
          )}
          {!command && (
            <button
              type="button"
              onClick={handleSave}
              className="rounded-md bg-cyan-500/20 px-2 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/30"
            >
              Save View
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ViewActionsRow({
  activeTarget,
  prevCPR,
  todayCPR,
  ppCPR,
  activeLevelCheckDefs: _activeLevelCheckDefs,
  isFullMatch: _isFullMatch,
  rowCandleCheck,
  rowGapBadge,
  onCopied,
  onUpdated,
  onSaved,
}: {
  activeTarget: ViewDef;
  prevCPR: CPRLevels;
  todayCPR: CPRLevels;
  ppCPR?: CPRLevels | null;
  activeLevelCheckDefs?: LevelCheckCondition[];
  isFullMatch?: boolean;
  /** PP+P candle check of the SELECTED symbol's row (candleCheckFromRow) — prefills Edit/Copy dropdowns like Create View. */
  rowCandleCheck?: string;
  /** Gap Badge of the selected symbol's row (computeGapBadge). */
  rowGapBadge?: string;
  onCopied?: (newKey: string) => void;
  onUpdated?: (newKey: string) => void;
  onSaved?: (oldKey: string, updated: ViewDef) => void;
}) {
  const [mode, setMode] = useState<"none" | "edit" | "copy">("none");

  if (mode === "edit") {
    return (
      <EditViewControl
        activeTarget={activeTarget}
        prevCPR={prevCPR}
        todayCPR={todayCPR}
        ppCPR={ppCPR}
        initialOpen={true}
        rowCandleCheck={rowCandleCheck}
        rowGapBadge={rowGapBadge}
        onClose={() => setMode("none")}
        onUpdated={onUpdated}
        onSaved={onSaved}
      />
    );
  }

  if (mode === "copy") {
    return (
      <CopyViewControl
        sourceKey={activeTarget.key}
        sourceLabel={activeTarget.label}
        prevCPR={prevCPR}
        todayCPR={todayCPR}
        ppCPR={ppCPR}
        sourceConditions={undefined}
        initialOpen={true}
        rowCandleCheck={rowCandleCheck}
        rowGapBadge={rowGapBadge}
        onClose={() => setMode("none")}
        onCopied={(newKey) => {
          setMode("none");
          onCopied?.(newKey);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {/* Read-only 13/13 / P-13/13 status — plain muted text above the Edit / Copy row */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span
          className="text-[10px] leading-tight font-medium text-muted-foreground"
          title={
            activeTarget.requireFullMatch
              ? "This View only matches when Level Check is a full 13/13"
              : "This View matches on pattern condition alone (13/13 not required)"
          }
        >
          13/13: {activeTarget.requireFullMatch ? "ON" : "OFF"}
        </span>
        {activeTarget.requirePrevFullMatch && (
          <span
            className="text-[10px] leading-tight font-medium text-muted-foreground"
            title="This View also requires Prev vs Prev Prev days CPR to pass a full 13/13 Level Check"
          >
            P-13/13: ON
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setMode("edit")}
          className="w-fit rounded-md border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground"
          title={`Edit View "${activeTarget.label}"`}
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => setMode("copy")}
          className="w-fit rounded-md border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground"
          title={`Duplicate "${activeTarget.label}" (with its Level Check rules) as a new View`}
        >
          Copy
        </button>
      </div>
    </div>
  );
}

function CreateViewControl({
  patternKey,
  patternLabel,
  prevCPR,
  todayCPR,
  ppCPR,
  existingGapBadge,
  existingCandleCheck,
  genericSetup = false,
  rowSetupDefaults,
  setupLabel: _setupLabel,
  initialDirection = "Up",
  initialPrevCPRSize = "",
  initialTodayCPRSize = "",
  onCreated,
  onCommandGenerated,
}: {
  patternKey: string;
  patternLabel: string;
  prevCPR: CPRLevels;
  todayCPR: CPRLevels;
  ppCPR?: CPRLevels | null;
  /** Create from a row's generic category + exact level signature, not a named pattern. */
  genericSetup?: boolean;
  /** Prefill row-derived direction, sizes, and the exact level signature for any row-created View. */
  rowSetupDefaults?: boolean;
  setupLabel?: string;
  initialDirection?: "Up" | "Down";
  initialPrevCPRSize?: string;
  initialTodayCPRSize?: string;
  // The composite Gap Badge (views.ts's computeGapBadge) already computed
  // for the row "Create View" was opened from — same source as the badge
  // shown in that row's own Gap Badge column via renderGapColumnBadges.
  // Used to preselect the Gap Badge dropdown below, the same way attachKey
  // preselects to patternKey.
  existingGapBadge?: string;
  // From the row's P- / PP- 15m flags (candleCheckFromRow) so PP/P dropdowns
  // open preselected to what this symbol already is — same idea as Gap.
  existingCandleCheck?: string;
  onCreated?: (newKey: string) => void;
  onCommandGenerated?: () => void;
}) {
  const useRowDefaults = rowSetupDefaults ?? genericSetup;
  const [open, setOpen] = useState(false);
  const labelInputRef = useRef<HTMLInputElement | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [error, setError] = useState("");
  const [command, setCommand] = useState<string | null>(null);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  // Which Category/Pattern/Subpattern node (from the same tree as the
  // "Category / Pattern / Subpattern / View" picker above) the new View
  // is nested under. Defaults to patternKey — the node "Create View" was
  // opened from — so leaving it untouched reproduces the original
  // behavior; picking a different node files the View there instead
  // while it still grades against patternKey's own condition.
  const [attachKey, setAttachKey] = useState(patternKey);
  // Stoploss always follows direction alone (Up: S1, Down: R1) — see
  // e.g. "7PM:MoMi-<L4:2AM" for a real Down TC/BC/R1 example. Entry is
  // independently selectable via the Entry dropdown below (defaults to
  // TC/BC for Up/Down, same as the original hardcoded behavior, but any
  // rung on the ladder can be picked).
  const [direction, setDirection] = useState<"Up" | "Down">("Up");
  const [entry, setEntry] = useState("R1");
  const [stoploss, setStoploss] = useState("S1");
  const [target, setTarget] = useState("R4");
  // Optional composite Gap Badge label (e.g. "RH-GapAB", "SL-GapBB" —
  // views.ts's ALL_GAP_BADGES) to additionally require on top of
  // patternKey's own condition. "" means no Gap Badge filter — the
  // original conditionKey-redirect behavior. Preselected to the row's own
  // existingGapBadge (same idea as attachKey defaulting to patternKey);
  // falls back to "" (Any Gap Badge) if that's somehow not a known badge.
  const [candleCheck, setCandleCheck] = useState(
    () => (existingCandleCheck && existingCandleCheck.trim() !== "" ? existingCandleCheck : "")
  );
  const [prevCPRSize, setPrevCPRSize] = useState("");
  const [todayCPRSize, setTodayCPRSize] = useState("");
  const [gapBadge, setGapBadge] = useState(
    existingGapBadge && ALL_GAP_BADGES.includes(existingGapBadge) ? existingGapBadge : ""
  );
  // Re-bind PP/P dropdowns from the row each time the panel opens (state only
  // initializes once; without this, a second open could keep a stale "None").
  useEffect(() => {
    if (!open) return;
    setCandleCheck(
      existingCandleCheck && existingCandleCheck.trim() !== "" ? existingCandleCheck : "",
    );
    setGapBadge(
      existingGapBadge && ALL_GAP_BADGES.includes(existingGapBadge) ? existingGapBadge : "",
    );
  }, [open, existingCandleCheck, existingGapBadge]);
  const [requireFullMatch, setRequireFullMatch] = useState(false);
  const [requirePrevFullMatch, setRequirePrevFullMatch] = useState(false);
  // Whether the person has typed into the View name box yet — until they
  // do, it tracks effectivePattern below so switching the attach point
  // off a TOP 15 bucket doesn't leave "top15gainers" sitting in the name
  // field. The View key is no longer a free-text field at all — see
  // viewKey below — so there's nothing to track "edited" for there.
  const [labelEdited, setLabelEdited] = useState(false);
  // Heavy <select> option trees (attach points, gap badges) mount one
  // frame after open so the panel chrome paints immediately instead of
  // a blank/white flash while hundreds of options are built.
  const [optionsReady, setOptionsReady] = useState(false);

  // The node this View is actually created FOR — normally the one
  // "Create View" was opened from, but for the TOP 15 buckets it follows
  // the attach dropdown's top-level Category instead (see the note
  // above). Everything downstream — the header, the default View name,
  // createBacktestView's conditionKey, the composed View key, and the
  // workflow command's patternKey — reads this, not patternKey.
  const effectivePattern = useMemo(() => {
    if (!SYMBOL_LIST_ONLY_CATEGORY_KEYS.has(patternKey)) {
      return { key: patternKey, label: patternLabel };
    }
    const cat = topLevelCategoryOf(attachKey);
    if (!cat || SYMBOL_LIST_ONLY_CATEGORY_KEYS.has(cat.key)) {
      return { key: patternKey, label: patternLabel };
    }
    return { key: cat.key, label: cat.label };
  }, [patternKey, patternLabel, attachKey]);

  // The View key is fully derived, not typed — "{Entry}-{CandleCheck}-{Pattern key}
  // [-{Gap Badge}]-{Target}" (e.g. "R1-CA-B-B-BB-BB-EL3U4-SL-GapBA-R4"),
  // omitting the Gap Badge and Candle Check segments when none is selected. No
  // "edited" tracking needed since there's no free-text box to diverge
  // from it — it just recomputes whenever any of its ingredients change.
  const viewKey = useMemo(() => {
    const trimmedGapBadge = gapBadge.trim();
    const trimmedCandleCheck = candleCheck.trim();
    const joinedSize = joinCPRSize(prevCPRSize, todayCPRSize);
    return [
      entry,
      trimmedCandleCheck || undefined,
      joinedSize || undefined,
      patternSegmentForViewCode(effectivePattern.key) || undefined,
      trimmedGapBadge || undefined,
      target,
    ]
      .filter(Boolean)
      .join("-");
  }, [entry, candleCheck, prevCPRSize, todayCPRSize, effectivePattern.key, gapBadge, target]);

  // View name stays blank until the user types — do not auto-fill from pattern.

  // Put the caret in the empty View name field when the form opens.
  useEffect(() => {
    if (!open || command) return;
    const id = requestAnimationFrame(() => {
      const el = labelInputRef.current;
      if (!el) return;
      el.focus();
      el.select();
    });
    return () => cancelAnimationFrame(id);
  }, [open, command]);

  useEffect(() => {
    if (!open) {
      setOptionsReady(false);
      return;
    }
    // Paint the panel shell first; fill option lists on the next frame.
    const id = requestAnimationFrame(() => setOptionsReady(true));
    return () => cancelAnimationFrame(id);
  }, [open]);

  function openForm() {
    setAttachKey(patternKey);
    const direction = useRowDefaults ? initialDirection : "Up";
    setDirection(direction);
    setEntry(useRowDefaults ? (direction === "Up" ? "TC" : "BC") : "R1");
    setStoploss(useRowDefaults ? (direction === "Up" ? "S1" : "R1") : "S1");
    setTarget(useRowDefaults ? (direction === "Up" ? "R4" : "S4") : "R4");
    setCandleCheck(existingCandleCheck && existingCandleCheck.trim() !== "" ? existingCandleCheck : "");
    setPrevCPRSize(useRowDefaults ? normalizeCPRSizeKey(initialPrevCPRSize) ?? "" : "");
    setTodayCPRSize(useRowDefaults ? normalizeCPRSizeKey(initialTodayCPRSize) ?? "" : "");
    setGapBadge(existingGapBadge && ALL_GAP_BADGES.includes(existingGapBadge) ? existingGapBadge : "");
    // View name starts empty — user types it; cursor focuses the field below.
    setNewLabel("");
    setLabelEdited(false);
    setError("");
    setCommand(null);
    setCreatedKey(null);
    setOptionsReady(false);
    setRequireFullMatch(useRowDefaults);
    setRequirePrevFullMatch(false);
    setOpen(true);
  }

  function confirm() {
    const trimmedLabel = newLabel.trim() || viewKey;

    // deriveLevelCheckDefs only reads r.todayCPR/r.prevCPR — the cast
    // below is safe even though this isn't a full CPRResult.
    const derived = deriveLevelCheckDefs({ prevCPR, todayCPR } as unknown as CPRResult);

    const trimmedGapBadge = gapBadge.trim();
    const trimmedCandleCheck = candleCheck.trim();
    const trimmedPrevSize = prevCPRSize.trim();
    const trimmedTodaySize = todayCPRSize.trim();

    if (requirePrevFullMatch && !ppCPR) {
      setError("Prev Prev day CPR (ppCPR) is unavailable for this symbol.");
      return;
    }
    const prevDerived =
      requirePrevFullMatch && ppCPR
        ? deriveLevelCheckDefs({ prevCPR: ppCPR, todayCPR: prevCPR } as unknown as CPRResult)
        : undefined;

    const result = createBacktestView(
      effectivePattern.key,
      viewKey,
      trimmedLabel,
      direction,
      target,
      derived,
      attachKey,
      trimmedGapBadge || undefined,
      entry,
      trimmedCandleCheck || undefined,
      stoploss,
      requireFullMatch,
      trimmedPrevSize || undefined,
      trimmedTodaySize || undefined,
      prevDerived,
      requirePrevFullMatch,
    );
    if (!result.ok) {
      setError(
        result.reason === "duplicate-key"
          ? formatDuplicateViewAlert(viewKey)
          : result.reason === "invalid-target"
          ? `"${target}" isn't a valid target for ${direction === "Up" ? "an Up" : "a Down"} View.`
          : result.reason === "invalid-gap-badge"
          ? `"${trimmedGapBadge}" isn't a known Gap Badge.`
          : result.reason === "invalid-candle-check"
          ? `"${trimmedCandleCheck}" isn't a known Candle Check.`
          : result.reason === "invalid-entry"
          ? `"${entry}" isn't a valid Entry.`
          : "Couldn't find this Pattern/Subpattern in the dropdown tree."
      );
      return;
    }
    setError("");
    onCommandGenerated?.();

    // Same double-quote / base64 approach as CopyViewControl — see its
    // confirm() for why (cmd.exe doesn't treat single quotes as
    // delimiters; JSON's own " characters collide with double-quote
    // wrapping, so the payload goes through as base64 instead).
    const q = (s: string) => `"${s.replace(/"/g, "")}"`;
    const b64 = encodeBase64Json(derived);
    const prevB64 = prevDerived ? encodeBase64Json(prevDerived) : "";

    const finalKey = result.created?.key ?? viewKey;
    const workflowCommand = `gh workflow run create-view.yml --repo krivengokul/Crypto-CPR-Screener -f patternKey=${q(effectivePattern.key)} -f newKey=${q(finalKey)} -f newLabel=${q(trimmedLabel)} -f createdAt=${q(result.created?.createdAt ?? new Date().toISOString())} -f direction=${q(direction)} -f entry=${q(entry)} -f stoploss=${q(stoploss)} -f target=${q(target)} -f attachKey=${q(attachKey)}${trimmedCandleCheck ? ` -f candleCheck=${q(trimmedCandleCheck)}` : ""}${trimmedGapBadge ? ` -f gapBadge=${q(trimmedGapBadge)}` : ""}${trimmedPrevSize ? ` -f prevCPRSize=${q(trimmedPrevSize)}` : ""}${trimmedTodaySize ? ` -f todayCPRSize=${q(trimmedTodaySize)}` : ""} -f requireFullMatch=${requireFullMatch ? "true" : "false"} -f levelCheckDefs=${b64}${requirePrevFullMatch ? " -f requirePrevFullMatch=true" : ""}${prevB64 ? ` -f prevLevelCheckDefs=${prevB64}` : ""}`;
    setCommand(workflowCommand);
    setPendingWorkflowCommand({
      title: "View created for this session",
      command: workflowCommand,
    }, () => {
      setOpen(false);
      onCreated?.(finalKey);
    });
    setCreatedKey(finalKey);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          openForm();
        }}
        className="w-fit rounded-md border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground"
        title={`Create a graded View for "${effectivePattern.label}" using this symbol`}
      >
        Create View
      </button>
    );
  }

  return (
    <div
      className="relative z-30 flex w-fit min-w-[300px] flex-col gap-1.5 rounded-md border border-border bg-popover p-2 shadow-lg"
      onClick={(event) => event.stopPropagation()}
    >
      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
        Create View for &quot;{effectivePattern.label}&quot;
      </span>
      <span className="text-[10px] text-muted-foreground">
        Entry {entry} · Stoploss {stoploss} — Level Check derived from this symbol
      </span>
      {genericSetup && (
        <span className="text-[10px] text-amber-300/90">
          Unclassified setup: keeps this row&apos;s category and exact 13/13 level signature; it does not assign an unregistered pattern.
        </span>
      )}
      {!optionsReady && (
        <span className="text-[10px] text-cyan-400/80">Loading options…</span>
      )}
      <div className="flex gap-1.5">
        <select
          value={direction}
          onChange={(e) => {
            const next = e.target.value as "Up" | "Down";
            setDirection(next);
            setEntry(
              useRowDefaults
                ? (next === "Up" ? "TC" : "BC")
                : (next === "Up" ? "R1" : "S1"),
            );
            setStoploss(next === "Up" ? "S1" : "R1");
            setTarget(next === "Up" ? "R4" : "S4");
          }}
          disabled={!!command}
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          <option value="Up">Up</option>
          <option value="Down">Down</option>
        </select>
        <select
          value={entry}
          onChange={(e) => setEntry(e.target.value)}
          disabled={!!command}
          title="Which rung this View's entry reads off today's CPR — sets the created View's getEntry."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {ENTRY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              Entry {opt}
            </option>
          ))}
        </select>
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          disabled={!!command}
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {(direction === "Up" ? UP_TARGETS : DOWN_TARGETS).map((t) => (
            <option key={t} value={t}>
              Target {t}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-1.5">
        <select
          value={splitCandleCheck(candleCheck).pp}
          onChange={(e) =>
            setCandleCheck(joinCandleCheck(e.target.value, splitCandleCheck(candleCheck).p))
          }
          disabled={!!command}
          title="Optional previous-of-previous day 15m filter (PP-CON/MOM/VOLATILE)."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {PP_CANDLE_CHECK_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          value={splitCandleCheck(candleCheck).p}
          onChange={(e) =>
            setCandleCheck(joinCandleCheck(splitCandleCheck(candleCheck).pp, e.target.value))
          }
          disabled={!!command}
          title="Optional previous-day 15m CONSOLIDATE/MOMENTUM filter (CA/MA/CB/MB/VR)."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {CANDLE_CHECK_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <input
        ref={labelInputRef}
        value={newLabel}
        onChange={(e) => {
          setLabelEdited(true);
          upperCaseInput(e, setNewLabel);
        }}
        placeholder="View name"
        disabled={!!command}
        autoFocus
        title="User-friendly display name for this View — shown in the dropdown tree, editable."
        className="w-full bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
      />
      <AttachPointSelect
        value={attachKey}
        onChange={setAttachKey}
        disabled={!!command}
        ready={optionsReady}
      />
      <div className="flex gap-1.5">
        <select
          value={stoploss}
          onChange={(e) => setStoploss(e.target.value)}
          disabled={!!command}
          title="Which rung this View's stoploss reads off today's CPR."
          className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
        >
          {STOPLOSS_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              Stoploss {opt}
            </option>
          ))}
        </select>
        <select
        value={gapBadge}
        onChange={(e) => setGapBadge(e.target.value)}
        disabled={!!command || !optionsReady}
        title="Optionally also require this exact composite Gap Badge (RRSSGapCategory + PDHPDLGapCategory + HL-switch), on top of the Pattern's own condition — same label shown in the Pattern column's Gap Badge (e.g. RH-GapAB, SL-GapBB)."
        className="flex-1 min-w-0 bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
      >
        <option value="">Any Gap Badge</option>
        {optionsReady &&
          ALL_GAP_BADGES.map((badge) => (
            <option key={badge} value={badge}>
              {badge}
            </option>
          ))}
      </select>
      </div>
      <div className="flex gap-1.5">
        <select
          value={prevCPRSize}
          onChange={(e) => setPrevCPRSize(e.target.value)}
          disabled={!!command}
          title="Optional previous-day CPR size filter (pMicro/pTiny/pMini/pSmall/pMedium/pLarge/pMega/pGiant)."
          className={`flex-1 min-w-0 bg-background border rounded-md px-2 py-1 text-[11px] focus:outline-none focus:ring-1 disabled:opacity-50 ${cprSizeSelectionTone(prevCPRSize)}`}
        >
          {PREV_CPR_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          value={todayCPRSize}
          onChange={(e) => setTodayCPRSize(e.target.value)}
          disabled={!!command}
          title="Optional today's CPR size filter (Micro/Tiny/Mini/Small/Medium/Large/Mega/Giant)."
          className={`flex-1 min-w-0 bg-background border rounded-md px-2 py-1 text-[11px] focus:outline-none focus:ring-1 disabled:opacity-50 ${cprSizeSelectionTone(todayCPRSize)}`}
        >
          {TODAY_CPR_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <input
        value={viewKey}
        readOnly
        title="View key — auto-generated from Entry, Pattern/Subpattern, Gap Badge (if any), and Target. Not editable."
        className="w-full cursor-default bg-background border border-cyan-500/40 rounded-md px-2 py-1 text-[11px] font-mono text-muted-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
      />
      {error && <span className="text-[10px] text-destructive">{error}</span>}
      <div className="flex items-end justify-between gap-1.5 pt-0.5">
        <MatchCheckboxes
          requireFullMatch={requireFullMatch}
          onRequireFullMatchChange={setRequireFullMatch}
          requirePrevFullMatch={requirePrevFullMatch}
          onRequirePrevFullMatchChange={setRequirePrevFullMatch}
          hasPrevPrevCPR={!!ppCPR}
          disabled={!!command}
          fullMatchTitle="When ticked, this View only matches / fires when the row has a full 13/13 Level Check match. Not editable."
        />
        <div className="flex justify-end gap-1.5">
          {!command && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                if (createdKey) onCreated?.(createdKey);
              }}
              className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            >
              Cancel
            </button>
          )}
          {!command && (
            <button
              type="button"
              onClick={confirm}
              className="rounded-md bg-cyan-500/20 px-2 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/30"
            >
              Create View
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Calendar-based replacement for the old native <input type="date">.
 * Shows Yesterday / 7d ago / 30d ago quick-picks (clamped to min/max)
 * above a month grid. All dates are UTC ISO strings ("YYYY-MM-DD").
 */
function DateField({
  label,
  value,
  onChange,
  max,
  min,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  max?: string;
  min?: string;
}) {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => startOfMonthUTC(fromISO(value)));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (open) setViewMonth(startOfMonthUTC(fromISO(value)));
  }, [open, value]);

  const today = new Date();
  const todayISO = toISO(today);
  const quickPicks = [
    { label: "Yesterday", iso: toISO(addDaysUTC(today, -1)) },
    { label: "7d ago", iso: toISO(addDaysUTC(today, -7)) },
    { label: "30d ago", iso: toISO(addDaysUTC(today, -30)) },
  ].filter((q) => (!max || q.iso <= max) && (!min || q.iso >= min));

  const firstWeekday = startOfMonthUTC(viewMonth).getUTCDay();
  const totalDays = daysInMonthUTC(viewMonth);
  const cells: (string | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => toISO(new Date(Date.UTC(viewMonth.getUTCFullYear(), viewMonth.getUTCMonth(), i + 1)))),
  ];

  return (
    <div ref={ref} className="relative">
      <label className="block text-[10px] text-muted-foreground uppercase tracking-wider mb-1">{label}</label>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-sm px-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground flex items-center gap-2"
      >
        <CalendarIcon className="w-3.5 h-3.5 text-cyan-400" />
        <span>{formatDisplay(value)}</span>
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-[260px] rounded-lg border border-border bg-popover shadow-lg p-2">
          {quickPicks.length > 0 && (
            <div className="flex gap-1.5 flex-wrap mb-2 pb-2 border-b border-border">
              {quickPicks.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => {
                    onChange(q.iso);
                    setOpen(false);
                  }}
                  className={`text-[11px] px-2 py-1 rounded-full ${
                    value === q.iso ? "bg-cyan-500/20 text-cyan-300" : "bg-muted/40 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between mb-1.5 px-1">
            <button
              type="button"
              onClick={() => setViewMonth((m) => new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() - 1, 1)))}
              className="text-muted-foreground hover:text-foreground p-1"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs text-foreground">
              {viewMonth.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}
            </span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1)))}
              className="text-muted-foreground hover:text-foreground p-1"
              aria-label="Next month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <span key={i} className="text-[9px] text-muted-foreground py-1">
                {d}
              </span>
            ))}
            {cells.map((iso, i) => {
              if (!iso) return <span key={i} />;
              const disabled = (!!max && iso > max) || (!!min && iso < min);
              const isSelected = iso === value;
              const isToday = iso === todayISO;
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={`text-[11px] rounded-full w-6 h-6 flex items-center justify-center mx-auto ${
                    isSelected
                      ? "bg-cyan-500 text-white font-medium"
                      : disabled
                      ? "text-muted-foreground/30 cursor-not-allowed"
                      : isToday
                      ? "text-cyan-300 border border-cyan-500/40 hover:bg-muted/40"
                      : "text-foreground/80 hover:bg-muted/40"
                  }`}
                >
                  {Number(iso.slice(-2))}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}


/**
 * v1 backtest UI — proves out the engine on a handful of patterns (see
 * lib/backtest.ts's BACKTEST_TARGETS / BACKTEST_CATEGORIES). Pick a past
 * date and one of three selection levels:
 *   - a CATEGORY (e.g. "LittleCPR Above", "Overlap Above") — symbol list
 *     matching the category's base condition only, no Target/Result/Hit
 *     Date, since a category has no single well-defined target;
 *   - a Pattern nested under a category (e.g. "Overlap Above" → "HiL4U34"),
 *     or a Subpattern nested under another Pattern — both run the
 *     target-graded backtest for that node; or
 *   - a specific View nested under a Pattern — the full backtest using the
 *     View's target definition.
 *
 * Dropdown layout: the category/pattern label is no longer rendered
 * as a separate bold <optgroup> header (that duplicated the "— all
 * (symbol list only)" option below it). Instead the category is a single
 * selectable row "<Category>", with its patterns
 * and recursively nested Patterns/Views indented beneath them. Native
 * <option> elements can't render partial bold, so the category name is shown
 * in plain text; the visual grouping comes from indentation and arrows.
 */
// Pattern groups (under TOUCH) that get their own expand/collapse chevron in
// the category picker, like the top-level categories do. Keys are registry keys.
const COLLAPSIBLE_PATTERN_KEYS: ReadonlySet<string> = new Set([
  "insidecpr",
  "outcpr",
  "OVA",
  "overlapLower",
]);

const RUN_STOPPED_MESSAGE = "__backtest_run_stopped__";

export default function BacktestPanel() {
  const [selectedKey, setSelectedKey] = useState<string>(ALL_VIEWS_KEY);
  // Default Entry Date = today (UTC).
  const [entryDate, setEntryDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  // Backtest is Binance-only (Delta / CoinDCX support removed).
  const source: BacktestSource = "binance";
  const [status, setStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  // Incremented on every run and on Stop; a running scan whose id no longer
  // matches throws from its next progress callback and quietly unwinds.
  const runIdRef = useRef(0);
  // Symbol-click → ADK S/R ladder, same behaviour as the Screener table.
  const [expandedSymbols, setExpandedSymbols] = useState<Set<string>>(new Set());
  function toggleExpand(key: string) {
    setExpandedSymbols((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }
  const [progress, setProgress] = useState({ done: 0, total: 0, symbol: "" });
  const [rows, setRows] = useState<BacktestRow[]>([]);
  // Results-table pagination (50 rows/page) — keeps large result sets from
  // locking the DOM on a big multi-date run.
  const [resultPage, setResultPage] = useState(0);
  const [categoryRows, setCategoryRows] = useState<
    (CategoryScanRow & { viewOutcome: BacktestViewOutcome | null })[]
  >([]);
  const [changeSortDir, setChangeSortDir] = useState<"asc" | "desc" | null>(null);
  const [resultChangeSortDir, setResultChangeSortDir] = useState<"asc" | "desc" | null>(null);
  // Ladder Check column sort — mutually exclusive with resultChangeSortDir
  // (clicking one clears the other) so there's always exactly one active
  // sort on the pattern/View results table.
  const [ladderSortDir, setLadderSortDir] = useState<"asc" | "desc" | null>(null);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  // Live map of chart snapshots attached to symbol-date rows
  const chartLinks = useChartLinks();
  // Search box for the results tables (category scan + graded backtest) —
  // mirrors the SignalsJournal search bar. Filters by symbol or entry date
  // (the two fields present on both CategoryScanRow and BacktestRow).
  const [resultSearch, setResultSearch] = useState("");
  const deferredResultSearch = useDeferredValue(resultSearch);

  // FIX (stale-results bug): the selected View's target header and the
  // dropdown's trigger label are derived live from `selectedKey`, but
  // `rows`/`categoryRows` only get refreshed when `run()` is clicked. Without
  // this, changing the selection after a run finished (without re-running)
  // left the OLD pattern's results on screen underneath the NEW pattern's
  // label/description — e.g. run "A-A-OA-AA", then merely select
  // "C-A-OA-AA" in the picker: the header/trigger instantly say
  // "C-A-OA-AA" while the table still shows the correct "A-A-OA-AA" rows,
  // which looks exactly like "correct records, wrong badge". Reset results
  // back to idle whenever the selection changes so stale rows can never be
  // displayed under a mismatched label.
  useEffect(() => {
    setStatus("idle");
    setRows([]);
    setCategoryRows([]);
    setError("");
    setWarning("");
    setResultSearch("");
  }, [selectedKey]);

  const [dateMode, setDateMode] = useState<"single" | "range">("single");
  // NEW: optional single-symbol search. Only allowed with Single Date.
  const [symbolQuery, setSymbolQuery] = useState("");
  const symbolMode = symbolQuery.trim().length > 0;
  const [fromDate, setFromDate] = useState<string>(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState<string>(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  });
  const [dateProgress, setDateProgress] = useState({ current: 0, total: 0, date: "" });
  const [prevCPRSizeFilter, setPrevCPRSizeFilter] = useState<CPRSizeKey | "">("");
  const [todayCPRSizeFilter, setTodayCPRSizeFilter] = useState<CPRSizeKey | "">("");
  /** SIZE panel open/closed — same toggle pattern as Screener. */
  const [showSizeList, setShowSizeList] = useState(false);
  // Previous-day / prevprev-day 15m session candle filters (like the Screener's
  // "Candle" panel). Applied to the displayed result rows via each row's own
  // 15m flags; a P-code and a PP-code combine (AND).
  const [showCandleList, setShowCandleList] = useState(false);
  const [showGapList, setShowGapList] = useState(false);
  const [gapFilters, setGapFilters] = useState<Set<string>>(() => new Set());
  const [pCandleFilter, setPCandleFilter] = useState("");
  const [ppCandleFilter, setPPCandleFilter] = useState("");
  // CPR / TOUCH / PDH-PDL chips (like the Screener's "CPR" panel). Width+TOUCH
  // chips are single-select; PDH/PDL chips are multi-select. All combine (AND).
  const [showCprList, setShowCprList] = useState(false);
  const [cprTouchFilter, setCprTouchFilter] = useState("");
  const [pdhlFilters, setPdhlFilters] = useState<Set<string>>(() => new Set());
  const cprFilterActive = !!cprTouchFilter || pdhlFilters.size > 0;

  // Pattern picker (replaces the old native <select>) — supports search
  // and collapsible top-level groups, which a native <select>/<option>
  // list can't do.
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
  // Explicit expand/collapse choices for collapsible pattern groups, keyed by
  // the pattern's selection path. Unset = collapsed unless it contains the
  // current selection.
  const [patternExpansion, setPatternExpansion] = useState<Record<string, boolean>>({});
  const pickerRef = useRef<HTMLDivElement>(null);

  const SUBCATEGORY_SEP = "::";

  const [sessionViewsVersion, setSessionViewsVersion] = useState(() => getSessionViewsVersion());
  useEffect(() => subscribeSessionViews(() => setSessionViewsVersion(getSessionViewsVersion())), []);
  const viewTree = useMemo(() => buildViewTree(), [VIEWS.length, sessionViewsVersion]);

  const isAllViews = selectedKey === ALL_VIEWS_KEY;
  const isCategory = isAllViews || [PDHBO_CATEGORY_KEY, PDLBO_CATEGORY_KEY, PASS_R4_CATEGORY_KEY, PASS_S4_CATEGORY_KEY].includes(selectedKey) || viewTree.some((c) => c.key === selectedKey);

  let activePatternInfo: {
    category: ViewTreeNode;
    sub: ViewTreeNode;
    path: ViewTreeNode[];
  } | undefined;
  for (const cat of viewTree) {
    const findPattern = (
      patterns: ViewTreeNode[] | undefined,
      ancestors: ViewTreeNode[] = []
    ): typeof activePatternInfo => {
      for (const sub of patterns ?? []) {
        if (sub.kind !== "pattern") continue;
        const path = [...ancestors, sub];
        if ([cat.key, ...path.map((p) => p.key)].join(SUBCATEGORY_SEP) === selectedKey) {
          return { category: cat, sub, path };
        }
        const nested = findPattern(sub.children, path);
        if (nested) return nested;
      }
      return undefined;
    };
    activePatternInfo = findPattern(cat.children);
    if (activePatternInfo) break;
  }
  const isPatternOnly = !!activePatternInfo;
  // Pattern selections use a breadcrumb path as selectedKey (for example,
  // "LEVEL ABOVE → A-A-AA-AA → A-A-AA-AA-EU2L4"). View matching must use
  // the actual registry key of the selected pattern, not that display path.
  const viewMatchScopeKey = isPatternOnly && activePatternInfo
    ? activePatternInfo.sub.key
    : selectedKey;
  const scopedViewsAvailable = hasViewsInScope(viewMatchScopeKey);

  const isViewOnly = !isCategory && !isPatternOnly;

  const activeTarget = isViewOnly ? getView(selectedKey) : undefined;
  const activePatternTarget = isPatternOnly && activePatternInfo
    ? getView(activePatternInfo.sub.key)
    : undefined;
  const activeCategory = isCategory ? getView(selectedKey) : undefined;
  const activeLevelCheckDefs = (activeTarget ?? activePatternTarget)?.levelCheckDefs;

  const activeSignalName = isViewOnly
    ? activeTarget?.label ?? selectedKey
    : undefined;
  const isTargetUp = activeTarget?.direction === "Up" || (activeTarget?.direction as string) === "bullish";
  const isTargetDown = activeTarget?.direction === "Down" || (activeTarget?.direction as string) === "bearish";
  const activeSignalDirection: ViewDirection | undefined =
    isTargetUp
      ? "Up"
      : isTargetDown
      ? "Down"
      : undefined;

  const symbolListLabel = isAllViews
    ? "ALL — any pattern"
    : selectedKey === PDHBO_CATEGORY_KEY
    ? "PDHBO"
    : selectedKey === PDLBO_CATEGORY_KEY
    ? "PDLBO"
    : selectedKey === PASS_R4_CATEGORY_KEY
    ? "PASS-R4"
    : selectedKey === PASS_S4_CATEGORY_KEY
    ? "PASS-S4"
    : isCategory
    ? activeCategory?.label
    : isPatternOnly && activePatternInfo
    ? `${activePatternInfo.category.label} → ${activePatternInfo.path.map((p) => `Pattern ${p.label}`).join(" → ")}`
    : undefined;

  type ResolvedSub = {
    sub: ViewTreeNode;
    path: ViewTreeNode[];
    Views: ViewTreeNode[];
    children: ResolvedSub[];
  };
  type ResolvedCat = { cat: ViewTreeNode; directPatterns: ViewTreeNode[]; subCats: ResolvedSub[] };
  const categoryTree: ResolvedCat[] = useMemo(
    () => {
      const resolvePattern = (
        sub: ViewTreeNode,
        ancestors: ViewTreeNode[] = []
      ): ResolvedSub => {
        const path = [...ancestors, sub];
        return {
          sub,
          path,
          Views: sub.children.filter((c) => c.kind === "view"),
          children: sub.children
            .filter((c) => c.kind === "pattern")
            .map((child) => resolvePattern(child, path)),
        };
      };

      return viewTree.map((cat) => ({
        cat,
        directPatterns: cat.children.filter((c) => c.kind === "view"),
        subCats: cat.children
          .filter((c) => c.kind === "pattern")
          .map((sub) => resolvePattern(sub)),
      }));
    },
    [viewTree]
  );

  // Display-level de-duplication: the same pattern is registered once per
  // section that lists it, so the picker shows the first copy and offers the
  // other sections as small chips. Every copy keeps its own key and section
  // filter — only what the picker renders changes. Computed lazily (it probes
  // ~1000 conditions the first time), i.e. when the picker opens or a pattern
  // is already selected.
  const needsDedupe = pickerOpen || selectedKey.includes(SUBCATEGORY_SEP);
  const dedupe = useMemo(
    () => (needsDedupe ? computePatternDedupe(viewTree) : null),
    [needsDedupe, viewTree],
  );
  // The visible copy standing in for the selection when a hidden twin is
  // selected, so the picker still expands to where the pattern is shown.
  const selectedHome = dedupe?.primaryOf.get(selectedKey) ?? selectedKey;
  const selectedContext = isPatternOnly ? dedupe?.contextOf.get(selectedKey) : undefined;

  const triggerLabel = isAllViews
    ? "ALL — any pattern"
    : selectedKey === PDHBO_CATEGORY_KEY
    ? "PDHBO"
    : selectedKey === PDLBO_CATEGORY_KEY
    ? "PDLBO"
    : selectedKey === PASS_R4_CATEGORY_KEY
    ? "PASS-R4"
    : selectedKey === PASS_S4_CATEGORY_KEY
    ? "PASS-S4"
    : isCategory
    ? activeCategory?.label
    : isPatternOnly && activePatternInfo
    ? selectedContext
      ? `${activePatternInfo.sub.label} · ${selectedContext}`
      : activePatternInfo.sub.label
    : activeTarget?.label ?? selectedKey;

  // Close on outside click / Escape.
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setPickerOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // On open, expand whichever group contains the current selection and
  // clear any leftover search text.
  useEffect(() => {
    const containsSelection = (node: ResolvedSub, catKey: string): boolean =>
      [catKey, ...node.path.map((p) => p.key)].join(SUBCATEGORY_SEP) === selectedHome ||
      node.Views.some((t) => t.key === selectedKey) ||
      node.children.some((child) => containsSelection(child, catKey));

    if (!pickerOpen) return;
    const cat = categoryTree.find(
      ({ cat, directPatterns, subCats }) =>
        cat.key === selectedKey ||
        directPatterns.some((t) => t.key === selectedKey) ||
        subCats.some((s) => containsSelection(s, cat.key))
    );
    setExpandedCats(cat ? new Set([cat.cat.key]) : new Set());
    setPatternExpansion({});
    setPickerQuery("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickerOpen]);

  function toggleCat(key: string) {
    setExpandedCats((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function stopRun() {
    runIdRef.current++;
    setStatus("idle");
    setWarning("Scan stopped.");
  }

  function selectAndClose(key: string, expandCat?: string) {
    setSelectedKey(key);
    if (expandCat) setExpandedCats(new Set([expandCat]));
    setPickerOpen(false);
  }

  function enumerateDatesUTC(fromISO: string, toISO: string): string[] {
    const dates: string[] = [];
    const cur = new Date(fromISO + "T00:00:00.000Z");
    const end = new Date(toISO + "T00:00:00.000Z");
    while (cur.getTime() <= end.getTime()) {
      dates.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return dates;
  }

  const run = async () => {
    if (symbolMode && dateMode === "range") {
      setError("Symbol search only works with Single Date.");
      setStatus("error");
      return;
    }
    setBacktestSymbolOverride(symbolMode ? symbolQuery : null);
    if (dateMode === "range") {
      if (fromDate > toDate) {
        setError("From date must be on or before To date.");
        setStatus("error");
        return;
      }
    }
    const cprSizeFilter: BacktestCPRSizeFilter = {
      prev: prevCPRSizeFilter || undefined,
      today: todayCPRSizeFilter || undefined,
    };

    const myRun = ++runIdRef.current;
    const guardRun = () => {
      if (runIdRef.current !== myRun) throw new Error(RUN_STOPPED_MESSAGE);
    };
    setStatus("running");
    setError("");
    setWarning("");
    setRows([]);
    setCategoryRows([]);
      setChangeSortDir(null);
      setResultChangeSortDir(null);
      setLadderSortDir(null);
      setResultSearch("");
      setResultPage(0);
    setProgress({ done: 0, total: 0, symbol: "" });
    setDateProgress({ current: 0, total: 0, date: "" });
    try {
      if (isCategory) {
        // ALL = no pattern filter (symbol search / full universe). TOP 15
        // GAINERS/LOSERS still rank the whole pool by entry-day % change.
        const categoryPassFn: (r: CPRResult, pattern: string) => boolean =
          isAllViews ? () => true : passesPattern;
        const topByChangeDirection =
          selectedKey === "top15gainers" ? "gainers" :
          selectedKey === "top15losers" ? "losers" :
          undefined;
        if (dateMode === "single") {
          const result = await runCategoryScan(
            selectedKey,
            entryDate,
            source,
            categoryPassFn,
            (done, total, symbol) => { guardRun(); setProgress({ done, total, symbol }); },
            cprSizeFilter,
          );
          const withDate = result.map((r) => ({ ...r, entryDate }));
          const selectedRows = topByChangeDirection
            ? selectTopByChange(withDate, topByChangeDirection)
            : withDate;
          setCategoryRows(await addApplicableViewOutcomes(selectedRows, viewMatchScopeKey));
        } else {
          const dates = enumerateDatesUTC(fromDate, toDate);
          const allRows: (CategoryScanRow & {
            viewOutcome: BacktestViewOutcome | null;
          })[] = [];
          for (let i = 0; i < dates.length; i++) {
            const d = dates[i];
            setDateProgress({ current: i + 1, total: dates.length, date: d });
            const dayResult = await runCategoryScan(
              selectedKey,
              d,
              source,
              categoryPassFn,
              (done, total, symbol) => { guardRun(); setProgress({ done, total, symbol }); },
              cprSizeFilter,
            );
            const withDate = dayResult.map((r) => ({ ...r, entryDate: d }));
            const selectedRows = topByChangeDirection
              ? selectTopByChange(withDate, topByChangeDirection)
              : withDate;
            allRows.push(
              ...(await addApplicableViewOutcomes(selectedRows, viewMatchScopeKey))
            );
          }
          setCategoryRows(allRows);
        }
      } else if (isPatternOnly && activePatternInfo) {
        // CHANGED: Pattern selections now grade against today's R4 / U4
        // (bullish) — see runPivotLevelBacktest — so results land in
        // `rows` (BacktestRow[]) and render via the same Result/Hit
        // Date/Change table as a View backtest, not `categoryRows`.
        if (dateMode === "single") {
          const result = await runPivotLevelBacktest(
            activePatternInfo.category.key,
            activePatternInfo.sub.key,
            entryDate,
            source,
            passesPattern,
            matchesPatternFlag,
            (done, total, symbol) => { guardRun(); setProgress({ done, total, symbol }); },
            cprSizeFilter,
          );
          setRows(await addApplicableViewOutcomes(result, viewMatchScopeKey));
        } else {
          const dates = enumerateDatesUTC(fromDate, toDate);
          const allRows: BacktestRow[] = [];
          for (let i = 0; i < dates.length; i++) {
            const d = dates[i];
            setDateProgress({ current: i + 1, total: dates.length, date: d });
            const dayResult = await runPivotLevelBacktest(
              activePatternInfo.category.key,
              activePatternInfo.sub.key,
              d,
              source,
              passesPattern,
              matchesPatternFlag,
              (done, total, symbol) => { guardRun(); setProgress({ done, total, symbol }); },
              cprSizeFilter,
            );
            allRows.push(...(await addApplicableViewOutcomes(dayResult, viewMatchScopeKey)));
          }
          setRows(allRows);
        }
      } else if (dateMode === "single") {
        const result = await runBacktest(
          selectedKey,
          entryDate,
          source,
          passesPatternNoLadder,
          (done, total, symbol) => { guardRun(); setProgress({ done, total, symbol }); },
          // Stream matched rows into the table as each batch resolves.
          (streamed) => { if (runIdRef.current === myRun) setRows((prev) => [...prev, ...streamed]); },
          (message) => setWarning(message),
          cprSizeFilter,
        );
        setRows(result);
      } else {
        const dates = enumerateDatesUTC(fromDate, toDate);
        const allRows: BacktestRow[] = [];
        for (let i = 0; i < dates.length; i++) {
          const d = dates[i];
          setDateProgress({ current: i + 1, total: dates.length, date: d });
          const dayResult = await runBacktest(
            selectedKey,
            d,
            source,
            passesPatternNoLadder,
            (done, total, symbol) => { guardRun(); setProgress({ done, total, symbol }); },
            // Stream matched rows into the table as each batch resolves.
            (streamed) => { if (runIdRef.current === myRun) setRows((prev) => [...prev, ...streamed]); },
            () =>
              setWarning(
                (current) =>
                  current ||
                  "Some previous 15-minute filter candidates were omitted because historical candles were unavailable; see the browser console for per-date counts.",
              ),
            cprSizeFilter,
          );
          allRows.push(...dayResult);
        }
        setRows(allRows);
      }
      if (runIdRef.current !== myRun) return;
      setStatus("done");
    } catch (e) {
      if (runIdRef.current !== myRun || (e instanceof Error && e.message === RUN_STOPPED_MESSAGE)) {
        // Stopped by the user (or superseded) — status was already reset by stopRun().
        return;
      }
      setError(e instanceof Error ? e.message : "Unknown error");
      setStatus("error");
    } finally {
      // A stopped run must not clear the override of a newer run.
      if (runIdRef.current === myRun) setBacktestSymbolOverride(null);
    }
  };

  // Search-filtered views of the two result sets. Kept separate from
  // categoryRows/rows (rather than filtering in place) so the summary
  // counts above the table (symbols matched / pass / fail / hit rate)
  // keep reporting the full run, not just what's currently visible.
  const passesCandleFilters = (raw: CPRResult | undefined): boolean => {
    if (!pCandleFilter && !ppCandleFilter && !cprFilterActive && gapFilters.size === 0) return true;
    if (!raw) return false;
    if (pCandleFilter && !matchesCandleCheck(raw, pCandleFilter)) return false;
    if (ppCandleFilter && !matchesCandleCheck(raw, ppCandleFilter)) return false;
    if (cprTouchFilter && !matchesCprTouchFilter(raw, cprTouchFilter)) return false;
    for (const id of pdhlFilters) if (!matchesPdhlFilter(raw, id)) return false;
    if (gapFilters.size > 0) {
      try {
        const badge = computeGapBadge(raw);
        if (!badge || !gapFilters.has(badge)) return false;
      } catch {
        return false;
      }
    }
    return true;
  };

  const toggleGapFilter = (badge: string) => {
    setGapFilters((prev) => {
      const next = new Set(prev);
      if (next.has(badge)) next.delete(badge);
      else next.add(badge);
      return next;
    });
  };

  const gapBadgeCounts = useMemo(() => {
    const pool = rows.length > 0 ? rows : categoryRows;
    const map = new Map<string, number>();
    for (const r of pool) {
      if (!r.raw) continue;
      try {
        const badge = computeGapBadge(r.raw);
        if (!badge) continue;
        map.set(badge, (map.get(badge) ?? 0) + 1);
      } catch {
        /* ignore */
      }
    }
    return Array.from(map.entries())
      .map(([badge, count]) => ({ badge, count }))
      .sort((a, b) => b.count - a.count || a.badge.localeCompare(b.badge));
  }, [rows, categoryRows]);

  const filteredCategoryRows = useMemo(() => {
    const q = deferredResultSearch.trim().toLowerCase();
    if (!q && !pCandleFilter && !ppCandleFilter && !cprFilterActive && gapFilters.size === 0) return categoryRows;
    return categoryRows.filter(
      (r) =>
        (!q || r.symbol.toLowerCase().includes(q) || r.entryDate.toLowerCase().includes(q)) &&
        passesCandleFilters(r.raw)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryRows, deferredResultSearch, pCandleFilter, ppCandleFilter, cprTouchFilter, pdhlFilters, gapFilters]);

  const filteredRows = useMemo(() => {
    const q = deferredResultSearch.trim().toLowerCase();
    if (!q && !pCandleFilter && !ppCandleFilter && !cprFilterActive && gapFilters.size === 0) return rows;
    return rows.filter(
      (r) =>
        (!q || r.symbol.toLowerCase().includes(q) || r.entryDate.toLowerCase().includes(q)) &&
        passesCandleFilters(r.raw)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, deferredResultSearch, pCandleFilter, ppCandleFilter, cprTouchFilter, pdhlFilters, gapFilters]);

  const rowResult = (row: BacktestRow) =>
    isViewOnly ? row.result : row.viewOutcome?.result;
  const rowCounts = useMemo(() => {
    const counts = {
      pass: 0,
      fail: 0,
      notTriggered: 0,
      insufficient: 0,
      invalidTarget: 0,
    };
    rows.forEach((r) => {
      switch (rowResult(r)) {
        case "pass":
          counts.pass += 1;
          break;
        case "fail":
          counts.fail += 1;
          break;
        case "not-triggered":
          counts.notTriggered += 1;
          break;
        case "insufficient-data":
          counts.insufficient += 1;
          break;
        case "invalid-target":
          counts.invalidTarget += 1;
          break;
      }
    });
    return counts;
  }, [rows, isViewOnly]);
  const {
    pass: passCount,
    fail: failCount,
    notTriggered: notTriggeredCount,
    insufficient: insufficientCount,
    invalidTarget: invalidTargetCount,
  } = rowCounts;
  const gradedCount = passCount + failCount; // excludes not-triggered
  const categoryCounts = useMemo(() => {
    const counts = { pass: 0, fail: 0, notTriggered: 0 };
    categoryRows.forEach((r) => {
      if (r.viewOutcome?.result === "pass") counts.pass += 1;
      else if (r.viewOutcome?.result === "fail") counts.fail += 1;
      else if (r.viewOutcome?.result === "not-triggered") counts.notTriggered += 1;
    });
    return counts;
  }, [categoryRows]);
  const {
    pass: categoryPassCount,
    fail: categoryFailCount,
    notTriggered: categoryNotTriggeredCount,
  } = categoryCounts;
  const categoryGradedCount = categoryPassCount + categoryFailCount;
  const progressPct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  // Ladder Check: one summary per row, scoped to `rows` — which only ever
  // holds the currently selected View/Pattern's results (reset on every
  // selectedKey change and every run()). This is what keeps the
  // full-match-vs-mismatch comparison below from ever mixing symbols
  // across different Views, whose "pass" conditions aren't comparable.
  // activeLevelCheckDefs is that same View's 13 Level Check conditions
  // (undefined means no Level Check — no generic fallback).
  //
  // On a Pattern/Subpattern selection there is no single active View, so
  // each row is matched against the Views nested under it (pattern +
  // full 13/13 signature) and graded with THAT View's levelCheckDefs.
  // Rows that match no View keep the selection's own defs (undefined at
  // Pattern level -> "LevelCheck UnDefined").
  const rowViewDefByRow = useMemo(() => {
    const map = new Map<BacktestRow, ViewDef | null>();
    if (isPatternOnly) {
      rows.forEach((r) => map.set(r, matchingViewDef(r.raw, viewMatchScopeKey)));
    }
    return map;
  }, [rows, isPatternOnly, viewMatchScopeKey, VIEWS.length, sessionViewsVersion]);
  const levelCheckDefsFor = (r: BacktestRow) =>
    rowViewDefByRow.get(r)?.levelCheckDefs ?? activeLevelCheckDefs;

  const ladderByRow = useMemo(() => {
    const map = new Map<BacktestRow, ReturnType<typeof getLadderMatchSummary>>();
    rows.forEach((r) =>
      map.set(
        r,
        getCachedLadderMatchSummary(
          r.raw,
          rowViewDefByRow.get(r)?.levelCheckDefs ?? activeLevelCheckDefs,
        ),
      )
    );
    return map;
  }, [rows, rowViewDefByRow, activeLevelCheckDefs]);

  const renderAllRowViewActions = (
    row: Pick<BacktestRow, "source" | "symbol" | "entryDate" | "prevCPR" | "todayCPR" | "raw">,
    view: ViewDef,
  ) => (
    <ViewActionsRow
      activeTarget={view}
      prevCPR={row.prevCPR}
      todayCPR={row.todayCPR}
      ppCPR={row.raw.ppCPR}
      activeLevelCheckDefs={view.levelCheckDefs}
      isFullMatch={
        getLadderMatchSummary(row.prevCPR, row.todayCPR, view.levelCheckDefs).fullMatch
      }
    />
  );

  // Pagination: sorting runs over the full filtered set, then only the
  // current page (50 rows) is rendered so the DOM stays small.
  const RESULTS_PAGE_SIZE = 50;
  const sortedRows = useMemo(() => {
    if (ladderSortDir !== null) {
      return [...filteredRows].sort((a, b) => {
        const av = ladderByRow.get(a)?.matchingCount ?? 0;
        const bv = ladderByRow.get(b)?.matchingCount ?? 0;
        return ladderSortDir === "asc" ? av - bv : bv - av;
      });
    }
    if (resultChangeSortDir === null) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const av = a.changePct;
      const bv = b.changePct;
      const aNull = av === null || av === undefined;
      const bNull = bv === null || bv === undefined;
      if (aNull && bNull) return 0;
      if (aNull) return 1;
      if (bNull) return -1;
      return resultChangeSortDir === "asc" ? av - bv : bv - av;
    });
  }, [filteredRows, ladderSortDir, resultChangeSortDir, ladderByRow]);

  const sortedCategoryRows = useMemo(() => {
    if (changeSortDir === null) return filteredCategoryRows;
    return [...filteredCategoryRows].sort((a, b) => {
      const av = a.changePct;
      const bv = b.changePct;
      const aNull = av === null || av === undefined;
      const bNull = bv === null || bv === undefined;
      if (aNull && bNull) return 0;
      if (aNull) return 1;
      if (bNull) return -1;
      return changeSortDir === "asc" ? av - bv : bv - av;
    });
  }, [filteredCategoryRows, changeSortDir]);

  useEffect(() => {
    setResultPage(0);
  }, [resultSearch, ladderSortDir, resultChangeSortDir]);

  const resultPageCount = Math.max(1, Math.ceil(sortedRows.length / RESULTS_PAGE_SIZE));
  const currentPage = Math.min(resultPage, resultPageCount - 1);
  const paginatedRows = useMemo(
    () => sortedRows.slice(currentPage * RESULTS_PAGE_SIZE, (currentPage + 1) * RESULTS_PAGE_SIZE),
    [sortedRows, currentPage]
  );

  const gradedRows = rows.filter((r) => rowResult(r) === "pass" || rowResult(r) === "fail");
  // Rows with no Level Check defined are excluded from both groups —
  // "undefined" is not a "mismatch".
  const fullMatchGraded = gradedRows.filter((r) => ladderByRow.get(r)?.fullMatch);
  const mismatchGraded = gradedRows.filter((r) => {
    const l = ladderByRow.get(r);
    return !!l && l.hasConditions && !l.fullMatch;
  });
  const fullMatchHitRate = fullMatchGraded.length
    ? Math.round((fullMatchGraded.filter((r) => rowResult(r) === "pass").length / fullMatchGraded.length) * 100)
    : null;
  const mismatchHitRate = mismatchGraded.length
    ? Math.round((mismatchGraded.filter((r) => rowResult(r) === "pass").length / mismatchGraded.length) * 100)
    : null;

  const ChartLink = ({ symbol, source }: { symbol: string; source: BacktestSource }) =>
    hasKnownChartMapping(symbol, source) ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          openChartInNewTab(getChartUrl(symbol, source));
        }}
        className="text-muted-foreground hover:text-primary transition-colors inline-flex"
        title="Open on TradingView"
      >
        <ExternalLink className="w-3 h-3" />
      </button>
    ) : (
      <span
        className="text-muted-foreground/30 cursor-not-allowed inline-flex"
        title="Not available on TradingView"
      >
        <ExternalLink className="w-3 h-3" />
      </span>
    );

  const ChartAttachmentBadge = ({ link }: { link: StoredChartLink }) => {
    const formattedDate = link.savedAt ? new Date(link.savedAt).toLocaleDateString() : "";
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          openChartInNewTab(link.url);
        }}
        className="inline-flex items-center justify-center w-4 h-4 rounded bg-sky-500/20 text-sky-400 hover:bg-sky-500/35 hover:text-sky-200 border border-sky-500/40 hover:border-sky-300 transition-all shrink-0 cursor-pointer shadow-sm shadow-sky-950/40"
        title={`TradingView Snapshot Attached\n${link.url}${formattedDate ? `\nSaved: ${formattedDate}` : ""}\nClick to open in new tab`}
      >
        <Camera className="w-2.5 h-2.5" />
      </button>
    );
  };

  useEffect(() => {
    const keys: string[] = [];
    if (isCategory) {
      filteredCategoryRows.forEach((r) => keys.push(`${r.source}-${r.symbol}-${r.entryDate}`));
    } else {
      paginatedRows.forEach((r) => keys.push(`${r.source}-${r.symbol}-${r.entryDate}`));
    }
    if (keys.length > 0) {
      preloadChartLinks(keys);
    }
  }, [isCategory, filteredCategoryRows, paginatedRows]);

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2.5 mb-1">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/20">
          <FlaskConical className="h-4 w-4 text-cyan-400" />
        </div>
        <h2 className="flex items-center gap-2 text-lg font-bold">
          Pattern Backtest
          <span className="rounded-full border border-cyan-500/30 bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-cyan-300">
            v1 — a few patterns only
          </span>
        </h2>
      </div>
      <div className="mb-4 rounded-lg border border-border/70 bg-background/40 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
            <FilterIcon className="h-3.5 w-3.5" />
            Filter scan
          </div>
          <button
            type="button"
            onClick={() => setShowSizeList((v) => !v)}
            className={`flex items-center gap-0.5 text-xs font-bold uppercase tracking-wide px-2 py-1 rounded border border-border transition-colors shrink-0 ${
              showSizeList || prevCPRSizeFilter || todayCPRSizeFilter
                ? "bg-foreground/15 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title={showSizeList ? "Hide CPR size filters" : "Show CPR size filters"}
          >
            <span className="leading-none">{showSizeList ? "−" : "+"}</span>
            SIZE
            {(prevCPRSizeFilter || todayCPRSizeFilter) && (
              <span className="ml-1 text-[10px] font-semibold text-cyan-300">
                {[prevCPRSizeFilter && `p${prevCPRSizeFilter[0].toUpperCase()}${prevCPRSizeFilter.slice(1)}`, todayCPRSizeFilter && `${todayCPRSizeFilter[0].toUpperCase()}${todayCPRSizeFilter.slice(1)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowCprList((v) => !v)}
            className={`flex items-center gap-0.5 text-xs font-bold uppercase tracking-wide px-2 py-1 rounded border border-border transition-colors shrink-0 ${
              showCprList || cprFilterActive
                ? "bg-foreground/15 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title={showCprList ? "Hide CPR filters" : "Show CPR filters"}
          >
            <span className="leading-none">{showCprList ? "−" : "+"}</span>
            CPR
          </button>
          {cprFilterActive && (
            <button
              type="button"
              onClick={() => {
                setCprTouchFilter("");
                setPdhlFilters(new Set());
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition cursor-pointer shrink-0"
              title="Clear CPR filters"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCandleList((v) => !v)}
            className={`flex items-center gap-0.5 text-xs font-bold uppercase tracking-wide px-2 py-1 rounded border border-border transition-colors shrink-0 ${
              showCandleList || pCandleFilter || ppCandleFilter
                ? "bg-foreground/15 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title={showCandleList ? "Hide previous session candle filters" : "Show previous session candle filters"}
          >
            <span className="leading-none">{showCandleList ? "−" : "+"}</span>
            CANDLE
            {(pCandleFilter || ppCandleFilter) && (
              <span className="ml-1 text-[10px] font-semibold text-cyan-300">
                {[
                  ppCandleFilter && PP_CANDLE_CHECK_OPTIONS.find((o) => o.value === ppCandleFilter)?.label,
                  pCandleFilter && CANDLE_CHECK_OPTIONS.find((o) => o.value === pCandleFilter)?.label,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </button>
          {(pCandleFilter || ppCandleFilter) && (
            <button
              type="button"
              onClick={() => {
                setPCandleFilter("");
                setPPCandleFilter("");
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition cursor-pointer shrink-0"
              title="Clear candle filters"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowGapList((v) => !v)}
            className={`flex items-center gap-0.5 text-xs font-bold uppercase tracking-wide px-2 py-1 rounded border border-border transition-colors shrink-0 ${
              showGapList || gapFilters.size > 0
                ? "bg-foreground/15 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
            title={showGapList ? "Hide GAP filters" : "Show GAP filters"}
          >
            <span className="leading-none">{showGapList ? "−" : "+"}</span>
            GAP
            {gapFilters.size > 0 && (
              <span className="ml-1 text-[10px] font-semibold text-emerald-300">
                {gapFilters.size}
              </span>
            )}
          </button>
          {gapFilters.size > 0 && (
            <button
              type="button"
              onClick={() => setGapFilters(new Set())}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition cursor-pointer shrink-0"
              title="Clear GAP filters"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
          {(prevCPRSizeFilter || todayCPRSizeFilter) && (
            <button
              type="button"
              onClick={() => {
                setPrevCPRSizeFilter("");
                setTodayCPRSizeFilter("");
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition cursor-pointer shrink-0"
              title="Clear CPR size filters"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
          <p className="text-[10px] text-muted-foreground ml-auto">
            Optional — applies to each reconstructed date (incl. ranges).
          </p>
        </div>
        {showSizeList && (
          <div className="space-y-1.5">
            {([
              {
                label: "CPR SIZE (PREV)",
                options: PREV_CPR_SIZE_OPTIONS.filter((o) => o.value !== ""),
                value: prevCPRSizeFilter,
                onChange: setPrevCPRSizeFilter,
              },
              {
                label: "CPR SIZE (TODAY)",
                options: TODAY_CPR_SIZE_OPTIONS.filter((o) => o.value !== ""),
                value: todayCPRSizeFilter,
                onChange: setTodayCPRSizeFilter,
              },
            ] as const).map((group) => (
              <div key={group.label} className="flex flex-wrap items-center gap-1">
                <span className="mr-1 min-w-[112px] text-[10px] font-semibold uppercase tracking-wide text-cyan-400">
                  {group.label}
                </span>
                {group.options.map((option) => {
                  const isBrightPink = option.value === "mega";
                  const isBrightOrange = option.value === "giant";
                  const selectedClass = isBrightPink
                    ? "border-pink-400 bg-pink-500/25 text-pink-200"
                    : isBrightOrange
                      ? "border-orange-400 bg-orange-500/25 text-orange-200"
                      : "border-cyan-500/50 bg-cyan-500/15 text-cyan-300";
                  // Unselected Mega/Giant match other size chips (no tinted border/text).
                  // Selected still uses bright pink / orange below.
                  const idleClass =
                    "border-border/70 bg-background text-muted-foreground hover:border-cyan-500/40 hover:text-foreground";
                  const selected = group.value === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        group.onChange(selected ? ("" as CPRSizeKey | "") : option.value)
                      }
                      className={`rounded-md border px-2 py-1 text-[11px] transition ${
                        selected ? selectedClass : idleClass
                      }`}
                      title={
                        selected
                          ? `Clear ${option.label.split(" (")[0]} filter`
                          : `Filter by ${option.label}`
                      }
                    >
                      {selected
                        ? `✕ ${option.label.split(" (")[0]}`
                        : option.label.split(" (")[0]}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
        {showCprList && (
          <div className="mt-1.5 space-y-1.5">
            {([
              { label: "CPR:", chips: CPR_WIDTH_FILTERS, multi: false },
              { label: "TOUCH:", chips: CPR_TOUCH_FILTERS, multi: false },
              { label: "PDH/PDL:", chips: CPR_PDHL_FILTERS, multi: true },
            ] as const).map((group) => (
              <div key={group.label} className="flex flex-wrap items-center gap-1">
                <span className="mr-1 min-w-[64px] text-[10px] font-semibold uppercase tracking-wider text-cyan-400 whitespace-nowrap">
                  {group.label}
                </span>
                {(group.chips as ReadonlyArray<{ id: string; label: string; title?: string }>).map((chip) => {
                  const selected = group.multi ? pdhlFilters.has(chip.id) : cprTouchFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        if (group.multi) {
                          setPdhlFilters((prev) => {
                            const next = new Set(prev);
                            if (next.has(chip.id)) next.delete(chip.id);
                            else next.add(chip.id);
                            return next;
                          });
                        } else {
                          setCprTouchFilter(selected ? "" : chip.id);
                        }
                      }}
                      className={`rounded-md border px-2 py-1 text-[11px] transition ${
                        selected
                          ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300 font-bold"
                          : "border-border/70 bg-background text-muted-foreground hover:border-cyan-500/40 hover:text-foreground"
                      }`}
                      title={chip.title ?? `Show only rows matching ${chip.label}`}
                    >
                      {selected ? `✕ ${chip.label}` : chip.label}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
        {showCandleList && (
          <div className="mt-1.5 space-y-1.5">
            {([
              {
                label: "Previous day session candles:",
                codes: ["CA", "MA", "CB", "MB", "VR", "VA", "VB"],
                options: CANDLE_CHECK_OPTIONS,
                value: pCandleFilter,
                onChange: setPCandleFilter,
              },
              {
                label: "Prevprev day session candles:",
                codes: ["PPCA", "PPCB", "PPMA", "PPMB", "PPVR", "PPVA", "PPVB"],
                options: PP_CANDLE_CHECK_OPTIONS,
                value: ppCandleFilter,
                onChange: setPPCandleFilter,
              },
            ] as const).map((group) => (
              <div key={group.label} className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-cyan-400 whitespace-nowrap">
                  {group.label}
                </span>
                {group.codes.map((code) => {
                  const label = (group.options as ReadonlyArray<{ value: string; label: string }>).find(
                    (o) => o.value === code
                  )?.label ?? code;
                  const selected = group.value === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => group.onChange(selected ? "" : code)}
                      className={`rounded-md border px-2 py-1 text-[11px] transition ${
                        selected
                          ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300 font-bold"
                          : "border-border/70 bg-background text-muted-foreground hover:border-cyan-500/40 hover:text-foreground"
                      }`}
                      title={selected ? `Clear ${label} filter` : `Show only rows that match ${label}`}
                    >
                      {selected ? `✕ ${label}` : label}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
        {showGapList && (() => {
          const gapA: typeof gapBadgeCounts = [];
          const gapB: typeof gapBadgeCounts = [];
          const aGap: typeof gapBadgeCounts = [];
          const bGap: typeof gapBadgeCounts = [];
          const other: typeof gapBadgeCounts = [];
          for (const item of gapBadgeCounts) {
            const b = item.badge;
            if (b.includes("-GapA")) gapA.push(item);
            else if (b.includes("-GapB")) gapB.push(item);
            else if (b.endsWith("AGap")) aGap.push(item);
            else if (b.endsWith("BGap")) bGap.push(item);
            else other.push(item);
          }
          const groups: { key: string; items: typeof gapBadgeCounts }[] = [
            { key: "gapA", items: gapA },
            { key: "gapB", items: gapB },
            { key: "aGap", items: aGap },
            { key: "bGap", items: bGap },
            { key: "other", items: other },
          ].filter((g) => g.items.length > 0);
          if (groups.length === 0) {
            return (
              <div className="mt-1.5 text-[11px] text-muted-foreground italic">
                No GAP badges in current results — run a backtest first.
              </div>
            );
          }
          return (
            <div className="mt-1.5 space-y-1.5">
              {groups.map((group, groupIdx) => (
                <div key={group.key} className="flex items-start gap-1.5 flex-wrap">
                  <span className="text-[10px] text-sky-400/90 uppercase tracking-wider mr-0.5 font-semibold w-14 shrink-0 pt-1">
                    {groupIdx === 0 ? "GAP:" : " "}
                  </span>
                  <div className="flex flex-1 flex-wrap items-center gap-1.5 min-w-0">
                    {group.items.map(({ badge, count }) => {
                      const isActive = gapFilters.has(badge);
                      return (
                        <button
                          key={badge}
                          type="button"
                          onClick={() => toggleGapFilter(badge)}
                          className={`text-xs px-2.5 py-1 rounded border transition-colors font-mono ${
                            isActive
                              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                              : "border-border text-muted-foreground hover:text-foreground"
                          }`}
                          title={`Filter rows with GapBadge ${badge}`}
                        >
                          {isActive ? `✕ ${badge}` : badge}
                          <span className="text-[11px] font-mono text-muted-foreground ml-1">({count})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </div>

      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div ref={pickerRef} className="relative">
          <label className="block text-[10px] text-muted-foreground uppercase tracking-wider mb-1">
             Category / Pattern / Subpattern / View
          </label>
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            aria-haspopup="listbox"
            aria-expanded={pickerOpen}
            className="text-sm px-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground flex items-center gap-2 min-w-[240px] justify-between"
          >
            <span className="truncate">{triggerLabel}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground shrink-0 transition-transform ${pickerOpen ? "rotate-180" : ""}`} />
          </button>

          {pickerOpen && (
            <div
              role="listbox"
              className="absolute z-20 mt-1 w-[340px] max-h-[380px] overflow-y-auto rounded-lg border border-border bg-popover shadow-lg"
            >
              <div className="sticky top-0 z-10 bg-popover border-b border-border p-2">
                <div className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-muted/40">
                  <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <input
                    autoFocus
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                     placeholder="Search categories, patterns, subpatterns, Views…"
                    className="bg-transparent text-xs outline-none w-full text-foreground placeholder:text-muted-foreground"
                  />
                </div>
              </div>

              <div className="py-1 px-1">
                {(() => {
                  const q = pickerQuery.trim().toLowerCase();
                  const hit = (s: string) => s.toLowerCase().includes(q);
                  const allLabel = "ALL — any pattern";
                  const showAllOption = !q || hit(allLabel) || hit("all") || hit("any");
                  const showPDHBOOption = !q || hit("PDHBO") || hit("PrevHigh") || hit("previous high");
                  const showPDLBOOption = !q || hit("PDLBO") || hit("PrevLow") || hit("previous low");
                  const showPassR4Option = !q || hit("PASS-R4") || hit("PASS R4") || hit("R4");
                  const showPassS4Option = !q || hit("PASS-S4") || hit("PASS S4") || hit("S4");

                  const blocks = categoryTree
                    .map(({ cat, directPatterns, subCats }) => {
                      const catLabelHit = hit(cat.label);
                      const directHits = directPatterns.filter((t) => !q || catLabelHit || hit(t.label));
                      const patternSelectionKey = (path: ViewTreeNode[]) =>
                        [cat.key, ...path.map((p) => p.key)].join(SUBCATEGORY_SEP);
                      const patternIsVisible = (node: ResolvedSub): boolean =>
                        !dedupe?.hidden.has(patternSelectionKey(node.path)) &&
                        (!q ||
                        catLabelHit ||
                        hit(node.sub.label) ||
                        node.Views.some((t) => hit(t.label)) ||
                        node.children.some(patternIsVisible));

                      const viewButton = (t: ViewTreeNode | ViewDef) => {
                        // Derive direction from ViewDef (direct) or ViewTreeNode.viewDef
                        const dir = "direction" in t
                          ? (t as ViewDef).direction
                          : (t as ViewTreeNode).viewDef?.direction;
                        const dotColor = dir === "Up"
                          ? "bg-green-500"
                          : dir === "Down"
                          ? "bg-rose-500"
                          : "bg-teal-500";
                        return (
                        <button
                          key={t.key}
                          type="button"
                          role="option"
                          aria-selected={selectedKey === t.key}
                          onClick={() => selectAndClose(t.key, cat.key)}
                          className={`w-full flex items-center gap-2 text-left px-2 py-1 rounded-md text-xs font-mono truncate ${
                            selectedKey === t.key ? "bg-cyan-500/20 text-cyan-300" : "text-foreground/80 hover:bg-muted/40"
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${dotColor} shrink-0`} />
                          <span className="truncate">{t.label}</span>
                        </button>
                        );
                      };

                      const renderPattern = (node: ResolvedSub) => {
                        if (!patternIsVisible(node)) return null;
                        const nodeLabelHit = hit(node.sub.label);
                        const visibleViews = node.Views.filter(
                          (t) => !q || catLabelHit || nodeLabelHit || hit(t.label)
                        );
                        const visibleChildren = node.children.filter(patternIsVisible);
                        const hasSelectedDescendant = (n: ResolvedSub): boolean =>
                          n.Views.some((t) => t.key === selectedKey) ||
                          n.children.some(
                            (child) =>
                              patternSelectionKey(child.path) === selectedHome ||
                              hasSelectedDescendant(child)
                          );
                        const collapsible =
                          COLLAPSIBLE_PATTERN_KEYS.has(node.sub.key) &&
                          (node.children.length > 0 || node.Views.length > 0);
                        // Searching forces every group open (like categories).
                        const patternExpanded =
                          !collapsible ||
                          !!q ||
                          (patternExpansion[patternSelectionKey(node.path)] ??
                            hasSelectedDescendant(node));
                        // Views are normally listed after the nested patterns.
                        // A view with a negative `order` is pinned above them
                        // (e.g. OVB-P15MAboveBC at the top of
                        // Overlap Below).
                        const pinnedViews = visibleViews.filter((t) => (t.order ?? 0) < 0);
                        const otherViews = visibleViews.filter((t) => (t.order ?? 0) >= 0);
                        const value = patternSelectionKey(node.path);
                        const mainPatternButton = (
                          <button
                            type="button"
                            role="option"
                            aria-selected={selectedKey === value}
                            onClick={() => selectAndClose(value, cat.key)}
                            className={`w-full flex items-center gap-1.5 text-left px-2 py-1 rounded-md text-xs truncate ${
                              selectedKey === value ? "bg-cyan-500/20 text-cyan-300" : "text-foreground/90 hover:bg-muted/40"
                            }`}
                          >
                            {/* The four collapsible groups use the chevron instead of the arrow. */}
                            {!collapsible && (
                              <span className="text-muted-foreground shrink-0">{"\u21B3"}</span>
                            )}
                            <span className="truncate">{node.sub.label}</span>
                          </button>
                        );
                        // Other sections that list this same pattern (hidden from the
                        // tree). A chip selects that section's own copy, so it keeps
                        // its own section filter and results.
                        const twinChips = dedupe?.twins.get(value) ?? [];
                        const patternButton =
                          twinChips.length === 0 ? (
                            mainPatternButton
                          ) : (
                            <div className="flex flex-wrap items-center gap-1">
                              <div className="flex-1 min-w-[120px]">{mainPatternButton}</div>
                              {twinChips.map((twin) => (
                                <button
                                  key={twin.value}
                                  type="button"
                                  onClick={() => selectAndClose(twin.value, twin.catKey)}
                                  aria-pressed={selectedKey === twin.value}
                                  title={`Same pattern in ${twin.context}. Selects that section's own version; its section filter applies.`}
                                  className={`shrink-0 max-w-[110px] truncate rounded border px-1 py-0.5 text-[9px] leading-none ${
                                    selectedKey === twin.value
                                      ? "border-cyan-500/50 bg-cyan-500/20 text-cyan-300"
                                      : "border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/40"
                                  }`}
                                >
                                  {twin.context.replace(/ › /g, "/")}
                                </button>
                              ))}
                            </div>
                          );
                        return (
                          <div key={value}>
                            {collapsible && !q ? (
                              <div className="flex items-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPatternExpansion((prev) => ({ ...prev, [value]: !patternExpanded }))
                                  }
                                  aria-label={patternExpanded ? "Collapse group" : "Expand group"}
                                  className="p-1 text-muted-foreground hover:text-foreground shrink-0"
                                >
                                  <ChevronRight
                                    className={`w-3.5 h-3.5 transition-transform ${patternExpanded ? "rotate-90" : ""}`}
                                  />
                                </button>
                                <div className="flex-1 min-w-0">{patternButton}</div>
                              </div>
                            ) : (
                              patternButton
                            )}
                            {patternExpanded && (visibleChildren.length > 0 || visibleViews.length > 0) && (
                              <div className="ml-3 pl-2 border-l border-border/60 mt-0.5 space-y-0.5">
                                {pinnedViews.map(viewButton)}
                                {visibleChildren.map((child) => renderPattern(child))}
                                {otherViews.map(viewButton)}
                              </div>
                            )}
                          </div>
                        );
                      };

                      const visiblePatterns = subCats.filter(patternIsVisible);
                      const visible = !q || catLabelHit || directHits.length > 0 || visiblePatterns.length > 0 ||
                        (cat.key === "top15losers" && (showPDHBOOption || showPDLBOOption || showPassR4Option || showPassS4Option));
                      if (!visible) return null;
                      const isExpanded = !!q || expandedCats.has(cat.key);

                      return (
                        <Fragment key={cat.key}>
                        <div className="mb-0.5">
                          <div className="flex items-center">
                            {!q && (
                              <button
                                type="button"
                                onClick={() => toggleCat(cat.key)}
                                aria-label={isExpanded ? "Collapse group" : "Expand group"}
                                className="p-1 text-muted-foreground hover:text-foreground shrink-0"
                              >
                                <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                              </button>
                            )}
                            <button
                              type="button"
                              role="option"
                              aria-selected={selectedKey === cat.key}
                              onClick={() => selectAndClose(cat.key, cat.key)}
                              className={`flex-1 text-left px-2 py-1.5 rounded-md text-xs font-medium tracking-wide truncate ${
                                selectedKey === cat.key
                                  ? "bg-cyan-500/20 text-cyan-300"
                                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                              } ${q ? "ml-1" : ""}`}
                            >
                              {cat.label}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="ml-3 pl-2 border-l border-border/60 mt-0.5 space-y-0.5">
                              {directHits.map(viewButton)}
                              {visiblePatterns.map((pattern) => renderPattern(pattern))}
                            </div>
                          )}
                        </div>
                        {cat.key === "top15losers" && showPDHBOOption && (
                          <button type="button" role="option" aria-selected={selectedKey === PDHBO_CATEGORY_KEY}
                            onClick={() => selectAndClose(PDHBO_CATEGORY_KEY, cat.key)}
                            className={`w-full flex items-center gap-2 text-left px-2 py-1.5 mb-0.5 rounded-md text-xs font-medium ${selectedKey === PDHBO_CATEGORY_KEY ? "bg-cyan-500/20 text-cyan-300" : "text-foreground/80 hover:bg-muted/40"}`}
                            title="List symbols whose previous session's last two or selected day's first two 15-minute candle bodies touch or cross that day's PrevHigh; supports historical date ranges."
                          >
                            <span className="text-muted-foreground shrink-0">↳</span><span>PDHBO</span>
                            <span className="ml-auto text-[10px] text-muted-foreground">session boundary PrevHigh body</span>
                          </button>
                        )}
                        {cat.key === "top15losers" && showPDLBOOption && (
                          <button type="button" role="option" aria-selected={selectedKey === PDLBO_CATEGORY_KEY}
                            onClick={() => selectAndClose(PDLBO_CATEGORY_KEY, cat.key)}
                            className={`w-full flex items-center gap-2 text-left px-2 py-1.5 mb-0.5 rounded-md text-xs font-medium ${selectedKey === PDLBO_CATEGORY_KEY ? "bg-cyan-500/20 text-cyan-300" : "text-foreground/80 hover:bg-muted/40"}`}
                            title="List symbols whose previous session's last two or selected day's first two 15-minute candle bodies touch or cross that day's PrevLow; supports historical date ranges."
                          >
                            <span className="text-muted-foreground shrink-0">↳</span><span>PDLBO</span>
                            <span className="ml-auto text-[10px] text-muted-foreground">session boundary PrevLow body</span>
                          </button>
                        )}
                        {cat.key === "top15losers" && showPassR4Option && (
                          <button type="button" role="option" aria-selected={selectedKey === PASS_R4_CATEGORY_KEY}
                            onClick={() => selectAndClose(PASS_R4_CATEGORY_KEY, cat.key)}
                            className={`w-full flex items-center gap-2 text-left px-2 py-1.5 mb-0.5 rounded-md text-xs font-medium ${selectedKey === PASS_R4_CATEGORY_KEY ? "bg-emerald-500/20 text-emerald-300" : "text-foreground/80 hover:bg-muted/40"}`}
                            title="PASS-R4: entry-day high reached or exceeded that day's CPR R4. Uses the selected historical date(s)."
                          >
                            <span className="text-muted-foreground shrink-0">↳</span><span>PASS-R4</span>
                            <span className="ml-auto text-[10px] text-muted-foreground">session high ≥ R4</span>
                          </button>
                        )}
                        {cat.key === "top15losers" && showPassS4Option && (
                          <button type="button" role="option" aria-selected={selectedKey === PASS_S4_CATEGORY_KEY}
                            onClick={() => selectAndClose(PASS_S4_CATEGORY_KEY, cat.key)}
                            className={`w-full flex items-center gap-2 text-left px-2 py-1.5 mb-0.5 rounded-md text-xs font-medium ${selectedKey === PASS_S4_CATEGORY_KEY ? "bg-pink-500/20 text-pink-300" : "text-foreground/80 hover:bg-muted/40"}`}
                            title="PASS-S4: entry-day low reached or went below that day's CPR S4. Uses the selected historical date(s)."
                          >
                            <span className="text-muted-foreground shrink-0">↳</span><span>PASS-S4</span>
                            <span className="ml-auto text-[10px] text-muted-foreground">session low ≤ S4</span>
                          </button>
                        )}
                        </Fragment>
                      );
                    })
                    .filter((b): b is NonNullable<typeof b> => b !== null);

                  if (q && blocks.length === 0 && !showAllOption) {
                    return <div className="px-3 py-6 text-xs text-center text-muted-foreground">No matches for &quot;{pickerQuery}&quot;</div>;
                  }
                  return (
                    <>
                      {showAllOption && (
                        <button
                          type="button"
                          role="option"
                          aria-selected={selectedKey === ALL_VIEWS_KEY}
                          onClick={() => selectAndClose(ALL_VIEWS_KEY, ALL_VIEWS_KEY)}
                          className={`w-full flex items-center gap-2 text-left px-2 py-1.5 mb-0.5 rounded-md text-xs font-semibold ${
                            selectedKey === ALL_VIEWS_KEY
                              ? "bg-cyan-500/20 text-cyan-300"
                              : "text-foreground hover:bg-muted/40"
                          }`}
                          title="No category/pattern filter — scan the full universe or a single symbol"
                        >
                          <span className="truncate">{allLabel}</span>
                          <span className="ml-auto text-[10px] font-normal text-muted-foreground shrink-0">
                            symbol search
                          </span>
                        </button>
                      )}
                      {showAllOption && blocks.length > 0 && (
                        <div className="mx-2 my-1 border-t border-border/60" />
                      )}
                      {blocks}
                    </>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
        <div>
          <label className="block text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Symbol (optional)</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={symbolQuery}
              onChange={(e) => {
                const v = e.target.value.toUpperCase();
                setSymbolQuery(v);
                if (v.trim()) setDateMode("single");
              }}
              onKeyDown={(e) => { if (e.key === "Enter" && status !== "running") run(); }}
              placeholder="All symbols (e.g. BTCUSDT)"
              className="w-44 pl-7 pr-6 py-1 text-xs rounded-md border border-[#22354a] bg-[#151e2c] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
            />
            {symbolMode && (
              <button
                type="button"
                onClick={() => setSymbolQuery("")}
                aria-label="Clear symbol"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 text-xs"
              >
                {"\u00D7"}
              </button>
            )}
          </div>
        </div>
        <div>
          <label className="block text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Date Mode</label>
          <div className="flex rounded-md overflow-hidden border border-[#22354a] bg-[#151e2c]">
            {(["single", "range"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setDateMode(m)}
                disabled={m === "range" && symbolMode}
                title={m === "range" && symbolMode ? "Clear the symbol to use Date Range" : undefined}
                className={`px-3 py-1 text-xs font-semibold capitalize transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  dateMode === m
                    ? "bg-cyan-500/20 text-cyan-400"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {m === "single" ? "Single" : "Range"}
              </button>
            ))}
          </div>
        </div>

        {dateMode === "single" ? (
          <DateField
            label="Entry Date (UTC)"
            value={entryDate}
            onChange={setEntryDate}
            max={new Date().toISOString().slice(0, 10)}
          />
        ) : (
          <>
            <DateField label="From Date (UTC)" value={fromDate} onChange={setFromDate} max={toDate} />
            <DateField
              label="To Date (UTC)"
              value={toDate}
              onChange={setToDate}
              min={fromDate}
              max={new Date().toISOString().slice(0, 10)}
            />
          </>
        )}
        <button
          onClick={status === "running" ? stopRun : run}
          title={status === "running" ? "Click to stop the scan" : undefined}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold text-white shadow-md shadow-cyan-900/50 transition-all bg-gradient-to-b from-teal-300 via-cyan-500 to-cyan-700 border border-cyan-400/50 hover:from-teal-200 hover:via-cyan-400 hover:to-cyan-600"
        >
          <RefreshCw className={`w-4 h-4 ${status === "running" ? "animate-spin" : ""}`} />
          {status === "running" ? "Running…" : "Run Backtest"}
        </button>
      </div>

      {symbolMode && status === "done" && rows.length === 0 && categoryRows.length === 0 && (
        <div className="text-xs text-amber-300 mb-3">
          {symbolQuery.trim()} did not match the selected View / Pattern on {entryDate}.
        </div>
      )}
      {isViewOnly && activeTarget && (
        <div className="text-xs text-muted-foreground mb-3 space-y-0.5">
          <div>
            Target:{" "}
            <span className="text-foreground font-medium">{shortLevelLabel(activeTarget.targetLabel)}</span>
            {" · "}
            Entry:{" "}
            <span className="text-foreground font-medium">{shortLevelLabel(activeTarget.entryLabel) || "—"}</span>
            {" · "}
            Stoploss:{" "}
            <span className="text-foreground font-medium">{shortLevelLabel(activeTarget.stoplossLabel) || "—"}</span>
            {" · "}
            13/13 MATCH:{" "}
            <span className={activeTarget.requireFullMatch ? "text-cyan-400 font-medium" : "text-foreground font-medium"}>
              {activeTarget.requireFullMatch ? "ON" : "OFF"}
            </span>
            {activeTarget.requirePrevFullMatch && (
              <>
                {" · "}
                P-13/13 MATCH:{" "}
                <span className="text-cyan-400 font-medium">ON</span>
              </>
            )}
          </div>
          <div>
            ({activeTarget.direction === "Up" || (activeTarget.direction as string) === "bullish"
              ? "price must reach or exceed target"
              : "price must reach or fall below target"}
            )
          </div>
        </div>
      )}
      {isCategory && activeCategory && (
        <div className="text-xs text-muted-foreground mb-3">
          Category scan — lists every symbol matching{" "}
          <span className="text-foreground font-medium">{activeCategory.label}</span>&apos;s base
          condition on {dateMode === "range" ? "each date in the range" : "the entry date"}.
          {scopedViewsAvailable
            ? " Matching nested Views are graded against their own targets; rows without an applicable View have no result."
            : " No nested Views are available to grade."}
        </div>
      )}

      {status === "running" && (
        <div className="mb-4 rounded-lg border border-border bg-background/50 p-3">
          {dateMode === "range" && dateProgress.total > 0 && (
            <div className="flex justify-between text-xs text-muted-foreground mb-2 pb-2 border-b border-border/50">
              <span>
                Date {dateProgress.current} of {dateProgress.total} — {dateProgress.date}
              </span>
              <span>{Math.round((dateProgress.current / dateProgress.total) * 100)}%</span>
            </div>
          )}
          <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
            <span>Scanning… {progress.symbol}</span>
            <span>{progressPct}%</span>
          </div>
          <div className="w-full bg-muted rounded-full h-1">
            <div className="h-1 rounded-full bg-cyan-500 transition-all" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          Error: {error}
        </div>
      )}
      {warning && (
        <div
          role="status"
          className="mb-4 whitespace-pre-line rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300"
        >
          {warning}
        </div>
      )}

      {/* Category scan results — symbol list + CPR data + entry-day
          Close price and % Change (green when >= 0, red when < 0). Shown
          whenever a category's "— all (symbol list only)" selection is
          run. CHANGED: Pattern selections no longer render here — they're
          graded backtests now (see the Pattern backtest results block
          below), same as a View. */}
      {status === "done" && isCategory && (
        <>
          <div className="flex items-center gap-4 mb-3 text-xs flex-wrap">
            <span className="text-muted-foreground">
              {dateMode === "range"
                ? `${categoryRows.length} symbols matched ${symbolListLabel} across ${enumerateDatesUTC(fromDate, toDate).length} days (${fromDate} to ${toDate})`
                : `${categoryRows.length} symbols matched ${symbolListLabel} on ${entryDate}`}
            </span>
            {scopedViewsAvailable && categoryGradedCount > 0 && (
              <>
                <span className="text-green-400 font-medium">{categoryPassCount} pass</span>
                <span className="text-destructive font-medium">{categoryFailCount} fail</span>
                {categoryNotTriggeredCount > 0 && (
                  <span className="text-slate-400 font-medium" title="Never crossed entry — excluded from hit rate">
                    {categoryNotTriggeredCount} no entry
                  </span>
                )}
                <span className="text-foreground font-medium">
                  {Math.round((categoryPassCount / categoryGradedCount) * 100)}% hit rate
                </span>
              </>
            )}
          </div>

          {categoryRows.length > 0 && (
            <div className="relative max-w-xs mb-3">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search symbol or entry date…"
                value={resultSearch}
                onChange={(e) => setResultSearch(e.target.value)}
                className="w-full bg-background border border-border rounded-md pl-8 pr-8 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
              />
              {resultSearch.trim() !== "" && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setResultSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {categoryRows.length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-8">
              {dateMode === "range"
                ? `No symbols matched ${symbolListLabel} between ${fromDate} and ${toDate}.`
                : `No symbols matched ${symbolListLabel} on ${entryDate}.`}
            </div>
          ) : filteredCategoryRows.length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-8">
              No results match &quot;{resultSearch}&quot;.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="px-2 py-2 w-28 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Symbol
                    </th>
                    <th className="px-2 py-3 w-px whitespace-nowrap text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider" title="Today CPR size · PivotPattern + Gap">
                      <span className="inline-flex items-center gap-1">
                        CENTRAL PIVOT <PivotSizeInfo />
                      </span>
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider min-w-[180px]">
                      View
                    </th>
                    <th className="px-3 py-2 min-w-[112px] whitespace-nowrap text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      MATCH
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider min-w-[190px]">
                      <span className="inline-flex items-center gap-1">
                        PRICE ACTION
                      </span>
                    </th>
                    {scopedViewsAvailable && (
                      <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Result
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sortedCategoryRows.map((r) => {
                    const chg = r.changePct;
                    const chgColor =
                      chg === null || chg === undefined
                        ? "text-muted-foreground"
                        : chg >= 0
                        ? "text-green-400"
                        : "text-orange-400";
                    return (
                      <Fragment key={`${r.source}-${r.symbol}-${r.entryDate}`}>
                      <tr className="hover:bg-muted/20">
                        <td
                          className="px-2 py-2 min-w-[148px] w-40 font-mono font-semibold cursor-pointer select-none"
                          onClick={() => toggleExpand(`${r.source}-${r.symbol}-${r.entryDate}`)}
                          title="Click to expand ADK S/R ladder"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-muted-foreground text-xs shrink-0">
                              {expandedSymbols.has(`${r.source}-${r.symbol}-${r.entryDate}`) ? "▼" : "▶"}
                            </span>
                            {(() => {
                              const rowKey = `${r.source}-${r.symbol}-${r.entryDate}`;
                              const viewKeyForChart = chartLinkViewKey(r.raw, selectedKey, isViewOnly);
                              const attached =
                                findChartLink(chartLinks, rowKey, viewKeyForChart) ||
                                findChartLink(chartLinks, rowKey, selectedKey) ||
                                findChartLink(chartLinks, rowKey);
                              return attached ? <ChartAttachmentBadge link={attached} /> : null;
                            })()}
                            <div className="min-w-0 flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate">{r.symbol}</span>
                                <span onClick={(e) => e.stopPropagation()}>
                                  <ChartLink symbol={r.symbol} source={r.source} />
                                </span>
                              </div>
                              {renderScreenerSymbolCategoryBadge(r.raw)}
                              {/* % Change (replaces close price); same weight as former Change column */}
                              <span className={`font-mono text-sm font-medium leading-none ${chgColor}`}>
                                {chg !== null && chg !== undefined
                                  ? `${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`
                                  : "—"}
                              </span>
                              <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap leading-none">
                                {formatDisplay(r.entryDate)}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-3 w-px whitespace-nowrap">
                          {renderCentralPivotColumn(r.raw)}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {renderMatchingViewName(r.raw, viewMatchScopeKey)}
                        </td>
                        <td className="px-3 py-2 min-w-[112px] whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            {(() => {
                              const matchDef = matchingViewDef(r.raw, viewMatchScopeKey);
                              if (!matchDef) {
                                return <span className="text-xs text-muted-foreground">—</span>;
                              }
                              const ladder = getCachedLadderMatchSummary(r.raw, matchDef.levelCheckDefs);
                              if (!ladder.hasConditions) {
                                return (
                                  <span className="text-xs text-muted-foreground">
                                    LevelCheck UnDefined
                                  </span>
                                );
                              }
                              const isDown =
                                matchDef.direction === "Down" ||
                                (matchDef.direction as string) === "bearish";
                              const color = ladder.fullMatch
                                ? isDown
                                  ? "text-[#ff6bb5]"
                                  : "text-green-400"
                                : "text-orange-400";
                              return (
                                <span
                                  className={`inline-flex items-center gap-1 font-mono text-xs font-medium ${color}`}
                                  title={
                                    ladder.fullMatch
                                      ? `${matchDef.label}: all ${ladder.total} levels matched`
                                      : `${matchDef.label} — broke through: ${ladder.mismatchLabels.join(", ")}`
                                  }
                                >
                                  {ladder.matchingCount}/{ladder.total}
                                  {ladder.fullMatch && matchDef.requireFullMatch === true && (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                </span>
                              );
                            })()}
                            {(() => {
                              // P-n/13: Prev vs Prev-Prev days Level Check of the matched View.
                              const matchDef = matchingViewDef(r.raw, viewMatchScopeKey);
                              const prevDefs = matchDef?.prevLevelCheckDefs;
                              const pp = r.raw.ppCPR;
                              if (!matchDef || !prevDefs || prevDefs.length === 0 || !pp) return null;
                              const pm = getLadderMatchSummary(pp, r.raw.prevCPR, prevDefs);
                              if (!pm.hasConditions) return null;
                              const pDown =
                                matchDef.direction === "Down" || (matchDef.direction as string) === "bearish";
                              const pColor = pm.fullMatch
                                ? pDown
                                  ? "text-[#ff6bb5]"
                                  : "text-green-400"
                                : "text-orange-400";
                              return (
                                <span
                                  className={`inline-flex items-center gap-1 font-mono text-xs font-medium ${pColor}`}
                                  title={
                                    pm.fullMatch
                                      ? "Prev vs Prev-Prev days: all 13 levels matched"
                                      : `Prev vs Prev-Prev broke through: ${pm.mismatchLabels.join(", ")}`
                                  }
                                >
                                  P-{pm.matchingCount}/{pm.total}
                                  {pm.fullMatch && matchDef.requirePrevFullMatch === true && (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-mono whitespace-nowrap">
                          {renderCandleCheckBadges(r.raw) ?? <span className="text-muted-foreground/60 text-xs">—</span>}
                        </td>
                        {scopedViewsAvailable && (
                            <td className="px-3 py-2">
                              <div className="flex flex-col items-start gap-0.5">
                              {r.viewOutcome?.result === "pass" && (() => {
                                const dir =
                                  matchingViewDef(r.raw, viewMatchScopeKey)?.direction ??
                                  matchingView(r.raw, viewMatchScopeKey)?.direction;
                                const isDown = dir === "Down" || (dir as string) === "bearish";
                                return (
                                  <span
                                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                                      isDown ? "text-[#ff6bb5]" : "text-green-400"
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Pass
                                  </span>
                                );
                              })()}
                              {r.viewOutcome?.result === "fail" && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                                  <XCircle className="w-3.5 h-3.5" /> Fail
                                </span>
                              )}
                              {r.viewOutcome?.result === "not-triggered" && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded border border-slate-600 text-slate-400" title="Entry never crossed — ignored for PASS/FAIL">
                                  NO ENTRY
                                </span>
                              )}
                              {r.viewOutcome?.result === "insufficient-data" && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                                  <AlertCircle className="w-3.5 h-3.5" /> No data
                                </span>
                              )}
                              {r.viewOutcome?.result === "invalid-target" && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">
                                  <AlertCircle className="w-3.5 h-3.5" /> No target
                                </span>
                              )}
                              {r.viewOutcome?.result === "pass" &&
                                r.viewOutcome.daysToHit !== null &&
                                r.viewOutcome.daysToHit !== undefined && (
                                  <span className="text-[11px] text-muted-foreground/70">
                                    {r.viewOutcome.daysToHit === 0 ? "(Entry day)" : "(Next day)"}
                                  </span>
                                )}
                              </div>
                            </td>
                        )}
                      </tr>
                      {expandedSymbols.has(`${r.source}-${r.symbol}-${r.entryDate}`) && (
                        <SRLadderRow
                          r={getExpandedLadderPresentation(r).ladder}
                          rowKey={`${r.source}-${r.symbol}-${r.entryDate}`}
                          viewKey={chartLinkViewKey(r.raw, selectedKey, isViewOnly)}
                          colSpan={scopedViewsAvailable ? 6 : 5}
                          todayPatternBadge={getExpandedLadderPresentation(r).todayPatternBadge}
                          prevPatternBadge={getExpandedLadderPresentation(r).prevPatternBadge}
                          pivotPatternBadge={getExpandedLadderPresentation(r).pivotPatternBadge}
                          innerLevelBadges={getExpandedLadderPresentation(r).innerLevelBadges}
                          gapBadges={getExpandedLadderPresentation(r).gapBadges}
                          gapCompositeBadge={getExpandedLadderPresentation(r).gapCompositeBadge}
                          ssllBadge={getExpandedLadderPresentation(r).ssllBadge}
                          hhllBadge={getExpandedLadderPresentation(r).hhllBadge}
                          rrssBadge={getExpandedLadderPresentation(r).rrssBadge}
                          rrhhBadge={getExpandedLadderPresentation(r).rrhhBadge}
                          viewName={activeSignalName}
                          viewDirection={activeSignalDirection}
                          showLevelCheck
                          levelCheckConditions={
                            activeLevelCheckDefs ?? matchingViewDef(r.raw, viewMatchScopeKey)?.levelCheckDefs
                          }
                          prevLevelCheckConditions={
                            activeTarget?.prevLevelCheckDefs ??
                            matchingViewDef(r.raw, viewMatchScopeKey)?.prevLevelCheckDefs
                          }
                          copyViewControl={
                            isViewOnly && activeTarget ? (
                              <ViewActionsRow
                                activeTarget={activeTarget}
                                rowCandleCheck={candleCheckFromRow(r.raw)}
                                rowGapBadge={computeGapBadge(r.raw)}
                                prevCPR={r.prevCPR}
                                todayCPR={r.todayCPR}
                                ppCPR={r.raw.ppCPR}
                                activeLevelCheckDefs={activeLevelCheckDefs}
                              />
                            ) : isAllViews ? (
                              (() => {
                                const matchedView = matchingViewDef(r.raw, viewMatchScopeKey);
                                return matchedView
                                  ? renderAllRowViewActions(r, matchedView)
                                  : undefined;
                              })()
                            ) : isPatternOnly && activePatternInfo ? (
                              (() => {
                                const rowPattern = deepestMatchingPattern(r.raw, activePatternInfo.sub.key);
                                return (
                                  <CreateViewControl
                                    patternKey={rowPattern.key}
                                    patternLabel={rowPattern.label}
                                    prevCPR={r.prevCPR}
                                    todayCPR={r.todayCPR}
                                    ppCPR={r.raw.ppCPR}
                                    existingGapBadge={computeGapBadge(r.raw)}
                                    existingCandleCheck={candleCheckFromRow(r.raw)}
                                  />
                                );
                              })()
                            ) : undefined
                          }
                        />
                      )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Pattern backtest results — symbol list + Result (entry/next day).
          CHANGED: also shown for isPatternOnly ("-R4" Pattern selections),
          which now grade identically to a View backtest — same columns
          (Symbol/CENTRAL PIVOT/View/MATCH/PRICE ACTION/Result/Hit
          Date/Change; Entry Date now renders under Symbol instead of its
          own column). GAP now lives under the expanded row's "PDay S/R"
          ladder instead of its own column. */}
      {status === "done" && (isViewOnly || isPatternOnly) && (
        <>
          <div className="flex items-center gap-4 mb-3 text-xs flex-wrap">
            <span className="text-muted-foreground">
              {dateMode === "range"
                ? `${rows.length} symbols matched the pattern across ${enumerateDatesUTC(fromDate, toDate).length} days (${fromDate} to ${toDate})`
                : `${rows.length} symbols matched the pattern on ${entryDate}`}
            </span>
            {rows.length > 0 && (
              <>
                <span className="text-green-400 font-medium">{passCount} pass</span>
                <span className="text-destructive font-medium">{failCount} fail</span>
                {notTriggeredCount > 0 && (
                  <span className="text-slate-400 font-medium" title="Never crossed entry — excluded from hit rate">
                    {notTriggeredCount} no entry
                  </span>
                )}
                {insufficientCount > 0 && (
                  <span className="text-muted-foreground">{insufficientCount} insufficient data</span>
                )}
                {invalidTargetCount > 0 && (
                  <span className="text-amber-400">{invalidTargetCount} no target</span>
                )}
                {gradedCount > 0 && (
                  <span className="text-foreground font-medium">
                    {Math.round((passCount / gradedCount) * 100)}% hit rate
                  </span>
                )}
                {(fullMatchHitRate !== null || mismatchHitRate !== null) && (
                  <span className="text-muted-foreground border-l border-border pl-4">
                    Ladder check —{" "}
                    {fullMatchHitRate !== null && (
                      <>Full match (13/13): <span className="text-foreground font-medium">{fullMatchHitRate}%</span> (n={fullMatchGraded.length})</>
                    )}
                    {fullMatchHitRate !== null && mismatchHitRate !== null && "  ·  "}
                    {mismatchHitRate !== null && (
                      <>Any mismatch: <span className="text-foreground font-medium">{mismatchHitRate}%</span> (n={mismatchGraded.length})</>
                    )}
                  </span>
                )}
              </>
            )}
          </div>

          {rows.length > 0 && (
            <div className="relative max-w-xs mb-3">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search symbol or entry date…"
                value={resultSearch}
                onChange={(e) => setResultSearch(e.target.value)}
                className="w-full bg-background border border-border rounded-md pl-8 pr-8 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
              />
              {resultSearch.trim() !== "" && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setResultSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {rows.length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-8">
              {dateMode === "range"
                ? `No symbols matched this pattern between ${fromDate} and ${toDate}.`
                : `No symbols matched this pattern on ${entryDate}.`}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-8">
              No results match &quot;{resultSearch}&quot;.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Symbol
                    </th>
                    <th className="px-2 py-3 w-px whitespace-nowrap text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider" title="Today CPR size · PivotPattern + Gap">
                      <span className="inline-flex items-center gap-1">
                        CENTRAL PIVOT <PivotSizeInfo />
                      </span>
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider min-w-[180px]">
                      View
                    </th>
                    <th className="px-3 py-2 min-w-[112px] whitespace-nowrap text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      <button
                        type="button"
                        onClick={() =>
                          setLadderSortDir((d) => {
                            setResultChangeSortDir(null);
                            return d === null ? "asc" : d === "asc" ? "desc" : null;
                          })
                        }
                        className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-foreground transition-colors"
                        title="Sort by MATCH (levels still matching prev day)"
                      >
                        MATCH
                        <span className="text-[10px]">
                          {ladderSortDir === "asc" ? "▲" : ladderSortDir === "desc" ? "▼" : "↕"}
                        </span>
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Result
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider min-w-[190px]">
                      <span className="inline-flex items-center gap-1">
                        PRICE ACTION
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedRows.map((r) => (
                    <Fragment key={`${r.source}-${r.symbol}-${r.entryDate}`}>
                    <tr className="hover:bg-muted/20">
                      <td
                        className="px-3 py-2 min-w-[148px] w-40 font-mono font-semibold cursor-pointer select-none"
                        onClick={() => toggleExpand(`${r.source}-${r.symbol}-${r.entryDate}`)}
                        title="Click to expand ADK S/R ladder"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-muted-foreground text-xs shrink-0">
                            {expandedSymbols.has(`${r.source}-${r.symbol}-${r.entryDate}`) ? "▼" : "▶"}
                          </span>
                          {(() => {
                            const rowKey = `${r.source}-${r.symbol}-${r.entryDate}`;
                            const viewKeyForChart = chartLinkViewKey(r.raw, selectedKey, isViewOnly);
                            const attached =
                              findChartLink(chartLinks, rowKey, viewKeyForChart) ||
                              findChartLink(chartLinks, rowKey, selectedKey) ||
                              findChartLink(chartLinks, rowKey);
                            return attached ? <ChartAttachmentBadge link={attached} /> : null;
                          })()}
                          <div className="min-w-0 flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate">{r.symbol}</span>
                              <span onClick={(e) => e.stopPropagation()}>
                                <ChartLink symbol={r.symbol} source={r.source} />
                              </span>
                            </div>
                            {renderScreenerSymbolCategoryBadge(r.raw)}
                            {(() => {
                              const chg = r.changePct;
                              const chgColor =
                                chg === null || chg === undefined
                                  ? "text-muted-foreground"
                                  : chg >= 0
                                  ? "text-green-400"
                                  : "text-orange-400";
                              return (
                                <span className={`font-mono text-sm font-medium leading-none ${chgColor}`}>
                                  {chg !== null && chg !== undefined
                                    ? `${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`
                                    : "—"}
                                </span>
                              );
                            })()}
                            <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap leading-none">
                              {formatDisplay(r.entryDate)}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-3 w-px whitespace-nowrap">
                        {renderCentralPivotColumn(r.raw)}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {renderMatchingViewName(r.raw, viewMatchScopeKey)}
                      </td>
                      <td className="px-3 py-2 min-w-[112px] whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                        {(() => {
                          const ladder = ladderByRow.get(r);
                          if (!ladder) return <span className="text-xs text-muted-foreground">—</span>;
                          if (!ladder.hasConditions) {
                            return <span className="text-xs text-muted-foreground">LevelCheck UnDefined</span>;
                          }
                          // Tick after n/13 only when the graded View has
                          // "13/13 MATCH" ON and this row is a full match.
                          const requireFull =
                            (isPatternOnly
                              ? rowViewDefByRow.get(r)?.requireFullMatch
                              : activeTarget?.requireFullMatch) === true;
                          const ladderDir =
                            (isViewOnly
                              ? activeTarget?.direction
                              : matchingViewDef(r.raw, viewMatchScopeKey)?.direction ??
                                matchingView(r.raw, viewMatchScopeKey)?.direction ??
                                rowViewDefByRow.get(r)?.direction) ?? null;
                          const ladderDown =
                            ladderDir === "Down" || (ladderDir as string) === "bearish";
                          const color = ladder.fullMatch
                            ? ladderDown
                              ? "text-[#ff6bb5]"
                              : "text-green-400"
                            : "text-orange-400";
                          return (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-mono font-medium ${color}`}
                              title={
                                ladder.fullMatch
                                  ? requireFull
                                    ? "All 13 levels matched (13/13 MATCH ON)"
                                    : "All 13 levels matched their previous-day zone"
                                  : `Broke through: ${ladder.mismatchLabels.join(", ")}`
                              }
                            >
                              {ladder.matchingCount}/{ladder.total}
                              {ladder.fullMatch && requireFull ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : null}
                            </span>
                          );
                        })()}
                        {(() => {
                          // P-n/13: Prev vs Prev-Prev days Level Check, shown
                          // under the 13/13 count when the graded View defines
                          // prevLevelCheckDefs.
                          const viewDef = isPatternOnly
                            ? rowViewDefByRow.get(r)
                            : activeTarget;
                          const prevDefs = viewDef?.prevLevelCheckDefs;
                          if (!prevDefs || prevDefs.length === 0) return null;
                          const pp = r.raw.ppCPR;
                          if (!pp) return null;
                          const pm = getLadderMatchSummary(pp, r.raw.prevCPR, prevDefs);
                          if (!pm.hasConditions) return null;
                          const pDown =
                            viewDef?.direction === "Down" || (viewDef?.direction as string) === "bearish";
                          const pColor = pm.fullMatch
                            ? pDown
                              ? "text-[#ff6bb5]"
                              : "text-green-400"
                            : "text-orange-400";
                          return (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-mono font-medium ${pColor}`}
                              title={
                                pm.fullMatch
                                  ? "Prev vs Prev-Prev days: all 13 levels matched"
                                  : `Prev vs Prev-Prev broke through: ${pm.mismatchLabels.join(", ")}`
                              }
                            >
                              P-{pm.matchingCount}/{pm.total}
                              {pm.fullMatch && viewDef?.requirePrevFullMatch ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : null}
                            </span>
                          );
                        })()}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col items-start gap-0.5">
                          {rowResult(r) === "pass" && (() => {
                            const dir =
                              (isViewOnly
                                ? activeTarget?.direction
                                : matchingViewDef(r.raw, viewMatchScopeKey)?.direction ??
                                  matchingView(r.raw, viewMatchScopeKey)?.direction) ??
                              null;
                            const isDown = dir === "Down" || (dir as string) === "bearish";
                            return (
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-medium ${
                                  isDown ? "text-[#ff6bb5]" : "text-green-400"
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Pass
                              </span>
                            );
                          })()}
                          {rowResult(r) === "fail" && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                              <XCircle className="w-3.5 h-3.5" /> Fail
                            </span>
                          )}
                          {rowResult(r) === "not-triggered" && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded border border-slate-600 text-slate-400" title="Entry never crossed — ignored for PASS/FAIL">
                              NO ENTRY
                            </span>
                          )}
                          {rowResult(r) === "insufficient-data" && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                              <AlertCircle className="w-3.5 h-3.5" /> No data
                            </span>
                          )}
                          {rowResult(r) === "invalid-target" && (
                            <span
                              className="inline-flex items-center gap-1 text-xs font-medium text-amber-400"
                              title="Pattern matched, but its target level couldn't be computed for this date — not a real pass or fail."
                            >
                              <AlertCircle className="w-3.5 h-3.5" /> No target
                            </span>
                          )}
                          {rowResult(r) === "pass" &&
                            (() => {
                              const days = isViewOnly ? r.daysToHit : r.viewOutcome?.daysToHit;
                              if (days === null || days === undefined) return null;
                              return (
                                <span className="text-[11px] text-muted-foreground/70">
                                  {days === 0 ? "(Entry day)" : "(Next day)"}
                                </span>
                              );
                            })()}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono whitespace-nowrap">
                        {renderCandleCheckBadges(r.raw) ?? <span className="text-muted-foreground/60 text-xs">—</span>}
                      </td>
                    </tr>
                    {expandedSymbols.has(`${r.source}-${r.symbol}-${r.entryDate}`) && (
                      <SRLadderRow
                        r={getExpandedLadderPresentation(r).ladder}
                        rowKey={`${r.source}-${r.symbol}-${r.entryDate}`}
                        viewKey={chartLinkViewKey(r.raw, selectedKey, isViewOnly)}
                        colSpan={6}
                        todayPatternBadge={getExpandedLadderPresentation(r).todayPatternBadge}
                        prevPatternBadge={getExpandedLadderPresentation(r).prevPatternBadge}
                        pivotPatternBadge={getExpandedLadderPresentation(r).pivotPatternBadge}
                        innerLevelBadges={getExpandedLadderPresentation(r).innerLevelBadges}
                        gapBadges={getExpandedLadderPresentation(r).gapBadges}
                        gapCompositeBadge={getExpandedLadderPresentation(r).gapCompositeBadge}
                        ssllBadge={getExpandedLadderPresentation(r).ssllBadge}
                        hhllBadge={getExpandedLadderPresentation(r).hhllBadge}
                        rrssBadge={getExpandedLadderPresentation(r).rrssBadge}
                        rrhhBadge={getExpandedLadderPresentation(r).rrhhBadge}
                        viewName={activeSignalName}
                        viewDirection={activeSignalDirection}
                        showLevelCheck
                        levelCheckConditions={levelCheckDefsFor(r)}
                        prevLevelCheckConditions={
                          rowViewDefByRow.get(r)?.prevLevelCheckDefs ?? activeTarget?.prevLevelCheckDefs
                        }
                        // Simplified rule: "Copy View" only when the
                        // selected dropdown item IS a leaf View
                        // (isViewOnly / activeTarget). Anything else —
                        // Category, Pattern, or Subpattern, even one that
                        // happens to already have its own View via
                        // activePatternTarget — gets "Create View"
                        // instead, attaching under whatever's currently
                        // selected. This also resolves the earlier "a
                        // Pattern's own key equals an existing View's
                        // key" ambiguity: it's no longer routed through
                        // Copy's sibling-array-search logic at all — it's
                        // just another Create View attach point, adding
                        // a sibling under the same subPatternKeys.
                        copyViewControl={
                          isViewOnly && activeTarget ? (
                            <ViewActionsRow
                              activeTarget={activeTarget}
                              rowCandleCheck={candleCheckFromRow(r.raw)}
                              rowGapBadge={computeGapBadge(r.raw)}
                              prevCPR={r.prevCPR}
                              todayCPR={r.todayCPR}
                              ppCPR={r.raw.ppCPR}
                              activeLevelCheckDefs={activeLevelCheckDefs}
                              isFullMatch={ladderByRow.get(r)?.fullMatch}
                            />
                          ) : isPatternOnly && rowViewDefByRow.get(r) ? (
                            <ViewActionsRow
                              activeTarget={rowViewDefByRow.get(r)!}
                              rowCandleCheck={candleCheckFromRow(r.raw)}
                              rowGapBadge={computeGapBadge(r.raw)}
                              prevCPR={r.prevCPR}
                              todayCPR={r.todayCPR}
                              ppCPR={r.raw.ppCPR}
                              activeLevelCheckDefs={rowViewDefByRow.get(r)?.levelCheckDefs}
                              isFullMatch={ladderByRow.get(r)?.fullMatch}
                            />
                          ) : isPatternOnly && activePatternInfo ? (
                            (() => {
                              const rowPattern = deepestMatchingPattern(r.raw, activePatternInfo.sub.key);
                              if (rowPattern.kind !== "pattern") return undefined;
                              const setupDirection = getRowDirection(r.raw, rowPattern.key);
                              return (
                                <CreateViewControl
                                  patternKey={rowPattern.key}
                                  patternLabel={rowPattern.label}
                                  prevCPR={r.prevCPR}
                                  todayCPR={r.todayCPR}
                                  ppCPR={r.raw.ppCPR}
                                  existingGapBadge={computeGapBadge(r.raw)}
                                  existingCandleCheck={candleCheckFromRow(r.raw)}
                                  rowSetupDefaults
                                  setupLabel={`${rowPattern.label} — ${r.symbol} — ${r.entryDate}`}
                                  initialDirection={setupDirection}
                                  initialPrevCPRSize={getWidthCategory(r.prevCPR.widthPct).key}
                                  initialTodayCPRSize={getWidthCategory(r.todayCPR.widthPct).key}
                                />
                              );
                            })()
                          ) : undefined
                        }
                      />
                    )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filteredRows.length > 0 && resultPageCount > 1 && (
            <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
              <span>
                Page {currentPage + 1} of {resultPageCount} · {sortedRows.length} results
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage === 0}
                  onClick={() => setResultPage((p) => Math.max(0, p - 1))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border hover:bg-muted/40 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= resultPageCount - 1}
                  onClick={() => setResultPage((p) => Math.min(resultPageCount - 1, p + 1))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border hover:bg-muted/40 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
