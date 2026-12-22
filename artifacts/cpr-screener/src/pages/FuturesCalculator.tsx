import { useMemo, useState } from "react";
import { Calculator } from "lucide-react";

const RISK_OPTIONS = [0.5, 1, 2] as const;
const LEVERAGE_OPTIONS = [1, 2, 3, 5] as const;

function parsePositiveNumber(raw: string): number | null {
  const n = Number(String(raw).replace(/,/g, "").trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function formatInr(n: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

/**
 * Intraday futures position sizing calculator (INR).
 * max loss = capital × risk%
 * position value = max loss / (stop-loss % / 100)
 * required margin = position value / leverage
 */
export default function FuturesCalculator() {
  const [capitalStr, setCapitalStr] = useState("10000");
  const [riskPct, setRiskPct] = useState<(typeof RISK_OPTIONS)[number]>(1);
  const [stopStr, setStopStr] = useState("0.5");
  const [leverage, setLeverage] = useState<(typeof LEVERAGE_OPTIONS)[number]>(2);

  const result = useMemo(() => {
    const capital = parsePositiveNumber(capitalStr);
    const stopPct = parsePositiveNumber(stopStr);
    if (capital == null || stopPct == null) return null;
    if (stopPct <= 0) return null;

    const maxLoss = capital * (riskPct / 100);
    const positionValue = maxLoss / (stopPct / 100);
    const requiredMargin = positionValue / leverage;

    return { maxLoss, positionValue, requiredMargin };
  }, [capitalStr, riskPct, stopStr, leverage]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-lg px-4 py-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/15">
            <Calculator className="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-wide text-white">Intraday futures calculator</h1>
            <p className="text-xs text-muted-foreground">Position size from capital, risk, stop-loss &amp; leverage</p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-lg space-y-5">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Trading capital (₹)</label>
            <input
              type="text"
              inputMode="decimal"
              value={capitalStr}
              onChange={(e) => setCapitalStr(e.target.value)}
              className="w-full rounded-full border border-border bg-background px-4 py-2.5 text-sm text-foreground outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30"
              placeholder="10000"
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-foreground">Risk per trade</p>
            <div className="flex flex-wrap gap-4">
              {RISK_OPTIONS.map((r) => (
                <label key={r} className="inline-flex cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="radio"
                    name="risk"
                    checked={riskPct === r}
                    onChange={() => setRiskPct(r)}
                    className="h-4 w-4 accent-cyan-500"
                  />
                  {r}%
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Stop-loss distance (%)</label>
            <input
              type="text"
              inputMode="decimal"
              value={stopStr}
              onChange={(e) => setStopStr(e.target.value)}
              className="w-full rounded-full border border-border bg-background px-4 py-2.5 text-sm text-foreground outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30"
              placeholder="0.5"
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-foreground">Leverage</p>
            <div className="flex flex-wrap gap-4">
              {LEVERAGE_OPTIONS.map((lev) => (
                <label key={lev} className="inline-flex cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="radio"
                    name="leverage"
                    checked={leverage === lev}
                    onChange={() => setLeverage(lev)}
                    className="h-4 w-4 accent-cyan-500"
                  />
                  {lev}x
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h2 className="mb-3 text-sm font-bold text-foreground">Calculated results</h2>
            {result ? (
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Maximum planned loss</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">{formatInr(result.maxLoss)}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Position value</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">{formatInr(result.positionValue)}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Required margin</span>
                  <span className="font-mono font-semibold tabular-nums text-cyan-300">{formatInr(result.requiredMargin)}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-rose-400">Enter a positive capital and stop-loss %.</p>
            )}
            <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
              Before fees, funding, slippage and maintenance-margin requirements. Keep sufficient unused capital;
              these calculations do not guarantee liquidation protection.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
