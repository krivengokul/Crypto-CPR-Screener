import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);

// Load console-only debugging helpers after first paint so startup JS parse
// and mount stay fast (especially after browser idle/tab-discard reload).
const registerDebugHelpers = () => {
  void import("@/lib/chartLinkRepair");
  void import("@/lib/legendLinkDebug");
  void import("@/lib/chartLinkMaintenance");
  void import("@/lib/explainViewMatch");
};

if (typeof window !== "undefined") {
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
  if (typeof ric === "function") {
    ric(registerDebugHelpers, { timeout: 2500 });
  } else {
    window.setTimeout(registerDebugHelpers, 800);
  }
}
