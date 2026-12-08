export type PendingWorkflowCommand = {
  title: string;
  command: string;
};

const STORAGE_KEY = "cpr_pending_workflow_command";
const listeners = new Set<() => void>();
let onPendingCommandDone: (() => void) | null = null;

function readStoredCommand(): PendingWorkflowCommand | null {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "title" in parsed &&
      typeof parsed.title === "string" &&
      "command" in parsed &&
      typeof parsed.command === "string"
    ) {
      return { title: parsed.title, command: parsed.command };
    }
  } catch {
    return null;
  }
  return null;
}

let pendingCommand = readStoredCommand();

export function getPendingWorkflowCommand(): PendingWorkflowCommand | null {
  return pendingCommand;
}

export function subscribePendingWorkflowCommand(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setPendingWorkflowCommand(
  value: PendingWorkflowCommand,
  onDone?: () => void,
): void {
  pendingCommand = value;
  onPendingCommandDone = onDone ?? null;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Keep the command available in memory if session storage is unavailable.
  }
  listeners.forEach((listener) => listener());
}

export function clearPendingWorkflowCommand(): void {
  pendingCommand = null;
  onPendingCommandDone = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Clearing in-memory state is sufficient when session storage is unavailable.
  }
  listeners.forEach((listener) => listener());
}

export function completePendingWorkflowCommand(): void {
  const onDone = onPendingCommandDone;
  clearPendingWorkflowCommand();
  onDone?.();
}
