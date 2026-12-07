import assert from "node:assert/strict";
import test from "node:test";
import { getUnassignedChartLinks } from "./chartLinkView.ts";

const view = { key: "view-a", label: "View A" };
const record = (id: string, viewKey: string) => ({
  id,
  rowKey: `${id}-BTCUSDT-2026-12-01`,
  url: `https://example.test/${id}`,
  savedAt: "2026-12-07T00:00:00.000Z",
  viewKey,
});

test("classifies only chart links without a matching View as unassigned", () => {
  const unassigned = getUnassignedChartLinks(
    [
      record("direct", "view-a"),
      record("label", "View A"),
      record("legacy", "category::view-a::nested"),
      record("unattached", ""),
      record("stale", "removed-view"),
    ],
    [view],
  );

  assert.deepEqual(unassigned.map(({ id }) => id), ["unattached", "stale"]);
});
