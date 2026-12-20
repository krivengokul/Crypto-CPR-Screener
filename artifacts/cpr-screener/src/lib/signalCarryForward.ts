const CPR_SESSION_DAY_MS = 24 * 60 * 60 * 1000;

export interface CarryForwardSignal {
  timestamp: number;
  evaluatedAt?: number;
  status: string;
}

export interface JournalCarryOutcome {
  source: string;
  symbol: string;
  patternId?: string;
  patternName?: string;
  status: string;
  timestamp: number;
}

export function isCarryRecordCompleted<
  T extends {
    source: string;
    symbol: string;
    viewKey: string;
    viewLabel: string;
    entryDay: string;
    entryTimestamp?: number;
  },
>(carry: T, signals: readonly JournalCarryOutcome[]): boolean {
  return signals.some(
    (signal) =>
      (signal.status === "PASS" || signal.status === "FAIL" || signal.status === "EXPIRED") &&
      carry.source === signal.source &&
      carry.symbol.toUpperCase() === signal.symbol.toUpperCase() &&
      // Same session day, or the journal row (entry-cross time) is not older than
      // the carry's first match by more than a day — a UTC day-boundary mismatch
      // must not let a finished PASS/FAIL signal carry to T+1.
      (carry.entryDay === cprSessionDayKey(signal.timestamp) ||
        (carry.entryTimestamp !== undefined &&
          signal.timestamp >= carry.entryTimestamp - CPR_SESSION_DAY_MS)) &&
      ((signal.patternId && carry.viewKey === signal.patternId) ||
        (signal.patternName && carry.viewLabel === signal.patternName)),
  );
}

export function filterCompletedCarryRecords<
  T extends {
    source: string;
    symbol: string;
    viewKey: string;
    viewLabel: string;
    entryDay: string;
    entryTimestamp?: number;
  },
>(records: readonly T[], signals: readonly JournalCarryOutcome[]): T[] {
  return records.filter((carry) => !isCarryRecordCompleted(carry, signals));
}

export function cprSessionDayKey(timestamp: number): string | null {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
  return new Date(timestamp).toISOString().slice(0, 10);
}

function dayDistance(currentTimestamp: number, signalTimestamp: number): number | null {
  const currentDay = cprSessionDayKey(currentTimestamp);
  const signalDay = cprSessionDayKey(signalTimestamp);
  if (!currentDay || !signalDay) return null;
  return (
    (Date.parse(`${currentDay}T00:00:00.000Z`) -
      Date.parse(`${signalDay}T00:00:00.000Z`)) /
    CPR_SESSION_DAY_MS
  );
}

export function isTPlusOneSignal(
  signal: CarryForwardSignal,
  now = Date.now(),
): boolean {
  const distance = dayDistance(now, signal.timestamp);
  if (distance !== 1) return false;
  return signal.status === "ACTIVE";
}

export function isPastTPlusOneWindow(
  signal: CarryForwardSignal,
  now = Date.now(),
): boolean {
  return signal.status === "ACTIVE" && (dayDistance(now, signal.timestamp) ?? -1) >= 2;
}

export function getTPlusOneSignals<T extends CarryForwardSignal>(
  signals: readonly T[],
  now = Date.now(),
): T[] {
  return signals.filter((signal) => isTPlusOneSignal(signal, now));
}
