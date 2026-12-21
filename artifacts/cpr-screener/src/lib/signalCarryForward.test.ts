import assert from "node:assert/strict";
import test from "node:test";
import {
  cprSessionDayKey,
  filterCompletedCarryRecords,
  getTPlusOneSignals,
  isPastTPlusOneWindow,
  isTPlusOneSignal,
  type JournalCarryOutcome,
} from "./signalCarryForward.ts";

const start = Date.parse("2026-12-10T00:00:00.000Z");
const nextSession = Date.parse("2026-12-11T00:00:00.000Z");
const followingSession = Date.parse("2026-12-12T00:00:00.000Z");

test("CPR session date changes at 05:30 IST (00:00 UTC)", () => {
  assert.equal(cprSessionDayKey(Date.parse("2026-12-10T23:59:59.999Z")), "2026-12-10");
  assert.equal(cprSessionDayKey(nextSession), "2026-12-11");
});

test("only ACTIVE signals from the immediately previous CPR day carry", () => {
  const active = { timestamp: start, status: "ACTIVE" };
  assert.equal(isTPlusOneSignal(active, nextSession), true);
  assert.equal(isTPlusOneSignal(active, start), false);
  assert.equal(isTPlusOneSignal(active, followingSession), false);
  assert.equal(isPastTPlusOneWindow(active, followingSession), true);
});

test("PASS and FAIL outcomes never carry into T+1", () => {
  const passOnNextDay = {
    timestamp: start,
    evaluatedAt: nextSession + 60_000,
    status: "PASS",
  };
  const failOnOriginalDay = {
    timestamp: start,
    evaluatedAt: start + 60_000,
    status: "FAIL",
  };
  assert.equal(isTPlusOneSignal(passOnNextDay, nextSession), false);
  assert.equal(isTPlusOneSignal(failOnOriginalDay, nextSession), false);
  assert.equal(isTPlusOneSignal({ ...passOnNextDay, status: "FAIL" }, nextSession), false);
  assert.deepEqual(getTPlusOneSignals([passOnNextDay, failOnOriginalDay], nextSession), []);
});

test("completed Journal outcomes remove and prevent recreation of only their matching carry", () => {
  const carry = {
    source: "binance",
    symbol: "INXUSDT",
    viewKey: "view-a",
    viewLabel: "View A",
    entryDay: "2026-12-10",
  };
  const outcomes: JournalCarryOutcome[] = [
    {
      source: "binance",
      symbol: "inxusdt",
      patternId: "view-a",
      patternName: "View A",
      status: "PASS",
      timestamp: start,
      evaluatedAt: nextSession,
    },
  ];

  assert.deepEqual(filterCompletedCarryRecords([carry], outcomes), []);
  assert.deepEqual(
    filterCompletedCarryRecords([{ ...carry, viewKey: "view-b", viewLabel: "View B" }], outcomes),
    [{ ...carry, viewKey: "view-b", viewLabel: "View B" }],
  );
  assert.deepEqual(
    filterCompletedCarryRecords([carry], [{ ...outcomes[0], status: "ACTIVE" }]),
    [carry],
  );
});

test("allowCarryT1 gate controls whether ACTIVE signals carry past T or expire at T+1", () => {
  const sameDayOnly = { timestamp: start, status: "ACTIVE", patternId: "SAME-DAY" };
  const carryView = { timestamp: start, status: "ACTIVE", patternId: "CARRY-T1" };
  const allowCarry = (s: { patternId?: string }) => s.patternId === "CARRY-T1";

  assert.deepEqual(getTPlusOneSignals([sameDayOnly, carryView], nextSession, allowCarry), [carryView]);
  assert.equal(isTPlusOneSignal(sameDayOnly, nextSession, allowCarry), false);
  assert.equal(isTPlusOneSignal(carryView, nextSession, allowCarry), true);
  assert.equal(isPastTPlusOneWindow(sameDayOnly, nextSession, allowCarry), true);
  assert.equal(isPastTPlusOneWindow(carryView, nextSession, allowCarry), false);
  assert.equal(isPastTPlusOneWindow(carryView, followingSession, allowCarry), true);
});
