const GENERATED_TOUCH_PARENT_KEYS = {
  "INCPR-Unclassified": "insidecpr",
  "OUT-Unclassified": "outcpr",
  "OVA-Unclassified": "OVA",
  "OVB-Unclassified": "overlapLower",
};

const HHLL_LETTER_TO_CATEGORY = {
  A: "levelsabove",
  B: "levelsbelow",
  C: "compressed",
  E: "expanded",
};
const COMPOUND_KEY_RE = /^[ABCE]-([ABCE])-[A-Za-z]+-[A-Za-z]+$/;

export function resolveTopLevelCategoryKey(views, attachKey) {
  const viewMap = new Map(views.map((view) => [view.key, view]));
  let currKey = attachKey;
  const visited = new Set();

  while (currKey && !visited.has(currKey)) {
    visited.add(currKey);

    const view = viewMap.get(currKey);
    if (view) {
      if (view.kind === "category") return currKey;
      currKey = view.parentKey;
      continue;
    }

    const generatedPrefix = Object.keys(GENERATED_TOUCH_PARENT_KEYS).find(
      (prefix) => currKey.startsWith(`${prefix}-`),
    );
    if (generatedPrefix) {
      currKey = GENERATED_TOUCH_PARENT_KEYS[generatedPrefix];
      continue;
    }

    const compound = COMPOUND_KEY_RE.exec(currKey);
    if (compound) return HHLL_LETTER_TO_CATEGORY[compound[1]] ?? null;

    break;
  }

  return null;
}
