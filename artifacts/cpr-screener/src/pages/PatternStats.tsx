import { Fragment, useEffect, useMemo, useRef, useState, type ElementType } from "react";
import {
  AlertTriangle,
  BarChart3,
  Ban,
  Calendar as CalendarIcon,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  Flame,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Sigma,
  Snowflake,
  Target,
  Crosshair,
  ExternalLink,
  X,
  CheckCircle2,
} from "lucide-react";
import {
  explainPD15MBelowTCFailure,
  explainUpexFailure,
  fetchPreviousSessionCandles,
  allCandlesThroughLevel,
  classifyCandlesVsLevel,
  type CandleBodyLevelMatch,
  formatPD15MBelowTCFailureNote,
  formatQualifyCandle,
  formatUpexFailureNote,
  getConsolidateABc,
  getConsolidateAPivot,
  getConsolidateBPivot,
  getPD15MBelowTCFailureNote,
  getPrevious15MACeiling,
  getPrevious15MAExtremeLow,
  getPrevious15MBFloor,
  getPrevious15MBExtremeHigh,
  previousUpexSessionStartUtcMs,
  upexSessionStartUtcMs,
  findPD15MBelowTCPass,
  findPreviousConsolidateAPass,
  passesInsideR1S1Filter,
  classifyVolCByCandle1Rule,
  passesVolAFilter,
  findWickReachingLevel,
  findFloorReferenceCandle,
  explainFloorRuleFailure,
  type FloorRuleFailureBreakdown,
  findPivotReferenceCandle,
  findPivotFloorReferenceCandle,
  completedInsideSessionCandles,
  passesVolBFilter,
  pickExclusiveConsolidateSide,
  countConsolidateZoneCandles,
  explainInsideR1S1Failure,
  formatInsideR1S1FailureNote,
  cprRelation,
} from "@/lib/15MCandleCheck";
import { passesPattern, computeInnerLevelPattern, INNER_LEVEL_PATTERN_KEYS, normalizeViewDirection, getChartUrl, openChartInNewTab, renderCPRSizeBadge, type ViewDirection } from "./ScreenerUtils";
import { pivotcategories } from "@/lib/ViewsSidebar";
import {
  buildViewTree,
  VIEWS,
  getView,
  getViewCreatedAt,
  getViewUpdatedAt,
  getSessionViewsVersion,
  subscribeSessionViews,
  sortViewsByCreatedAt,
  ALL_GAP_BADGES,
  CANDLE_CHECK_OPTIONS,
  PP_CANDLE_CHECK_OPTIONS,
  splitCandleCheck,
  joinCandleCheck,
  PREV_CPR_SIZE_OPTIONS,
  TODAY_CPR_SIZE_OPTIONS,
  joinCPRSize,
  normalizeCPRSizeKey,
  patternSegmentForViewCode,
  parseComposedViewKey,
  ENTRY_OPTIONS,
  STOPLOSS_OPTIONS,
  type ViewTreeNode,
  type ViewDef,
} from "@/lib/views";
import { setPendingWorkflowCommand } from "@/lib/pendingWorkflowCommand";
import { LEVEL_KEYS, type LevelCheckCondition, type LevelKey } from "./SRLadderDiff";
import { isMicroTinyOrMiniCPRSize } from "@/lib/views/cprSizes";
import { chartRecordMatchesView, getUnassignedChartLinks } from "@/lib/chartLinkView";
import {
  getAllChartLinkRecords,
  getChartLinkDiagnostics,
  updateChartLinkViewKey,
  backfillChartLinkViewKeys,
  type StoredChartLinkRecord,
} from "@/lib/chartLinks";
import {
  runPatternCensus,
  OUTER_PATTERNS_CATEGORY_KEY,
  OUTER_PATTERNS_CATEGORY_LABEL,
  INNER_PATTERNS_CATEGORY_KEY,
  INNER_PATTERNS_CATEGORY_LABEL,
  VIEWS_CATEGORY_KEY,
  VIEWS_CATEGORY_LABEL,
  NESTED_COMPOUND_CATEGORY_KEYS,
  BacktestSource,
  PatternCensusRow,
  CategoryComboRow,
  CategoryMatchRow,
  UnclassifiedPatternMatch,
  reconstructCPRForDate,
  editBacktestView,
  resolveGradingPatternKey,
} from "@/lib/backtest";
import { analyzeCPR, type CPRLevels, type OHLC } from "@/lib/cpr";
import { getSymbolCategoryCaption } from "@/lib/rowCategory";
import { classifyExclusiveCandleLabel, exclusiveCandleLabelColor } from "@/lib/candleExclusiveBadges";

type SymbolCategoryCaption = NonNullable<ReturnType<typeof getSymbolCategoryCaption>>;

// The Category filter's options come straight from ViewsSidebar's own
// `pivotcategories` — the same list/labels/icons the left-nav sidebar renders —
// so this dropdown can never drift out of sync with what the sidebar shows.
// Two of its entries aren't real top-level categories in views.ts's tree,
// so they're excluded here (selecting either would just show "No patterns
// found", since no PatternCensusRow's categoryKey ever equals them):
//   - "equal-cpr": nested under the "touch" category in views.ts, not a
//     top-level category of its own (ViewsSidebar surfaces it in the nav
//     as if it were, as a UI-only convenience).
//   - "copyViews": ViewsSidebar's own flat nav bucket for auto-generated
//     Copy View / Create View entries — never existed in views.ts at all.
const NON_CENSUS_CATEGORY_IDS = new Set(["equal-cpr", "copyViews"]);

interface CategoryOption {
  id: string;
  label: string;
  subtitle?: string;
  icon?: ElementType;
}

// TOP 15 GAINERS / LOSERS are top-level categories in views.ts (order 0 and 1,
// i.e. ahead of LEVEL ABOVE) but aren't in ViewsSidebar's `pivotcategories`,
// so they're added here by hand and placed first, matching views.ts.
const TOP_MOVER_OPTIONS: CategoryOption[] = [
  { id: "top15gainers", label: "TOP 15 GAINERS", subtitle: "Highest day-over-day % change, top 15 per date", icon: Flame },
  { id: "top15losers", label: "TOP 15 LOSERS", subtitle: "Lowest day-over-day % change, bottom 15 per date", icon: Snowflake },
];
const TOP_MOVER_IDS = new Set(TOP_MOVER_OPTIONS.map((o) => o.id));

// OUTER PATTERNS — not a category in views.ts or the sidebar: a synthetic
// panel (see OUTER_PATTERNS_CATEGORY_KEY in backtest.ts) listing the band
// patterns the Screener's Pattern column shows as second-row badges
// (L2U4, EU2L4, CU3L3, ...), each counted straight from its CPRResult flag.
// Placed last, after the sidebar's own categories.
const OUTER_PATTERNS_OPTION: CategoryOption = {
  id: OUTER_PATTERNS_CATEGORY_KEY,
  label: OUTER_PATTERNS_CATEGORY_LABEL,
  subtitle:
    "Today-vs-prev band patterns shown as the 2nd badge in the Pattern column (L2U4, EU2L4, CU3L3, …). A row can match several.",
  icon: Target,
};

// INNER PATTERNS — the other synthetic panel: the PivotPattern badge in row 2
// of the Pattern column (C-A-C-AA, A-A-AA-AA, ...), i.e. today's
// RRSS-HHLL-RRHH-SSLL combo as a single key. Counted with ScreenerUtils'
// own computeInnerLevelPattern, so it always agrees with the badge.
const INNER_PATTERNS_OPTION: CategoryOption = {
  id: INNER_PATTERNS_CATEGORY_KEY,
  label: INNER_PATTERNS_CATEGORY_LABEL,
  subtitle:
    "RRSS-HHLL-RRHH-SSLL combos shown as the 2nd-row PivotPattern badge in the Pattern column (C-A-C-AA, A-A-AA-AA, …). A row matches at most one.",
  icon: Crosshair,
};

// VIEWS — a third synthetic panel: EVERY kind:"view" leaf in views.ts's
// tree, flattened into one flat list regardless of which real category
// it's nested under (see VIEWS_CATEGORY_KEY in backtest.ts). Each view's
// own count is the same one it contributes to its real category, so this
// panel is a different lens on the same data, not new matches — kept out
// of the summed total below via OVERLAPPING_CATEGORY_IDS, same reasoning
// as OUTER PATTERNS/TOP 15 GAINERS/LOSERS.
const VIEWS_OPTION: CategoryOption = {
  id: VIEWS_CATEGORY_KEY,
  label: VIEWS_CATEGORY_LABEL,
  subtitle:
    "Every named View across every category, in one flat list (8AM:APHS1A-FAU4:4AM, 9AM:pPALPApH-FAU4:2PM, …). Bullish views in green, bearish in rose.",
  icon: Eye,
};

const CHARTS_CATEGORY_KEY = "charts";
const CHARTS_OPTION: CategoryOption = {
  id: CHARTS_CATEGORY_KEY,
  label: "Charts",
  subtitle: "Saved chart links from Firebase, including symbol, date, exchange, and view.",
  icon: BarChart3,
};

const SIGNALS_CATEGORY_KEY = "signals";
const SIGNALS_OPTION: CategoryOption = {
  id: SIGNALS_CATEGORY_KEY,
  label: "Signals",
  subtitle: "All Views with pattern code and saved chart-link cameras.",
  icon: Target,
};

const PREVIOUS_DAY_CATEGORY_KEY = "previous-day";
const PREVIOUS_DAY_OPTION: CategoryOption = {
  id: PREVIOUS_DAY_CATEGORY_KEY,
  label: "CANDLES",
  subtitle: "Why P-CONSOLIDATE-A / P-CONSOLIDATE-B failed (or passed) on the previous 15m session for one symbol + date.",
  icon: Search,
};

// The three synthetic panels are flat lists with no nesting.
const FLAT_LIST_IDS = new Set([OUTER_PATTERNS_CATEGORY_KEY, INNER_PATTERNS_CATEGORY_KEY]);

// Handed to runPatternCensus so it can count INNER PATTERNS (backtest.ts
// can't import ScreenerUtils itself).
const INNER_PATTERNS_CONFIG = { keys: INNER_LEVEL_PATTERN_KEYS as readonly string[], compute: computeInnerLevelPattern };

const CATEGORY_FILTER_OPTIONS: CategoryOption[] = [
  ...TOP_MOVER_OPTIONS,
  ...pivotcategories.filter((c) => !NON_CENSUS_CATEGORY_IDS.has(c.id)),
  OUTER_PATTERNS_OPTION,
  INNER_PATTERNS_OPTION,
  VIEWS_OPTION,
  CHARTS_OPTION,
  SIGNALS_OPTION,
  PREVIOUS_DAY_OPTION,
];

// Categories whose matches OVERLAP the others (a TOP 15 mover, a row with
// an outer / inner pattern, or a view — also sits in LEVEL ABOVE / TOUCH /
// …), so they're left out of the summed "distinct matches" total unless
// one is selected on its own.
const OVERLAPPING_CATEGORY_IDS = new Set([...TOP_MOVER_IDS, ...FLAT_LIST_IDS, VIEWS_CATEGORY_KEY]);

// Panel order = dropdown order = sidebar order. Any category key the census
// returns that isn't listed above sorts after these.
const CATEGORY_ORDER = new Map(CATEGORY_FILTER_OPTIONS.map((c, i) => [c.id, i] as const));
const CATEGORY_META = new Map(CATEGORY_FILTER_OPTIONS.map((c) => [c.id, c] as const));

// ---------------------------------------------------------------------
// Tree shape. runPatternCensus returns a flat list of (category, pattern)
// rows; the nesting (pattern -> subpattern -> view) lives in views.ts's
// parentKey tree, the same tree the Backtest dropdown renders. This walks
// that tree once so each row can be shown in dropdown order, indented by
// how deep it sits (pattern = level 1, subpattern = level 2, view = 3+).
// ---------------------------------------------------------------------
interface TreeMeta {
  depth: number;
  kind: "pattern" | "view";
  index: number; // depth-first position, i.e. dropdown order
}

function buildTreeMeta(): { scoped: Map<string, TreeMeta>; byKey: Map<string, TreeMeta> } {
  const scoped = new Map<string, TreeMeta>();
  // Same info, keyed by the bare pattern key alone (ViewDef.key is unique
  // across the whole tree — see its doc comment in views.ts). Used as a
  // fallback for the VIEWS synthetic category's rows, which are re-parented
  // under VIEWS_CATEGORY_KEY rather than their real category, so `scoped`
  // (built from each real category's own walk) never has an entry keyed
  // under VIEWS_CATEGORY_KEY.
  const byKey = new Map<string, TreeMeta>();
  let index = 0;
  for (const cat of buildViewTree()) {
    const walk = (nodes: ViewTreeNode[], depth: number) => {
      for (const n of nodes) {
        if (n.kind === "pattern" || n.kind === "view") {
          const k = `${cat.key}::${n.key}`;
          if (!scoped.has(k)) {
            const m = { depth, kind: n.kind, index: index++ };
            scoped.set(k, m);
            if (!byKey.has(n.key)) byKey.set(n.key, m);
          }
        }
        if (n.children && n.children.length > 0) walk(n.children, depth + 1);
      }
    };
    walk(cat.children, 1);
  }
  return { scoped, byKey };
}

function buildTreeSignature(): string {
  return JSON.stringify(VIEWS.map(({ key, parentKey, kind }) => [key, parentKey, kind]));
}

