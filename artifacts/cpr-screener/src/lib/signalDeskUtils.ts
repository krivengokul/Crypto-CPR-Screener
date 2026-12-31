import { passesPattern, type CPRResultWithSource, type SourceId } from "@/pages/ScreenerUtils";
import { Views } from "@/lib/ViewsSidebar";
import { getView, shortLevelLabel } from "@/lib/views";

export interface SignalDeskSymbol {
  key: string;
  symbol: string;
  source: SourceId;
  currentPrice: number;
  change24h?: number;
  direction: "Up" | "Down";
  s4: number;
  s3?: number;
  s2: number;
  s1: number;
  pivot: number;
  r1: number;
  r2: number;
  r3?: number;
  r4: number;
}

/** Set by App when the user clicks "Open SignalDesk" on an entry-cross toast. */
export interface FocusSymbol {
  symbol: string;
  source: SourceId;
  patternId?: string;
}

export function getCategoryForViewId(id: string): string {
  for (const [category, subList] of Object.entries(Views)) {
    if (subList.some((sub) => sub.id === id)) return category;
  }
  return "";
}

export function findPrimaryView(
  r: CPRResultWithSource,
  viewPills: { id: string; label: string }[],
  preferredViewId?: string,
) {
  return preferredViewId
    ? viewPills.find((v) => v.id === preferredViewId)
    : viewPills.find((v) => !!getView(v.id)?.getEntry && passesPattern(r, v.id));
}

export function computeSignalLevels(
  r: CPRResultWithSource,
  viewPills: { id: string; label: string }[],
  preferredViewId?: string,
) {
  const primaryView = findPrimaryView(r, viewPills, preferredViewId);
  if (!primaryView) return null;

  const targetDef = getView(primaryView.id);
  if (!targetDef || !targetDef.getTarget || !targetDef.getEntry) return null;

  const isUp = targetDef.direction === "Up" || (targetDef.direction as string) === "bullish";
  const direction: "Up" | "Down" = isUp ? "Up" : "Down";
  const price = targetDef.getEntry(r);
  const stopPrice = isUp ? r.todayCPR.s1 : r.todayCPR.r1;
  const targetPrice = targetDef.getTarget(r);
  const targetLevel = shortLevelLabel(targetDef.targetLabel);
  const entryLevel = shortLevelLabel(targetDef.entryLabel) || "";
  const stoplossLevel = shortLevelLabel(targetDef.stoplossLabel) || (isUp ? "S1" : "R1");
  const patternLabel = primaryView.label;
  const patternId = primaryView.id;
  const category = getCategoryForViewId(patternId);

  const risk = Math.max(0.0000001, Math.abs(price - stopPrice));
  const reward = Math.abs(targetPrice - price);
  const rrRatio = (reward / risk).toFixed(1);

  return {
    patternLabel,
    patternId,
    category,
    price,
    direction,
    targetPrice,
    stopPrice,
    targetLevel,
    entryLevel,
    stoplossLevel,
    rrRatio,
  };
}

export function buildPills(pool: CPRResultWithSource[]) {
  const pillMap = new Map<
    string,
    {
      id: string;
      label: string;
      direction?: "Up" | "Down";
      activeColor?: string;
      activeText?: string;
      activeBg?: string;
    }
  >();
  for (const subList of Object.values(Views)) {
    for (const sub of subList) {
      if (!pillMap.has(sub.id)) {
        const v = getView(sub.id);
        const direction = v?.direction;
        const isBullish = direction === "Up";
        const isBearish = direction === "Down";
        pillMap.set(sub.id, {
          id: sub.id,
          label: sub.label || sub.id,
          direction,
          activeColor: sub.activeColor ?? (isBullish ? "#22c55e" : isBearish ? "#ff6bb5" : undefined),
          activeText: sub.activeText ?? (isBullish ? "#4ade80" : isBearish ? "#ff6bb5" : undefined),
          activeBg: sub.activeBg ?? (isBullish ? "rgba(34, 197, 94, 0.14)" : isBearish ? "rgba(251, 100, 182, 0.14)" : undefined),
        });
      }
    }
  }
  const list: {
    id: string;
    label: string;
    count: number;
    direction?: "Up" | "Down";
    activeColor?: string;
    activeText?: string;
    activeBg?: string;
  }[] = [];
  for (const [id, item] of pillMap.entries()) {
    const viewDef = getView(id);
    if (!viewDef?.getEntry || !viewDef?.getTarget) continue;
    const count = pool.filter((r) => passesPattern(r, id)).length;
    if (count > 0) {
      list.push({
        id,
        label: item.label,
        count,
        direction: item.direction,
        activeColor: item.activeColor,
        activeText: item.activeText,
        activeBg: item.activeBg,
      });
    }
  }
  return list.sort((a, b) => b.count - a.count);
}
