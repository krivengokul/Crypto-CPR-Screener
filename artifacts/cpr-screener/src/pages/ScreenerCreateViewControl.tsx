import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { upperCaseInput } from "@/lib/inputUtils";
import { createPortal } from "react-dom";
import { Zap } from "lucide-react";
import { setPendingWorkflowCommand } from "@/lib/pendingWorkflowCommand";
import {
  createBacktestView,
  deriveLevelCheckDefs,
  editBacktestView,
  resolveGradingPatternKey,
} from "@/lib/backtest";
import {
  ALL_GAP_BADGES,
  CANDLE_CHECK_OPTIONS,
  ENTRY_OPTIONS,
  PP_CANDLE_CHECK_OPTIONS,
  PREV_CPR_SIZE_OPTIONS,
  STOPLOSS_OPTIONS,
  TODAY_CPR_SIZE_OPTIONS,
  candleCheckFromRow,
  computeGapBadge,
  getView,
  getViewCreatedAt,
  joinCPRSize,
  normalizeCPRSizeKey,
  parseComposedViewKey,
  patternSegmentForViewCode,
  splitCandleCheck,
  joinCandleCheck,
  VIEWS,
  passesView,
} from "@/lib/views";
import type { CPRResult } from "@/lib/cpr";
import {
  getRowDirection,
  getMatchingSignals,
  getWidthCategory,
  type CPRResultWithSource,
} from "./ScreenerUtils";
import { getRowCategory } from "@/lib/rowCategory";
import { getCombinedPatternCode } from "./ScreenerTableRow";

const UP_TARGETS = ["PH", "R1", "R2", "R3", "R4", "PR4"];
const DOWN_TARGETS = ["PL", "S1", "S2", "S3", "S4", "PS4"];

function commandQuote(value: string): string {
  return `"${value.replace(/"/g, "")}"`;
}

function targetFromLabel(label: string | undefined, direction: "Up" | "Down"): string {
  const match = label?.trim().match(/^(PR4|PS4|PH|PL|[RSL]\d)\b/)?.[1];
  if (!match) return direction === "Down" ? "S4" : "R4";
  return match.startsWith("L") ? match.replace("L", "S") : match;
}

/**
 * Builds a row-specific View from the best registered classification available.
 * If no registered leaf matches, it uses the row's category and exact level signature.
 */
