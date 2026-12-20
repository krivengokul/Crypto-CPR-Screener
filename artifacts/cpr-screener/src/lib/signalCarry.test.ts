import assert from "node:assert/strict";
import test from "node:test";
import {
  filterCompletedCarryRecords,
  type JournalCarryOutcome,
} from "./signalCarryForward.ts";

test("terminal Journal outcomes remove only the matching session's View carry", () => {
  const previousDay = Date.parse("2026-12-19T00:00:00.000Z");
  const rows = [
    {
      source: "binance",
      symbol: "INXUSDT",
      viewKey: "view-a",
      viewLabel: "View A",
      entryDay: "2026-12-19",
    },
    {
      source: "binance",
      symbol: "INXUSDT",
      viewKey: "view-a",
      viewLabel: "View A",
      entryDay: "2026-12-20",
    },
    {
      source: "binance",
      symbol: "INXUSDT",
      viewKey: "view-b",
      viewLabel: "View B",
      entryDay: "2026-12-19",
    },
  ];
  const outcome: JournalCarryOutcome = {
    source: "binance",
    symbol: "INXUSDT",
    patternId: "view-a",
    patternName: "View A",
    status: "PASS",
    timestamp: previousDay,
  };

  assert.deepEqual(
    filterCompletedCarryRecords(rows, [outcome]).map((row) => `${row.viewKey}:${row.entryDay}`),
    ["view-a:2026-12-20", "view-b:2026-12-19"],
  );
  assert.deepEqual(filterCompletedCarryRecords(rows, [{ ...outcome, status: "ACTIVE" }]), rows);
});