// --- Small UTC date helpers (all dates here are UTC ISO strings) ---
// Same helpers/behaviour as BacktestPanel's DateField, so both panels'
// calendars look and behave identically.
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
function formatDisplay(iso: string): string {
  return fromISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

// Shared look for every control in the filter bar (matches SignalDesk's
// search / filter inputs).
const CONTROL_LABEL = "block text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-400 mb-1";
const CONTROL_BOX =
  "rounded-lg border border-[#22354a] bg-[#151e2c] text-sm text-slate-100 transition hover:border-slate-500 focus:outline-none focus:border-teal-500/60 focus:ring-1 focus:ring-teal-500/40";


/**
 * Custom category menu — replaces native <select>, which on dark UIs often
 * opens a blank white OS popup (especially Chrome/Edge) where option text is
 * invisible or the list fails to paint. This menu is fully styled, scrollable,
 * and closes on outside click / Escape.
 */
function CategoryPicker({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (next: string) => void;
  options: CategoryOption[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const currentLabel =
    value === ""
      ? "All categories"
      : options.find((o) => o.id === value)?.label ?? value;

  const items: { id: string; label: string }[] = [
    { id: "", label: "All categories" },
    ...options.map((o) => ({ id: o.id, label: o.label })),
  ];

  return (
    <div className="relative" ref={ref}>
      <Layers className="pointer-events-none absolute left-2.5 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-teal-400" />
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${CONTROL_BOX} flex min-w-[190px] items-center gap-2 py-1.5 pl-8 pr-7 text-left border-teal-500/50`}
      >
        <span className="flex-1 truncate text-sm text-slate-100">{currentLabel}</span>
        <ChevronDown
          className={`pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute left-0 top-[calc(100%+4px)] z-50 max-h-72 min-w-full overflow-y-auto rounded-lg border border-[#2a3a52] bg-[#0f1724] py-1 shadow-xl shadow-black/50"
        >
          {items.map((item) => {
            const selected = item.id === value;
            return (
              <li key={item.id || "all"}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(item.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center px-3 py-1.5 text-left text-sm transition-colors ${
                    selected
                      ? "bg-teal-500/20 text-teal-200"
                      : "text-slate-200 hover:bg-[#1a2436] hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}


/**
 * Calendar-based replacement for the native <input type="date">, ported
 * from BacktestPanel's "Entry Date (UTC)" DateField so Pattern Statistics'
 * Start/End date pickers look and behave identically (Yesterday / 7d ago /
 * 30d ago quick-picks, clamped to min/max, above a month grid).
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
  const [viewMonth, setViewMonth] = useState(() =>
    startOfMonthUTC(value ? fromISO(value) : new Date())
  );
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (open) {
      const base = value ? fromISO(value) : new Date();
      setViewMonth(startOfMonthUTC(base));
    }
  }, [open, value]);

  const today = new Date();
  const todayISO = toISO(today);
  const quickPicks = [
    { label: "Any", iso: "" },
    { label: "Yesterday", iso: toISO(addDaysUTC(today, -1)) },
    { label: "7d ago", iso: toISO(addDaysUTC(today, -7)) },
    { label: "30d ago", iso: toISO(addDaysUTC(today, -30)) },
  ].filter((q) => q.iso === "" || ((!max || q.iso <= max) && (!min || q.iso >= min)));

  const firstWeekday = startOfMonthUTC(viewMonth).getUTCDay();
  const totalDays = daysInMonthUTC(viewMonth);
  const cells: (string | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => toISO(new Date(Date.UTC(viewMonth.getUTCFullYear(), viewMonth.getUTCMonth(), i + 1)))),
  ];

  return (
    <div ref={ref} className="relative">
      <label className={CONTROL_LABEL}>{label}</label>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`${CONTROL_BOX} flex items-center gap-2 px-2.5 py-1.5`}
      >
        <CalendarIcon className="h-3.5 w-3.5 text-teal-400" />
        <span>{value ? formatDisplay(value) : "Any date"}</span>
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-[260px] rounded-lg border border-[#22354a] bg-[#0f1724] p-2 shadow-xl shadow-black/50">
          {quickPicks.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5 border-b border-[#1e2d3d] pb-2">
              {quickPicks.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => {
                    onChange(q.iso);
                    setOpen(false);
                  }}
                  className={`rounded-full px-2 py-1 text-[11px] ${
                    value === q.iso
                      ? "bg-teal-500/20 text-teal-300"
                      : "bg-[#151e2c] text-slate-400 hover:text-white"
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          )}
          <div className="mb-1.5 flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => setViewMonth((m) => new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() - 1, 1)))}
              className="p-1 text-slate-400 hover:text-white"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs text-slate-100">
              {viewMonth.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}
            </span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1)))}
              className="p-1 text-slate-400 hover:text-white"
              aria-label="Next month"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <span key={i} className="py-1 text-[9px] text-slate-500">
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
                  className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] ${
                    isSelected
                      ? "bg-teal-500 font-medium text-black"
                      : disabled
                      ? "cursor-not-allowed text-slate-700"
                      : isToday
                      ? "border border-teal-500/50 text-teal-300 hover:bg-[#151e2c]"
                      : "text-slate-300 hover:bg-[#151e2c]"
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

/** One pattern / subpattern / view line in a category card. */
interface StatRow {
  patternKey: string;
  patternLabel: string;
  count: number;
  depth: number; // 1 = pattern, 2 = subpattern, 3+ = view (and deeper)
  kind: "pattern" | "view";
  order: number; // dropdown (depth-first) order
  // Only ever set for kind:"view" rows — see PatternCensusRow.direction in
  // backtest.ts. Passed through normalizeViewDirection (ScreenerUtils.tsx)
  // before use, same normalization the rest of the app applies.
  direction?: "Up" | "Down";
}

/** One category's patterns grouped together, with the category's own total (sum of its patterns' counts). */
interface CategoryGroup {
  categoryKey: string;
  categoryLabel: string;
  total: number;
  patterns: StatRow[];
  // Distinct (symbol, date) rows that passed only this category's own base
  // condition — comparable directly to the left-nav sidebar's per-category
  // count. See CategoryMatchRow in backtest.ts for why this differs from
  // `total` above (which sums every nested pattern/subpattern's count and
  // so double-counts any symbol matching more than one of them).
  distinctCount: number;
  // TEMPORARY DEBUG ADDITION — every distinct raw HHLL/RRHH/SSLL combo
  // observed among rows that passed this category's base condition,
  // highest-count-first. See CategoryComboRow in backtest.ts.
  combos: CategoryComboRow[];
}

// Left indent per nesting level, in px. Spacing only — no arrows or dots —
// so a subpattern reads as "inside" its pattern and a view as "inside" its
// subpattern at a glance.
const INDENT_PX = 18;

/**
 * CategoryBox — one category's card, styled to match SignalDesk's signal
 * boxes: dark rounded-xl card, icon tile + title header with the count at
 * the end, hover lift, and a colored border (emerald once the category has
 * matched anything, dashed/muted only when the category itself matched
 * nothing — the same "candidate for CONFIRMED EMPTY" signal this page was
 * built to surface). The body lists every pattern in the category in the
 * same order as the Backtest dropdown, indented by depth, each with its own
 * live count and a faint bar showing its share of the category's busiest row.
 */
/** Text color for a matched row with a direction set — light green for
    bullish Views, rose for bearish. Falls back to the depth-based styling
    below when the row has no direction (patterns/subpatterns never do). */
function directionTextClass(direction: ViewDirection | null): string | null {
  if (direction === "Up") return "text-green-300";
  if (direction === "Down") return "text-rose-300";
  return null;
}

/**
 * How many of a Pattern's (or Subpattern's) own matches aren't accounted for
 * by any of its immediate children in the tree — e.g. Pattern "A-A-AA-AA"
 * matched 228 rows, but its 8 Subpatterns below it only add up to 196, so
 * 32 rows matched the Pattern yet don't fall under any of its listed
 * Subpatterns. Same idea one level down: a Subpattern's count vs. the sum
 * of the named Views nested under it.
 *
 * `patterns` is a single category's rows in dropdown (depth-first) order —
 * see CategoryGroup.patterns — so a row's immediate children are exactly
 * the contiguous run of rows right after it whose depth is exactly one
 * more than its own, stopping at the first row back at (or above) its own
 * depth. Returns 0 when the row has no children at all in the tree (there's
 * nothing to compare against) or when its children already add up to its
 * full count.
 */
function missingChildCount(patterns: StatRow[], index: number): number {
  const row = patterns[index];
  const childDepth = row.depth + 1;
  let sum = 0;
  let hasChildren = false;
  for (let j = index + 1; j < patterns.length; j++) {
    const next = patterns[j];
    if (next.depth <= row.depth) break;
    if (next.depth === childDepth) {
      sum += next.count;
      hasChildren = true;
    }
  }
  return hasChildren ? Math.max(0, row.count - sum) : 0;
}

/**
 * Whether a Pattern (depth 1) row has any immediate Subpattern (depth 2)
 * children listed under it in the tree at all, regardless of their counts.
 * A Pattern with none defined for it in views.ts can never be "fully
 * covered" no matter what its own count is — see isFullyCoveredPattern.
 */
function hasChildPatterns(patterns: StatRow[], index: number): boolean {
  const row = patterns[index];
  const childDepth = row.depth + 1;
  for (let j = index + 1; j < patterns.length; j++) {
    const next = patterns[j];
    if (next.depth <= row.depth) break;
    if (next.depth === childDepth) return true;
  }
  return false;
}

/**
 * A top-level Pattern's count badge is shown in green only when its
 * Subpatterns fully account for it: it has at least one Subpattern listed
 * under it in the tree, AND their counts add up to its own total (no
 * unclassified remainder). Otherwise — no Subpatterns defined at all, or
 * some of its matches aren't covered by any of them — it's shown in red
 * instead, same red for both cases.
 */
function isFullyCoveredPattern(patterns: StatRow[], index: number): boolean {
  return hasChildPatterns(patterns, index) && missingChildCount(patterns, index) === 0;
}

/**
 * Suggested subpattern key for an unclassified row, in the same shape as the
 * real keys in views.ts: the row's own RRSS-HHLL-RRHH-SSLL compound plus its
 * outer band flag — "C-C-BB-AA-CL4U3", "B-A-C-C-EU4L4", ... Falls back to
 * the old `${patternKey}-${flag}` only if the row had no full compound.
 */
function suggestedKeyFor(patternKey: string, u: UnclassifiedPatternMatch): string {
  return `${u.combo ?? patternKey}-${u.flag}`;
}


const UP_TARGETS = ["PH", "R1", "R2", "R3", "R4", "PR4"];
const DOWN_TARGETS = ["PL", "S1", "S2", "S3", "S4", "PS4"];

function statsTargetFromLabel(label: string | undefined, direction: "Up" | "Down" | undefined): string {
  const pr = label?.trim().match(/^(PR4|PS4)\b/)?.[1];
  if (pr) return pr;
  const pv = label?.trim().match(/^(PH|PL)\b/)?.[1];
  if (pv) return pv;
  const m = label?.match(/[RLS]\d/)?.[0];
  if (m) return m.startsWith("L") ? m.replace("L", "S") : m;
  return direction === "Down" ? "S4" : "R4";
}

function encodeBase64Json(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

/** Right-hand editor: Statistics → VIEWS row click. */

function statsLevelLabel(key: LevelKey): string {
  if (key === "prevHigh") return "PH";
  if (key === "prevLow") return "PL";
  if (key === "pivot") return "PV";
  return String(key).toUpperCase();
}

/** Static ladder lines from View levelCheckDefs (no live CPR — rule text only). */
function formatLevelCheckDefLine(
  cond: LevelCheckCondition,
  prefixes?: { subject?: string; band?: string },
): string {
  const sp = prefixes?.subject ?? "";
  const bp = prefixes?.band ?? "";
  const self = statsLevelLabel(cond.key);
  const a = statsLevelLabel(cond.bandKeys[0]);
  const b = statsLevelLabel(cond.bandKeys[1]);
  // Order band labels to match ladder rank when possible
  const order = LEVEL_KEYS as readonly string[];
  const ia = order.indexOf(cond.bandKeys[0]);
  const ib = order.indexOf(cond.bandKeys[1]);
  const low = ia <= ib ? a : b;
  const high = ia <= ib ? b : a;
  return `${sp}${self} IN ${bp}${low} & ${bp}${high}`;
}

function StatsLevelCheckDefsList({
  title,
  conditions,
  prefixes,
  required,
}: {
  title: string;
  conditions?: LevelCheckCondition[];
  prefixes?: { subject?: string; band?: string };
  required: boolean;
}) {
  if (!conditions || conditions.length === 0) {
    return (
      <div className="min-w-[10rem]">
        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{title}</p>
        <p className="text-[10px] text-slate-500">LevelCheck undefined</p>
      </div>
    );
  }
  return (
    <div className="min-w-[10rem]">
      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {title}
        {required ? (
          <span className="ml-1 font-semibold text-emerald-400">· required</span>
        ) : (
          <span className="ml-1 font-normal text-slate-500">· optional</span>
        )}
      </p>
      <div className="max-h-48 space-y-0.5 overflow-y-auto pr-1 [scrollbar-width:thin]">
        {conditions.map((c) => (
          <div key={`${c.subject}-${c.key}-${c.bandKeys.join("-")}`} className="text-[10px] font-mono leading-tight text-slate-400">
            {formatLevelCheckDefLine(c, prefixes)}
            {required ? (
              <CheckCircle2 className="ml-1 inline-block h-3 w-3 align-[-2px] text-emerald-500/70" />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function StatsEditViewPanel({ viewKey, onClose }: { viewKey: string; onClose: () => void }) {
  const activeTarget = getView(viewKey) ?? VIEWS.find((v) => v.key === viewKey);
  const gradingKey = useMemo(
    () => (activeTarget ? resolveGradingPatternKey(activeTarget, activeTarget.key) : ""),
    [activeTarget],
  );

  const [direction, setDirection] = useState<"Up" | "Down">(activeTarget?.direction ?? "Up");
  const [entry, setEntry] = useState(() => {
    const raw = activeTarget?.entryLabel?.split(" ")[0];
    return ENTRY_OPTIONS.includes(raw ?? "") ? raw! : activeTarget?.direction === "Down" ? "BC" : "TC";
  });
  const [target, setTarget] = useState(() =>
    statsTargetFromLabel(activeTarget?.targetLabel, activeTarget?.direction),
  );
  const [stoploss, setStoploss] = useState(() => {
    const raw = activeTarget?.stoplossLabel?.split(" ")[0];
    return (STOPLOSS_OPTIONS as readonly string[]).includes(raw ?? "")
      ? raw!
      : activeTarget?.direction === "Up"
        ? "S1"
        : "R1";
  });
  const [label, setLabel] = useState(activeTarget?.label ?? "");
  const [candleCheck, setCandleCheck] = useState(() => {
    if (!activeTarget) return "";
    const pk = parseComposedViewKey(activeTarget.key);
    return activeTarget.candleCheck ?? pk.candleCheck ?? "";
  });
  const [prevCPRSize, setPrevCPRSize] = useState(() => {
    if (!activeTarget) return "";
    const pk = parseComposedViewKey(activeTarget.key);
    return normalizeCPRSizeKey(activeTarget.prevCPRSize ?? pk.prevCPRSize) ?? "";
  });
  const [todayCPRSize, setTodayCPRSize] = useState(() => {
    if (!activeTarget) return "";
    const pk = parseComposedViewKey(activeTarget.key);
    return normalizeCPRSizeKey(activeTarget.todayCPRSize ?? pk.todayCPRSize) ?? "";
  });
  const [gapBadge, setGapBadge] = useState(() => {
    if (!activeTarget) return "";
    return parseComposedViewKey(activeTarget.key).gapBadge ?? "";
  });
  const [requireFullMatch, setRequireFullMatch] = useState(() => activeTarget?.requireFullMatch === true);
  const [requirePrevFullMatch, setRequirePrevFullMatch] = useState(
    () => activeTarget?.requirePrevFullMatch === true,
  );
  const [carryT1, setCarryT1] = useState(() => activeTarget?.carryT1 === true);
  const [error, setError] = useState("");
  const [command, setCommand] = useState<string | null>(null);

  useEffect(() => {
    if (!activeTarget) return;
    setDirection(activeTarget.direction ?? "Up");
    const rawE = activeTarget.entryLabel?.split(" ")[0];
    setEntry(ENTRY_OPTIONS.includes(rawE ?? "") ? rawE! : activeTarget.direction === "Down" ? "BC" : "TC");
    setTarget(statsTargetFromLabel(activeTarget.targetLabel, activeTarget.direction));
    const rawS = activeTarget.stoplossLabel?.split(" ")[0];
    setStoploss(
      (STOPLOSS_OPTIONS as readonly string[]).includes(rawS ?? "")
        ? rawS!
        : activeTarget.direction === "Up"
          ? "S1"
          : "R1",
    );
    setLabel(activeTarget.label);
    const pk = parseComposedViewKey(activeTarget.key);
    setCandleCheck(activeTarget.candleCheck ?? pk.candleCheck ?? "");
    setPrevCPRSize(normalizeCPRSizeKey(activeTarget.prevCPRSize ?? pk.prevCPRSize) ?? "");
    setTodayCPRSize(normalizeCPRSizeKey(activeTarget.todayCPRSize ?? pk.todayCPRSize) ?? "");
    setGapBadge(pk.gapBadge ?? "");
    setRequireFullMatch(activeTarget.requireFullMatch === true);
    setRequirePrevFullMatch(activeTarget.requirePrevFullMatch === true);
    setCarryT1(activeTarget.carryT1 === true);
    setError("");
    setCommand(null);
  }, [viewKey, activeTarget]);

  const composedKey = useMemo(() => {
    const trimmedGapBadge = gapBadge.trim();
    const trimmedCandleCheck = candleCheck.trim();
    const joinedSize = joinCPRSize(prevCPRSize, todayCPRSize);
    return [
      entry,
      trimmedCandleCheck || undefined,
      joinedSize || undefined,
      patternSegmentForViewCode(gradingKey) || undefined,
      trimmedGapBadge || undefined,
      target,
    ]
      .filter(Boolean)
      .join("-");
  }, [entry, candleCheck, prevCPRSize, todayCPRSize, gradingKey, gapBadge, target]);

  if (!activeTarget || activeTarget.kind !== "view") {
    return (
      <div className="w-full max-w-md shrink-0 rounded-xl border border-dashed border-[#2a3a4f] bg-[#0c131f] p-4 text-sm text-slate-400">
        Select a named View from the list to edit it here.
      </div>
    );
  }

  // Function declarations are hoisted, so the guard above does not narrow
  // `activeTarget` inside handleSave; capture the narrowed view in a const.
  const editView = activeTarget;

  function handleSave() {
    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      setError("View label cannot be empty.");
      return;
    }
    const trimmedCandleCheck = candleCheck.trim();
    const trimmedPrevSize = prevCPRSize.trim();
    const trimmedTodaySize = todayCPRSize.trim();
    const derived = editView.levelCheckDefs;
    const prevDerived = requirePrevFullMatch ? editView.prevLevelCheckDefs : undefined;

    const res = editBacktestView(
      editView.key,
      composedKey,
      trimmedLabel,
      direction,
      target,
      entry,
      gradingKey,
      gapBadge,
      derived,
      trimmedCandleCheck,
      stoploss,
      requireFullMatch,
      trimmedPrevSize || undefined,
      trimmedTodaySize || undefined,
      prevDerived,
      requirePrevFullMatch,
      carryT1,
    );
    if (!res.ok) {
      setError(
        res.reason === "duplicate-key"
          ? `A View with key "${composedKey}" already exists.`
          : res.reason === "invalid-target"
            ? `"${target}" isn't a valid target for ${direction === "Up" ? "an Up" : "a Down"} View.`
            : res.reason === "invalid-gap-badge"
              ? `"${gapBadge}" isn't a known Gap Badge.`
              : res.reason === "invalid-candle-check"
                ? `"${trimmedCandleCheck}" isn't a known Candle Check.`
                : res.reason === "invalid-entry"
                  ? `"${entry}" isn't a valid Entry.`
                  : "Couldn't update this View — it may have been renamed or removed.",
      );
      return;
    }
    const b64 = derived ? encodeBase64Json(derived) : "";
    const prevB64 = prevDerived ? encodeBase64Json(prevDerived) : "";
    const q = (s: string) => `"${s.replace(/"/g, "")}"`;
    const finalKey = res.updated?.key ?? composedKey;
    const createdAt = res.updated?.createdAt ?? getViewCreatedAt(editView) ?? new Date().toISOString();
    const cmd = `gh workflow run editcopy-view.yml --repo krivengokul/Crypto-CPR-Screener -f sourceKey=${q(editView.key)} -f newKey=${q(finalKey)} -f newLabel=${q(trimmedLabel)} -f createdAt=${q(createdAt)} -f isEdit=true -f direction=${q(direction)} -f entry=${q(entry)} -f stoploss=${q(stoploss)} -f target=${q(target)} -f attachKey=${q(gradingKey)}${trimmedCandleCheck ? ` -f candleCheck=${q(trimmedCandleCheck)}` : ""}${gapBadge ? ` -f gapBadge=${q(gapBadge)}` : ""}${trimmedPrevSize ? ` -f prevCPRSize=${q(trimmedPrevSize)}` : ""}${trimmedTodaySize ? ` -f todayCPRSize=${q(trimmedTodaySize)}` : ""} -f requireFullMatch=${requireFullMatch ? "true" : "false"}${b64 ? ` -f levelCheckDefs=${b64}` : ""} -f requirePrevFullMatch=${requirePrevFullMatch ? "true" : "false"}${prevB64 ? ` -f prevLevelCheckDefs=${prevB64}` : ""} -f carryT1=${carryT1 ? "true" : "false"}`;
    setCommand(cmd);
    setPendingWorkflowCommand({ title: "View update is ready to save", command: cmd }, () => onClose());
  }

  const selectCls =
    "flex-1 min-w-0 bg-[#0c131f] border border-cyan-500/40 rounded-md px-2 py-1.5 text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50";

  return (
    <div className="w-full max-w-md shrink-0 sticky top-2 flex flex-col gap-2 rounded-xl border border-cyan-500/40 bg-[#0f1724] p-3 shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">Edit View</p>
          <p className="truncate text-sm font-bold text-white" title={activeTarget.label}>
            {activeTarget.label}
          </p>
          <p className="truncate font-mono text-[10px] text-slate-500" title={activeTarget.key}>
            {activeTarget.key}
          </p>
        </div>
        <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-[#151e2c] hover:text-white" title="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="text-[10px] text-slate-500">Pattern {gradingKey || "—"} · 13/13 defs kept as stored (no symbol row).</p>
      <input
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        disabled={!!command}
        placeholder="View name"
        className="w-full rounded-md border border-cyan-500/40 bg-[#0c131f] px-2 py-1.5 text-[12px] text-white focus:outline-none focus:ring-1 focus:ring-cyan-500 disabled:opacity-50"
      />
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
          className={selectCls}
        >
          <option value="Up">Up</option>
          <option value="Down">Down</option>
        </select>
        <select value={entry} onChange={(e) => setEntry(e.target.value)} disabled={!!command} className={selectCls}>
          {ENTRY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>Entry {opt}</option>
          ))}
        </select>
        <select value={target} onChange={(e) => setTarget(e.target.value)} disabled={!!command} className={selectCls}>
          {(direction === "Up" ? UP_TARGETS : DOWN_TARGETS).map((t) => (
            <option key={t} value={t}>Target {t}</option>
          ))}
        </select>
      </div>
      <div className="flex gap-1.5">
        <select
          value={splitCandleCheck(candleCheck).pp}
          onChange={(e) => setCandleCheck(joinCandleCheck(e.target.value, splitCandleCheck(candleCheck).p))}
          disabled={!!command}
          className={selectCls}
        >
          {PP_CANDLE_CHECK_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <select
          value={splitCandleCheck(candleCheck).p}
          onChange={(e) => setCandleCheck(joinCandleCheck(splitCandleCheck(candleCheck).pp, e.target.value))}
          disabled={!!command}
          className={selectCls}
        >
          {CANDLE_CHECK_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>
      <div className="flex gap-1.5">
        <select value={stoploss} onChange={(e) => setStoploss(e.target.value)} disabled={!!command} className={selectCls}>
          {STOPLOSS_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>SL {opt}</option>
          ))}
        </select>
        <select value={gapBadge} onChange={(e) => setGapBadge(e.target.value)} disabled={!!command} className={selectCls}>
          <option value="">Any Gap</option>
          {ALL_GAP_BADGES.map((badge) => (
            <option key={badge} value={badge}>{badge}</option>
          ))}
        </select>
      </div>
      <div className="flex gap-1.5">
        <select value={prevCPRSize} onChange={(e) => setPrevCPRSize(e.target.value)} disabled={!!command} className={selectCls}>
          {PREV_CPR_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <select value={todayCPRSize} onChange={(e) => setTodayCPRSize(e.target.value)} disabled={!!command} className={selectCls}>
          {TODAY_CPR_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value || "none"} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>
      <p className="truncate font-mono text-[10px] text-slate-500" title={composedKey}>Key → {composedKey}</p>
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={requireFullMatch} onChange={(e) => setRequireFullMatch(e.target.checked)} disabled={!!command} className="rounded border-slate-600" />
          13/13 MATCH
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={requirePrevFullMatch} onChange={(e) => setRequirePrevFullMatch(e.target.checked)} disabled={!!command} className="rounded border-slate-600" />
          P-13/13 MATCH
        </label>
        <label
          className="inline-flex cursor-pointer items-center gap-1.5"
          title="Carry ACTIVE trades & Ready matches past 05:30 IST into T+1, and grade Backtest across D + D+1."
        >
          <input type="checkbox" checked={carryT1} onChange={(e) => setCarryT1(e.target.checked)} disabled={!!command} className="rounded border-slate-600" />
          Carry T+1
        </label>
      </div>

      {/* Same rule lines as SRLadder Level Check (defs only — no live symbol CPR) */}
      <div className="mt-1 flex flex-row flex-wrap gap-x-6 gap-y-2 border-t border-[#1e2d3d] pt-2">
        <StatsLevelCheckDefsList
          title="13/13 MATCHING"
          conditions={activeTarget.levelCheckDefs}
          required={requireFullMatch}
        />
        <StatsLevelCheckDefsList
          title="P-13/13 MATCHING"
          conditions={activeTarget.prevLevelCheckDefs}
          prefixes={{ subject: "P-", band: "PP-" }}
          required={requirePrevFullMatch}
        />
      </div>

      {error && <p className="text-[11px] text-rose-400">{error}</p>}
      {command && <p className="text-[11px] text-emerald-400">Workflow command queued — run it from the prompt to persist.</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="rounded-md px-2.5 py-1.5 text-[11px] text-slate-400 hover:bg-[#151e2c] hover:text-white">
          Cancel
        </button>
        {!command && (
          <button type="button" onClick={handleSave} className="rounded-md bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/30">
            Save View
          </button>
        )}
      </div>
    </div>
  );
}

function CategoryBox({
  group,
  unclassified,
}: {
  group: CategoryGroup;
  unclassified: Record<string, UnclassifiedPatternMatch[]> | null;
}) {
  const [expandedMissingKey, setExpandedMissingKey] = useState<string | null>(null);
  const [selectedViewKey, setSelectedViewKey] = useState<string | null>(null);
  // "Empty" means the category itself matched nothing. It used to key off
  // `group.total` (the sum of nested pattern counts), so a category like
  // BELOW LEVEL4 — which does have matching symbols, but none that land in
  // one of its listed patterns — got the dashed grey "empty" styling.
  const isEmpty = group.distinctCount === 0 && group.total === 0;
  const meta = CATEGORY_META.get(group.categoryKey);
  const Icon = meta?.icon ?? Layers;
  const maxCount = group.patterns.reduce((m, p) => Math.max(m, p.count), 0);
  const matchedPatterns = group.patterns.filter((p) => p.count > 0).length;
  const isViewsList = group.categoryKey === VIEWS_CATEGORY_KEY;
  // OUTER / INNER PATTERNS are flat lists of short keys with no nesting, so
  // they're laid out as a grid of compact tiles (in a full-width card)
  // instead of one very tall column.
  const isFlat = FLAT_LIST_IDS.has(group.categoryKey);

  return (
    <article
      className={[
        "relative flex flex-col overflow-hidden rounded-xl border bg-[#0f1724] p-4 shadow-lg transition-all hover:-translate-y-0.5",
        isFlat || isViewsList ? "md:col-span-2 xl:col-span-3" : "",
        isEmpty
          ? "border-dashed border-[#2a3a4f] hover:border-slate-500"
          : "border-emerald-500/40 hover:border-emerald-400/70 hover:shadow-emerald-950/40",
      ].join(" ")}
    >
      {/* Accent line across the top edge */}
      {!isEmpty && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-400/70 via-teal-400/30 to-transparent" />
      )}

      <div className="mb-3 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={[
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border",
              isEmpty
                ? "border-[#22354a] bg-[#151e2c] text-slate-500"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
            ].join(" ")}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold tracking-wide text-white">{group.categoryLabel}</h3>
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              {group.patterns.length} pattern{group.patterns.length === 1 ? "" : "s"}
              {group.patterns.length > 0 && (
                <span className="text-slate-500">
                  {" · "}
                  {matchedPatterns} matched
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end">
          {/* Headline = distinct (symbol, date) rows that pass the category's
              own base condition — the same number the left-nav sidebar shows
              (e.g. "LEVEL ABOVE (169)"). */}
          <p className={["font-mono text-2xl font-bold leading-none", isEmpty ? "text-slate-500" : "text-white"].join(" ")}>
            {group.distinctCount}
          </p>
          <span className="mt-1 font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-400">matched</span>
          {/* Sum of every nested pattern's count. A symbol that fits several
              patterns is counted once per pattern here, so this can exceed
              the headline; kept as a secondary number for reference. */}
          {group.total > 0 && group.total !== group.distinctCount && (
            <p
              className="mt-1 font-mono text-[11px] text-slate-500"
              title="Sum of the pattern counts below. A symbol matching several patterns is counted once per pattern."
            >
              {group.total} pattern hits
            </p>
          )}
        </div>
      </div>

      {meta?.subtitle && (
        <p className="mb-3 line-clamp-2 text-[11px] leading-snug text-slate-500" title={meta.subtitle}>
          {meta.subtitle}
        </p>
      )}

      {group.patterns.length > 0 && isFlat ? (
        <div className="grid grid-cols-3 gap-1.5 border-t border-[#1e2d3d] pt-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
          {group.patterns.map((p) => (
            <div
              key={p.patternKey}
              className={[
                "flex items-center justify-between gap-2 rounded-md border px-2 py-1",
                p.count > 0
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : "border-[#1e2d3d] bg-[#0c131f]",
              ].join(" ")}
              title={`${p.patternLabel}: ${p.count}`}
            >
              <span
                className={[
                  "truncate font-mono text-xs",
                  p.count > 0 ? "font-semibold text-white" : "text-white",
                ].join(" ")}
              >
                {p.patternLabel}
              </span>
              <span
                className={[
                  "shrink-0 font-mono text-[10px] font-bold",
                  p.count > 0 ? "text-emerald-300" : "text-slate-600",
                ].join(" ")}
              >
                {p.count}
              </span>
            </div>
          ))}
        </div>
      ) : group.patterns.length > 0 ? (
        <div
          className={
            isViewsList
              ? "flex flex-col gap-3 border-t border-[#1e2d3d] pt-2 lg:flex-row lg:items-start"
              : undefined
          }
        >
        <div
          className={[
            "max-h-[30rem] space-y-px overflow-y-auto [scrollbar-color:#2a3a4f_transparent] [scrollbar-width:thin]",
            isViewsList ? "min-w-0 flex-1 lg:max-h-[36rem]" : "border-t border-[#1e2d3d] pt-2",
          ].join(" ")}
        >
          {group.patterns.map((p, i) => {
            const pct = maxCount > 0 ? Math.max(p.count > 0 ? 4 : 0, Math.round((p.count / maxCount) * 100)) : 0;
            const isTop = p.depth === 1;
            // Compound patterns one level down inside grouped categories
            // (TOUCH -> OutCPR -> A-B-E-E) get the same missing-subpattern
            // tracking as top-level patterns, but only when they actually
            // have Subpatterns listed under them.
            const isTracked =
              isTop ||
              (NESTED_COMPOUND_CATEGORY_KEYS.has(group.categoryKey) &&
                p.depth === 2 &&
                hasChildPatterns(group.patterns, i));
            const dirClass = p.count > 0 ? directionTextClass(normalizeViewDirection(p.direction)) : null;
            const scopedKey = `${group.categoryKey}::${p.patternKey}`;
            const unclass = isViewsList ? undefined : unclassified?.[scopedKey];
            // Use the census's direct unmatched-child count so overlapping
            // child conditions cannot inflate or understate the remainder.
            const missing = isTracked && !isViewsList
              ? unclassified
                ? unclass?.reduce((sum, item) => sum + item.count, 0) ?? 0
                : missingChildCount(group.patterns, i)
              : 0;
            const hasChildren = isTracked && !isViewsList ? hasChildPatterns(group.patterns, i) : false;
            const isFullyCovered = !isViewsList && isTracked ? hasChildren && missing === 0 : true;
            const isUncovered = isTracked && p.count > 0 && !isFullyCovered;
            const isExpanded = expandedMissingKey === scopedKey;
            const breakdownTooltip = !hasChildren
              ? `${p.count} total. No Subpatterns are defined under this pattern yet.`
              : unclass && unclass.length > 0
              ? `${p.count} total, only ${p.count - missing} accounted for by subpatterns below.\n\n${missing} unclassified breakdown:\n${unclass.map((u) => `• ${suggestedKeyFor(p.patternKey, u)}: ${u.count}`).join("\n")}\n\nClick to view breakdown & copy suggested keys`
              : `${p.count} total, only ${p.count - missing} accounted for by its Subpatterns below — ${missing} unclassified`;

            return (
              <div key={`${i}-${p.patternKey}`}>
                <div
                  role={isViewsList && p.kind === "view" ? "button" : undefined}
                  tabIndex={isViewsList && p.kind === "view" ? 0 : undefined}
                  onClick={
                    isViewsList && p.kind === "view"
                      ? () => setSelectedViewKey((k) => (k === p.patternKey ? null : p.patternKey))
                      : undefined
                  }
                  onKeyDown={
                    isViewsList && p.kind === "view"
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedViewKey((k) => (k === p.patternKey ? null : p.patternKey));
                          }
                        }
                      : undefined
                  }
                  className={[
                    "group/row relative flex items-center justify-between gap-3 rounded-md py-1 pr-1.5 hover:bg-[#151e2c]",
                    isViewsList && p.kind === "view" ? "cursor-pointer" : "",
                    isViewsList && selectedViewKey === p.patternKey ? "bg-cyan-500/10 ring-1 ring-cyan-500/40" : "",
                  ].join(" ")}
                  style={{ paddingLeft: 6 + (p.depth - 1) * INDENT_PX }}
                  title={
                    isViewsList && p.kind === "view"
                      ? `Click to edit "${p.patternLabel}"`
                      : p.patternLabel
                  }
                >
                  {/* Share-of-busiest-row bar, drawn behind the text */}
                  {pct > 0 && (
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 rounded-md bg-emerald-500/[0.07]"
                      style={{ width: `${pct}%` }}
                    />
                  )}
                  <span
                    className={[
                      "relative min-w-0 truncate font-mono text-xs",
                      p.kind === "view" && dirClass
                        ? [dirClass, "font-medium"].join(" ")
                        : p.kind === "view"
                        ? "text-slate-100"
                        : ["text-white", isTop ? "font-semibold" : "font-medium"].join(" "),
                    ].join(" ")}
                  >
                    {isViewsList ? (
                      <span className="flex min-w-0 flex-col gap-0">
                        <span className="truncate">{p.patternLabel}</span>
                        <span className="truncate font-mono text-[10px] font-normal text-slate-400">
                          {p.patternKey}
                        </span>
                      </span>
                    ) : (
                      p.patternLabel
                    )}
                  </span>
                  <span className="relative flex shrink-0 items-center gap-1">
                    {isUncovered ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedMissingKey(isExpanded ? null : scopedKey);
                        }}
                        className={[
                          "shrink-0 rounded-full border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-300 transition cursor-pointer hover:bg-rose-500/25",
                          isExpanded ? "ring-1 ring-rose-400" : "",
                        ].join(" ")}
                        title={breakdownTooltip}
                      >
                        {p.count}
                      </button>
                    ) : (
                      <span
                        className={[
                          "shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold",
                          isViewsList
                            ? p.count > 0
                              ? "border-[#223347] bg-[#182333] text-white"
                              : "border-[#223347] bg-[#182333] text-slate-500"
                            : p.count > 0
                            ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                            : "border-[#223347] bg-[#182333] text-slate-500",
                        ].join(" ")}
                        title={isTracked && !isViewsList ? breakdownTooltip : undefined}
                      >
                        {p.count}
                      </span>
                    )}
                  </span>
                </div>
                {isExpanded && (
                  <div className="mx-2 my-1.5 rounded-lg border border-rose-500/30 bg-[#121c2b] p-2.5 shadow-md">
                    {unclass && unclass.length > 0 ? (
                      <>
                        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-rose-300">
                          <span>Missing Subpatterns ({missing} unclassified rows):</span>
                          <span className="text-[10px] text-slate-400 font-normal">Click a chip to copy key</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {unclass.map((u) => {
                            const suggestedKey = suggestedKeyFor(p.patternKey, u);
                            return (
                              <button
                                key={suggestedKey}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigator.clipboard.writeText(suggestedKey);
                                }}
                                title={`Click to copy "${suggestedKey}"`}
                                className="group/chip flex items-center gap-1.5 rounded-md border border-[#22354a] bg-[#162234] px-2 py-1 font-mono text-[11px] text-slate-200 transition hover:border-teal-500/60 hover:bg-[#1e2f47]"
                              >
                                <span className="font-semibold text-slate-100">{suggestedKey}</span>
                                <span className="rounded bg-rose-500/20 px-1 py-0.2 text-[10px] font-bold text-rose-300">
                                  {u.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <p className="text-[11px] text-slate-400">
                        {hasChildren
                          ? "No unclassified breakdown available for this pattern."
                          : "No Subpatterns are defined under this pattern yet."}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {isViewsList && selectedViewKey && (
          <StatsEditViewPanel viewKey={selectedViewKey} onClose={() => setSelectedViewKey(null)} />
        )}
        {isViewsList && !selectedViewKey && (
          <div className="hidden w-full max-w-md shrink-0 rounded-xl border border-dashed border-[#2a3a4f] bg-[#0c131f] p-4 text-[11px] text-slate-500 lg:block">
            Click a View in the list to edit name, direction, entry, target, SL, gap, sizes, and 13/13 flags. Save queues the same gh workflow as Backtest Edit View.
          </div>
        )}
        </div>
      ) : (
        <div className="border-t border-[#1e2d3d] pt-3 text-center text-[11px] text-slate-500">
          No nested patterns in this category
        </div>
      )}

      {/* TEMPORARY DEBUG ADDITION — every raw HHLL/RRHH/SSLL combo actually
          observed under this category's base condition, so the "of the NxN
          naive combinations only these are reachable" claims scattered
          through ScreenerUtils.tsx's BACKTEST_PATTERN_MATCHERS comments can
          be checked directly against live data. Collapsed by default so it
          doesn't crowd the card; remove this block (and
          CategoryGroup.combos / runPatternCensus's combos output) once no
          longer needed. */}
      {group.combos.length > 0 && (
        <details className="group mt-3 border-t border-dashed border-[#2a3a4f] pt-2">
          <summary className="flex cursor-pointer select-none list-none items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate-400 hover:text-slate-200">
            <span>
              RRSS / HHLL / RRHH / SSLL combos ({group.combos.length})
            </span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-1.5 max-h-48 space-y-0.5 overflow-y-auto [scrollbar-color:#2a3a4f_transparent] [scrollbar-width:thin]">
            {group.combos.map((c) => (
              <div key={c.combo} className="flex items-center justify-between gap-3 rounded-md px-1.5 py-0.5 text-xs">
                <span className="truncate font-mono text-[11px] text-slate-400">{c.combo}</span>
                <span className="shrink-0 rounded-full border border-[#223347] bg-[#182333] px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-400">
                  {c.count}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
    </article>
  );
}

/** Small stat chip for the header, same look as SignalDesk's quick-stat badges. */
function StatChip({
  icon: Icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: ElementType;
  label: string;
  value: number;
  tone?: "neutral" | "emerald" | "amber";
}) {
  const tones = {
    neutral: { border: "border-[#1e2d3d]", text: "text-slate-400", value: "text-white", icon: "text-slate-400" },
    emerald: { border: "border-emerald-500/30", text: "text-emerald-400", value: "text-emerald-400", icon: "text-emerald-400" },
    amber: { border: "border-amber-500/30", text: "text-amber-400", value: "text-amber-400", icon: "text-amber-400" },
  }[tone];
  return (
    <div className={`flex items-center gap-2 rounded-lg border bg-[#131b26] px-3 py-1.5 ${tones.border}`}>
      <Icon className={`h-3.5 w-3.5 ${tones.icon}`} />
      <span className={`text-[11px] font-medium ${tones.text}`}>{label}:</span>
      <span className={`font-mono text-sm font-bold ${tones.value}`}>{value}</span>
    </div>
  );
}

function parseChartRowKey(rowKey: string) {
  const legacySeparator = rowKey.lastIndexOf("::");
  const normalizedKey = legacySeparator >= 0 ? rowKey.slice(legacySeparator + 2) : rowKey;
  const dateMatch = normalizedKey.match(/-(\d{4}-\d{2}-\d{2})$/);
  const sourceAndSymbol = dateMatch ? normalizedKey.slice(0, -11) : normalizedKey;
  const separator = sourceAndSymbol.indexOf("-");

  return {
    exchange: separator >= 0 ? sourceAndSymbol.slice(0, separator) : "",
    symbol: separator >= 0 ? sourceAndSymbol.slice(separator + 1) : sourceAndSymbol,
    date: dateMatch?.[1] ?? "",
  };
}

function formatChartSavedAt(savedAt: string): string {
  if (!savedAt) return "—";
  const date = new Date(savedAt);
  return Number.isNaN(date.getTime()) ? savedAt : date.toLocaleString();
}

function getChartViewName(viewKey: string): string {
  if (!viewKey) return "—";
  const view = VIEWS.find((v) => v.key === viewKey);
  if (view?.label) return view.label;
  // Category / synthetic keys (Top 15, Charts, etc.)
  const cat = CATEGORY_META.get(viewKey);
  if (cat?.label) return cat.label;
  // Breadcrumb path "parent»child" — show last segment label if known
  const sep = viewKey.includes("»") ? "»" : viewKey.includes("/") ? "/" : null;
  if (sep) {
    const leaf = viewKey.split(sep).pop()?.trim() || "";
    if (leaf) {
      const leafView = VIEWS.find((v) => v.key === leaf);
      if (leafView?.label) return leafView.label;
      const leafCat = CATEGORY_META.get(leaf);
      if (leafCat?.label) return leafCat.label;
    }
  }
  return viewKey;
}

function ChartLinksSection({
  records,
  loading,
  error,
  onRefresh,
  exchangeFilter,
  startDate,
  endDate,
  onClearFilters,
}: {
  records: StoredChartLinkRecord[] | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  exchangeFilter: BacktestSource | "all";
  startDate: string;
  endDate: string;
  onClearFilters?: () => void;
}) {
  const [assigningKey, setAssigningKey] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [symbolSearch, setSymbolSearch] = useState("");
  const [viewNameSearch, setViewNameSearch] = useState("");
  const normalizedSymbolSearch = symbolSearch.trim().toLowerCase();
  const normalizedViewNameSearch = viewNameSearch.trim().toLowerCase();
  const filteredRecords = useMemo(
    () =>
      (records ?? []).filter((record) => {
        const details = parseChartRowKey(record.rowKey);
        const symbol = details.symbol.toLowerCase();
        const viewName = getChartViewName(record.viewKey).toLowerCase();
        // Prefer trade date from rowKey; fall back to savedAt (YYYY-MM-DD).
        // Empty start/end = no date filter (show all).
        const effectiveDate =
          details.date ||
          (record.savedAt && /^\d{4}-\d{2}-\d{2}/.test(record.savedAt)
            ? record.savedAt.slice(0, 10)
            : "");
        const dateMatches =
          !startDate && !endDate
            ? true
            : !effectiveDate
              ? true // keep undated links visible
              : (!startDate || effectiveDate >= startDate) &&
                (!endDate || effectiveDate <= endDate);
        return (
          (exchangeFilter === "all" || !details.exchange || details.exchange === exchangeFilter) &&
          dateMatches &&
          (!normalizedSymbolSearch || symbol.includes(normalizedSymbolSearch)) &&
          (!normalizedViewNameSearch || viewName.includes(normalizedViewNameSearch))
        );
      }),
    [records, exchangeFilter, startDate, endDate, normalizedSymbolSearch, normalizedViewNameSearch]
  );

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Saved chart links{records ? ` (${records.length})` : ""}
          </p>
          <p className="mt-1 text-xs text-slate-500">Chart links stored in Firebase for this browser</p>
          {records && (
            <p className="mt-1 text-xs text-slate-500">
              Showing {filteredRecords.length} of {records.length} saved links
            </p>
          )}
        </div>
                  <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || recovering}
              onClick={async () => {
                setRecovering(true);
                try {
                  // Allow backfill to run again even if it ran once already
                  try {
                    localStorage.removeItem("cpr_chart_links_viewkey_backfill_v1");
                  } catch {}
                  await backfillChartLinkViewKeys({ force: true });
                } finally {
                  setRecovering(false);
                  onRefresh();
                }
              }}
              className="flex items-center gap-2 rounded-lg border border-[#22354a] bg-[#151e2c] px-3 py-1.5 text-xs text-slate-200 transition hover:border-teal-500/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              title="Re-scan Firebase for legacy viewKey::rowKey docs and fill missing VIEW NAME fields"
            >
              {(recovering || loading) ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Recover names
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-[#22354a] bg-[#151e2c] px-3 py-1.5 text-xs text-slate-200 transition hover:border-teal-500/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
      </div>

      {!!records?.length && (
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className={CONTROL_LABEL}>Symbol</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-teal-400" />
              <input
                type="search"
                aria-label="Search chart links by symbol"
                placeholder="Search symbol"
                value={symbolSearch}
                onChange={(event) => setSymbolSearch(event.target.value)}
                className={`${CONTROL_BOX} w-full py-1.5 pl-8 pr-3`}
              />
            </div>
          </label>
          <label className="block">
            <span className={CONTROL_LABEL}>View name</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-teal-400" />
              <input
                type="search"
                aria-label="Search chart links by view name"
                placeholder="Search view name"
                value={viewNameSearch}
                onChange={(event) => setViewNameSearch(event.target.value)}
                className={`${CONTROL_BOX} w-full py-1.5 pl-8 pr-3`}
              />
            </div>
          </label>
        </div>
      )}

      {error && (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex min-h-48 items-center justify-center gap-2 rounded-xl border border-[#1e2d3d] bg-[#0c131f] text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-teal-400" />
          Loading saved charts…
        </div>
      ) : !error && filteredRecords.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-[#22354a] bg-[#0c131f]">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead className="border-b border-[#22354a] bg-[#121b28] font-mono uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2.5">Symbol</th>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">View name</th>
                <th className="px-3 py-2.5">Saved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2d3d]">
              {filteredRecords.map((record) => {
                const details = parseChartRowKey(record.rowKey);
                const viewName = getChartViewName(record.viewKey);
                const viewCode = (record.viewKey || "").trim();
                const sourceId = (details.exchange || "binance") as "binance" | "delta" | "coindcx";
                const liveChartUrl = details.symbol
                  ? getChartUrl(details.symbol, sourceId === "coindcx" ? "binance" : sourceId)
                  : "";

                return (
                  <tr key={record.id} className="transition hover:bg-[#151e2c]/70">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        {/* Snapshot camera — before symbol */}
                        <button
                          type="button"
                          title={`TradingView Snapshot Attached\n${record.url}${record.savedAt ? `\nSaved: ${new Date(record.savedAt).toLocaleDateString()}` : ""}\nClick to open (hard reload)`}
                          onClick={() => openChartInNewTab(record.url)}
                          className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded border border-sky-500/40 bg-sky-500/20 text-sky-400 shadow-sm shadow-sky-950/40 transition-all hover:border-sky-300 hover:bg-sky-500/35 hover:text-sky-200"
                        >
                          <Camera className="h-2.5 w-2.5" />
                        </button>
                        <span className="font-mono font-semibold text-white">{details.symbol || "—"}</span>
                        {/* Live TradingView chart — after symbol */}
                        {liveChartUrl ? (
                          <button
                            type="button"
                            title="Open live TradingView chart"
                            onClick={() => openChartInNewTab(liveChartUrl)}
                            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border border-teal-500/40 bg-teal-500/15 text-teal-400 transition-all hover:border-teal-300 hover:bg-teal-500/30 hover:text-teal-200"
                          >
                            <ExternalLink className="h-2.5 w-2.5" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-300">{details.date || "—"}</td>
                    <td className="max-w-[320px] px-3 py-2.5 text-slate-300">
                      {(() => {
                        const known =
                          !!record.viewKey &&
                          VIEWS.some((v) => v.key === record.viewKey);
                        if (known) {
                          return (
                            <div className="min-w-0" title={`${viewName}${viewCode ? ` (${viewCode})` : ""}`}>
                              <span className="block truncate text-slate-200">{viewName}</span>
                              {viewCode && viewCode !== viewName ? (
                                <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-500">
                                  {viewCode}
                                </span>
                              ) : null}
                            </div>
                          );
                        }
                        return (
                          <div className="min-w-0 space-y-1">
                            {viewCode ? (
                              <span className="block truncate font-mono text-[10px] text-slate-500" title={viewCode}>
                                {viewCode}
                              </span>
                            ) : null}
                            <select
                              className="w-full max-w-[240px] rounded border border-[#22354a] bg-[#151e2c] px-1.5 py-1 text-[11px] text-slate-200"
                              defaultValue=""
                              disabled={assigningKey === record.rowKey}
                              title={
                                record.viewKey
                                  ? `Saved under old key "${record.viewKey}" (view was renamed). Pick the current view.`
                                  : "This chart was saved without a view. Pick one to store it."
                              }
                              onChange={async (e) => {
                                const vk = e.target.value;
                                if (!vk) return;
                                setAssigningKey(record.rowKey);
                                const ok = await updateChartLinkViewKey(record.rowKey, vk);
                                setAssigningKey(null);
                                if (ok) onRefresh();
                              }}
                            >
                              <option value="">
                                {record.viewKey
                                  ? `Reassign (was: ${record.viewKey.slice(0, 28)}${record.viewKey.length > 28 ? "…" : ""})…`
                                  : "Assign view…"}
                              </option>
                              {VIEWS.filter((v) => v.kind === "view").map((v) => (
                                <option key={v.key} value={v.key}>
                                  {v.label || v.key}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-400">{formatChartSavedAt(record.savedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : !error && records?.length ? (
        <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-[#1e2d3d] text-slate-400">
          <Search className="mb-2 h-8 w-8 text-slate-600" />
          <p className="text-sm font-medium">No charts match these filters</p>
          <button
            type="button"
            onClick={() => {
              setSymbolSearch("");
              setViewNameSearch("");
              onClearFilters?.();
            }}
            className="mt-2 text-xs text-teal-300 hover:text-teal-200"
          >
            Clear all filters
          </button>
        </div>
      ) : !error ? (
        <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-[#1e2d3d] text-slate-400">
          <BarChart3 className="mb-2 h-8 w-8 text-slate-600" />
          <p className="text-sm font-medium">No saved charts found</p>
          <p className="mt-1 text-xs text-slate-500">Chart links you save from a chart row will appear here.</p>
        </div>
      ) : null}
    </section>
  );
}

/**
 * Pattern Statistics — a standalone page (not nested inside BacktestPanel)
 * that answers one question: "of every pattern in the Backtest dropdown, how
 * many real historical rows actually match it?" Runs runPatternCensus
 * (backtest.ts) once over the chosen date range/source and groups every
 * (category, pattern) result into one box per category — SignalDesk-style
 * cards, category name + total in the header, every pattern's live count
 * in the body, laid out as the same tree the Backtest dropdown shows — so
 * empty or near-empty patterns (candidates for the same "CONFIRMED EMPTY"
 * treatment as RRSSA-COA, RRSSB-EBB, etc.) are obvious at a glance, grouped
 * by the category they actually live under.
 */

type PrevDayCheckBlock = {
  pass: boolean | null;
  label: string;
  detail: string;
  /**
   * Band checks only (INSIDE-R1S1 / PP-VOLATILE-R1S1), set when the check failed:
   * the first candle that broke out of the band and which side(s) it broke.
   */
  failCandleNumber?: number | null;
  failSide?: "ceiling" | "floor" | "both" | null;
  failHigh?: number | null;
  failLow?: number | null;
};

const CPR_RELATION_LABEL = {
  inside: "INCPR (inside)",
  "overlap-above": "Overlap-Above",
  "overlap-below": "Overlap-Below",
  none: "no INCPR/overlap",
} as const;

/**
 * Plain-words explanation of which day's BC/TC/Pivot a CON/MOM check used, driven
 * by the same cprRelation() the filters use. `cur` is the checked day's CPR,
 * `base` the day before it. CON-A/MOM-A read the Pivot of the BC-side source
 * (Pivot floor); CON-B/MOM-B read the Pivot of the TC-side source
 * (Pivot-Ceiling reference).
 */

/** Pattern / parent code for a View (e.g. E-B-RA-BB-EL3U3). */
function getViewPatternCode(view: ViewDef): string {
  let curr = view.parentKey;
  while (curr) {
    const parent = getView(curr) ?? VIEWS.find((v) => v.key === curr);
    if (!parent) return curr;
    if (parent.kind === "view") {
      curr = parent.parentKey;
      continue;
    }
    // Prefer concrete pattern/subpattern keys over broad categories.
    if (parent.kind === "pattern" || parent.kind === "category") {
      return parent.label || parent.key;
    }
    return parent.label || parent.key;
  }
  return view.parentKey || "—";
}

function SignalChartLinks({ charts }: { charts: StoredChartLinkRecord[] }) {
  if (charts.length === 0) return <span className="text-slate-600">—</span>;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {charts.map((record) => {
        const details = parseChartRowKey(record.rowKey);
        const rawDate =
          details.date ||
          (record.savedAt && /^\d{4}-\d{2}-\d{2}/.test(record.savedAt)
            ? record.savedAt.slice(0, 10)
            : "");
        const dateLabel = (() => {
          const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(rawDate);
          if (!match) return rawDate;
          const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][
            Number(match[2]) - 1
          ];
          return month ? `${month} ${match[3]}, ${match[1].slice(2)}` : rawDate;
        })();
        const tip = [
          details.symbol || record.rowKey,
          details.date,
          record.savedAt ? `Saved ${formatChartSavedAt(record.savedAt)}` : "",
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <button
            key={`${record.rowKey}-${record.url}`}
            type="button"
            title={tip}
            onClick={() => openChartInNewTab(record.url)}
            className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/20 px-1.5 py-0.5 text-sky-400 shadow-sm shadow-sky-950/40 transition-all hover:border-sky-300 hover:bg-sky-500/35 hover:text-sky-200"
          >
            <Camera className="h-2.5 w-2.5 shrink-0" />
            <span className="flex flex-col items-start text-left">
              <span className="max-w-[96px] truncate font-mono text-[9px] leading-tight text-sky-100/90">
                {(details.symbol || "chart").replace(/USDT$/i, "")}
              </span>
              {dateLabel ? (
                <span className="font-mono text-[8px] leading-tight text-sky-100/90">{dateLabel}</span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function SignalsSection({
  chartRecords,
  loading,
  error,
  onRefresh,
}: {
  chartRecords: StoredChartLinkRecord[] | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}) {
  const [sortMode, setSortMode] = useState<"pattern" | "createdAt">("createdAt");
  const [createdAtDirection, setCreatedAtDirection] = useState<"asc" | "desc">("desc");
  const [sessionViewsVersion, setSessionViewsVersion] = useState(getSessionViewsVersion);
  const [viewSearch, setViewSearch] = useState("");
  const [patternSearch, setPatternSearch] = useState("");
  /** Patterns in this set are collapsed. Empty = all groups expanded (default). */
  const [collapsedPatterns, setCollapsedPatterns] = useState<Set<string>>(() => new Set());
  const normalizedView = viewSearch.trim().toLowerCase();
  const normalizedPattern = patternSearch.trim().toLowerCase();
  useEffect(
    () => subscribeSessionViews(() => setSessionViewsVersion(getSessionViewsVersion())),
    [],
  );
  const allViews = useMemo(
    () => VIEWS.filter((view) => view.kind === "view"),
    [sessionViewsVersion],
  );
  const otherCharts = useMemo(() => {
    const records = getUnassignedChartLinks(chartRecords ?? [], allViews);
    return records.sort((a, b) => {
      const aTime = Date.parse(a.savedAt);
      const bTime = Date.parse(b.savedAt);
      const aValid = Number.isFinite(aTime);
      const bValid = Number.isFinite(bTime);
      if (aValid && bValid && aTime !== bTime) {
        return createdAtDirection === "asc" ? aTime - bTime : bTime - aTime;
      }
      if (aValid !== bValid) return aValid ? -1 : 1;
      return a.rowKey.localeCompare(b.rowKey);
    });
  }, [chartRecords, allViews, createdAtDirection]);

  const signalRows = useMemo(() => {
    const records = chartRecords ?? [];
    return allViews
      .map((view) => {
        const pattern = getViewPatternCode(view);
        const charts = records.filter((record) => chartRecordMatchesView(record, view));
        return { view, pattern, charts };
      })
      .filter((row) => {
        if (normalizedView) {
          const hay = `${row.view.key} ${row.view.label}`.toLowerCase();
          if (!hay.includes(normalizedView)) return false;
        }
        if (normalizedPattern) {
          if (!row.pattern.toLowerCase().includes(normalizedPattern)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const pc = a.pattern.localeCompare(b.pattern);
        if (pc !== 0) return pc;
        return a.view.key.localeCompare(b.view.key);
      });
  }, [chartRecords, allViews, normalizedView, normalizedPattern]);

  const patternGroups = useMemo(() => {
    const map = new Map<string, typeof signalRows>();
    for (const row of signalRows) {
      const list = map.get(row.pattern);
      if (list) list.push(row);
      else map.set(row.pattern, [row]);
    }
    return Array.from(map.entries()).map(([pattern, rows]) => ({
      pattern,
      rows,
      chartCount: rows.reduce((n, r) => n + r.charts.length, 0),
    }));
  }, [signalRows]);
  const createdDateRows = useMemo(
    () => sortViewsByCreatedAt(signalRows, createdAtDirection),
    [signalRows, createdAtDirection],
  );

  const allPatternKeys = useMemo(() => patternGroups.map((group) => group.pattern), [patternGroups]);

  function togglePattern(pattern: string) {
    setCollapsedPatterns((prev) => {
      const next = new Set(prev);
      if (next.has(pattern)) next.delete(pattern);
      else next.add(pattern);
      return next;
    });
  }

  function expandAll() {
    setCollapsedPatterns(new Set());
  }

  function collapseAll() {
    setCollapsedPatterns(new Set(allPatternKeys));
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">
            {sortMode === "pattern"
              ? `Signals (${signalRows.length} views · ${patternGroups.length} patterns${otherCharts.length ? ` · ${otherCharts.length} other charts` : ""})`
              : `Signals (${signalRows.length} views${otherCharts.length ? ` · ${otherCharts.length} other charts` : ""})`}
          </h2>
          <p className="text-[11px] text-slate-500">
            {sortMode === "pattern"
              ? "Grouped by pattern · all groups expanded by default · camera = saved chart link"
              : `Flat View list · created date ${createdAtDirection === "asc" ? "oldest first" : "newest first"}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center rounded-md border border-[#22354a] bg-[#0c131f] p-0.5">
            {([
              ["pattern", "Group by pattern"],
              ["createdAt", "Created date"],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={sortMode === mode}
                onClick={() => setSortMode(mode)}
                className={`rounded px-2 py-1 text-[11px] ${
                  sortMode === mode
                    ? "bg-teal-500/20 text-teal-200"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {sortMode === "createdAt" ? (
            <div className="flex items-center rounded-md border border-[#22354a] bg-[#0c131f] p-0.5">
              {([
                ["asc", "Oldest first"],
                ["desc", "Newest first"],
              ] as const).map(([direction, label]) => (
                <button
                  key={direction}
                  type="button"
                  aria-pressed={createdAtDirection === direction}
                  onClick={() => setCreatedAtDirection(direction)}
                  className={`rounded px-2 py-1 text-[11px] ${
                    createdAtDirection === direction
                      ? "bg-teal-500/20 text-teal-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={expandAll}
                className="rounded-md border border-[#22354a] bg-[#151e2c] px-2 py-1 text-[11px] text-slate-300 hover:border-teal-500/40 hover:text-teal-200"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="rounded-md border border-[#22354a] bg-[#151e2c] px-2 py-1 text-[11px] text-slate-300 hover:border-teal-500/40 hover:text-teal-200"
              >
                Collapse all
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#22354a] bg-[#151e2c] px-2.5 py-1 text-[11px] text-slate-300 hover:border-teal-500/40 hover:text-teal-200 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            Refresh charts
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <label className="min-w-[180px] flex-1">
          <span className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">View code</span>
          <input
            value={viewSearch}
            onChange={(e) => setViewSearch(e.target.value)}
            placeholder="Search view key / name"
            className="w-full rounded-md border border-[#22354a] bg-[#0c131f] px-2 py-1.5 text-[12px] text-slate-200 placeholder:text-slate-600 focus:border-teal-500/50 focus:outline-none"
          />
        </label>
        <label className="min-w-[160px] flex-1">
          <span className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">Pattern</span>
          <input
            value={patternSearch}
            onChange={(e) => setPatternSearch(e.target.value)}
            placeholder="Search pattern group"
            className="w-full rounded-md border border-[#22354a] bg-[#0c131f] px-2 py-1.5 text-[12px] text-slate-200 placeholder:text-slate-600 focus:border-teal-500/50 focus:outline-none"
          />
        </label>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>
      )}

      {chartRecords && (() => {
        const d = getChartLinkDiagnostics();
        const matched = chartRecords.length - otherCharts.length;
        const problem = d.usingOfflineUid
          ? `Cloud sync is using an offline ID (Firebase anonymous sign-in failed: ${d.authError || "no error reported"}), so saved cloud chart links can't be loaded. Fix the cause, then click Refresh charts.`
          : d.cloudError
            ? `Could not read chart links from Firestore: ${d.cloudError}`
            : d.cloudCount === 0 && chartRecords.length === 0
              ? "No saved chart links were found for this browser. Links are stored per browser, so a different browser, device or site address won't see them."
              : "";
        return (
          <div
            className={`rounded-md border px-3 py-1.5 text-[11px] ${
              problem
                ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                : "border-[#22354a] bg-[#0c131f] text-slate-400"
            }`}
          >
            {problem ? `${problem} ` : ""}
            <span className="font-mono text-slate-500">
              {chartRecords.length} chart links loaded (cloud {d.cloudCount} · this browser {d.localCount}) ·{" "}
              {matched} matched to a View · {otherCharts.length} unassigned
            </span>
          </div>
        );
      })()}

      {loading && !chartRecords ? (
        <div className="flex flex-1 items-center justify-center text-slate-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-teal-400" />
          Loading chart links…
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-[#1b263b]">
          <table className="w-full min-w-[720px] border-collapse text-left text-[12px]">
            {sortMode === "createdAt" ? (
              <>
                <thead className="sticky top-0 z-10 bg-[#0d1422] text-[10px] uppercase tracking-wider text-slate-500">
                  <tr className="border-b border-[#1b263b]">
                    <th className="px-3 py-2 font-semibold">Pattern / View code</th>
                    <th className="w-[180px] px-3 py-2 font-semibold">View created</th>
                    <th className="px-3 py-2 font-semibold">Chart</th>
                  </tr>
                </thead>
                <tbody>
                  {createdDateRows.length === 0 && otherCharts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-8 text-center text-slate-500">
                        No Views or unassigned charts match the current filters.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {createdDateRows.map(({ view, pattern, charts }) => {
                        const createdAt = getViewCreatedAt(view);
                        const parsedCreatedAt = createdAt ? Date.parse(createdAt) : Number.NaN;
                        const updatedAt = getViewUpdatedAt(view);
                        const parsedUpdatedAt = updatedAt ? Date.parse(updatedAt) : Number.NaN;
                        return (
                          <tr key={view.key} className="border-b border-[#151e2c] hover:bg-[#0f1624]/90">
                            <td className="max-w-[420px] px-3 py-2 align-top">
                              <span className="block truncate font-mono text-[10px] text-fuchsia-300/90">
                                {pattern}
                              </span>
                              <div className="min-w-0" title={view.key}>
                                <span className="block truncate font-medium text-slate-100">
                                  {view.label || view.key}
                                </span>
                                <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-500">
                                  {view.key}
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-2 align-top font-mono text-[11px] text-slate-400">
                              <div>
                                {Number.isFinite(parsedCreatedAt)
                                  ? formatChartSavedAt(new Date(parsedCreatedAt).toISOString())
                                  : "Unavailable"}
                              </div>
                              {Number.isFinite(parsedUpdatedAt) ? (
                                <div className="mt-0.5 text-[10px] text-slate-500">
                                  Updated:{" "}
                                  {formatChartSavedAt(new Date(parsedUpdatedAt).toISOString())}
                                </div>
                              ) : null}
                            </td>
                            <td className="px-3 py-2 align-top">
                              <SignalChartLinks charts={charts} />
                            </td>
                          </tr>
                        );
                      })}
                      {otherCharts.length > 0 && (
                        <>
                          <tr className="border-b border-[#1b263b] bg-[#121a28]">
                            <td className="px-3 py-2 font-mono text-[12px] font-semibold text-fuchsia-300/95">
                              Others
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-400">—</td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                              {otherCharts.length} chart{otherCharts.length === 1 ? "" : "s"}
                            </td>
                          </tr>
                          {otherCharts.map((record) => {
                            const details = parseChartRowKey(record.rowKey);
                            return (
                              <tr
                                key={`other-${record.id}`}
                                className="border-b border-[#151e2c] hover:bg-[#0f1624]/90"
                              >
                                <td className="max-w-[420px] px-3 py-2 align-top">
                                  <span className="block truncate font-medium text-slate-100">
                                    {(details.symbol || record.rowKey).replace(/USDT$/i, "")}
                                  </span>
                                  <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-500">
                                    {record.rowKey}
                                  </span>
                                </td>
                                <td className="px-3 py-2 align-top font-mono text-[11px] text-slate-400">
                                  {record.savedAt ? formatChartSavedAt(record.savedAt) : "Unavailable"}
                                </td>
                                <td className="px-3 py-2 align-top">
                                  <SignalChartLinks charts={[record]} />
                                </td>
                              </tr>
                            );
                          })}
                        </>
                      )}
                    </>
                  )}
                </tbody>
              </>
            ) : (
              <>
                <thead className="sticky top-0 z-10 bg-[#0d1422] text-[10px] uppercase tracking-wider text-slate-500">
                  <tr className="border-b border-[#1b263b]">
                    <th className="px-3 py-2 font-semibold">Pattern / View code</th>
                    <th className="w-[120px] px-3 py-2 font-semibold">Views</th>
                    <th className="px-3 py-2 font-semibold">Chart</th>
                  </tr>
                </thead>
                <tbody>
                  {patternGroups.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-8 text-center text-slate-500">
                        No Views match the current filters.
                      </td>
                    </tr>
                  ) : (
                    patternGroups.map(({ pattern, rows, chartCount }) => {
                      const isOpen = !collapsedPatterns.has(pattern);
                      return (
                        <Fragment key={pattern}>
                          <tr className="border-b border-[#1b263b] bg-[#121a28]">
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() => togglePattern(pattern)}
                                className="flex max-w-full items-center gap-2 text-left hover:text-teal-200"
                                title={isOpen ? "Collapse pattern" : "Expand pattern"}
                              >
                                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#2a3b52] bg-[#0c131f] font-mono text-[12px] text-teal-300">
                                  {isOpen ? "−" : "+"}
                                </span>
                                <span className="truncate font-mono text-[12px] font-semibold text-fuchsia-300/95">
                                  {pattern}
                                </span>
                              </button>
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{rows.length}</td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                              {chartCount > 0 ? `${chartCount} chart${chartCount === 1 ? "" : "s"}` : "—"}
                            </td>
                          </tr>
                          {isOpen &&
                            rows.map(({ view, charts }) => (
                              <tr key={view.key} className="border-b border-[#151e2c] hover:bg-[#0f1624]/90">
                                <td className="max-w-[420px] px-3 py-2 pl-10 align-top">
                                  <div className="min-w-0" title={view.key}>
                                    <span className="block truncate font-medium text-slate-100">
                                      {view.label || view.key}
                                    </span>
                                    <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-500">
                                      {view.key}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-3 py-2 align-top text-slate-600">·</td>
                                <td className="px-3 py-2 align-top">
                                  <SignalChartLinks charts={charts} />
                                </td>
                              </tr>
                            ))}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </>
            )}
          </table>
        </div>
      )}
    </div>
  );
}

function describeLevelSource(
  curName: string,
  baseName: string,
  cur: { tc: number; bc: number; pivot: number },
  base: { tc: number; bc: number; pivot: number } | null | undefined,
): { note: string; bcName: string; tcName: string; pivotCeilingName: string } {
  const rel = cprRelation(cur, base);
  if (!base || !Number.isFinite(base.bc) || !Number.isFinite(base.tc)) {
    return {
      note: `${curName} CPR vs ${baseName}: ${baseName} CPR unavailable → using ${curName}'s own BC ${cur.bc} / TC ${cur.tc}; Pivot floor and Pivot-Ceiling reference both ${curName} Pivot ${cur.pivot}.`,
      bcName: `${curName} BC`,
      tcName: `${curName} TC`,
      pivotCeilingName: `${curName} Pivot`,
    };
  }
  const bcFromBase = rel === "inside" || rel === "overlap-above";
  const tcFromBase = rel === "inside" || rel === "overlap-below";
  const bcName = `${bcFromBase ? baseName : curName} BC`;
  const tcName = `${tcFromBase ? baseName : curName} TC`;
  const pivotFloorName = `${bcFromBase ? baseName : curName} Pivot`;
  const pivotCeilingName = `${tcFromBase ? baseName : curName} Pivot`;
  return {
    note:
      `${curName} CPR vs ${baseName}: ${CPR_RELATION_LABEL[rel]} → ` +
      `${bcName} ${bcFromBase ? base.bc : cur.bc}, ${tcName} ${tcFromBase ? base.tc : cur.tc}; ` +
      `Pivot floor (CON-A/MOM-A) ${pivotFloorName} ${bcFromBase ? base.pivot : cur.pivot}, ` +
      `Pivot-Ceiling reference (CON-B/MOM-B) ${pivotCeilingName} ${tcFromBase ? base.pivot : cur.pivot}.`,
    bcName,
    tcName,
    pivotCeilingName,
  };
}

/**
 * Evaluate P-VOL-C / PP-VOL-C diagnostic block including the Candle-1
 * Reference Check Rule (one-sided Candle-1 breakout/breakdown reclassifies
 * VOL-C to CON-A / CON-B; both sides or neither keeps VOL-C).
 */
function buildVolCCheckBlock(opts: {
  prefix: "P" | "PP";
  candles: Parameters<typeof classifyVolCByCandle1Rule>[0];
  floor: number;
  ceiling: number;
  startTime: number;
  endTime: number;
  r2?: number;
  s2?: number;
  pivotA: number;
  pivotB: number;
  insideRaw: boolean | null;
  conAFloorPass: boolean | null;
  conBCeilingPass: boolean | null;
  pivotCeilingName: string;
  pivotFloorRefCandle: { candleNumber: number } | null;
  pivotRefCandle: { candleNumber: number } | null;
  candle1Low: number | null;
  candle1High: number | null;
  passDetail: string;
  noDataDetail: string;
}): PrevDayCheckBlock {
  const {
    prefix,
    candles,
    floor,
    ceiling,
    startTime,
    endTime,
    r2,
    s2,
    pivotA,
    pivotB,
    insideRaw,
    conAFloorPass,
    conBCeilingPass,
    pivotCeilingName,
    pivotFloorRefCandle,
    pivotRefCandle,
    candle1Low,
    candle1High,
    passDetail,
    noDataDetail,
  } = opts;
  const pivotFloorLabel = `Pivot ${pivotA}`;
  const pivotCeilingLabel = `${pivotCeilingName} ${pivotB}`;

  if (insideRaw === true) {
    // VOL-C no longer fails when CON-A Pivot-floor / CON-B Pivot-ceiling rules pass.
    // Those only gate exclusive CON/MOM; band hold + no R2/S2 is enough for VOL-C.
    void conAFloorPass;
    void conBCeilingPass;
    void pivotFloorLabel;
    void pivotCeilingLabel;
    const volCClass = classifyVolCByCandle1Rule(
      candles,
      floor,
      ceiling,
      startTime,
      endTime,
      r2,
      s2,
      pivotA,
      pivotB,
    );
    if (volCClass === "conB") {
      return {
        pass: false,
        label: "FAIL",
        detail: `${prefix}-VOL-C FAIL (Candle1 Reference Check Rule): a subsequent 15m candle body broke below Candle 1 Low ${candle1Low} (and none cleared Candle 1 High ${candle1High}); reclassified to ${prefix}-CON-B.`,
      };
    }
    if (volCClass === "conA") {
      return {
        pass: false,
        label: "FAIL",
        detail: `${prefix}-VOL-C FAIL (Candle1 Reference Check Rule): a subsequent 15m candle body cleared Candle 1 High ${candle1High} (and none broke below Candle 1 Low ${candle1Low}); reclassified to ${prefix}-CON-A.`,
      };
    }
    return {
      pass: true,
      label: "PASS",
      detail: passDetail,
    };
  }

  if (insideRaw === false) {
    const fail = explainInsideR1S1Failure(candles, floor, ceiling, startTime, endTime);
    return {
      pass: false,
      label: "FAIL",
      detail: fail
        ? prefix === "PP"
          ? formatInsideR1S1FailureNote(fail).replace("P-VOL-C", "PP-VOL-C")
          : formatInsideR1S1FailureNote(fail)
        : `${prefix}-VOL-C: at least one completed 15m candle wicked outside min(S1,PL) ${floor} – max(R1,PH) ${ceiling}.`,
      failCandleNumber: fail?.candleNumber ?? null,
      failSide: fail
        ? fail.brokeCeiling && fail.brokeFloor
          ? "both"
          : fail.brokeCeiling
            ? "ceiling"
            : "floor"
        : null,
      failHigh: fail?.high ?? null,
      failLow: fail?.low ?? null,
    };
  }

  return {
    pass: false,
    label: "NO DATA",
    detail: noDataDetail,
  };
}


/** Row already shows "NAME FAIL —"; reason should be the explanation only. */
function stripFailNoise(detail: string | undefined | null, fallback = ""): string {
  const d = (detail ?? "").trim();
  if (!d) return fallback;
  return d
    .replace(/^(?:PP-)?(?:P-)?(?:CON|MOM|VOL)-[ABC]\s*FAIL:\s*/i, "")
    .replace(/^FAIL:\s*/i, "")
    .trim() || fallback;
}

/** Exclusive P-day label (same priority as the Screener) from a diagnosis result. */
function getDisplayedPLabel(result: PrevDayDiagnosis): string | null {
  const volCToConB = result.insideR1S1?.detail.includes("reclassified to P-CON-B") ?? false;
  const volCToConA = result.insideR1S1?.detail.includes("reclassified to P-CON-A") ?? false;
  const conB = result.conB.pass === true || volCToConB;
  const conA = result.conA.pass === true || volCToConA;
  const vol = result.insideR1S1.pass === true;
  const volA = result.volA.pass === true;
  const volB = result.volB.pass === true;
  const momBGuard = result.volAFloorPass === false || result.s2WickCandle !== null;
  const momAGuard = result.volBCeilingPass === false || result.r2WickCandle !== null;
  // VOL-A/B Candle1 "reclassified to MOM-*" text is not a MOM pass by itself.
  const momB =
    !(result.volB.pass === true && result.s2WickCandle !== null) &&
    result.momB.pass === true &&
    momBGuard;
  const momA =
    !(result.volA.pass === true && result.r2WickCandle !== null) &&
    result.momA.pass === true &&
    momAGuard;
  const conSide = pickExclusiveConsolidateSide(
    conA,
    conB,
    result.zoneCounts?.zoneA ?? 0,
    result.zoneCounts?.zoneB ?? 0,
    result.zoneCounts?.above,
    result.zoneCounts?.below,
  );
  return classifyExclusiveCandleLabel({
    prefix: "P",
    conA,
    conB,
    conSide,
    momA,
    momB,
    inside: vol,
    volA,
    volB,
    volCLime: result.pVolCLime,
    volALime: result.pVolALime,
    volBLime: result.pVolBLime,
  });
}

/** Exclusive PP-day label from a diagnosis result. */
function getDisplayedPPLabel(result: PrevDayDiagnosis): string | null {
  const volCToConB = result.ppVolatile?.detail.includes("reclassified to PP-CON-B") ?? false;
  const volCToConA = result.ppVolatile?.detail.includes("reclassified to PP-CON-A") ?? false;
  const ppB = result.ppConB?.pass === true || volCToConB;
  const ppMomB =
    !(result.ppVolB?.pass === true && result.ppS2WickCandle != null) &&
    result.ppMomB?.pass === true;
  const ppA = result.ppConA?.pass === true || volCToConA;
  const ppMomA =
    !(result.ppVolA?.pass === true && result.ppR2WickCandle != null) &&
    result.ppMomA?.pass === true;
  const ppVol = result.ppVolatile?.pass === true;
  const ppVolA = result.ppVolA?.pass === true;
  const ppVolB = result.ppVolB?.pass === true;
  const ppConSide = pickExclusiveConsolidateSide(
    ppA,
    ppB,
    result.ppZoneCounts?.zoneA ?? 0,
    result.ppZoneCounts?.zoneB ?? 0,
    result.ppZoneCounts?.above,
    result.ppZoneCounts?.below,
  );
  return classifyExclusiveCandleLabel({
    prefix: "PP",
    conA: ppA,
    conB: ppB,
    conSide: ppConSide,
    momA: ppMomA,
    momB: ppMomB,
    inside: ppVol,
    volA: ppVolA,
    volB: ppVolB,
    volCLime: result.ppVolCLime,
    volALime: result.ppVolALime,
    volBLime: result.ppVolBLime,
  });
}

function exclusiveLabelColor(label: string): string {
  return exclusiveCandleLabelColor(label);
}

type PrevDayDiagnosis = {
  symbol: string;
  source: "binance";
  entryDate: string;
  prevSessionLabel: string;
  levels: {
    conABc: number;
    referenceFloor: number;
    ceiling: number;
    conBPivot: number;
    floor: number;
    pivotCeilingName: string;
    ceilingName: string;
    /** Why BC/TC come from PDay or PPDay (INCPR / overlap rewrite). */
    note: string;
  };
  pivotCeilingCandles: CandleBodyLevelMatch[];
  pivotCandles: CandleBodyLevelMatch[];
  /** PDay Pivot split: candles fully above / touching / fully below the pivot. */
  pivotAboveCandles: CandleBodyLevelMatch[];
  pivotTouchCandles: CandleBodyLevelMatch[];
  pivotBelowCandles: CandleBodyLevelMatch[];
  pivotClassifyLevel: number;
  conA: PrevDayCheckBlock;
  conB: PrevDayCheckBlock;
  momA: PrevDayCheckBlock;
  momB: PrevDayCheckBlock;
  insideR1S1: PrevDayCheckBlock;
  volA: PrevDayCheckBlock;
  volB: PrevDayCheckBlock;
  volAFloorPass: boolean | null;
  volBCeilingPass: boolean | null;
  /** First candle whose wick reached S2 (CON-B S2 rule) — lets MOM-B qualify. */
  s2WickCandle: { candleNumber: number; high: number; low: number } | null;
  ppS2WickCandle?: { candleNumber: number; high: number; low: number } | null;
  /** First candle whose wick reached R2 (CON-A R2 rule) — lets MOM-A qualify. */
  r2WickCandle: { candleNumber: number; high: number; low: number } | null;
  ppR2WickCandle?: { candleNumber: number; high: number; low: number } | null;
  pVolAFromR2: boolean;
  ppVolAFromR2: boolean;
  pVolBFromS2: boolean;
  ppVolBFromS2: boolean;
  /** Floor reference candle for min(S1,PL): lowest-low candle spanning the floor. */
  floorRefCandle: { candleNumber: number; low: number; high: number } | null;
  floorLevel: number;
  floorRuleFailure?: FloorRuleFailureBreakdown | null;
  ppFloorRuleFailure?: FloorRuleFailureBreakdown | null;
  ppFloorRefCandle?: { candleNumber: number; low: number; high: number } | null;
  /** Pivot reference candle for CON-A/MOM-A floor: lowest-low candle spanning Pivot. */
  pivotFloorRefCandle: { candleNumber: number; ist: string; low: number; high: number } | null;
  conAFloorPass: boolean | null;
  /** Pivot reference candle for Pivot ceiling: highest-high candle spanning Pivot. */
  pivotRefCandle: { candleNumber: number; ist: string; low: number; high: number } | null;
  pivotLevel: number;
  pivotCeilingName: string;
  conBCeilingPass: boolean | null;
  ppPivotFloorRefCandle?: { candleNumber: number; ist: string; low: number; high: number } | null;
  ppConAFloorPass?: boolean | null;
  ppPivotRefCandle?: { candleNumber: number; ist: string; low: number; high: number } | null;
  ppPivotLevel?: number | null;
  ppConBCeilingPass?: boolean | null;
  /** Body-midpoint counts in CON-A vs CON-B zones (exclusive label when both pass). */
  zoneCounts: { zoneA: number; zoneB: number; above?: number; below?: number };
  ppZoneCounts: { zoneA: number; zoneB: number; above?: number; below?: number } | null;
  /** PP-day (day-before-previous) CON-A/B — exclusive by zone majority when both pass. */
  ppSessionLabel: string | null;
  dayCategories: {
    selected: SymbolCategoryCaption & { widthPct: number } | null;
    previous: SymbolCategoryCaption & { widthPct: number } | null;
    previousPrevious: SymbolCategoryCaption & { widthPct: number } | null;
  };
  ppLevels: {
    conABc: number;
    referenceFloor: number;
    ceiling: number;
    conBPivot: number;
    floor: number;
    /** Source day of BC/TC: PPDay, or PPPDay after the INCPR/overlap rewrite. */
    note: string;
    pivotCeilingName: string;
    bcName: string;
  } | null;
  ppPivotCeilingCandles: CandleBodyLevelMatch[];
  ppPivotCandles: CandleBodyLevelMatch[];
  ppPivotAboveCandles: CandleBodyLevelMatch[];
  ppPivotTouchCandles: CandleBodyLevelMatch[];
  ppPivotBelowCandles: CandleBodyLevelMatch[];
  ppPivotClassifyLevel: number | null;
  ppConA: PrevDayCheckBlock | null;
  ppConB: PrevDayCheckBlock | null;
  ppMomA: PrevDayCheckBlock | null;
  ppMomB: PrevDayCheckBlock | null;
  ppVolatile: PrevDayCheckBlock | null;
  ppVolA: PrevDayCheckBlock | null;
  ppVolB: PrevDayCheckBlock | null;
  pVolCLime: boolean;
  ppVolCLime: boolean;
  pVolCColorReason: string;
  ppVolCColorReason: string;
  pVolALime: boolean;
  ppVolALime: boolean;
  pVolAColorReason: string;
  ppVolAColorReason: string;
  pVolBLime: boolean;
  ppVolBLime: boolean;
  pVolBColorReason: string;
  ppVolBColorReason: string;
};

/** Reuse the same CPR analysis and symbol-cell category caption for any historical day pair. */
function getHistoricalDayCategory(
  current: CPRLevels,
  previous: CPRLevels | null | undefined,
): SymbolCategoryCaption | null {
  if (!previous) return null;
  const toCandle = (levels: CPRLevels, openTime: number): OHLC => ({
    open: levels.prevClose,
    high: levels.prevHigh,
    low: levels.prevLow,
    close: levels.prevClose,
    volume: 1,
    openTime,
  });
  const analyzed = analyzeCPR(
    "CATEGORY",
    [toCandle(previous, 0), toCandle(current, 1)],
    current.prevClose,
    0,
    0,
    current.prevClose,
  );
  return analyzed ? getSymbolCategoryCaption(analyzed) : null;
}

function shiftUTCDate(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function formatDiagnosisDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00.000Z`));
}

function describeVolCColorRule(
  touches: { pair: string; touch: boolean }[],
  sizes: { day: string; compact: boolean }[],
): string {
  const touching = touches.filter((t) => t.touch).map((t) => t.pair);
  const compact = sizes.filter((s) => s.compact).map((s) => s.day);
  const reasons = [
    ...(touching.length > 0 ? [`${touching.join(" and ")} CPRs are TOUCH`] : []),
    ...(compact.length > 0 ? [`${compact.join(" and ")} CPR size is Micro/Tiny/Mini`] : []),
  ];
  const pairs = touches.map((t) => t.pair).join(" or ");
  const days = sizes.map((s) => s.day).join(" / ");
  const limeCriteria = `${pairs} CPR pair is TOUCH, or ${days} CPR size is Micro/Tiny/Mini`;
  if (reasons.length > 0) {
    return `Lime color because ${reasons.join(" and ")}. Lime selection rule: ${limeCriteria}.`;
  }
  return `Red ✗ color because no lime condition matched. Lime selection rule: ${limeCriteria}. Here, ${pairs} CPR pairs are not TOUCH and ${days} CPR size is not Micro/Tiny/Mini.`;
}

function describeVolBadgeColorRule(
  pair: string,
  touch: boolean,
  day: string,
  micro: boolean,
  additionalTouch?: { pair: string; touch: boolean },
  sizeRule = "Micro/Tiny/Mini",
): string {
  const touchPairs = [
    { pair, touch },
    ...(additionalTouch ? [additionalTouch] : []),
  ];
  const limeCriteria = [
    ...touchPairs.map(({ pair: touchPair }) => `${touchPair} CPRs are TOUCH`),
    `${day} CPR size is ${sizeRule}`,
  ].join(", or ");
  if (touchPairs.some(({ touch: isTouch }) => isTouch) || micro) {
    const matched = [
      ...touchPairs
        .filter(({ touch: isTouch }) => isTouch)
        .map(({ pair: touchPair }) => `${touchPair} CPRs are TOUCH`),
      ...(micro ? [`${day} CPR size is ${sizeRule}`] : []),
    ];
    return `Lime because ${matched.join(" and ")}. Lime selection rule: ${limeCriteria}.`;
  }
  return `Red ✗ because neither condition matched. Lime selection rule: ${limeCriteria}. Here, ${touchPairs.map(({ pair: touchPair }) => `${touchPair} CPRs are not TOUCH`).join(" and ")} and ${day} CPR size is not ${sizeRule}.`;
}

function formatConBNote(
  failure: NonNullable<ReturnType<typeof explainPD15MBelowTCFailure>>,
  pivotCeilingName: string,
): { label: string; detail: string } {
  return formatPD15MBelowTCFailureNote(failure, pivotCeilingName);
}

function PreviousDaySection() {
  const [symbol, setSymbol] = useState("");
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const source = "binance" as const;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PrevDayDiagnosis | null>(null);

  const run = async () => {
    const sym = symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!sym) {
      setError("Enter a symbol (e.g. BTCUSDT).");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const fullSym = sym.endsWith("USDT") ? sym : `${sym}USDT`;
      const reconstructed = await reconstructCPRForDate(fullSym, source, entryDate);
      if (!reconstructed) {
        setError(
          `Could not reconstruct CPR for ${fullSym} on ${entryDate}. ` +
            `Need at least 2 completed daily candles before that UTC date (check symbol / Binance access).`,
        );
        return;
      }
      const { result: cpr } = reconstructed;
      const pVolCLime =
        cpr.touchCategory === true ||
        cpr.ppTouchCategory === true ||
        isMicroTinyOrMiniCPRSize(cpr.prevCPR.widthPct) ||
        isMicroTinyOrMiniCPRSize(cpr.todayCPR?.widthPct);
      const ppVolCLime =
        cpr.pppTouchCategory === true ||
        isMicroTinyOrMiniCPRSize(cpr.ppCPR?.widthPct) ||
        isMicroTinyOrMiniCPRSize(cpr.todayCPR?.widthPct);
      const pVolALime =
        cpr.touchCategory === true ||
        (typeof cpr.prevCPR.widthPct === "number" &&
          Number.isFinite(cpr.prevCPR.widthPct) &&
          isMicroTinyOrMiniCPRSize(cpr.prevCPR.widthPct));
      const ppVolALime =
        cpr.ppTouchCategory === true ||
        cpr.pppTouchCategory === true ||
        isMicroTinyOrMiniCPRSize(cpr.ppCPR?.widthPct);
      const pVolAColorReason = describeVolBadgeColorRule(
        "CPR–pCPR",
        cpr.touchCategory === true,
        "PDay",
        typeof cpr.prevCPR.widthPct === "number" &&
          Number.isFinite(cpr.prevCPR.widthPct) &&
          isMicroTinyOrMiniCPRSize(cpr.prevCPR.widthPct),
      );
      const ppVolAColorReason = describeVolBadgeColorRule(
        "pCPR–ppCPR",
        cpr.ppTouchCategory === true,
        "PPDay",
        isMicroTinyOrMiniCPRSize(cpr.ppCPR?.widthPct),
        { pair: "pppCPR–ppCPR", touch: cpr.pppTouchCategory === true },
        "Micro/Tiny/Mini",
      );
      const pVolBLime = pVolALime;
      const ppVolBLime = ppVolALime;
      const pVolBColorReason = describeVolBadgeColorRule(
        "CPR–pCPR",
        cpr.touchCategory === true,
        "PDay",
        typeof cpr.prevCPR.widthPct === "number" &&
          Number.isFinite(cpr.prevCPR.widthPct) &&
          isMicroTinyOrMiniCPRSize(cpr.prevCPR.widthPct),
      );
      const ppVolBColorReason = describeVolBadgeColorRule(
        "pCPR–ppCPR",
        cpr.ppTouchCategory === true,
        "PPDay",
        isMicroTinyOrMiniCPRSize(cpr.ppCPR?.widthPct),
        { pair: "pppCPR–ppCPR", touch: cpr.pppTouchCategory === true },
        "Micro/Tiny/Mini",
      );
      const pVolCColorRule = describeVolCColorRule(
        [
          { pair: "CPR–pCPR", touch: cpr.touchCategory === true },
          { pair: "pCPR–ppCPR", touch: cpr.ppTouchCategory === true },
        ],
        [
          { day: "PDay", compact: isMicroTinyOrMiniCPRSize(cpr.prevCPR.widthPct) },
          { day: "Today's", compact: isMicroTinyOrMiniCPRSize(cpr.todayCPR?.widthPct) },
        ],
      );
      const ppVolCColorRule = describeVolCColorRule(
        [
          { pair: "ppCPR–pppCPR", touch: cpr.pppTouchCategory === true },
        ],
        [
          { day: "PPDay", compact: isMicroTinyOrMiniCPRSize(cpr.ppCPR?.widthPct) },
          { day: "Today's", compact: isMicroTinyOrMiniCPRSize(cpr.todayCPR?.widthPct) },
        ],
      );
      const sessionEnd = Date.parse(`${entryDate}T00:00:00.000Z`);
      const prevStart = previousUpexSessionStartUtcMs(sessionEnd);
      const prevEnd = upexSessionStartUtcMs(sessionEnd);

      const conABc = getConsolidateABc(cpr.prevCPR, cpr.ppCPR);
      const conAFloor = getConsolidateAPivot(cpr.prevCPR, cpr.ppCPR);
      const conAExtremeLow = getPrevious15MAExtremeLow(cpr.prevCPR);
      const ceiling = getPrevious15MACeiling(cpr.prevCPR);
      const conBPivot = getConsolidateBPivot(cpr.prevCPR, cpr.ppCPR);
      const floor = getPrevious15MBFloor(cpr.prevCPR);
      const pSource = describeLevelSource("PDay", "PPDay", cpr.prevCPR, cpr.ppCPR);
      const pivotCeilingName = pSource.pivotCeilingName;
      const ceilingName =
        cpr.ppCPR && conABc === cpr.ppCPR.bc && conABc !== cpr.prevCPR.bc
          ? "PPDay BC band / PH-R1"
          : "PDay PH/R1";

      const candles = await fetchPreviousSessionCandles(
        { symbol: fullSym, source },
        sessionEnd,
      );
      if (!candles || candles.length === 0) {
        setError(`No previous-session 15m candles for ${fullSym}.`);
        return;
      }

      const now = prevEnd; // session end = "now" for historical walk
      // CON-* use full rules; MOM-* drop the opposite-side constraint.
      const failConB = explainPD15MBelowTCFailure(
        candles, conBPivot, prevStart, now, floor, cpr.prevCPR.s2, getPrevious15MBExtremeHigh(cpr.prevCPR),
      );
      const failConA = explainUpexFailure(
        candles, conAFloor, prevStart, now, ceiling, cpr.prevCPR.r2, conAExtremeLow,
      );
      const failMomB = explainPD15MBelowTCFailure(
        candles, conBPivot, prevStart, now, undefined, undefined, getPrevious15MBExtremeHigh(cpr.prevCPR),
      ); // Extreme High check only; no floor / S2
      const failMomA = explainUpexFailure(
        candles, conAFloor, prevStart, now, undefined, undefined, conAExtremeLow,
      ); // Extreme Low check only; no ceiling / R2

      await Promise.all([
        findPD15MBelowTCPass(
          {
            symbol: fullSym, source, bc: conBPivot, floor,
            s2: cpr.prevCPR.s2, extremeHigh: getPrevious15MBExtremeHigh(cpr.prevCPR),
          },
          sessionEnd,
        ),
        findPreviousConsolidateAPass(
          {
            symbol: fullSym,
            source,
            bc: conABc,
            referenceFloor: conAFloor,
            ceiling,
            r2: cpr.prevCPR.r2,
            extremeLow: conAExtremeLow,
          },
          sessionEnd,
        ),
      ]);

      const noteBFromCache = getPD15MBelowTCFailureNote(
        {
          symbol: fullSym, source, bc: conBPivot, floor,
          s2: cpr.prevCPR.s2, extremeHigh: getPrevious15MBExtremeHigh(cpr.prevCPR),
        },
        sessionEnd,
        pivotCeilingName,
      );

      const pivotCeilingMatches = allCandlesThroughLevel(candles, conBPivot, prevStart, now);
      const pivotMatches = allCandlesThroughLevel(candles, conAFloor, prevStart, now);
      const pivotLevelForClassify = Number.isFinite(cpr.prevCPR.pivot)
        ? cpr.prevCPR.pivot
        : conAFloor;
      const pivotClassified = classifyCandlesVsLevel(
        candles,
        pivotLevelForClassify,
        prevStart,
        now,
      );
      const zoneCounts = countConsolidateZoneCandles(
        candles,
        conABc,
        ceiling,
        conBPivot,
        floor,
        prevStart,
        now,
        cpr.prevCPR.pivot,
      );
      const pivotCeilingTouch = pivotCeilingMatches[0] ?? null;
      const pivotTouch = pivotMatches[0] ?? null;

      const conB = failConB
        ? formatConBNote(failConB, pivotCeilingName)
        : noteBFromCache && noteBFromCache.label !== "PASS"
          ? noteBFromCache
          : {
              label: "PASS",
              detail:
                `All previous-session 15m candles stayed within CONSOLIDATE-B rules (${pivotCeilingName} ${conBPivot}, floor PL/S1 ${floor}, Extreme High/S2 wick checks).` +
                (pivotCeilingTouch ? ` ${formatQualifyCandle(pivotCeilingTouch, pivotCeilingName, conBPivot)}` : ""),
            };

      const conA = failConA
        ? formatUpexFailureNote(failConA, ceilingName, "Pivot")
        : {
            label: "PASS",
            detail:
              `All previous-session 15m candles stayed within CONSOLIDATE-A rules (Pivot reference-floor ${conAFloor}, ceiling ${ceiling}).` +
              (pivotTouch ? ` ${formatQualifyCandle(pivotTouch, "Pivot", conAFloor)}` : ""),
          };

      const momB = failMomB
        ? formatConBNote(failMomB, pivotCeilingName)
        : {
            label: "PASS",
            detail:
              `P-MOM-B: Pivot-Ceiling reference and Extreme High wick checks passed without the PL/S1 floor or S2 check (${pivotCeilingName} ${conBPivot}).` +
              (pivotCeilingTouch
                ? ` ${formatQualifyCandle(pivotCeilingTouch, pivotCeilingName, conBPivot)}`
                : " No completed candle wick-spanned the Pivot ceiling — rare edge case."),
          };

      const momA = failMomA
        ? formatUpexFailureNote(failMomA, undefined, "Pivot")
        : {
            label: "PASS",
            detail:
              `P-MOM-A: Pivot reference-floor and Extreme Low checks passed (no PH/R1 ceiling / R2 check). Pivot ${conAFloor}, Extreme Low ${conAExtremeLow}.` +
              (pivotTouch
                ? ` ${formatQualifyCandle(pivotTouch, "Pivot", conAFloor)}`
                : " No completed candle wick-spanned Pivot — rare edge case."),
          };

      const volARaw = passesVolAFilter(candles, floor, prevStart, now);
      const volBRaw = passesVolBFilter(candles, ceiling, prevStart, now);
      const s2WickCandle = findWickReachingLevel(candles, prevStart, now, cpr.prevCPR.s2, "atOrBelow");

      const conAFloorFailure = explainUpexFailure(
        candles, conAFloor, prevStart, now, undefined, undefined, undefined,
      );
      const conAFloorPass =
        completedInsideSessionCandles(candles, prevStart, now).length > 0
          ? conAFloorFailure === null
          : null;
      const pivotFloorRefCandle = findPivotFloorReferenceCandle(candles, conAFloor, prevStart, now);

      const conBCeilingFailure = explainPD15MBelowTCFailure(
        candles, conBPivot, prevStart, now, undefined, undefined, undefined,
      );
      const conBCeilingPass =
        completedInsideSessionCandles(candles, prevStart, now).length > 0
          ? conBCeilingFailure === null
          : null;
      const pivotRefCandle = findPivotReferenceCandle(candles, conBPivot, prevStart, now);

      // P-VOLATILE-R1S1: all completed 15m wicks stay inside max(R1,PH)–min(S1,PL), CON/MOM Pivot rules fail,
      // and Candle-1 Reference Check does not reclassify to MOM-A/MOM-B.
      const completedPrevCandles = completedInsideSessionCandles(candles, prevStart, now);
      const candle1Low = completedPrevCandles[0]?.low ?? null;
      const candle1High = completedPrevCandles[0]?.high ?? null;
      const insideRaw = passesInsideR1S1Filter(
        candles, floor, ceiling, prevStart, now, cpr.prevCPR.r2, cpr.prevCPR.s2,
      );
      const insideR1S1 = buildVolCCheckBlock({
        prefix: "P",
        candles,
        floor,
        ceiling,
        startTime: prevStart,
        endTime: now,
        r2: cpr.prevCPR.r2,
        s2: cpr.prevCPR.s2,
        pivotA: conAFloor,
        pivotB: conBPivot,
        insideRaw,
        conAFloorPass,
        conBCeilingPass,
        pivotCeilingName,
        pivotFloorRefCandle,
        pivotRefCandle,
        candle1Low,
        candle1High,
        passDetail: `P-VOL-C PASS: floor reference min(S1,PL) ${floor} and ceiling reference max(R1,PH) ${ceiling} both held — every completed 15m candle stayed inside floor min(S1,PL)–ceiling max(R1,PH) with no R2/S2 wick, and no one-sided Candle 1 breakout/breakdown reclassified it.`,
        noDataDetail: "P-VOL-C: no usable completed 15m candles for the previous session band check.",
      });
      const candle1Breakdown =
        candle1Low !== null &&
        completedPrevCandles.slice(1).some((c) => Math.max(c.open, c.close) < candle1Low);
      const r2WickCandle = findWickReachingLevel(
        candles, prevStart, now, cpr.prevCPR.r2, "atOrAbove",
      );

      const volABasePass =
        volARaw === false
          ? false
          : volARaw === true
            ? conAFloorPass === true
              ? false
              : conAFloorPass === false
                ? true
                : null
            : null;

      const volAPass =
        volABasePass === true
          ? candle1Breakdown
          : volABasePass;

      const volA: PrevDayCheckBlock =
        volAPass === true
          ? {
                pass: true,
                label: "PASS",
                detail: `P-VOL-A PASS (Candle1 Reference Check Rule): floor min(S1,PL) ${floor} passed, CON-A's Pivot-floor rule failed, and a subsequent candle body broke below Candle 1 Low ${candle1Low}. The R1/PH ceiling check is not required for VOL-A.`,
              }
          : volABasePass === true && !candle1Breakdown
            ? {
                pass: false,
                label: "FAIL",
                detail: `P-VOL-A FAIL (Candle1 Reference Check Rule): no subsequent 15m candle body broke below Candle 1 Low ${candle1Low}; reclassified to P-MOM-A (floor-pivot reference discarded).`,
              }
          : volARaw === false
              ? {
                pass: false,
                label: "FAIL",
                detail: `P-VOL-A FAIL: the floor check min(S1,PL) ${floor} failed; VOL-A requires its floor check to pass.`,
              }
          : conAFloorPass === true
                ? {
                    pass: false,
                    label: "FAIL",
                    detail: `P-VOL-A FAIL: CON-A's floor rule (Pivot Reference Candle rule) passed (Pivot ${conAFloor}); VOL-A requires this floor rule to fail.`,
                    failCandleNumber: pivotFloorRefCandle?.candleNumber ?? null,
                  }
              : {
                  pass: null,
                  label: "NO DATA",
                  detail: "P-VOL-A: the floor and CON-A Pivot-floor checks need usable completed 15m candles.",
                };

      const candle1Breakout =
        candle1High !== null &&
        completedPrevCandles.slice(1).some((c) => Math.min(c.open, c.close) > candle1High);

      const volBBasePass =
        // Ceiling band holds + (floor fail OR S2). Pivot-ceiling is not a gate.
        volBRaw === false
          ? false
          : volBRaw === true
            ? volARaw === false || s2WickCandle !== null
              ? true
              : volARaw === true
                ? false
                : null
            : null;

      const volBPass =
        volBBasePass === true
          ? candle1Breakout
          : volBBasePass;

      const volB: PrevDayCheckBlock =
        volBPass === true
          ? {
              pass: true,
              label: "PASS",
              detail: `P-VOL-B PASS (Candle1 Reference Check Rule): ceiling max(R1,PH) ${ceiling} passed, ${volARaw === false ? "CON-B's S1/PL reference-floor rule failed" : "a wick reached S2"}, and a subsequent candle body cleared Candle 1 High ${candle1High}.`,
            }
          : volBBasePass === true && !candle1Breakout
            ? {
                pass: false,
                label: "FAIL",
                detail: `P-VOL-B FAIL (Candle1 Reference Check Rule): no subsequent 15m candle body cleared Candle 1 High ${candle1High}; reclassified to P-MOM-B (ceiling-pivot reference discarded).`,
              }
          : volBRaw === false
            ? {
                pass: false,
                label: "FAIL",
                detail: `P-VOL-B FAIL: the ceiling check max(R1,PH) ${ceiling} failed; VOL-B requires its ceiling check to pass.`,
              }
          : volARaw === true && s2WickCandle === null
            ? {
                pass: false,
                label: "FAIL",
                detail: "P-VOL-B FAIL: CON-B's S1/PL reference-floor rule passed and no wick reached S2; VOL-B requires the floor rule to fail or an S2 wick.",
              }
          : volARaw === null && s2WickCandle === null
            ? {
                pass: null,
                label: "NO DATA",
                detail: "P-VOL-B: the CON-B floor rule could not be verified and no S2 wick was available.",
              }
          : {
                pass: null,
                label: "NO DATA",
                detail: "P-VOL-B: the ceiling band check needs usable completed 15m candles.",
              };

      const prevLabel = new Date(prevStart).toISOString().slice(0, 10);

      // ── PP-day rule checks ──
      let ppSessionLabel: string | null = null;
      let ppLevels: PrevDayDiagnosis["ppLevels"] = null;
      let ppPivotCeilingCandles: CandleBodyLevelMatch[] = [];
      let ppPivotCandles: CandleBodyLevelMatch[] = [];
      let ppPivotAboveCandles: CandleBodyLevelMatch[] = [];
      let ppPivotTouchCandles: CandleBodyLevelMatch[] = [];
      let ppPivotBelowCandles: CandleBodyLevelMatch[] = [];
      let ppPivotClassifyLevel: number | null = null;
      let ppConA: PrevDayCheckBlock | null = null;
      let ppConB: PrevDayCheckBlock | null = null;
      let ppMomA: PrevDayCheckBlock | null = null;
      let ppMomB: PrevDayCheckBlock | null = null;
      let ppVolatile: PrevDayCheckBlock | null = null;
      let ppVolA: PrevDayCheckBlock | null = null;
      let ppVolB: PrevDayCheckBlock | null = null;
      let ppZoneCounts: PrevDayDiagnosis["ppZoneCounts"] = null;
      let ppPivotRefCandle: { candleNumber: number; ist: string; low: number; high: number } | null = null;
      let ppPivotFloorRefCandle: { candleNumber: number; ist: string; low: number; high: number } | null = null;
      let ppFloorRefCandle: { candleNumber: number; low: number; high: number } | null = null;
      let ppFloorRuleFailure: FloorRuleFailureBreakdown | null = null;
      let ppPivotLevel: number | null = null;
      let ppConBCeilingPass: boolean | null = null;
      let ppConAFloorPass: boolean | null = null;
      let ppR2WickCandle: { candleNumber: number; high: number; low: number } | null = null;
      let ppVolAFromR2 = false;
  let ppS2WickCandle: { candleNumber: number; high: number; low: number } | null = null;
  let ppVolBFromS2 = false;

      const pp = cpr.ppCPR;
      if (
        pp &&
        Number.isFinite(pp.bc) &&
        Number.isFinite(pp.tc) &&
        Number.isFinite(pp.r1) &&
        Number.isFinite(pp.r2) &&
        Number.isFinite(pp.s1) &&
        Number.isFinite(pp.s2) &&
        Number.isFinite(pp.prevHigh) &&
        Number.isFinite(pp.prevLow)
      ) {
        const ppSessionEnd = prevStart; // PDay start → previous window is PPDay
        const ppStart = previousUpexSessionStartUtcMs(ppSessionEnd);
        const ppEnd = upexSessionStartUtcMs(ppSessionEnd);
        const ppCandles = await fetchPreviousSessionCandles(
          { symbol: fullSym, source },
          ppSessionEnd,
        );
        if (ppCandles && ppCandles.length > 0) {
          const ppABc = getConsolidateABc(pp, cpr.pppCPR ?? null);
          const ppConAFloor = getConsolidateAPivot(pp, cpr.pppCPR ?? null);
          const ppConAExtremeLow = getPrevious15MAExtremeLow(pp);
          const ppCeiling = getPrevious15MACeiling(pp);
          const ppBPivot = getConsolidateBPivot(pp, cpr.pppCPR ?? null);
          const ppFloor = getPrevious15MBFloor(pp);
          ppZoneCounts = countConsolidateZoneCandles(
            ppCandles,
            ppABc,
            ppCeiling,
            ppBPivot,
            ppFloor,
            ppStart,
            ppEnd,
            pp.pivot,
          );
          const ppFailConB = explainPD15MBelowTCFailure(
            ppCandles, ppBPivot, ppStart, ppEnd, ppFloor, pp.s2, getPrevious15MBExtremeHigh(pp),
          );
          const ppFailConA = explainUpexFailure(
            ppCandles, ppConAFloor, ppStart, ppEnd, ppCeiling, pp.r2, ppConAExtremeLow,
          );
          const ppFailMomB = explainPD15MBelowTCFailure(
            ppCandles, ppBPivot, ppStart, ppEnd, undefined, undefined, getPrevious15MBExtremeHigh(pp),
          );
          const ppFailMomA = explainUpexFailure(
            ppCandles, ppConAFloor, ppStart, ppEnd, undefined, undefined, ppConAExtremeLow,
          );
          const ppInsideRaw = passesInsideR1S1Filter(
            ppCandles, ppFloor, ppCeiling, ppStart, ppEnd, pp.r2, pp.s2,
          );
          ppPivotCeilingCandles = allCandlesThroughLevel(ppCandles, ppBPivot, ppStart, ppEnd);
          ppPivotCandles = allCandlesThroughLevel(ppCandles, ppConAFloor, ppStart, ppEnd);
          ppPivotClassifyLevel = Number.isFinite(pp.pivot) ? pp.pivot : ppConAFloor;
          const ppClassified = classifyCandlesVsLevel(
            ppCandles,
            ppPivotClassifyLevel,
            ppStart,
            ppEnd,
          );
          ppPivotAboveCandles = ppClassified.above;
          ppPivotTouchCandles = ppClassified.touch;
          ppPivotBelowCandles = ppClassified.below;
          const ppPivotCeilingTouch = ppPivotCeilingCandles[0] ?? null;
          const ppPivotTouch = ppPivotCandles[0] ?? null;
          const ppConBNote = ppFailConB
            ? formatConBNote(ppFailConB, "Pivot")
            : {
                label: "PASS",
                detail:
                  `All completed 15m candles stayed within CONSOLIDATE-B rules (Pivot ${ppBPivot}, floor PL/S1 ${ppFloor}, R2/S2 wick checks).` +
                  (ppPivotCeilingTouch ? ` ${formatQualifyCandle(ppPivotCeilingTouch, "Pivot", ppBPivot)}` : ""),
              };
          const ppConANote = ppFailConA
            ? formatUpexFailureNote(ppFailConA, "PH/R1", "Pivot")
            : {
                label: "PASS",
                detail:
                  `All completed 15m candles stayed within CONSOLIDATE-A rules (Pivot reference-floor ${ppConAFloor}, ceiling ${ppCeiling}).` +
                  (ppPivotTouch ? ` ${formatQualifyCandle(ppPivotTouch, "Pivot", ppConAFloor)}` : ""),
              };
          const ppMomBNote = ppFailMomB
            ? formatConBNote(ppFailMomB, "Pivot")
            : {
                label: "PASS",
                detail: `PP-MOM-B: Pivot-Ceiling reference and Extreme High wick checks passed without the PL/S1 floor or S2 check (Pivot ${ppBPivot}).`,
              };
          const ppMomANote = ppFailMomA
            ? formatUpexFailureNote(ppFailMomA, undefined, "Pivot")
            : {
                label: "PASS",
                detail: `PP-MOM-A: Pivot reference-floor and Extreme Low checks passed without PH/R1 ceiling or R2 check (Pivot ${ppConAFloor}, Extreme Low ${ppConAExtremeLow}).` +
                  (ppPivotTouch ? ` ${formatQualifyCandle(ppPivotTouch, "Pivot", ppConAFloor)}` : " No completed candle wick-spanned Pivot — rare edge case."),
              };
          const ppVolARaw =
            ppCandles && ppCandles.length > 0
              ? passesVolAFilter(ppCandles, ppFloor, ppStart, ppEnd)
              : null;
          ppFloorRuleFailure =
            ppCandles && ppCandles.length > 0
              ? explainFloorRuleFailure(ppCandles, ppFloor, ppStart, ppEnd)
              : null;
          ppFloorRefCandle =
            ppCandles && ppCandles.length > 0
              ? findFloorReferenceCandle(ppCandles, ppFloor, ppStart, ppEnd)
              : null;
          const ppVolBRaw =
            ppCandles && ppCandles.length > 0
              ? passesVolBFilter(ppCandles, ppCeiling, ppStart, ppEnd)
              : null;
          const ppConAFloorFailure = explainUpexFailure(
            ppCandles, ppConAFloor, ppStart, ppEnd, undefined, undefined, undefined,
          );
          ppConAFloorPass =
            completedInsideSessionCandles(ppCandles, ppStart, ppEnd).length > 0
              ? ppConAFloorFailure === null
              : null;
          ppPivotFloorRefCandle = findPivotFloorReferenceCandle(ppCandles, ppConAFloor, ppStart, ppEnd);

          const ppConBCeilingFailure = explainPD15MBelowTCFailure(
            ppCandles, ppBPivot, ppStart, ppEnd, undefined, undefined, undefined,
          );
          ppConBCeilingPass =
            completedInsideSessionCandles(ppCandles, ppStart, ppEnd).length > 0
              ? ppConBCeilingFailure === null
              : null;
          ppPivotRefCandle = findPivotReferenceCandle(ppCandles, ppBPivot, ppStart, ppEnd);

          const ppSource = describeLevelSource("PPDay", "PPPDay", pp, cpr.pppCPR ?? null);
          const completedPPCandles = completedInsideSessionCandles(ppCandles, ppStart, ppEnd);
          const ppCandle1Low = completedPPCandles[0]?.low ?? null;
          const ppCandle1High = completedPPCandles[0]?.high ?? null;

          const ppVolBlock = buildVolCCheckBlock({
            prefix: "PP",
            candles: ppCandles,
            floor: ppFloor,
            ceiling: ppCeiling,
            startTime: ppStart,
            endTime: ppEnd,
            r2: pp.r2,
            s2: pp.s2,
            pivotA: ppConAFloor,
            pivotB: ppBPivot,
            insideRaw: ppInsideRaw,
            conAFloorPass: ppConAFloorPass,
            conBCeilingPass: ppConBCeilingPass,
            pivotCeilingName: ppSource.pivotCeilingName,
            pivotFloorRefCandle: ppPivotFloorRefCandle,
            pivotRefCandle: ppPivotRefCandle,
            candle1Low: ppCandle1Low,
            candle1High: ppCandle1High,
            passDetail: `PP-VOL-C: every PP-day 15m candle stayed inside floor ${ppFloor} – ceiling ${ppCeiling} with no R2/S2 wick, and no one-sided Candle 1 breakout/breakdown reclassified it.`,
            noDataDetail: "PP-VOL-C: no usable completed PP-day 15m candles.",
          });
          ppSessionLabel = new Date(ppStart).toISOString().slice(0, 10);
          ppLevels = {
            conABc: ppABc,
            referenceFloor: ppConAFloor,
            ceiling: ppCeiling,
            conBPivot: ppBPivot,
            floor: ppFloor,
            note: ppSource.note,
            pivotCeilingName: ppSource.pivotCeilingName,
            bcName: ppSource.bcName,
          };
          ppConA = {
            pass: !ppFailConA,
            label: ppConANote.label,
            detail: ppConANote.detail,
          };
          ppConB = {
            pass: !ppFailConB,
            label: ppConBNote.label,
            detail: ppConBNote.detail,
          };
          // PP-MOM guards mirror P-MOM guards:
          // PP-MOM-A can qualify when CON-A's ceiling rule fails or a wick reaches R2.
          // PP-MOM-B can qualify only when CON-B's floor rule (min(S1,PL) VOL-A floor check) fails.
          ppR2WickCandle = findWickReachingLevel(
            ppCandles, ppStart, ppEnd, pp.r2, "atOrAbove",
          );
          const ppMomAGuard = ppVolBRaw === false || ppR2WickCandle !== null;
          ppS2WickCandle = findWickReachingLevel(
            ppCandles, ppStart, ppEnd, pp.s2, "atOrBelow",
          );
          const ppMomBGuard = ppVolARaw === false || ppS2WickCandle !== null;
          ppMomA = ppMomAGuard
            ? {
                pass: !ppFailMomA,
                label: ppMomANote.label,
                detail: ppMomANote.detail,
              }
            : {
                pass: false,
                label: "FAIL",
                detail: `PP-MOM-A FAIL: MOM-A can qualify only when CON-A's ceiling rule (max(PH,R1) ${ppCeiling}) fails; the ceiling rule passed.${ppPivotRefCandle ? ` Ceiling reference (Pivot ${ppBPivot}): candle #${ppPivotRefCandle.candleNumber} (low ${ppPivotRefCandle.low}, high ${ppPivotRefCandle.high}).` : ""}`,
              };
          ppMomB = ppMomBGuard
            ? {
                pass: !ppFailMomB,
                label: ppMomBNote.label,
                detail: ppMomBNote.detail,
              }
            : {
                pass: false,
                label: "FAIL",
                detail: `PP-MOM-B FAIL: MOM-B can qualify only when CON-B's floor rule (min(S1,PL) ${ppFloor}) fails; the floor rule passed.${ppPivotFloorRefCandle ? ` Floor reference (Pivot ${ppConAFloor}): candle #${ppPivotFloorRefCandle.candleNumber} (low ${ppPivotFloorRefCandle.low}, high ${ppPivotFloorRefCandle.high}).` : ""}`,
              };
          ppVolatile = ppVolBlock;

          const ppCandle1Breakdown =
            ppCandle1Low !== null &&
            completedPPCandles.slice(1).some((c) => Math.max(c.open, c.close) < ppCandle1Low);
          const ppVolABasePass =
            ppVolARaw === false
              ? false
              : ppVolARaw === true
                ? ppConAFloorPass === true
                  ? false
                  : ppConAFloorPass === false
                    ? true
                    : null
                : null;
          const ppVolAPass =
            ppVolABasePass === true
              ? ppCandle1Breakdown
              : ppVolABasePass;
          ppVolA = {
            pass: ppVolAPass,
            label: ppVolAPass === true ? "PASS" : ppVolAPass === false ? "FAIL" : "NO DATA",
            detail:
              ppVolAPass === true
                ? `PP-VOL-A PASS (Candle1 Reference Check Rule): floor min(S1,PL) ${ppFloor} passed, CON-A's Pivot-floor rule failed, and a subsequent candle body broke below Candle 1 Low ${ppCandle1Low}. The R1/PH ceiling check is not required for VOL-A.`
                : ppVolABasePass === true && !ppCandle1Breakdown
                  ? `PP-VOL-A FAIL (Candle1 Reference Check Rule): no subsequent 15m candle body broke below Candle 1 Low ${ppCandle1Low}; reclassified to PP-MOM-A (floor-pivot reference discarded).`
                  : ppVolARaw === false
                    ? `PP-VOL-A FAIL: the floor check min(S1,PL) ${ppFloor} failed; VOL-A requires its floor check to pass.`
                    : ppConAFloorPass === true
                        ? `PP-VOL-A FAIL: CON-A's floor rule (Pivot Reference Candle rule) passed (Pivot ${ppConAFloor}); VOL-A requires this floor rule to fail.`
                        : "PP-VOL-A: the floor and CON-A Pivot-floor checks need usable completed PP-day 15m candles.",
            failCandleNumber: ppPivotFloorRefCandle?.candleNumber ?? null,
          };
          ppVolAFromR2 = ppVolAPass === true && ppR2WickCandle !== null;
          ppPivotLevel = ppBPivot;

          const ppCandle1Breakout =
            ppCandle1High !== null &&
            completedPPCandles.slice(1).some((c) => Math.min(c.open, c.close) > ppCandle1High);

          const ppVolBBasePass =
            // Ceiling band holds + (floor fail OR S2). Pivot-ceiling is not a gate.
            ppVolBRaw === false
              ? false
              : ppVolBRaw === true
                ? ppVolARaw === false || ppS2WickCandle !== null
                  ? true
                  : ppVolARaw === true
                    ? false
                    : null
                : null;

          const ppVolBPass =
            ppVolBBasePass === true
              ? ppCandle1Breakout
              : ppVolBBasePass;

          ppVolB = {
            pass: ppVolBPass,
            label: ppVolBPass === true ? "PASS" : ppVolBPass === false ? "FAIL" : "NO DATA",
            detail:
              ppVolBPass === true
                ? `PP-VOL-B PASS (Candle1 Reference Check Rule): ceiling max(R1,PH) ${ppCeiling} passed, ${ppVolARaw === false ? "CON-B's S1/PL reference-floor rule failed" : "a wick reached S2"}, and a subsequent candle body cleared Candle 1 High ${ppCandle1High}.`
                : ppVolBBasePass === true && !ppCandle1Breakout
                  ? `PP-VOL-B FAIL (Candle1 Reference Check Rule): no subsequent 15m candle body cleared Candle 1 High ${ppCandle1High}; reclassified to PP-MOM-B (ceiling-pivot reference discarded).`
                  : ppVolBRaw === false
                    ? `PP-VOL-B FAIL: the ceiling check max(R1,PH) ${ppCeiling} failed; VOL-B requires its ceiling check to pass.`
                    : ppVolARaw === true && ppS2WickCandle === null
                      ? `PP-VOL-B FAIL: CON-B's S1/PL reference-floor rule passed and no wick reached S2; VOL-B requires the floor rule to fail or an S2 wick.${ppFloorRefCandle ? ` Floor reference (min(S1,PL) ${ppFloor}): candle #${ppFloorRefCandle.candleNumber} (low ${ppFloorRefCandle.low}, high ${ppFloorRefCandle.high}).` : ""}`
                    : ppVolARaw === null && ppS2WickCandle === null
                      ? "PP-VOL-B: the CON-B floor rule could not be verified and no S2 wick was available."
                    : "PP-VOL-B: the ceiling band check needs usable completed PP-day 15m candles.",
            failCandleNumber: ppPivotRefCandle?.candleNumber ?? null,
          };
          ppVolBFromS2 = ppVolBPass === true && ppS2WickCandle !== null;
        }
      }

      const selectedDayCategory = getSymbolCategoryCaption(cpr);
      const previousDayCategory = getHistoricalDayCategory(cpr.prevCPR, cpr.ppCPR);
      const previousPreviousDayCategory = cpr.ppCPR
        ? getHistoricalDayCategory(cpr.ppCPR, cpr.pppCPR)
        : null;
      setResult({
        symbol: fullSym,
        source,
        entryDate,
        prevSessionLabel: prevLabel,
        dayCategories: {
          selected: selectedDayCategory
            ? { ...selectedDayCategory, widthPct: cpr.todayCPR.widthPct }
            : null,
          previous: previousDayCategory
            ? { ...previousDayCategory, widthPct: cpr.prevCPR.widthPct }
            : null,
          previousPrevious: previousPreviousDayCategory
            ? { ...previousPreviousDayCategory, widthPct: cpr.ppCPR!.widthPct }
            : null,
        },
        levels: { conABc, referenceFloor: conAFloor, ceiling, conBPivot, floor, pivotCeilingName, ceilingName, note: pSource.note },
        pivotCeilingCandles: pivotCeilingMatches,
        pivotCandles: pivotMatches,
        pivotAboveCandles: pivotClassified.above,
        pivotTouchCandles: pivotClassified.touch,
        pivotBelowCandles: pivotClassified.below,
        pivotClassifyLevel: pivotLevelForClassify,
        conA: {
          pass: failConA ? false : true,
          label: conA.label,
          detail: conA.detail,
          failCandleNumber: failConA?.candleNumber ?? null,
        },
        conB: {
          pass: failConB ? false : true,
          label: conB.label,
          detail: conB.detail,
          failCandleNumber: failConB?.candleNumber ?? null,
        },
        momA: {
          pass: failMomA ? false : true,
          label: momA.label,
          detail: momA.detail,
          failCandleNumber: failMomA?.candleNumber ?? null,
        },
        momB: {
          pass: failMomB ? false : true,
          label: momB.label,
          detail: momB.detail,
          failCandleNumber: failMomB?.candleNumber ?? null,
        },
        insideR1S1,
        volA,
        volB,
        volAFloorPass: volARaw,
        volBCeilingPass: volBRaw,
        s2WickCandle,
        r2WickCandle: findWickReachingLevel(candles, prevStart, now, cpr.prevCPR.r2, "atOrAbove"),
        ppR2WickCandle,
        ppS2WickCandle,
        pVolAFromR2: volAPass === true && r2WickCandle !== null,
        ppVolAFromR2,
        pVolBFromS2: volBPass === true && s2WickCandle !== null,
        ppVolBFromS2,
        floorRefCandle: findFloorReferenceCandle(candles, floor, prevStart, now),
        floorLevel: floor,
        floorRuleFailure: explainFloorRuleFailure(candles, floor, prevStart, now),
        ppFloorRuleFailure,
        ppFloorRefCandle,
        pivotFloorRefCandle,
        conAFloorPass,
        pivotRefCandle,
        pivotLevel: conBPivot,
        pivotCeilingName,
        conBCeilingPass,
        zoneCounts,
        ppZoneCounts,
        ppSessionLabel,
        ppLevels,
        ppPivotCeilingCandles,
        ppPivotCandles,
        ppPivotAboveCandles,
        ppPivotTouchCandles,
        ppPivotBelowCandles,
        ppPivotClassifyLevel,
        ppPivotFloorRefCandle,
        ppConAFloorPass,
        ppPivotRefCandle,
        ppPivotLevel,
        ppConBCeilingPass,
        ppConA,
        ppConB,
        ppMomA,
        ppMomB,
        ppVolatile,
        ppVolA,
        ppVolB,
        pVolCLime,
        ppVolCLime,
        pVolCColorReason: pVolCColorRule,
        ppVolCColorReason: ppVolCColorRule,
        pVolALime,
        ppVolALime,
        pVolAColorReason,
        ppVolAColorReason,
        pVolBLime,
        ppVolBLime,
        pVolBColorReason,
        ppVolBColorReason,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-[#22354a] bg-[#0c131f] p-4">
        <h2 className="mb-1 text-sm font-semibold text-teal-300">CANDLES — 15m P- / PP- rule checks</h2>
        <p className="mb-3 text-[11px] text-slate-400">
          Enter a symbol and entry date (UTC session day). Checks each P- and PP- rule against its
          corresponding 15m session, including the floor/ceiling conditions that distinguish VOL-A,
          VOL-B, and VOL-C.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className={CONTROL_LABEL}>Symbol</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-teal-400" />
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && void run()}
                placeholder="BTCUSDT"
                autoCapitalize="characters"
                spellCheck={false}
                className={`${CONTROL_BOX} w-44 py-1.5 pl-8 pr-8 uppercase`}
              />
              {symbol.trim() !== "" && (
                <button
                  type="button"
                  aria-label="Clear symbol"
                  onClick={() => setSymbol("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-200 hover:bg-slate-700/50"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </label>
          <DateField
            label="Entry Date (UTC)"
            value={entryDate}
            onChange={(iso) => {
              // Keep a concrete date for diagnose (default today if cleared).
              setEntryDate(iso || new Date().toISOString().slice(0, 10));
            }}
            max={new Date().toISOString().slice(0, 10)}
          />
          <button
            type="button"
            onClick={() => void run()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/15 px-3 py-1.5 text-xs font-semibold text-teal-300 hover:bg-teal-500/25 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Diagnose
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-3">
          <div className="text-xs text-slate-400">
            <span className="font-mono text-slate-200">{result.symbol}</span>
            {" · "}
            {result.source}
            {" · entry "}
            <span className="font-mono text-slate-200">{result.entryDate}</span>
            {" · previous session "}
            <span className="font-mono text-slate-200">{result.prevSessionLabel}</span>
            {result.ppSessionLabel ? (
              <>
                {" · PP session "}
                <span className="font-mono text-slate-200">{result.ppSessionLabel}</span>
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-2 rounded-lg border border-slate-700/70 bg-slate-900/50 px-3 py-2 text-[11px]">
            <span className="font-semibold uppercase tracking-wide text-slate-400">Category</span>
            {[
              {
                date: result.ppSessionLabel ?? shiftUTCDate(result.prevSessionLabel, -1),
                category: result.dayCategories.previousPrevious,
                prefix: "pp" as const,
              },
              {
                date: result.prevSessionLabel,
                category: result.dayCategories.previous,
                prefix: "p" as const,
              },
              {
                date: result.entryDate,
                category: result.dayCategories.selected,
                prefix: "" as const,
              },
            ].map(({ date, category, prefix }) => (
              <span key={date} className="inline-flex flex-col items-start gap-1">
                {/* Row 1: date + rule-based P- / PP- label badge */}
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-400">{formatDiagnosisDate(date)}:</span>
                  {(() => {
                    const label =
                      prefix === "p"
                        ? getDisplayedPLabel(result)
                        : prefix === "pp"
                          ? getDisplayedPPLabel(result)
                          : null;
                    return label ? (
                      <span
                        className="rounded border px-1 py-0 font-mono text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: exclusiveLabelColor(label), borderColor: exclusiveLabelColor(label) }}
                        title={`Rule-based ${prefix === "pp" ? "PP" : "P"}-day label`}
                      >
                        {label}
                      </span>
                    ) : null;
                  })()}
                </span>
                {/* Row 2: size badge, then the category next to it */}
                {category ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    {renderCPRSizeBadge(category.widthPct, prefix, formatDiagnosisDate(date))}
                    {category.segments ? (
                      category.segments.map((segment) => (
                        <span key={segment.label} className={`font-semibold uppercase tracking-wide ${segment.className}`}>
                          {segment.label}
                        </span>
                      ))
                    ) : (
                      <span className={`font-semibold uppercase tracking-wide ${category.className}`}>
                        {category.label}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-slate-500">Unavailable</span>
                )}
              </span>
            ))}
          </div>

          {/* Exclusive P-bucket: a PASS can still hide the label (same as Screener). */}
          {(() => {
            // `pass` can be null (check not evaluated) — treat as not passed.
            const volCToConBEarly = result.insideR1S1?.detail.includes("reclassified to P-CON-B") ?? false;
            const volCToConAEarly = result.insideR1S1?.detail.includes("reclassified to P-CON-A") ?? false;
            const conB = result.conB.pass === true || volCToConBEarly;
            const rawMomB = result.momB.pass === true;
            const conA = result.conA.pass === true || volCToConAEarly;
            const rawMomA = result.momA.pass === true;
            const vol = result.insideR1S1.pass === true;
            const volA = result.volA.pass === true;
            const volB = result.volB.pass === true;
            // MOM labels require the CON reference-candle guard on their side to fail.
            // A missing guard result is not enough evidence to qualify as MOM.
            // MOM-B: CON-B floor rule fails OR a wick reached S2 (CON-B's S2 rule; MOM-B has no S2 check).
            // MOM-A: CON-A ceiling rule fails OR a wick reached R2 (CON-A's R2 rule; MOM-A has no R2 check).
            const momBGuard = result.volAFloorPass === false || result.s2WickCandle !== null;
            const momAGuard = result.volBCeilingPass === false || result.r2WickCandle !== null;
            const volCToConB = volCToConBEarly;
            const volCToConA = volCToConAEarly;
            // MOM PASS only when the MOM block + guard hold, and neither CON side
            // passes (exclusive). VOL-A/B Candle1 "reclassified to MOM-*" is not a pass.
            const momB =
              !result.pVolBFromS2 &&
              rawMomB &&
              momBGuard &&
              !conA &&
              !conB;
            const momA =
              !result.pVolAFromR2 &&
              rawMomA &&
              momAGuard &&
              !conA &&
              !conB;
            const floorRefNote = result.floorRefCandle
              ? ` Floor reference (min S1/PL ${result.floorLevel}): candle #${result.floorRefCandle.candleNumber} (low ${result.floorRefCandle.low}, high ${result.floorRefCandle.high}).`
              : ` Floor reference (min S1/PL ${result.floorLevel}): none — no candle touched the floor.`;
            const pivotFloorRefNote = result.pivotFloorRefCandle
              ? ` Pivot reference (Pivot ${result.levels.referenceFloor}): candle #${result.pivotFloorRefCandle.candleNumber} (${result.pivotFloorRefCandle.ist} IST; low ${result.pivotFloorRefCandle.low}, high ${result.pivotFloorRefCandle.high}).`
              : ` Pivot reference (Pivot ${result.levels.referenceFloor}): none — no candle touched Pivot.`;
            const pivotRefNote = result.pivotRefCandle
              ? ` Pivot reference (${result.pivotCeilingName} ${result.pivotLevel}): candle #${result.pivotRefCandle.candleNumber} (${result.pivotRefCandle.ist} IST; low ${result.pivotRefCandle.low}, high ${result.pivotRefCandle.high}).`
              : ` Pivot reference (${result.pivotCeilingName} ${result.pivotLevel}): none — no candle touched Pivot.`;
            // Zone majority when both CON-A and CON-B pass; else single-side / MOM / VOL.
            const conSide = pickExclusiveConsolidateSide(
              conA,
              conB,
              result.zoneCounts?.zoneA ?? 0,
              result.zoneCounts?.zoneB ?? 0,
              result.zoneCounts?.above,
              result.zoneCounts?.below,
            );
            const pivotSplit =
              typeof result.zoneCounts?.above === "number" && typeof result.zoneCounts?.below === "number"
                ? `${result.zoneCounts.below} candles below pivot vs ${result.zoneCounts.above} above`
                : null;
            const displayed = getDisplayedPLabel(result);

            /**
             * Short status for the rule-based label. Candle numbers and levels
             * are already shown in each check's own row above.
             */
            const bucketStatus = (name: string, block: PrevDayCheckBlock) => {
              // pass === null means the check could not run (no data) — don't call that a failure.
              if (block.pass === null) return `${name} not evaluated`;
              return block.pass ? `${name} passed` : `${name} failed`;
            };
            const whyVolCExclusive = () => {
              const statuses = [
                bucketStatus("CON-A", result.conA),
                bucketStatus("CON-B", result.conB),
                // MOM-A/MOM-B only count once their CON ceiling/floor guard fails (same as the scanners).
                momA ? "MOM-A passed" : rawMomA ? "MOM-A blocked (CON ceiling rule passed)" : bucketStatus("MOM-A", result.momA),
                momB ? "MOM-B passed" : rawMomB ? "MOM-B blocked (CON floor rule passed)" : bucketStatus("MOM-B", result.momB),
              ];
              return (
                `${statuses.join(", ")}. ` +
                `Floor reference min(S1,PL) ${result.levels.floor} and ceiling reference max(R1,PH) ${result.levels.ceiling}: ` +
                `every completed 15m candle stayed inside that band with no R2/S2 wick → exclusive label is P-VOL-C.`
              );
            };
            const whyVolAExclusive = () => {
              const statuses = [bucketStatus("CON-A", result.conA), bucketStatus("CON-B", result.conB)];
              if (!result.insideR1S1.pass) statuses.push("P-VOL-C failed");
              return (
                `${statuses.join(", ")}. ` +
                `Floor check min(S1,PL) ${result.levels.floor} passed and CON-A Pivot-floor rule failed → P-VOL-A's rules are satisfied. The R1/PH ceiling check is not required.`
              );
            };
            const whyVolBExclusive = () => {
              const statuses = [bucketStatus("CON-A", result.conA), bucketStatus("CON-B", result.conB)];
              if (!result.insideR1S1.pass) statuses.push("P-VOL-C failed");
              return (
                `${statuses.join(", ")}. ` +
                `Ceiling check max(R1,PH) ${result.levels.ceiling} passed and CON-B Pivot-ceiling rule failed; P-VOL-B also requires a failed S1/PL floor rule or an S2 wick.`
              );
            };
            const rows: { name: string; pass: boolean | null; shown: boolean; reason: string }[] = [
              {
                name: "P-CON-A",
                pass: conA,
                shown: displayed === "P-CON-A",
                reason: volCToConA
                  ? (result.insideR1S1?.detail ?? "Reclassified from P-VOL-C (Candle1 Reference Check) to P-CON-A.")
                  : !conA
                  ? `CON-A failed — ${result.conA.label}: ${result.conA.detail}`
                  : displayed === "P-CON-A"
                    ? conB
                      ? `Both CON-A and CON-B passed; ${pivotSplit ?? `zone A midpoints (${result.zoneCounts?.zoneA ?? 0}) >= zone B (${result.zoneCounts?.zoneB ?? 0})`} → exclusive CON-A.`
                      : "CON-A passed → exclusive label is P-CON-A."
                    : conB
                      ? `Both passed; ${pivotSplit ?? `more midpoints in CON-B zone (${result.zoneCounts?.zoneB ?? 0}) than CON-A (${result.zoneCounts?.zoneA ?? 0})`} → exclusive CON-B.`
                      : momB
                        ? "CON-A and MOM-B both passed their rules; the displayed label is P-MOM-B."
                        : "CON-A passed but another exclusive label was selected.",
              },
              {
                name: "P-CON-B",
                pass: conB,
                shown: displayed === "P-CON-B",
                reason: volCToConB
                  ? (result.insideR1S1?.detail ?? "Reclassified from P-VOL-C (Candle1 Reference Check) to P-CON-B.")
                  : displayed === "P-CON-B"
                  ? conA
                    ? `Both CON-A and CON-B passed; ${pivotSplit ?? `zone B midpoints (${result.zoneCounts?.zoneB ?? 0}) > zone A (${result.zoneCounts?.zoneA ?? 0})`} → exclusive CON-B.`
                    : "CON-B passed and CON-A failed → exclusive CON-B."
                  : conB && conA
                    ? `Both passed; ${pivotSplit ?? `zone A midpoints (${result.zoneCounts?.zoneA ?? 0}) >= zone B (${result.zoneCounts?.zoneB ?? 0})`} → exclusive CON-A (not CON-B).`
                    : conB
                      ? "CON-B passed; another matching rule determines the displayed label."
                      : `CON-B failed — ${result.conB.label}: ${result.conB.detail}`,
              },
              {
                name: "P-MOM-B",
                pass: momB,
                shown: displayed === "P-MOM-B",
                reason: result.pVolBFromS2
                  ? "P-VOL-B passed its ceiling and CON-B Pivot-ceiling checks; the S2 touch qualifies VOL-B instead of MOM-B."
                  : result.volB?.detail.includes("reclassified to P-MOM-B")
                  ? result.volB.detail
                  : !momBGuard && result.volAFloorPass === true
                  ? `MOM-B FAIL: it can qualify only when CON-B's S1/PL reference-floor rule fails or a wick reaches S2; the floor rule passed and no candle reached S2.${floorRefNote}`
                  : !momBGuard
                    ? "MOM-B FAIL: CON-B's S1/PL reference-floor rule could not be verified, so MOM-B cannot qualify."
                    : !rawMomB
                      ? `The S1/PL reference-floor rule failed as required, but MOM-B also failed — ${result.momB.label}: ${result.momB.detail}`
                      : conB
                        ? "MOM-B's reference-floor requirement and candle rule passed, but the full CON-B rule also passed; P-CON-B is the displayed label."
                        : result.volAFloorPass === false
                          ? (() => {
                              const fail = result.floorRuleFailure;
                              const floorFailDetail = fail?.failCandle
                                ? fail.refCandle
                                  ? ` (reference candle #${fail.refCandle.candleNumber} low ${fail.refCandle.low}, candle #${fail.failCandle.candleNumber} body below reference low [open ${fail.failCandle.open}, close ${fail.failCandle.close}])`
                                  : ` (no candle touched floor ${result.floorLevel}, candle #${fail.failCandle.candleNumber} body below floor [open ${fail.failCandle.open}, close ${fail.failCandle.close}])`
                                : "";
                              return `CON-B's S1/PL reference-floor rule failed${floorFailDetail} and MOM-B's Pivot-Ceiling reference/Extreme High candle rule passed → exclusive label is P-MOM-B.`;
                            })()
                          : `CON-B failed on the S2 wick rule (candle #${result.s2WickCandle?.candleNumber} wick ${result.s2WickCandle?.low}–${result.s2WickCandle?.high} reached S2) and MOM-B's Pivot-Ceiling reference/Extreme High candle rule passed → exclusive label is P-MOM-B (MOM-B has no S2 check).${floorRefNote}`,
              },
              {
                name: "P-MOM-A",
                pass: momA,
                shown: displayed === "P-MOM-A",
                reason: !momA
                  ? (
                      result.volA?.detail.includes("reclassified to P-MOM-A")
                        ? `${result.volA.detail} However P-MOM-A only qualifies when CON-A's max(PH,R1) ceiling fails or an R2 wick occurs, and it is exclusive of P-CON-A/B — so P-MOM-A is FAIL here${conA ? " (P-CON-A already PASS)" : ""}.`
                        : !momAGuard && result.volBCeilingPass === true
                          ? "MOM-A FAIL: it can qualify only when CON-A's reference-candle ceiling rule fails or a wick reaches R2; the ceiling rule passed and no candle reached R2."
                          : !momAGuard
                            ? "MOM-A FAIL: CON-A's reference-candle ceiling rule could not be verified, so MOM-A cannot qualify."
                            : conA || conB
                              ? `MOM-A cannot PASS while ${conA ? "P-CON-A" : "P-CON-B"} is PASS (exclusive).`
                              : !rawMomA
                                ? `MOM-A failed — ${result.momA.label}: ${result.momA.detail}`
                                : "MOM-A failed."
                    )
                  : "CON-A's reference-candle ceiling rule failed (or R2 wick) and MOM-A's Pivot/Extreme Low candle rule passed → exclusive label is P-MOM-A.",
              },
              {
                name: "P-VOL-C",
                pass: vol,
                shown: displayed === "P-VOL-C" || displayed === "P-VOL-C ✗",
                reason: !vol
                  ? result.insideR1S1.detail
                  : conB || momB || conA || momA
                    ? `P-VOL-C passed both band rules and CON/MOM Pivot rules failed; ${displayed} is the displayed label for another matching rule.`
                    : whyVolCExclusive(),
              },
              {
                name: "P-VOL-A",
                pass: result.volA.pass,
                shown: displayed === "P-VOL-A" || displayed === "P-VOL-A ✗",
                reason: !volA
                  ? result.volA.detail
                  : result.pVolAFromR2
                    ? `${result.volA.detail}`
                  : conB || momB || conA || momA
                    ? `P-VOL-A passed its floor and CON-A Pivot-floor rules; ${displayed} is the displayed label for another matching rule.`
                    : whyVolAExclusive(),
              },
              {
                name: "P-VOL-B",
                pass: result.volB.pass,
                shown: displayed === "P-VOL-B" || displayed === "P-VOL-B ✗",
                reason: !volB
                  ? result.volB.detail
                  : result.pVolBFromS2
                    ? result.volB.detail
                  : conB || momB || conA || momA
                    ? `P-VOL-B passed its ceiling and CON-B Pivot-ceiling rules plus its floor-failure/S2 gate; ${displayed} is the displayed label for another matching rule.`
                    : whyVolBExclusive(),
              },
            ];
            // CON-B and VOL-A share the min(S1,PL) floor rule — show its reference candle.
            // P-VOL-A references the Pivot floor rule when CON-A floor rule passed — show its reference candle.
            // P-VOL-B references the Pivot ceiling rule — show its reference candle.
            // P-VOL-C references Pivot rules when either CON/MOM Pivot rule passed — show its reference candle(s).
            for (const row of rows) {
              if (row.name === "P-CON-A" && conA) row.reason += pivotFloorRefNote;
              if (row.name === "P-CON-B" && conB) row.reason += pivotRefNote;
              if (row.name === "P-CON-B") row.reason += floorRefNote;
              if (row.name === "P-VOL-C") {
                if (result.conAFloorPass === true && result.conBCeilingPass === true) {
                  row.reason += pivotFloorRefNote + pivotRefNote;
                } else if (result.conAFloorPass === true) {
                  row.reason += pivotFloorRefNote;
                } else if (result.conBCeilingPass === true) {
                  row.reason += pivotRefNote;
                }
              }
              if (row.name === "P-VOL-A") {
                if (result.conAFloorPass === true) row.reason += pivotFloorRefNote;
                else row.reason += floorRefNote;
              }
              if (row.name === "P-VOL-B") row.reason += pivotRefNote;
            }
            return (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 px-4 py-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
                    Screener / Backtest rule-based label
                  </span>
                  {displayed ? (
                    <span className="font-mono text-xs font-bold text-cyan-200">{displayed}</span>
                  ) : (
                    <span className="text-[11px] text-slate-500">none (no exclusive P-bucket)</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Classification rules:{" "}
                  <span className="font-mono text-slate-300">
                    MOM-B requires the CON-B floor check to fail or an S2 wick; MOM-A requires the CON-A ceiling check to fail or an R2 wick; P-VOL-C requires both band checks (min S1/PL floor and max R1/PH ceiling) to pass with no R2/S2 wick; P-VOL-A requires its floor and CON-A Pivot-floor rules to pass/fail respectively; P-VOL-B requires its ceiling (max R1/PH) plus either a failed CON-B S1/PL reference-floor rule or an S2 wick. VOL-A does not require the R1/PH ceiling check to fail. If CON-A and CON-B both pass, zone counts choose the CON side (tie→A).
                  </span>
                  . Each row below reports its own rule result; the displayed label is the rule-based category shown by Screener / Backtest.
                </p>
                <ul className="space-y-1.5">
                  {rows.map((row) => (
                    <li
                      key={row.name}
                      className="text-[11px] leading-snug flex flex-col sm:flex-row sm:gap-2"
                    >
                      <span className="font-mono font-semibold shrink-0 min-w-[9.5rem]">
                        <span className={row.pass === true ? "text-emerald-400" : row.pass === false ? "text-rose-400" : "text-amber-400"}>
                          {row.name}
                        </span>
                        <span className="text-slate-500 font-normal">
                          {" "}
                          {row.pass === true ? "PASS" : row.pass === false ? "FAIL" : "NO DATA"}
                          {row.shown ? " · Shown" : row.pass ? " · Hidden" : ""}
                        </span>
                      </span>
                      <span className="text-slate-400">{row.reason}</span>
                      {row.shown && (row.name === "P-VOL-C" || row.name === "P-VOL-A" || row.name === "P-VOL-B") && (() => {
                        const isVolC = row.name === "P-VOL-C";
                        const isVolA = row.name === "P-VOL-A";
                        const lime = isVolC ? result.pVolCLime : isVolA ? result.pVolALime : result.pVolBLime;
                        const colorReason = isVolC ? result.pVolCColorReason : isVolA ? result.pVolAColorReason : result.pVolBColorReason;
                        const volumeLabel = isVolC ? "VOL-C" : isVolA ? "VOL-A" : "VOL-B";
                        return (
                          <span className="rounded border border-slate-700/70 bg-slate-950/40 px-2 py-1 text-slate-300 sm:ml-[9.5rem]">
                            <strong className="font-mono" style={{ color: lime ? "#a3e635" : "#ff637e" }}>
                              {volumeLabel} BADGE COLOR: {lime ? "LIME" : "RED ✗"}
                            </strong>
                            {" — "}{colorReason}
                          </span>
                        );
                      })()}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}

          {/* PDay Pivot: candles fully below / touching / fully above (wick range) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Below Pivot */}
            <div className="rounded-xl border border-pink-400/35 bg-[#141220] p-3.5">
              <div className="flex items-center justify-between mb-2 gap-2">
                <span className="font-mono text-xs font-bold text-[#ff6bb5] tracking-wide">
                  CANDLES BELOW PIVOT
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-pink-400/15 text-[#ff6bb5] border border-pink-400/40 shrink-0">
                  {result.pivotBelowCandles.length}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono mb-2">Pivot {result.pivotClassifyLevel}</div>
              {result.pivotBelowCandles.length === 0 ? (
                <div className="text-[11px] text-slate-500 italic">None fully below Pivot</div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {result.pivotBelowCandles.map((c) => (
                    <span
                      key={`below-${c.candleNumber}`}
                      title={`Candle #${c.candleNumber} (${c.ist} IST)\nBody: ${c.open} → ${c.close}\nHigh: ${c.high} · Low: ${c.low}`}
                      className="flex flex-col items-center text-center px-1.5 py-1.5 rounded font-mono bg-pink-400/15 text-pink-200 border border-pink-400/40 min-w-0"
                    >
                      <span className="font-semibold text-[11px]">#{c.candleNumber}</span>
                      <span className="text-[9px] text-[#ff6bb5]/80">({c.ist})</span>
                      <span className="text-[10px] text-pink-100/90 mt-0.5 leading-tight">H {c.high}</span>
                      <span className="text-[10px] text-pink-100/90 leading-tight">L {c.low}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Touching Pivot */}
            
            {/* Touching Pivot */}
            <div className="rounded-xl border border-amber-400/40 bg-[#1a1810] p-3.5">
              <div className="flex items-center justify-between mb-2 gap-2">
                <span className="font-mono text-xs font-bold text-amber-300 tracking-wide">
                  CANDLES TOUCHING PDAY PIVOT
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-400/40 shrink-0">
                  {result.pivotTouchCandles.length}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono mb-2">Pivot {result.pivotClassifyLevel}</div>
              {result.pivotTouchCandles.length === 0 ? (
                <div className="text-[11px] text-slate-500 italic">None touching Pivot</div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {result.pivotTouchCandles.map((c) => (
                    <span
                      key={`touch-${c.candleNumber}`}
                      title={`Candle #${c.candleNumber} (${c.ist} IST)\nBody: ${c.open} → ${c.close}\nHigh: ${c.high} · Low: ${c.low}`}
                      className="flex flex-col items-center text-center px-1.5 py-1.5 rounded font-mono bg-amber-400/15 text-amber-100 border border-amber-400/40 min-w-0"
                    >
                      <span className="font-semibold text-[11px]">#{c.candleNumber}</span>
                      <span className="text-[9px] text-amber-300/80">({c.ist})</span>
                      <span className="text-[10px] text-amber-50/90 mt-0.5 leading-tight">H {c.high}</span>
                      <span className="text-[10px] text-amber-50/90 leading-tight">L {c.low}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

{/* Above Pivot */}
            <div className="rounded-xl border border-emerald-500/25 bg-[#0e1c1e] p-3.5">
              <div className="flex items-center justify-between mb-2 gap-2">
                <span className="font-mono text-xs font-bold text-emerald-400 tracking-wide">
                  CANDLES ABOVE PIVOT
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                  {result.pivotAboveCandles.length}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono mb-2">Pivot {result.pivotClassifyLevel}</div>
              {result.pivotAboveCandles.length === 0 ? (
                <div className="text-[11px] text-slate-500 italic">None fully above Pivot</div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {result.pivotAboveCandles.map((c) => (
                    <span
                      key={`above-${c.candleNumber}`}
                      title={`Candle #${c.candleNumber} (${c.ist} IST)\nBody: ${c.open} → ${c.close}\nHigh: ${c.high} · Low: ${c.low}`}
                      className="flex flex-col items-center text-center px-1.5 py-1.5 rounded font-mono bg-emerald-500/15 text-emerald-200 border border-emerald-500/30 min-w-0"
                    >
                      <span className="font-semibold text-[11px]">#{c.candleNumber}</span>
                      <span className="text-[9px] text-emerald-400/80">({c.ist})</span>
                      <span className="text-[10px] text-emerald-100/90 mt-0.5 leading-tight">H {c.high}</span>
                      <span className="text-[10px] text-emerald-100/90 leading-tight">L {c.low}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>


          {(
            [
              {
                key: "conB" as const,
                title: "P-CONSOLIDATE-B",
                levels: `${result.levels.pivotCeilingName} ${result.levels.conBPivot} · floor ${result.levels.floor}`,
                tonePass: "border-pink-400/40 bg-pink-400/10",
                textPass: "text-[#ff6bb5]",
                levelType: "PIVOT_CEILING" as const,
              },
              {
                key: "momB" as const,
                title: "P-MOM-B",
                levels: `${result.levels.pivotCeilingName} ${result.levels.conBPivot} · no floor`,
                tonePass: "border-violet-500/30 bg-violet-500/5",
                textPass: "text-violet-300",
                levelType: "PIVOT_CEILING" as const,
              },
              {
                key: "conA" as const,
                title: "P-CON-A",
                levels: `Pivot floor ${result.levels.referenceFloor} · ceiling ${result.levels.ceiling}`,
                tonePass: "border-emerald-500/30 bg-emerald-500/5",
                textPass: "text-emerald-400",
                levelType: "PIVOT" as const,
              },
              {
                key: "momA" as const,
                title: "P-MOM-A",
                levels: `Pivot floor ${result.levels.referenceFloor} · no ceiling`,
                tonePass: "border-cyan-500/30 bg-cyan-500/5",
                textPass: "text-cyan-300",
                levelType: "PIVOT" as const,
              },
              {
                key: "insideR1S1" as const,
                title: "P-VOL-C",
                levels: `min(S1,PL) ${result.levels.floor} · max(R1,PH) ${result.levels.ceiling}`,
                tonePass: "border-violet-500/30 bg-violet-500/5",
                textPass: "text-violet-300",
                levelType: "BAND" as const,
              },
            ] as const
          ).map(({ key, title, levels, tonePass, textPass, levelType }) => {
            const block = result[key];
            const ok = block.pass === true;
            const isBand = levelType === "BAND";
            const candleMatches = isBand
              ? []
              : levelType === "PIVOT_CEILING"
                ? result.pivotCeilingCandles
                : result.pivotCandles;
            const levelLabel = levelType === "PIVOT_CEILING" ? result.levels.pivotCeilingName : "Pivot";
            const levelVal = levelType === "PIVOT_CEILING" ? result.levels.conBPivot : result.levels.referenceFloor;
            return (
              <div
                key={key}
                className={`rounded-xl border px-4 py-3 ${
                  ok ? tonePass : "border-rose-500/30 bg-rose-500/5"
                }`}
              >
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span
                    className={`font-mono text-xs font-bold uppercase tracking-wider ${
                      ok ? textPass : "text-rose-400"
                    }`}
                  >
                    {title} {ok ? "PASS" : "✗"}
                  </span>
                  <span className="text-[10px] text-slate-500">{levels}</span>
                </div>
                {!ok && (
                  <div className="font-mono text-[12px] text-rose-300/90">
                    {title} {block.label}
                  </div>
                )}
                <div className="mt-1 text-[11px] leading-relaxed text-slate-300">{block.detail}</div>

                {isBand && !ok && block.failCandleNumber != null ? (
                  <div className="mt-2.5 pt-2 border-t border-slate-700/40 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400 font-mono text-[10px] uppercase">
                      Failed candle
                    </span>
                    <span
                      className="inline-flex items-center px-1.5 py-0.5 rounded font-mono text-[10px] border bg-rose-500/15 text-rose-300 border-rose-400/40"
                      title={
                        block.failSide === "ceiling"
                          ? `High ${block.failHigh} > max(R1,PH)`
                          : block.failSide === "floor"
                            ? `Low ${block.failLow} < min(S1,PL)`
                            : `Broke both sides of the band`
                      }
                    >
                      #{block.failCandleNumber}
                      {block.failSide === "ceiling"
                        ? " · above max(R1,PH)"
                        : block.failSide === "floor"
                          ? " · below min(S1,PL)"
                          : block.failSide === "both"
                            ? " · above R1/PH & below S1/PL"
                            : ""}
                    </span>
                  </div>
                ) : null}

              </div>
            );
          })}

          {/* ── PP-day CON-A / CON-B (exclusive B > A) ───────────────── */}
          {(result.ppConA || result.ppConB || result.ppMomA || result.ppMomB || result.ppVolatile) && result.ppLevels ? (
            <div className="space-y-3 pt-2 border-t border-[#22354a]">
              <div className="text-[11px] text-slate-400">
                <span className="font-semibold uppercase tracking-wider text-teal-400/90">
                  Prevprev day — 15m PP rule checks
                </span>
                {" · session "}
                <span className="font-mono text-slate-200">{result.ppSessionLabel}</span>
                {" · levels from ppCPR"}
              </div>
              {(() => {
                const volCToConB = result.ppVolatile?.detail.includes("reclassified to PP-CON-B") ?? false;
                const volCToConA = result.ppVolatile?.detail.includes("reclassified to PP-CON-A") ?? false;
                // VOL-C Candle1 → CON-B/A: count as CON pass for this list, never as MOM.
                const ppB = result.ppConB?.pass === true || volCToConB;
                const ppA = result.ppConA?.pass === true || volCToConA;
                // MOM PASS only with MOM block + exclusive of both CON sides.
                // VOL-A/B Candle1 "reclassified to MOM-*" is not itself a MOM pass.
                const ppMomB =
                  !result.ppVolBFromS2 &&
                  result.ppMomB?.pass === true &&
                  !ppA &&
                  !ppB;
                const ppMomA =
                  !result.ppVolAFromR2 &&
                  result.ppMomA?.pass === true &&
                  !ppA &&
                  !ppB;
                const ppVol = result.ppVolatile?.pass === true;
                const ppVolA = result.ppVolA?.pass === true;
                const ppVolB = result.ppVolB?.pass === true;
                const displayed = getDisplayedPPLabel(result);
                const ppRows: { name: string; pass: boolean | null; shown: boolean; reason: string }[] = [
                  {
                    name: "PP-CON-A",
                    pass: ppA,
                    shown: displayed === "PP-CON-A",
                    reason: volCToConA
                      ? (result.ppVolatile?.detail ?? "Reclassified from PP-VOL-C (Candle1 Reference Check) to PP-CON-A.")
                      : !ppA
                      ? stripFailNoise(result.ppConA?.detail, "broke below Pivot reference.")
                      : ppB || ppMomB
                        ? `PP-CON-A passed its rule; ${displayed} is shown for another matching PP rule.`
                        : `PP-CON-A passed its Pivot reference-floor and ceiling rule; it is the displayed PP label.`,
                  },
                  {
                    name: "PP-CON-B",
                    pass: ppB,
                    shown: displayed === "PP-CON-B",
                    reason: volCToConB
                      ? (result.ppVolatile?.detail ?? "Reclassified from PP-VOL-C (Candle1 Reference Check) to PP-CON-B.")
                      : ppB
                      ? `PP-CON-B passed its Pivot Ceiling reference and min(S1,PL) Floor rule${
                          result.ppFloorRefCandle
                            ? ` (candle #${result.ppFloorRefCandle.candleNumber}: low ${result.ppFloorRefCandle.low}, high ${result.ppFloorRefCandle.high})`
                            : ""
                        }; it is the displayed PP label.`
                      : stripFailNoise(result.ppConB?.detail, "broke CON-B pivot reference rules."),
                  },
                  {
                    name: "PP-MOM-B",
                    pass: ppMomB,
                    shown: displayed === "PP-MOM-B",
                    reason: result.ppVolBFromS2
                      ? "PP-VOL-B passed its ceiling and CON-B Pivot-ceiling checks; the S2 touch qualifies VOL-B instead of MOM-B."
                      : result.ppVolB?.detail.includes("reclassified to PP-MOM-B")
                        ? result.ppVolB.detail
                          : !ppMomB
                      ? stripFailNoise(result.ppMomB?.detail, "MOM-B can qualify only when CON-B floor fails.")
                      : ppB
                        ? "PP-MOM-B passed its rule; PP-CON-B is shown for another matching PP rule."
                        : (() => {
                            const fail = result.ppFloorRuleFailure;
                            const floorFailDetail = fail?.failCandle
                              ? fail.refCandle
                                ? `reference candle #${fail.refCandle.candleNumber} low ${fail.refCandle.low}, candle #${fail.failCandle.candleNumber} body below reference low (open ${fail.failCandle.open}, close ${fail.failCandle.close})`
                                : `no candle touched floor ${result.ppLevels?.floor ?? ""}, candle #${fail.failCandle.candleNumber} body below floor (open ${fail.failCandle.open}, close ${fail.failCandle.close})`
                              : null;
                            const floorReason = floorFailDetail
                              ? `CON-B's min(S1,PL) floor rule failed (qualifying MOM-B: ${floorFailDetail})`
                              : result.ppS2WickCandle
                                ? `CON-B failed on S2 wick rule (qualifying MOM-B · candle #${result.ppS2WickCandle.candleNumber} wick reached S2)`
                                : "CON-B's min(S1,PL) floor rule failed (qualifying MOM-B)";
                            return `PP-MOM-B passed — ${floorReason}, and Pivot-Ceiling reference and Extreme High wick checks passed without the PL/S1 floor or S2 check (Pivot ${result.ppLevels?.conBPivot ?? result.ppPivotLevel ?? ""}) → exclusive PP label is PP-MOM-B.`;
                          })(),
                  },
                  {
                    name: "PP-MOM-A",
                    pass: ppMomA,
                    shown: displayed === "PP-MOM-A",
                    reason: !ppMomA
                      ? (
                          result.ppVolA?.detail.includes("reclassified to PP-MOM-A")
                            ? `${result.ppVolA.detail} However PP-MOM-A only qualifies when CON-A's max(PH,R1) ceiling fails or an R2 wick occurs, and it is exclusive of PP-CON-A/B — so PP-MOM-A is FAIL here${ppA ? " (PP-CON-A already PASS)" : ""}.`
                            : stripFailNoise(result.ppMomA?.detail, "MOM-A can qualify only when CON-A ceiling fails.")
                        )
                      : `PP-MOM-A passed — CON-A's max(PH,R1) ceiling rule failed (or R2 wick), exclusive of PP-CON-A/B (Pivot ${result.ppLevels?.referenceFloor ?? result.ppPivotLevel ?? ""}) → exclusive PP label is PP-MOM-A.`,
                  },
                  {
                    name: "PP-VOL-C",
                    pass: ppVol,
                    shown: displayed === "PP-VOL-C" || displayed === "PP-VOL-C ✗",
                    reason: !ppVol
                      ? (result.ppVolatile?.detail ?? "PP-VOL-C failed.")
                      : ppB || ppMomB || ppA || ppMomA
                        ? `PP-VOL-C passed its rule; ${displayed} is shown for another matching PP rule.`
                        : `Exclusive PP label is PP-VOL-C.`,
                  },
                  {
                    name: "PP-VOL-A",
                    pass: result.ppVolA?.pass ?? null,
                    shown: displayed === "PP-VOL-A" || displayed === "PP-VOL-A ✗",
                    reason: !ppVolA
                      ? (result.ppVolA?.detail ?? "PP-VOL-A failed.")
                      : result.ppVolAFromR2
                        ? `${result.ppVolA?.detail}`
                      : ppB || ppMomB || ppA || ppMomA
                          ? `PP-VOL-A rule passed; ${displayed} is shown for another matching PP rule.`
                          : "PP-VOL-A floor and CON-A Pivot-floor rules are satisfied; no PP-VOL-C ceiling failure is required.",
                  },
                  {
                    name: "PP-VOL-B",
                    pass: result.ppVolB?.pass ?? null,
                    shown: displayed === "PP-VOL-B" || displayed === "PP-VOL-B ✗",
                    reason: !ppVolB
                      ? (result.ppVolB?.detail ?? "PP-VOL-B failed.")
                      : result.ppVolBFromS2
                        ? result.ppVolB?.detail ?? "PP-VOL-B qualified by the S2 touch."
                      : ppB || ppMomB || ppA || ppMomA
                            ? `PP-VOL-B rule passed; ${displayed} is shown for another matching PP rule.`
                              : "PP-VOL-B ceiling and CON-B Pivot-ceiling rules are satisfied, along with a failed CON-B floor rule or S2 wick.",
                  },
                ];
                const ppPivotFloorRefNote = result.ppPivotFloorRefCandle
                  ? ` Pivot reference (Pivot ${result.ppPivotLevel ?? result.ppLevels.referenceFloor}): candle #${result.ppPivotFloorRefCandle.candleNumber} (${result.ppPivotFloorRefCandle.ist} IST; low ${result.ppPivotFloorRefCandle.low}, high ${result.ppPivotFloorRefCandle.high}).`
                  : ` Pivot reference (Pivot ${result.ppPivotLevel ?? result.ppLevels.referenceFloor}): none — no candle touched Pivot.`;
                const ppPivotRefNote = result.ppPivotRefCandle
                  ? ` Pivot reference (Pivot ${result.ppPivotLevel ?? result.ppLevels.conBPivot}): candle #${result.ppPivotRefCandle.candleNumber} (${result.ppPivotRefCandle.ist} IST; low ${result.ppPivotRefCandle.low}, high ${result.ppPivotRefCandle.high}).`
                  : ` Pivot reference (Pivot ${result.ppPivotLevel ?? result.ppLevels.conBPivot}): none — no candle touched Pivot.`;
                for (const row of ppRows) {
                  if (row.name === "PP-CON-A" && ppA) row.reason += ppPivotFloorRefNote;
                  if (row.name === "PP-CON-B" && ppB) row.reason += ppPivotRefNote;
                  if (row.name === "PP-VOL-C") {
                    if (result.ppConAFloorPass === true && result.ppConBCeilingPass === true) {
                      row.reason += ppPivotFloorRefNote + ppPivotRefNote;
                    } else if (result.ppConAFloorPass === true) {
                      row.reason += ppPivotFloorRefNote;
                    } else if (result.ppConBCeilingPass === true) {
                      row.reason += ppPivotRefNote;
                    }
                  }
                  if (row.name === "PP-VOL-A" && result.ppConAFloorPass === true) row.reason += ppPivotFloorRefNote;
                  if (row.name === "PP-VOL-B") row.reason += ppPivotRefNote;
                }
                return (
                  <div className="rounded-xl border border-teal-500/30 bg-teal-500/5 px-4 py-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-400">
                        Rule-based PP label
                      </span>
                      {displayed ? (
                        <span className="font-mono text-xs font-bold text-teal-200">{displayed}</span>
                      ) : (
                        <span className="text-[11px] text-slate-500">none</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Rule conditions:{" "}
                      <span className="font-mono text-slate-300">
                        PP-VOL-C requires both band checks (min S1/PL floor and max R1/PH ceiling) to pass with no R2/S2 wick; PP-VOL-A requires its floor and CON-A Pivot-floor rules; PP-VOL-B requires its ceiling (max R1/PH) plus either a failed CON-B S1/PL reference-floor rule or an S2 wick. PP-VOL-A does not require the R1/PH ceiling check to fail.
                      </span>
                      {" "}Each PP-VOL status is determined by these conditions.
                    </p>
                    <ul className="space-y-1 text-[11px] text-slate-400">
                      {ppRows.map((row) => (
                        <li key={row.name}>
                          <span className={`font-mono font-semibold ${row.pass === true ? "text-emerald-400" : row.pass === false ? "text-rose-400" : "text-amber-400"}`}>
                            {row.name}
                          </span>
                          {row.pass === true ? " PASS" : row.pass === false ? " FAIL" : " NO DATA"}
                          {row.shown ? " · Shown" : row.pass ? " · Hidden" : ""}
                          {" — "}
                          {row.reason}
                          {row.shown && (row.name === "PP-VOL-C" || row.name === "PP-VOL-A" || row.name === "PP-VOL-B") && (() => {
                            const isVolC = row.name === "PP-VOL-C";
                            const isVolA = row.name === "PP-VOL-A";
                            const lime = isVolC ? result.ppVolCLime : isVolA ? result.ppVolALime : result.ppVolBLime;
                            const colorReason = isVolC ? result.ppVolCColorReason : isVolA ? result.ppVolAColorReason : result.ppVolBColorReason;
                            const volumeLabel = isVolC ? "VOL-C" : isVolA ? "VOL-A" : "VOL-B";
                            return (
                              <div className="mt-1 rounded border border-slate-700/70 bg-slate-950/40 px-2 py-1 text-slate-300 sm:ml-[9.5rem]">
                                <strong className="font-mono" style={{ color: lime ? "#a3e635" : "#ff637e" }}>
                                  {volumeLabel} BADGE COLOR: {lime ? "LIME" : "RED ✗"}
                                </strong>
                                {" — "}{colorReason}
                              </div>
                            );
                          })()}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-xl border border-pink-400/35 bg-[#141220] p-3.5">
                  <div className="flex items-center justify-between mb-2 gap-2">
                    <span className="font-mono text-xs font-bold text-[#ff6bb5] tracking-wide">
                      PP CANDLES BELOW PIVOT
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-pink-400/15 text-[#ff6bb5] border border-pink-400/40 shrink-0">
                      {result.ppPivotBelowCandles.length}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono mb-2">
                    Pivot {result.ppPivotClassifyLevel ?? result.ppLevels.referenceFloor}
                  </div>
                  {result.ppPivotBelowCandles.length === 0 ? (
                    <div className="text-[11px] text-slate-500 italic">None fully below Pivot</div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                      {result.ppPivotBelowCandles.map((c) => (
                        <span
                          key={`pp-below-${c.candleNumber}`}
                          title={`Candle #${c.candleNumber} (${c.ist} IST)\nBody: ${c.open} → ${c.close}\nHigh: ${c.high} · Low: ${c.low}`}
                          className="flex flex-col items-center text-center px-1.5 py-1.5 rounded font-mono bg-pink-400/15 text-pink-200 border border-pink-400/40 min-w-0"
                        >
                          <span className="font-semibold text-[11px]">#{c.candleNumber}</span>
                          <span className="text-[9px] text-[#ff6bb5]/80">({c.ist})</span>
                          <span className="text-[10px] text-pink-100/90 mt-0.5 leading-tight">H {c.high}</span>
                          <span className="text-[10px] text-pink-100/90 leading-tight">L {c.low}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                
                {/* PP Touching Pivot */}
                <div className="rounded-xl border border-amber-400/40 bg-[#1a1810] p-3.5">
                  <div className="flex items-center justify-between mb-2 gap-2">
                    <span className="font-mono text-xs font-bold text-amber-300 tracking-wide">
                      PP CANDLES TOUCHING PPDAY PIVOT
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-400/40 shrink-0">
                      {result.ppPivotTouchCandles.length}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono mb-2">
                    Pivot {result.ppPivotClassifyLevel ?? result.ppLevels.referenceFloor}
                  </div>
                  {result.ppPivotTouchCandles.length === 0 ? (
                    <div className="text-[11px] text-slate-500 italic">None touching Pivot</div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                      {result.ppPivotTouchCandles.map((c) => (
                        <span
                          key={`pp-touch-${c.candleNumber}`}
                          title={`Candle #${c.candleNumber} (${c.ist} IST)\nBody: ${c.open} → ${c.close}\nHigh: ${c.high} · Low: ${c.low}`}
                          className="flex flex-col items-center text-center px-1.5 py-1.5 rounded font-mono bg-amber-400/15 text-amber-100 border border-amber-400/40 min-w-0"
                        >
                          <span className="font-semibold text-[11px]">#{c.candleNumber}</span>
                          <span className="text-[9px] text-amber-300/80">({c.ist})</span>
                          <span className="text-[10px] text-amber-50/90 mt-0.5 leading-tight">H {c.high}</span>
                          <span className="text-[10px] text-amber-50/90 leading-tight">L {c.low}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

<div className="rounded-xl border border-emerald-500/25 bg-[#0e1c1e] p-3.5">
                  <div className="flex items-center justify-between mb-2 gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-400 tracking-wide">
                      PP CANDLES ABOVE PIVOT
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                      {result.ppPivotAboveCandles.length}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono mb-2">
                    Pivot {result.ppPivotClassifyLevel ?? result.ppLevels.referenceFloor}
                  </div>
                  {result.ppPivotAboveCandles.length === 0 ? (
                    <div className="text-[11px] text-slate-500 italic">None fully above Pivot</div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                      {result.ppPivotAboveCandles.map((c) => (
                        <span
                          key={`pp-above-${c.candleNumber}`}
                          title={`Candle #${c.candleNumber} (${c.ist} IST)\nBody: ${c.open} → ${c.close}\nHigh: ${c.high} · Low: ${c.low}`}
                          className="flex flex-col items-center text-center px-1.5 py-1.5 rounded font-mono bg-emerald-500/15 text-emerald-200 border border-emerald-500/30 min-w-0"
                        >
                          <span className="font-semibold text-[11px]">#{c.candleNumber}</span>
                          <span className="text-[9px] text-emerald-400/80">({c.ist})</span>
                          <span className="text-[10px] text-emerald-100/90 mt-0.5 leading-tight">H {c.high}</span>
                          <span className="text-[10px] text-emerald-100/90 leading-tight">L {c.low}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {(
                [
                  {
                    key: "ppConB" as const,
                    title: "PP-CONSOLIDATE-B",
                    levels: `${result.ppLevels.pivotCeilingName} ${result.ppLevels.conBPivot} · floor ${result.ppLevels.floor}`,
                    tonePass: "border-pink-400/40 bg-pink-400/10",
                    textPass: "text-[#ff6bb5]",
                    block: result.ppConB,
                    matches: result.ppPivotCeilingCandles,
                    levelLabel: result.ppLevels.pivotCeilingName,
                    levelVal: result.ppLevels.conBPivot,
                  },
                  {
                    key: "ppConA" as const,
                    title: "PP-CONSOLIDATE-A",
                    levels: `Pivot floor ${result.ppLevels.referenceFloor} · ceiling ${result.ppLevels.ceiling}`,
                    tonePass: "border-emerald-500/30 bg-emerald-500/5",
                    textPass: "text-emerald-400",
                    block: result.ppConA,
                    matches: result.ppPivotCandles,
                    levelLabel: "Pivot",
                    levelVal: result.ppLevels.referenceFloor,
                  },
                  {
                    key: "ppMomB" as const,
                    title: "PP-MOM-B",
                    levels: `${result.ppLevels.pivotCeilingName} ${result.ppLevels.conBPivot} · no floor`,
                    tonePass: "border-violet-500/30 bg-violet-500/5",
                    textPass: "text-violet-300",
                    block: result.ppMomB,
                    matches: result.ppPivotCeilingCandles,
                    levelLabel: result.ppLevels.pivotCeilingName,
                    levelVal: result.ppLevels.conBPivot,
                  },
                  {
                    key: "ppMomA" as const,
                    title: "PP-MOM-A",
                    levels: `Pivot floor ${result.ppLevels.referenceFloor} · no ceiling`,
                    tonePass: "border-cyan-500/30 bg-cyan-500/5",
                    textPass: "text-cyan-300",
                    block: result.ppMomA,
                    matches: result.ppPivotCandles,
                    levelLabel: "Pivot",
                    levelVal: result.ppLevels.referenceFloor,
                  },
                  {
                    key: "ppVolatile" as const,
                    title: "PP-VOL-C",
                    levels: `floor ${result.ppLevels.floor} · ceiling ${result.ppLevels.ceiling}`,
                    tonePass: "border-fuchsia-500/30 bg-fuchsia-500/5",
                    textPass: "text-fuchsia-300",
                    block: result.ppVolatile,
                    matches: [] as typeof result.ppPivotCandles,
                    levelLabel: "band",
                    levelVal: result.ppLevels.floor,
                  },
                ] as const
              ).filter(({ block }) => block != null).map(({ key, title, levels, tonePass, textPass, block, matches, levelLabel, levelVal }) => {
                const ok = block!.pass === true;
                return (
                  <div
                    key={key}
                    className={`rounded-xl border px-4 py-3 ${ok ? tonePass : "border-rose-500/30 bg-rose-500/5"}`}
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className={`font-mono text-xs font-bold uppercase tracking-wider ${ok ? textPass : "text-rose-400"}`}>
                        {title} {ok ? "PASS" : "✗"}
                      </span>
                      <span className="text-[10px] text-slate-500">{levels}</span>
                    </div>
                    {!ok && (
                      <div className="font-mono text-[12px] text-rose-300/90">
                        {title} {block!.label}
                      </div>
                    )}
                    <div className="mt-1 text-[11px] leading-relaxed text-slate-300">{block!.detail}</div>
                    
                  </div>
                );
              })}
            </div>
          ) : result.ppSessionLabel === null ? (
            <div className="text-[11px] text-slate-500 italic pt-2 border-t border-[#22354a]">
              PP-day section skipped — ppCPR levels unavailable for this entry date.
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}


export default function PatternStats() {
  const source: BacktestSource = "binance";
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; symbol: string } | null>(null);
  const [rows, setRows] = useState<PatternCensusRow[] | null>(null);
  // TEMPORARY DEBUG ADDITION — see CategoryComboRow in backtest.ts.
  const [combos, setCombos] = useState<CategoryComboRow[] | null>(null);
  // Per-category distinct-symbol counts — see CategoryMatchRow in backtest.ts.
  const [categoryMatches, setCategoryMatches] = useState<CategoryMatchRow[] | null>(null);
  // Unclassified matches breakdown per top-level pattern
  const [unclassified, setUnclassified] = useState<Record<string, UnclassifiedPatternMatch[]> | null>(null);
  const [error, setError] = useState<string | null>(null);
  // "" = All categories. Options come from ViewsSidebar's own `pivotcategories`
  // (see CATEGORY_FILTER_OPTIONS above) so this dropdown always matches the
  // left-nav sidebar's category list/labels exactly, rather than maintaining
  // a second copy of it here.
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [chartRecords, setChartRecords] = useState<StoredChartLinkRecord[] | null>(null);
  const [chartRecordsLoading, setChartRecordsLoading] = useState(false);
  const [chartRecordsError, setChartRecordsError] = useState<string | null>(null);
  const [chartReloadKey, setChartReloadKey] = useState(0);
  const [chartStartDateFilter, setChartStartDateFilter] = useState("");
  const [chartEndDateFilter, setChartEndDateFilter] = useState("");

  useEffect(() => {
    if (categoryFilter !== CHARTS_CATEGORY_KEY && categoryFilter !== SIGNALS_CATEGORY_KEY) return;

    let cancelled = false;
    setChartRecordsLoading(true);
    setChartRecordsError(null);
    getAllChartLinkRecords()
      .then((records) => {
        if (!cancelled) setChartRecords(records);
      })
      .catch((e) => {
        if (!cancelled) {
          setChartRecordsError(e instanceof Error ? e.message : "Check your connection and Firebase access.");
        }
      })
      .finally(() => {
        if (!cancelled) setChartRecordsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [categoryFilter, chartReloadKey]);

  const treeSignature = useMemo(buildTreeSignature, [VIEWS, VIEWS.length]);
  const [scannedTreeSignature, setScannedTreeSignature] = useState<string | null>(null);
  const hasStaleResults = rows !== null && scannedTreeSignature !== treeSignature;
  const treeMeta = useMemo(() => buildTreeMeta(), [treeSignature]);
  // rows/emptyCount/etc. below narrow to just the selected category when one
  // is chosen, so the summary chips and boxes reflect the same scope as the
  // dropdown — "All categories" (categoryFilter === "") keeps everything.
  const scopedRows = useMemo(
    () => (categoryFilter ? rows?.filter((r) => r.categoryKey === categoryFilter) ?? null : rows),
    [rows, categoryFilter]
  );

  const emptyCount = useMemo(() => scopedRows?.filter((r) => r.count === 0).length ?? 0, [scopedRows]);

  const categories = useMemo<CategoryGroup[]>(() => {
    if (!rows) return [];
    // Rows with no entry in views.ts's tree (i.e. OUTER PATTERNS' flat list)
    // keep the census's own order — highest count first, ties in
    // OUTER_PATTERN_KEYS priority order — via a running sequence number.
    let seq = 0;
    const toStatRow = (categoryKey: string, r: PatternCensusRow): StatRow => {
      // VIEWS rows are re-parented under VIEWS_CATEGORY_KEY, which never
      // appears in the scoped map (see buildTreeMeta's doc comment) — fall
      // back to the bare-key map, which still finds the view's real kind/
      // order from wherever it actually lives in the tree. Depth is forced
      // to 1 for this one category only, so the flat cross-category list
      // doesn't inherit each view's real (and here meaningless) nesting
      // depth from its actual parent pattern/subpattern.
      const m = treeMeta.scoped.get(`${categoryKey}::${r.patternKey}`) ?? treeMeta.byKey.get(r.patternKey);
      return {
        patternKey: r.patternKey,
        patternLabel: r.patternLabel,
        count: r.count,
        depth: categoryKey === VIEWS_CATEGORY_KEY ? 1 : m?.depth ?? 1,
        kind: m?.kind ?? "pattern",
        order: m?.index ?? 1_000_000 + seq++,
        direction: r.direction,
      };
    };
    const byKey = new Map<string, CategoryGroup>();
    for (const r of rows) {
      const existing = byKey.get(r.categoryKey);
      if (existing) {
        existing.total += r.count;
        existing.patterns.push(toStatRow(r.categoryKey, r));
      } else {
        byKey.set(r.categoryKey, {
          categoryKey: r.categoryKey,
          categoryLabel: r.categoryLabel,
          total: r.count,
          patterns: [toStatRow(r.categoryKey, r)],
          distinctCount: 0,
          combos: [],
        });
      }
    }
    // TEMPORARY DEBUG ADDITION — attach each category's HHLL/RRHH/SSLL
    // combo breakdown. A category can have combos even with zero matched
    // patterns (or no `patterns` list at all), so this may add new groups
    // that the `rows` loop above never created.
    if (combos) {
      for (const c of combos) {
        const existing = byKey.get(c.categoryKey);
        if (existing) {
          existing.combos.push(c);
        } else {
          byKey.set(c.categoryKey, {
            categoryKey: c.categoryKey,
            categoryLabel: c.categoryLabel,
            total: 0,
            patterns: [],
            distinctCount: 0,
            combos: [c],
          });
        }
      }
    }
    // Attach each category's distinct-symbol count. A category can have a
    // distinct count even with zero matched patterns (or no `patterns`
    // list at all), same reasoning as the combos loop above.
    if (categoryMatches) {
      for (const m of categoryMatches) {
        const existing = byKey.get(m.categoryKey);
        if (existing) {
          existing.distinctCount = m.count;
        } else {
          byKey.set(m.categoryKey, {
            categoryKey: m.categoryKey,
            categoryLabel: m.categoryLabel,
            total: 0,
            patterns: [],
            distinctCount: m.count,
            combos: [],
          });
        }
      }
    }
    const groups = Array.from(byKey.values());
    for (const g of groups) {
      // Dropdown (tree) order, NOT highest-count-first — the indentation only
      // makes sense when every subpattern sits right under its pattern.
      g.patterns.sort((a, b) => a.order - b.order);
      g.combos.sort((a, b) => b.count - a.count);
    }
    // Same order as the left-nav sidebar (LEVEL ABOVE, ABOVE LEVEL4, LEVEL
    // BELOW, COMPRESSED, EXPANDED, BELOW LEVEL4, TOUCH). Unknown keys go last.
    groups.sort(
      (a, b) =>
        (CATEGORY_ORDER.get(a.categoryKey) ?? Number.MAX_SAFE_INTEGER) -
          (CATEGORY_ORDER.get(b.categoryKey) ?? Number.MAX_SAFE_INTEGER) || b.distinctCount - a.distinctCount
    );
    return groups;
  }, [rows, combos, categoryMatches, treeMeta]);

  // Boxes actually rendered — narrowed to the selected category, same
  // scoping as scopedRows above.
  const visibleCategories = useMemo(
    () => (categoryFilter ? categories.filter((g) => g.categoryKey === categoryFilter) : categories),
    [categories, categoryFilter]
  );

  // Sum of each visible category's distinct count — the same total you get
  // by adding up the sidebar's category numbers. (The old figure summed
  // every pattern row, so a symbol matching several patterns was counted
  // several times.) TOP 15 GAINERS / LOSERS and OUTER PATTERNS are left out:
  // their symbols also sit in the other categories, so adding them would
  // count the same symbol twice. (Selecting one of them on its own still
  // shows its own total.)
  const totalMatches = useMemo(
    () =>
      visibleCategories.reduce(
        (sum, g) =>
          sum + (OVERLAPPING_CATEGORY_IDS.has(g.categoryKey) && !OVERLAPPING_CATEGORY_IDS.has(categoryFilter) ? 0 : g.distinctCount),
        0
      ),
    [visibleCategories, categoryFilter]
  );

  async function handleRun() {
    setRunning(true);
    setError(null);
    setRows(null);
    setScannedTreeSignature(null);
    setCombos(null);
    setCategoryMatches(null);
    setUnclassified(null);
    setProgress(null);
    const scanTreeSignature = treeSignature;
    try {
      const { rows: result, combos: comboResult, categoryMatches: categoryMatchResult, unclassified: unclassResult } = await runPatternCensus(
        startDate,
        endDate,
        source,
        passesPattern,
        (done, total, symbol) => setProgress({ done, total, symbol }),
        INNER_PATTERNS_CONFIG
      );
      setRows(result);
      setCombos(comboResult);
      setCategoryMatches(categoryMatchResult);
      setUnclassified(unclassResult);
      setScannedTreeSignature(scanTreeSignature);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  const progressPct = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-[#080d15] text-slate-100">
      {/* Top banner header — same structure as SignalDesk's */}
      <div className="flex shrink-0 flex-col justify-between gap-4 border-b border-[#1e2d3d] bg-[#0c131f] p-4 md:flex-row md:items-center">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/20">
            <BarChart3 className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <h1 className="flex items-center gap-2 text-base font-bold tracking-wide text-white">
              PATTERN STATISTICS
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] uppercase text-emerald-400">
                Live Match Counts
              </span>
            </h1>
            <p className="text-xs text-slate-400">
              How many real historical rows match every category, pattern, subpattern and view in the Backtest dropdown
            </p>
          </div>
        </div>

        {categoryFilter !== CHARTS_CATEGORY_KEY && categoryFilter !== SIGNALS_CATEGORY_KEY && rows && !hasStaleResults && (
          <div className="flex flex-wrap items-center gap-2">
            <StatChip icon={Layers} label="Patterns" value={scopedRows?.length ?? 0} />
            <StatChip icon={Sigma} label="Distinct matches" value={totalMatches} tone="emerald" />
            <StatChip icon={Ban} label="Empty" value={emptyCount} tone="amber" />
          </div>
        )}
      </div>

      {/* Filter scan bar — Category sits right after the label; controls stay left-aligned. */}
      <div className="shrink-0 border-b border-[#1b263b] bg-[#0d1422] px-4 py-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex shrink-0 items-center gap-2 pb-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-teal-400">
            <Filter className="h-3.5 w-3.5" />
            {categoryFilter === CHARTS_CATEGORY_KEY
              ? "Saved charts"
              : categoryFilter === SIGNALS_CATEGORY_KEY
                ? "Signals"
                : categoryFilter === PREVIOUS_DAY_CATEGORY_KEY
                  ? "Previous day 15m"
                  : "Filter scan"}
          </div>

          <label className="block">
            <span className={CONTROL_LABEL}>Category</span>
            <CategoryPicker
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={CATEGORY_FILTER_OPTIONS}
            />
          </label>

          {/* Dates hidden for Previous Day, Signals (no scan dates). */}
          {categoryFilter !== PREVIOUS_DAY_CATEGORY_KEY && categoryFilter !== SIGNALS_CATEGORY_KEY && (
            categoryFilter === CHARTS_CATEGORY_KEY ? (
              <>
                <DateField
                  label="Start Date (UTC)"
                  value={chartStartDateFilter}
                  onChange={setChartStartDateFilter}
                  max={chartEndDateFilter || undefined}
                />
                <DateField
                  label="End Date (UTC)"
                  value={chartEndDateFilter}
                  onChange={setChartEndDateFilter}
                  min={chartStartDateFilter || undefined}
                  max={new Date().toISOString().slice(0, 10)}
                />
              </>
            ) : (
              <>
                <DateField label="Start Date (UTC)" value={startDate} onChange={setStartDate} max={endDate} />
                <DateField
                  label="End Date (UTC)"
                  value={endDate}
                  onChange={setEndDate}
                  min={startDate}
                  max={new Date().toISOString().slice(0, 10)}
                />
              </>
            )
          )}

            {categoryFilter === PREVIOUS_DAY_CATEGORY_KEY || categoryFilter === SIGNALS_CATEGORY_KEY ? null : categoryFilter === CHARTS_CATEGORY_KEY ? (
              <button
                type="button"
                className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-400 px-4 py-1.5 text-sm font-bold text-[#04140f] shadow-md shadow-emerald-900/40 transition hover:from-emerald-300 hover:to-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => setChartReloadKey((key) => key + 1)}
                disabled={chartRecordsLoading}
              >
                {chartRecordsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
                {chartRecordsLoading ? "Loading…" : "Run scan"}
              </button>
            ) : (
              <button
                className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-400 px-4 py-1.5 text-sm font-bold text-[#04140f] shadow-md shadow-emerald-900/40 transition hover:from-emerald-300 hover:to-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
                onClick={handleRun}
                disabled={running}
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
                {running ? "Running…" : "Run scan"}
              </button>
            )}
        </div>

        {running && (
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-slate-400">
              <span>{progress ? `Scanning symbols… ${progress.done}/${progress.total}` : "Preparing scan…"}</span>
              {progress && <span className="text-teal-300">{progressPct}%</span>}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#151e2c]">
              <div
                className={[
                  "h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all duration-300",
                  progress ? "" : "w-1/4 animate-pulse",
                ].join(" ")}
                style={progress ? { width: `${progressPct}%` } : undefined}
              />
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-4">
        {categoryFilter === PREVIOUS_DAY_CATEGORY_KEY ? (
          <PreviousDaySection />
        ) : categoryFilter === SIGNALS_CATEGORY_KEY ? (
          <SignalsSection
            chartRecords={chartRecords}
            loading={chartRecordsLoading}
            error={chartRecordsError}
            onRefresh={() => setChartReloadKey((k) => k + 1)}
          />
        ) : categoryFilter === CHARTS_CATEGORY_KEY ? (
          <ChartLinksSection
            records={chartRecords}
            loading={chartRecordsLoading}
            error={chartRecordsError}
            onRefresh={() => setChartReloadKey((key) => key + 1)}
            exchangeFilter="all"
            startDate={chartStartDateFilter}
            endDate={chartEndDateFilter}
            onClearFilters={() => {
              setChartStartDateFilter("");
              setChartEndDateFilter("");
            }}
          />
        ) : (
          <>
        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {running && (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-emerald-500/20 bg-[#0c131f] px-6 py-10 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
            </div>
            <p className="text-base font-semibold text-white">
              Scanning Binance…
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Checking historical symbols for matching patterns. Results will appear here when the scan completes.
            </p>
            <div className="mt-5 w-full max-w-md">
              <div className="mb-1.5 flex justify-between font-mono text-[11px] text-slate-400">
                <span>
                  {progress
                    ? `Scanning symbols… ${progress.done}/${progress.total}${progress.symbol ? ` · ${progress.symbol}` : ""}`
                    : "Preparing scan…"}
                </span>
                {progress && <span className="text-teal-300">{progressPct}%</span>}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[#151e2c]">
                <div
                  className={[
                    "h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all duration-300",
                    progress ? "" : "w-1/4 animate-pulse",
                  ].join(" ")}
                  style={progress ? { width: `${progressPct}%` } : undefined}
                />
              </div>
            </div>
          </div>
        )}

        {hasStaleResults && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Pattern definitions changed since this scan. Run the scan again to refresh the counts and missing-subpattern breakdown.</span>
          </div>
        )}

        {!rows && !running && !error && (
          <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#1e2d3d] text-slate-400">
            <BarChart3 className="mb-2 h-10 w-10 text-slate-600" />
            <p className="text-sm font-medium">Ready to scan</p>
            <p className="mt-1 text-xs text-slate-500">Pick a source, date range and category, then press Run scan</p>
          </div>
        )}

        {rows && !hasStaleResults && (
          <>
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Categories ({visibleCategories.length})
              </span>
              <p className="hidden text-[11px] italic text-slate-500 sm:block">
                Same order as the sidebar; patterns are indented like the Backtest dropdown.
              </p>
            </div>

            {visibleCategories.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#1e2d3d] text-slate-400">
                <Ban className="mb-2 h-10 w-10 text-slate-600" />
                <p className="text-sm font-medium">No patterns found</p>
                <p className="mt-1 text-xs text-slate-500">Try a different date range, source, or category</p>
              </div>
            ) : (
              <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {visibleCategories.map((group) => (
                  <CategoryBox key={group.categoryKey} group={group} unclassified={unclassified} />
                ))}
              </section>
            )}
          </>
        )}
          </>
        )}
      </div>
    </div>
  );
}
