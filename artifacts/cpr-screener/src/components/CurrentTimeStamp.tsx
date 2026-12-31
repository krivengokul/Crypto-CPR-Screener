import { useEffect, useState } from "react";

/**
 * Current date/time, shown at the right end of the app's top status strip. Ticks every second; never blocks clicks.
 */
export function CurrentTimeStamp() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "hidden") return;
      setNow(new Date());
    };
    const id = window.setInterval(tick, 1000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") setNow(new Date());
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const date = now.toLocaleDateString(undefined, {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const time = now.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <div
      className="select-none flex items-center gap-1.5 font-mono text-[10px] leading-none"
      style={{ color: "#6b8299" }}
      aria-label="Current date and time"
    >
      <span style={{ color: "#3fb950" }}>●</span>
      <span style={{ color: "#8ba3bc" }}>{date}</span>
      <span style={{ opacity: 0.4 }}>·</span>
      <span className="tabular-nums">{time}</span>
    </div>
  );
}
