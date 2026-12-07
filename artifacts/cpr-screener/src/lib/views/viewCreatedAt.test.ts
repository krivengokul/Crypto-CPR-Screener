import assert from "node:assert/strict";
import test from "node:test";
import { sortViewsByCreatedAt } from "./viewCreatedAt.ts";

test("sorts Views by creation time in either direction and keeps missing dates last", () => {
  const rows = [
    { view: { key: "newest", createdAt: "2026-03-03T00:00:00.000Z" }, pattern: "B" },
    { view: { key: "unknown" }, pattern: "A" },
    { view: { key: "oldest", createdAt: "2026-03-01T00:00:00.000Z" }, pattern: "C" },
  ];

  assert.deepEqual(
    sortViewsByCreatedAt(rows, "asc").map(({ view }) => view.key),
    ["oldest", "newest", "unknown"],
  );
  assert.deepEqual(
    sortViewsByCreatedAt(rows, "desc").map(({ view }) => view.key),
    ["newest", "oldest", "unknown"],
  );
  assert.deepEqual(rows.map(({ view }) => view.key), ["newest", "unknown", "oldest"]);
});
