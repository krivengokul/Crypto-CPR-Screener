import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import {
  completePendingWorkflowCommand,
  getPendingWorkflowCommand,
  subscribePendingWorkflowCommand,
  type PendingWorkflowCommand,
} from "@/lib/pendingWorkflowCommand";

export function PendingWorkflowCommandDialog() {
  const pending = useSyncExternalStore(
    subscribePendingWorkflowCommand,
    getPendingWorkflowCommand,
    getPendingWorkflowCommand,
  );
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [dismissedPending, setDismissedPending] = useState<PendingWorkflowCommand | null>(null);

  if (!pending || dismissedPending === pending) return null;
  const command = pending.command;

  function dismissDialog() {
    setDismissedPending(pending);
  }

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setCopyError("");
    } catch {
      setCopyError("Clipboard access failed. Select and copy the command below.");
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="pending-workflow-command-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col gap-3 rounded-xl border border-border bg-popover p-4 text-foreground shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="pending-workflow-command-title" className="text-sm font-semibold">
              {pending.title}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              The view is available for this browser session. Run this command in PowerShell or Command Prompt to save it to the repository permanently.
            </p>
          </div>
          <button
            type="button"
            onClick={dismissDialog}
            aria-label="Close dialog"
            title="Close"
            className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted/40 p-3 font-mono text-xs">
          {command}
        </pre>
        {copyError && <p className="text-xs text-destructive">{copyError}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={copyCommand}
            className="rounded-md bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/30"
          >
            {copied ? "Copied" : "Copy command"}
          </button>
          <button
            type="button"
            onClick={() => {
              completePendingWorkflowCommand();
              setCopied(false);
              setCopyError("");
            }}
            className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-slate-400/50 hover:bg-slate-500/25 hover:text-foreground"
          >
            Done
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
