import assert from "node:assert/strict";
import test from "node:test";
import { resolveTopLevelCategoryKey } from "./resolveTopLevelCategory.mjs";

const views = [
  { key: "touch", kind: "category" },
  { key: "OVA", kind: "pattern", parentKey: "touch" },
  { key: "insidecpr", kind: "pattern", parentKey: "touch" },
  { key: "outcpr", kind: "pattern", parentKey: "touch" },
  { key: "overlapLower", kind: "pattern", parentKey: "touch" },
];

test("resolves generated unclassified touch patterns through their real parents", () => {
  assert.equal(
    resolveTopLevelCategoryKey(views, "OVA-Unclassified-C-C-OB-OA-CU4L3"),
    "touch",
  );
  assert.equal(
    resolveTopLevelCategoryKey(views, "INCPR-Unclassified-E-A-AA-SB-EU4L4"),
    "touch",
  );
  assert.equal(
    resolveTopLevelCategoryKey(views, "OUT-Unclassified-B-E-E-BB-EL3U4"),
    "touch",
  );
  assert.equal(
    resolveTopLevelCategoryKey(views, "OVB-Unclassified-B-E-OB-BB-EL3U4"),
    "touch",
  );
});

test("resolves static nodes and rejects unknown attach points", () => {
  assert.equal(resolveTopLevelCategoryKey(views, "OVA"), "touch");
  assert.equal(resolveTopLevelCategoryKey(views, "A-A-OA-AA"), "levelsabove");
  assert.equal(resolveTopLevelCategoryKey(views, "missing-pattern"), null);
  assert.equal(
    resolveTopLevelCategoryKey(
      [{ key: "cycle", kind: "pattern", parentKey: "cycle" }],
      "cycle",
    ),
    null,
  );
});
