import assert from "node:assert/strict";
import test from "node:test";
import type { CPRResult } from "../cpr.ts";
import {
  VIEWS,
  getView,
  passesView,
  registerSessionView,
  replaceSessionView,
} from "./registry.ts";

function cleanupTestViews(keys: string[]): void {
  for (const key of keys) {
    let idx = VIEWS.findIndex((view) => view.key === key);
    while (idx >= 0) {
      VIEWS.splice(idx, 1);
      idx = VIEWS.findIndex((view) => view.key === key);
    }
  }
}

test("passesView runs view.condition even when conditionKey is also set", () => {
  const baseKey = "__test-hardening-base";
  const filteredKey = "__test-hardening-filtered";
  const replacedKey = "__test-hardening-replaced";

  cleanupTestViews([baseKey, filteredKey, replacedKey]);

  let allowFilter = false;
  registerSessionView({
    key: baseKey,
    label: "Test Hardening Base",
    kind: "pattern",
    condition: () => true,
  });
  registerSessionView({
    key: filteredKey,
    label: "Test Hardening Filtered",
    kind: "view",
    parentKey: baseKey,
    conditionKey: baseKey,
    condition: (r) => passesView(r, baseKey) && allowFilter,
  });

  try {
    const dummyRow = {} as CPRResult;
    assert.equal(passesView(dummyRow, baseKey), true);
    assert.equal(
      passesView(dummyRow, filteredKey),
      false,
      "condition must gate the view instead of being bypassed by conditionKey",
    );

    allowFilter = true;
    assert.equal(passesView(dummyRow, filteredKey), true);

    const existing = getView(filteredKey);
    assert.ok(existing);
    assert.equal(
      replaceSessionView(filteredKey, {
        ...existing,
        key: replacedKey,
        condition: (r) => passesView(r, baseKey) && false,
      }),
      true,
    );
    assert.equal(passesView(dummyRow, replacedKey), false);
  } finally {
    cleanupTestViews([baseKey, filteredKey, replacedKey]);
  }
});
