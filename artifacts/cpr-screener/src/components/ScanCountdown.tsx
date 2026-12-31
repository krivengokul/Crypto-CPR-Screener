import { useEffect, useState } from "react";
import { isBackgroundRefreshPaused } from "@/lib/backgroundPause";
import { formatCountdown } from "@/lib/scheduler";

/**
 * Isolated 1-second scan countdown so ticking never re-renders the full Screener table.
 * Skips ticks while the browser tab is hidden or background refresh is paused.
 */
export function ScanCountdown({ targetUtc }: { targetUtc: Date }) {
  const [countdown, setCountdown] = useState(() => formatCountdown(targetUtc));

  useEffect(() => {
    setCountdown(formatCountdown(targetUtc));

    const tick = () => {
      if (document.visibilityState === "hidden") return;
      if (isBackgroundRefreshPaused()) return;
      setCountdown(formatCountdown(targetUtc));
    };

    const id = window.setInterval(tick, 1000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setCountdown(formatCountdown(targetUtc));
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [targetUtc]);

  return <span className="tabular-nums">{countdown}</span>;
}