export default function ScreenerCreateViewControl({
  row,
  fallbackPatternKey,
  existingViewKey,
  showTrigger = true,
}: {
  row: CPRResultWithSource;
  fallbackPatternKey?: string;
  existingViewKey?: string;
  showTrigger?: boolean;
}) {
  const matchingPattern = getMatchingSignals(row).find(
    (signal) => getView(signal.id)?.kind === "view",
  );
  const categoryKey = getRowCategory(row);
  const fallbackKey = fallbackPatternKey && getView(fallbackPatternKey)
    ? fallbackPatternKey
    : "";
  // The row's own combined pattern code (e.g. "A-A-AA-AA-U4L4", shown in the
  // Pattern column) when it is a registered pattern node — attach to that, like
  // the Backtest panel does, instead of the broad category ("levelsabove").
  const rowPatternCode = getCombinedPatternCode(row).combined;
  // When the combined code isn't a registered node (e.g. Touch rows: OUT-…/OVA-…/INCPR-…
  // patterns), use the deepest registered pattern under the row's category that the row passes.
  const rowPatternKey = useMemo(() => {
    // The plain code may be registered under ANOTHER section (e.g. Compressed's
    // "C-C-BB-AA-CL3U3" for an Overlap row); only accept it when the row passes it.
    if (rowPatternCode && getView(rowPatternCode)?.kind === "pattern" && passesView(row, rowPatternCode)) {
      return rowPatternCode;
    }
    if (matchingPattern || !categoryKey) return "";
    const depthUnder = (key: string): number => {
      let depth = 0;
      let cur = getView(key);
      while (cur?.parentKey && depth < 12) {
        depth += 1;
        if (cur.parentKey === categoryKey) return depth;
        cur = getView(cur.parentKey);
      }
      return -1;
    };
    let best = "";
    let bestDepth = 0;
    for (const v of VIEWS) {
      if (v.kind !== "pattern") continue;
      const d = depthUnder(v.key);
      if (d <= bestDepth || !passesView(row, v.key)) continue;
      best = v.key;
      bestDepth = d;
    }
    return best;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowPatternCode, categoryKey, row, !!matchingPattern]);
  const patternKey =
    matchingPattern?.id ?? (rowPatternKey || categoryKey || fallbackKey);
  const patternLabel =
    matchingPattern?.label ??
    (rowPatternKey ? getView(rowPatternKey)?.label : undefined) ??
    (getView(categoryKey)?.label ||
      getView(fallbackKey)?.label ||
      categoryKey ||
      "Unclassified setup");
  const genericSetup =
    !matchingPattern && !rowPatternKey && getView(patternKey)?.kind === "category";
  const existingView = existingViewKey ? getView(existingViewKey) : undefined;
  const [editingView] = useState(() =>
    existingView?.kind === "view" ? existingView : undefined,
  );
  const parsedViewKey = editingView ? parseComposedViewKey(editingView.key) : undefined;
  const initialDirection: "Up" | "Down" =
    editingView?.direction === "Down"
      ? "Down"
      : editingView?.direction === "Up"
        ? "Up"
        : getRowDirection(row, patternKey);
  const initialEntry = editingView?.entryLabel?.split(" ")[0];
  const initialStoploss = editingView?.stoplossLabel?.split(" ")[0];
  const computedGapBadge = computeGapBadge(row);
  const initialGapBadge = ALL_GAP_BADGES.includes(computedGapBadge)
    ? computedGapBadge
    : "";
  const initialCandleCheck = candleCheckFromRow(row);
  const initialPrevSize = row.prevCPR
    ? getWidthCategory(row.prevCPR.widthPct).key
    : "";
  const initialTodaySize = row.todayCPR
    ? getWidthCategory(row.todayCPR.widthPct).key
    : "";

  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<"Up" | "Down">(initialDirection);
  const [entry, setEntry] = useState(
    initialEntry && (ENTRY_OPTIONS as readonly string[]).includes(initialEntry)
      ? initialEntry
      : initialDirection === "Up" ? "TC" : "BC",
  );
  const [stoploss, setStoploss] = useState(
    initialStoploss && (STOPLOSS_OPTIONS as readonly string[]).includes(initialStoploss)
      ? initialStoploss
      : initialDirection === "Up" ? "S1" : "R1",
  );
  const [target, setTarget] = useState(
    editingView
      ? parsedViewKey?.target ?? targetFromLabel(editingView.targetLabel, initialDirection)
      : initialDirection === "Up" ? "R4" : "S4",
  );
  const [candleCheck, setCandleCheck] = useState(
    editingView?.candleCheck ??
      parsedViewKey?.candleCheck ??
      (editingView ? "" : initialCandleCheck),
  );
  const [gapBadge, setGapBadge] = useState(
    parsedViewKey?.gapBadge ?? (editingView ? "" : initialGapBadge),
  );
  const [prevSize, setPrevSize] = useState(
    normalizeCPRSizeKey(editingView?.prevCPRSize ?? parsedViewKey?.prevCPRSize) ??
      (editingView ? "" : initialPrevSize),
  );
  const [todaySize, setTodaySize] = useState(
    normalizeCPRSizeKey(editingView?.todayCPRSize ?? parsedViewKey?.todayCPRSize) ??
      (editingView ? "" : initialTodaySize),
  );
  const [label, setLabel] = useState(
    editingView?.label ?? `${genericSetup ? "Unclassified Setup" : patternLabel} — ${row.symbol}`,
  );
  // Grading pattern: parentKey and conditionKey always equal this (no free attach point).
  const gradingPoint = editingView
    ? resolveGradingPatternKey(editingView, patternKey)
    : patternKey;
  const [requireFullMatch, setRequireFullMatch] = useState(
    editingView ? editingView.requireFullMatch === true : (!!row.prevCPR && !!row.todayCPR),
  );
  const [requirePrevFullMatch, setRequirePrevFullMatch] = useState(
    editingView ? editingView.requirePrevFullMatch === true && !!row.ppCPR : false,
  );
  const [carryT1, setCarryT1] = useState(
    editingView ? editingView.carryT1 === true : false,
  );
  const [error, setError] = useState("");
  const [command, setCommand] = useState("");
  const [popoverPosition, setPopoverPosition] = useState<{
    left: number;
    top: number;
    maxHeight: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const levelCheckDefs =
    row.prevCPR && row.todayCPR
      ? deriveLevelCheckDefs({ prevCPR: row.prevCPR, todayCPR: row.todayCPR } as CPRResult)
      : [];
  const prevLevelCheckDefs =
    requirePrevFullMatch && row.ppCPR && row.prevCPR
      ? deriveLevelCheckDefs({ prevCPR: row.ppCPR, todayCPR: row.prevCPR } as CPRResult)
      : [];
  const joinedSize = joinCPRSize(prevSize, todaySize);
  const viewKey = [
    entry,
    candleCheck || undefined,
    joinedSize || undefined,
    patternSegmentForViewCode(gradingPoint, { requireFullMatch }) || undefined,
    gapBadge || undefined,
    target,
  ]
    .filter(Boolean)
    .join("-");

  function openForm() {
    const direction = editingView?.direction ?? initialDirection;
    setDirection(direction);
    setEntry(
      initialEntry && (ENTRY_OPTIONS as readonly string[]).includes(initialEntry)
        ? initialEntry
        : direction === "Up" ? "TC" : "BC",
    );
    setStoploss(
      initialStoploss && (STOPLOSS_OPTIONS as readonly string[]).includes(initialStoploss)
        ? initialStoploss
        : direction === "Up" ? "S1" : "R1",
    );
    setTarget(
      editingView
        ? parsedViewKey?.target ?? targetFromLabel(editingView.targetLabel, direction)
        : direction === "Up" ? "R4" : "S4",
    );
    setCandleCheck(
      editingView?.candleCheck ??
        parsedViewKey?.candleCheck ??
        (editingView ? "" : initialCandleCheck),
    );
    setGapBadge(parsedViewKey?.gapBadge ?? (editingView ? "" : initialGapBadge));
    setPrevSize(
      normalizeCPRSizeKey(editingView?.prevCPRSize ?? parsedViewKey?.prevCPRSize) ??
        (editingView ? "" : initialPrevSize),
    );
    setTodaySize(
      normalizeCPRSizeKey(editingView?.todayCPRSize ?? parsedViewKey?.todayCPRSize) ??
        (editingView ? "" : initialTodaySize),
    );
    setLabel(editingView?.label ?? `${genericSetup ? "Unclassified Setup" : patternLabel} — ${row.symbol}`);
    setRequireFullMatch(
      editingView
        ? editingView.requireFullMatch === true
        : (!!row.prevCPR && !!row.todayCPR),
    );
    setRequirePrevFullMatch(
      editingView ? editingView.requirePrevFullMatch === true && !!row.ppCPR : false,
    );
    setCarryT1(editingView ? editingView.carryT1 === true : false);
    setError("");
    setCommand("");
    setPopoverPosition(null);
    setOpen(true);
  }

  useLayoutEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const margin = 8;
      const gap = 4;
      const popoverWidth = Math.min(window.innerWidth * 0.9, 360);
      const availableBelow = Math.max(0, window.innerHeight - rect.bottom - margin - gap);
      const availableAbove = Math.max(0, rect.top - margin - gap);
      const naturalHeight = popoverRef.current?.scrollHeight ?? 440;
      const placeBelow =
        availableBelow >= Math.min(naturalHeight, 420) ||
        availableBelow >= availableAbove;
      const maxHeight = Math.max(120, placeBelow ? availableBelow : availableAbove);
      const visibleHeight = Math.min(naturalHeight, maxHeight);

      setPopoverPosition({
        left: Math.max(margin, Math.min(rect.left, window.innerWidth - popoverWidth - margin)),
        top: placeBelow
          ? rect.bottom + gap
          : Math.max(margin, rect.top - gap - visibleHeight),
        maxHeight,
      });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, command, error]);

  function createView() {
    const attachPoint = gradingPoint;
    if (!attachPoint) {
      setError("This row has no registered pattern or category to build a View from.");
      return;
    }
    const trimmedLabel = label.trim() || viewKey;
    let finalKey = viewKey;
    let createdAtFromResult: string | undefined;
    const showSaveError = (reason: string | undefined) => {
      setError(
        reason === "duplicate-key"
          ? `A View with key "${viewKey}" already exists.`
          : reason === "invalid-gap-badge"
            ? `"${gapBadge}" is not a valid Gap Badge.`
            : reason === "invalid-candle-check"
              ? `"${candleCheck}" is not a valid Candle Check.`
              : reason === "invalid-target"
                ? `"${target}" is not valid for ${direction}.`
                : reason === "invalid-entry"
                  ? `"${entry}" is not a valid Entry.`
                  : `Could not ${editingView ? "edit" : "create"} a View from this row.`,
      );
    };
    if (requirePrevFullMatch && !row.ppCPR) {
      setError("Prev Prev day CPR (ppCPR) is unavailable on this row.");
      return;
    }
    const prevDefsPayload = requirePrevFullMatch ? prevLevelCheckDefs : undefined;
    if (editingView) {
      const result = editBacktestView(
          editingView.key,
          viewKey,
          trimmedLabel,
          direction,
          target,
          entry,
          attachPoint,
          gapBadge || undefined,
          levelCheckDefs,
          candleCheck || undefined,
          stoploss,
          requireFullMatch,
          prevSize || undefined,
          todaySize || undefined,
          prevDefsPayload,
          requirePrevFullMatch,
          carryT1,
      );
      if (!result.ok) {
        showSaveError(result.reason);
        return;
      }
      finalKey = result.updated?.key ?? viewKey;
      createdAtFromResult = result.updated?.createdAt;
    } else {
      const result = createBacktestView(
          attachPoint,
          viewKey,
          trimmedLabel,
          direction,
          target,
          levelCheckDefs,
          attachPoint,
          gapBadge || undefined,
          entry,
          candleCheck || undefined,
          stoploss,
          requireFullMatch,
          prevSize || undefined,
          todaySize || undefined,
          prevDefsPayload,
          requirePrevFullMatch,
          carryT1,
      );
      if (!result.ok) {
        showSaveError(result.reason);
        return;
      }
      finalKey = result.created?.key ?? viewKey;
      createdAtFromResult = result.created?.createdAt;
    }
    const createdAt =
      createdAtFromResult ??
      (editingView ? getViewCreatedAt(editingView) : undefined) ??
      new Date().toISOString();

    const encodeB64 = (v: unknown) => {
      const bytes = new TextEncoder().encode(JSON.stringify(v));
      let binary = "";
      bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
      return btoa(binary);
    };
    const b64 = encodeB64(levelCheckDefs);
    const prevB64 = prevDefsPayload ? encodeB64(prevDefsPayload) : "";
    const q = commandQuote;
    const prevArgs = `${editingView || requirePrevFullMatch ? ` -f requirePrevFullMatch=${requirePrevFullMatch ? "true" : "false"}` : ""}${prevB64 ? ` -f prevLevelCheckDefs=${prevB64}` : ""}`;
    const carryArgs = editingView || carryT1 ? ` -f carryT1=${carryT1 ? "true" : "false"}` : "";
    const viewArgs = `-f newKey=${q(finalKey)} -f newLabel=${q(trimmedLabel)} -f createdAt=${q(createdAt)} -f direction=${q(direction)} -f entry=${q(entry)} -f stoploss=${q(stoploss)} -f target=${q(target)} -f attachKey=${q(attachPoint)}${candleCheck ? ` -f candleCheck=${q(candleCheck)}` : ""}${gapBadge ? ` -f gapBadge=${q(gapBadge)}` : ""}${prevSize ? ` -f prevCPRSize=${q(prevSize)}` : ""}${todaySize ? ` -f todayCPRSize=${q(todaySize)}` : ""} -f requireFullMatch=${requireFullMatch ? "true" : "false"} -f levelCheckDefs=${b64}${prevArgs}${carryArgs}`;
    const workflowCommand = editingView
      ? `gh workflow run editcopy-view.yml --repo krivengokul/Crypto-CPR-Screener -f sourceKey=${q(editingView.key)} -f isEdit=true ${viewArgs}`
      : `gh workflow run create-view.yml --repo krivengokul/Crypto-CPR-Screener -f patternKey=${q(attachPoint)} ${viewArgs}`;
    setCommand(workflowCommand);
    setPendingWorkflowCommand({
      title: editingView ? "View update is ready to save" : "View created for this session",
      command: workflowCommand,
    }, () => setOpen(false));
    setError("");
  }

  const controlClass =
    "min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] text-foreground";
  const disabled = !!command;

  return (
    <div className="relative" onClick={(event) => event.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openForm())}
        aria-expanded={open}
        className={`inline-flex items-center gap-1 whitespace-nowrap border border-border font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground ${editingView ? "rounded-md px-2 py-1 text-[11px]" : "rounded px-1.5 py-0.5 text-[9px]"} ${open || !showTrigger ? "invisible" : ""}`}
        title={editingView ? `Edit View "${editingView.label}"` : "Create a View with this row's CPR sizes, candle/gap badges, direction, and level signature"}
      >
        {editingView ? "Edit" : <><Zap className="h-2.5 w-2.5 text-amber-400" aria-hidden />Create View</>}
      </button>
      {open && createPortal(
        <div
          ref={popoverRef}
          className="fixed z-[100] flex w-[min(90vw,360px)] flex-col gap-1.5 overflow-y-auto rounded-md border border-border bg-popover p-2 text-left shadow-xl"
          style={{
            left: popoverPosition?.left ?? 8,
            top: popoverPosition?.top ?? 8,
            maxHeight: popoverPosition?.maxHeight ?? "calc(100vh - 16px)",
            visibility: popoverPosition ? "visible" : "hidden",
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <strong className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {editingView ? `Edit View · ${editingView.label}` : `Create View · ${patternLabel}`}
          </strong>
          <span className="text-[10px] text-muted-foreground">
            {genericSetup
              ? "Unclassified setup: uses the row category and exact level signature."
              : `Registered pattern: ${matchingPattern?.label ?? patternLabel}.`}
          </span>
          <div className="flex gap-1">
            <select
              className={controlClass}
              value={direction}
              onChange={(event) => {
                const next = event.target.value as "Up" | "Down";
                setDirection(next);
                setEntry(next === "Up" ? "TC" : "BC");
                setStoploss(next === "Up" ? "S1" : "R1");
                setTarget(next === "Up" ? "R4" : "S4");
              }}
              disabled={disabled}
            >
              <option value="Up">Up</option>
              <option value="Down">Down</option>
            </select>
            <select className={controlClass} value={entry} onChange={(e) => setEntry(e.target.value)} disabled={disabled}>
              {ENTRY_OPTIONS.map((option) => <option key={option} value={option}>Entry {option}</option>)}
            </select>
            <select className={controlClass} value={target} onChange={(e) => setTarget(e.target.value)} disabled={disabled}>
              {(direction === "Up" ? UP_TARGETS : DOWN_TARGETS).map((value) => <option key={value} value={value}>Target {value}</option>)}
            </select>
          </div>
          <div className="flex gap-1">
            <select
              className={controlClass}
              value={splitCandleCheck(candleCheck).pp}
              onChange={(e) => setCandleCheck(joinCandleCheck(e.target.value, splitCandleCheck(candleCheck).p))}
              disabled={disabled}
              title="Previous-previous session candle badge"
            >
              {PP_CANDLE_CHECK_OPTIONS.map((option) => <option key={option.value || "none"} value={option.value}>{option.label}</option>)}
            </select>
            <select
              className={controlClass}
              value={splitCandleCheck(candleCheck).p}
              onChange={(e) => setCandleCheck(joinCandleCheck(splitCandleCheck(candleCheck).pp, e.target.value))}
              disabled={disabled}
              title="Previous session candle badge"
            >
              {CANDLE_CHECK_OPTIONS.map((option) => <option key={option.value || "none"} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <input className={controlClass} value={label} onChange={(e) => upperCaseInput(e, setLabel)} placeholder="View name" disabled={disabled} />
          <div className="flex gap-1">
            <select className={controlClass} value={stoploss} onChange={(e) => setStoploss(e.target.value)} disabled={disabled}>
              {STOPLOSS_OPTIONS.map((option) => <option key={option} value={option}>Stoploss {option}</option>)}
            </select>
            <select className={controlClass} value={gapBadge} onChange={(e) => setGapBadge(e.target.value)} disabled={disabled}>
              <option value="">Any Gap Badge</option>
              {ALL_GAP_BADGES.map((badge) => <option key={badge} value={badge}>{badge}</option>)}
            </select>
          </div>
          <div className="flex gap-1">
            <select className={controlClass} value={prevSize} onChange={(e) => setPrevSize(e.target.value)} disabled={disabled}>
              {PREV_CPR_SIZE_OPTIONS.map((option) => <option key={option.value || "none"} value={option.value}>{option.label}</option>)}
            </select>
            <select className={controlClass} value={todaySize} onChange={(e) => setTodaySize(e.target.value)} disabled={disabled}>
              {TODAY_CPR_SIZE_OPTIONS.map((option) => <option key={option.value || "none"} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <input className={`${controlClass} font-mono`} value={viewKey} readOnly title="Generated View key" />
          {error && <span className="text-[10px] text-destructive">{error}</span>}
          <div className="flex items-end justify-between">
            <div className="flex flex-col gap-1">
              <label className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={requireFullMatch}
                  onChange={(event) => setRequireFullMatch(event.target.checked)}
                  disabled={disabled}
                />
                13/13 MATCH
              </label>
              <label
                className={`flex items-center gap-1 text-[10px] text-muted-foreground ${row.ppCPR ? "" : "opacity-50"}`}
                title={
                  row.ppCPR
                    ? "Also check Prev vs Prev Prev days CPR for a full 13/13 Level Check match"
                    : "Prev Prev day CPR (ppCPR) is unavailable on this row"
                }
              >
                <input
                  type="checkbox"
                  checked={requirePrevFullMatch}
                  onChange={(event) => setRequirePrevFullMatch(event.target.checked)}
                  disabled={disabled || !row.ppCPR}
                />
                P-13/13 MATCH
              </label>
              <label
                className="flex items-center gap-1 text-[10px] text-muted-foreground"
                title="Carry ACTIVE trades & Ready matches past 05:30 IST into T+1, and grade Backtest across D + D+1. Unticked: same-day (T) only."
              >
                <input
                  type="checkbox"
                  checked={carryT1}
                  onChange={(event) => setCarryT1(event.target.checked)}
                  disabled={disabled}
                />
                Carry T+1
              </label>
            </div>
            <div className="flex gap-1">
              {!command && (
                <button type="button" className="rounded px-2 py-1 text-[10px] hover:bg-muted/40" onClick={() => setOpen(false)}>
                  Cancel
                </button>
              )}
              {!command && (
                <button type="button" className="rounded bg-cyan-500/20 px-2 py-1 text-[10px] text-cyan-300" onClick={createView}>
                  {editingView ? "Save" : "Create View"}
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
