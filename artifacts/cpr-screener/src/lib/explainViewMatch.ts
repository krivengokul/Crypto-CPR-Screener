/**
 * Console diagnostic: why does (or doesn't) a View bind to a Screener row?
 *
 *   cprExplainView("KAT")                       // checks every View whose label/key contains the symbol's pattern
 *   cprExplainView("KAT", "6AM-MSTARUP-10AM")   // View label or key (substring match)
 *
 * Prints one line per condition (parent pattern, gap badge, candle check,
 * CPR sizes, 13/13 and P-13/13 ladders) so the failing one is obvious.
 * Read-only; never affects results.
 */
import { VIEWS, computeGapBadge, matchesGapBadge, matchesCandleCheck, candleCheckFromRow, passesView, parseComposedViewKey } from "@/lib/views";
import { matchesCPRSize } from "@/lib/views/cprSizes";
import { levelCheckFullyMatches, prevLevelCheckFullyMatches, deriveLevelCheckDefs, LEVEL_CHECK_KEYS } from "@/lib/backtest";
import type { CPRResult } from "@/lib/cpr";

type Row = CPRResult & { symbol: string };

export function explainViewMatch(symbol: string, viewQuery?: string) {
  const w = window as unknown as { __cprRows?: Row[] };
  const rows = w.__cprRows ?? [];
  const sym = symbol.toUpperCase();
  const row = rows.find((r) => r.symbol.toUpperCase() === sym || r.symbol.toUpperCase() === `${sym}USDT`);
  if (!row) {
    console.warn(`[cprExplainView] ${symbol} not found in the loaded Screener rows (${rows.length} rows).`);
    return null;
  }
  const q = (viewQuery ?? "").toLowerCase();
  const views = VIEWS.filter(
    (v) => (v.kind === "view" || (v.kind === "pattern" && v.key.toLowerCase() === q)) && q && (v.key.toLowerCase().includes(q) || (v.label ?? "").toLowerCase().includes(q)),
  );
  if (!views.length) {
    console.warn(`[cprExplainView] no View matches "${viewQuery}".`);
    return null;
  }
  const out = views.map((v) => {
    const parent = v.parentKey ?? "";
    const gap = parseComposedViewKey(v.key)?.gapBadge ?? "";
    const checks: [string, boolean, string][] = [
      ["parent pattern passes", parent ? passesView(row, parent) : true, parent],
      ["gap badge", gap ? matchesGapBadge(row, gap) : true, `view ${gap || "-"} / row ${computeGapBadge(row)}`],
      ["candle check", v.candleCheck ? matchesCandleCheck(row, v.candleCheck) : true, `view ${v.candleCheck ?? "-"} / row ${candleCheckFromRow(row)}`],
      ["prev CPR size", v.prevCPRSize ? matchesCPRSize(row, v.prevCPRSize, undefined) : true, v.prevCPRSize ?? "-"],
      ["today CPR size", v.todayCPRSize ? matchesCPRSize(row, undefined, v.todayCPRSize) : true, v.todayCPRSize ?? "-"],
      ["13/13 ladder", v.requireFullMatch ? levelCheckFullyMatches(row, v.levelCheckDefs) : true, v.requireFullMatch ? "required" : "not required"],
      ["P-13/13 ladder", v.requirePrevFullMatch ? prevLevelCheckFullyMatches(row, v.prevLevelCheckDefs) : true, v.requirePrevFullMatch ? `required (ppCPR ${row.ppCPR ? "present" : "MISSING"})` : "not required"],
      ["view condition()", v.condition ? !!v.condition(row) : false, ""],
    ];
    // Which individual 13/13 lines fail, and does today's derived signature differ from the saved one?
    const failing: string[] = [];
    if (v.levelCheckDefs?.length) {
      const today = row.todayCPR as unknown as Record<string, number>;
      const prev = row.prevCPR as unknown as Record<string, number>;
      for (const c of v.levelCheckDefs) {
        const subj = (c.subject === "today" ? today : prev)[c.key];
        const band = c.subject === "today" ? prev : today;
        const lo = Math.min(band[c.bandKeys[0]], band[c.bandKeys[1]]);
        const hi = Math.max(band[c.bandKeys[0]], band[c.bandKeys[1]]);
        const inside = subj >= lo && subj <= hi;
        const broken = LEVEL_CHECK_KEYS.filter(
          (k) => !(c.bandKeys as string[]).includes(k) && Number.isFinite(band[k]) && band[k] > lo && band[k] < hi,
        );
        if (!inside || broken.length) {
          failing.push(`${c.subject}.${c.key} in ${c.bandKeys.join("/")} [${lo}..${hi}] value ${subj}` + (!inside ? " OUTSIDE" : "") + (broken.length ? ` band broken by ${broken.join(",")}` : ""));
        }
      }
      const fresh = deriveLevelCheckDefs(row);
      const same = JSON.stringify(fresh) === JSON.stringify(v.levelCheckDefs);
      failing.push(same ? "(saved 13/13 signature equals today's derived signature)" : "(saved 13/13 signature DIFFERS from today's derived signature)");
    }
    checks.push(["13/13 failing lines", failing.length === 0, failing.join(" || ")]);
    console.log(`[cprExplainView] ${row.symbol} vs ${v.label} (${v.key})`);
    console.table(checks.map(([check, pass, note]) => ({ check, pass, note })));
    return { view: v.key, checks };
  });
  return out;
}

if (typeof window !== "undefined") {
  (window as unknown as { cprExplainView?: typeof explainViewMatch }).cprExplainView = explainViewMatch;
}
