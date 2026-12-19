import assert from "node:assert/strict";
import test from "node:test";
import {
  cprSessionDayKey,
  getTPlusOneSignals,
  isPastTPlusOneWindow,
  isTPlusOneSignal,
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

test("only outcomes reached during T+1 remain visible in that session", () => {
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
  assert.equal(isTPlusOneSignal(passOnNextDay, nextSession), true);
  assert.equal(isTPlusOneSignal(failOnOriginalDay, nextSession), false);
  assert.deepEqual(getTPlusOneSignals([passOnNextDay, failOnOriginalDay], nextSession), [
    passOnNextDay,
  ]);
});
