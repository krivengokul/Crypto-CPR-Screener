import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { Project, SyntaxKind } from "ts-morph";
import { resolveViewKey } from "../shared/resolveViewKey.mjs";
import { normalizeCPRSize } from "../shared/normalizeCPRSize.mjs";

function escapeForDoubleQuotedString(s) {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function getObjectProperty(obj, name) {
  return obj.getProperties().find((prop) => {
    if (!prop.isKind(SyntaxKind.PropertyAssignment)) return false;
    return prop.getName().replace(/^["']|["']$/g, "") === name;
  });
}

function getStringPropertyValue(obj, name) {
  const prop = getObjectProperty(obj, name);
  if (!prop) return undefined;
  const initializer = prop.getInitializer();
  if (!initializer || !initializer.isKind(SyntaxKind.StringLiteral)) return undefined;
  return initializer.getLiteralText();
}

function getInitializerText(obj, name) {
  const prop = getObjectProperty(obj, name);
  if (!prop) return undefined;
  return prop.getInitializer()?.getText();
}

function getScreenerNavCategoryIds(sourceText) {
  const project = new Project({ useInMemoryFileSystem: true });
  const sourceFile = project.createSourceFile("ViewsSidebar.tsx", sourceText);

  const decl = sourceFile.getVariableDeclaration("pivotcategories");
  if (!decl) return [];
  const arr = decl.getInitializerIfKind(SyntaxKind.ArrayLiteralExpression);
  if (!arr) return [];

  return arr
    .getElements()
    .filter((el) => el.isKind(SyntaxKind.ObjectLiteralExpression))
    .map((el) => getStringPropertyValue(el, "id"))
    .filter(Boolean);
}

function isViewsStaticObjectLiteral(sourceText) {
  const project = new Project({ useInMemoryFileSystem: true });
  const sourceFile = project.createSourceFile("ViewsSidebar.tsx", sourceText);
  const viewsDecl = sourceFile.getVariableDeclaration("Views");
  const initializer = viewsDecl?.getInitializer();
  return !!initializer && initializer.isKind(SyntaxKind.ObjectLiteralExpression);
}

function updateScreenerNav(sourceText, categoryKey, sourceKey, newKey, newLabel, isEdit) {
  const project = new Project({ useInMemoryFileSystem: true });
  const sourceFile = project.createSourceFile("ViewsSidebar.tsx", sourceText);

  const viewsDecl = sourceFile.getVariableDeclarationOrThrow("Views");
  const viewsObj = viewsDecl.getInitializerIfKindOrThrow(SyntaxKind.ObjectLiteralExpression);

  if (isEdit) {
    for (const prop of viewsObj.getProperties()) {
      if (!prop.isKind(SyntaxKind.PropertyAssignment)) continue;
      const arr = prop.getInitializerIfKind(SyntaxKind.ArrayLiteralExpression);
      if (!arr) continue;
      const elements = arr.getElements();
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        if (el.isKind(SyntaxKind.ObjectLiteralExpression) && getStringPropertyValue(el, "id") === sourceKey) {
          const propName = prop.getName().replace(/^["']|["']$/g, "");
          if (propName === categoryKey) {
            el.replaceWithText(
              `{ id: "${escapeForDoubleQuotedString(newKey)}", label: "${escapeForDoubleQuotedString(newLabel)}" }`
            );
            return sourceFile.getFullText();
          } else {
            arr.removeElement(i);
            break;
          }
        }
      }
    }
  }

  const categoryProp = getObjectProperty(viewsObj, categoryKey);
  let arr;
  if (categoryProp) {
    const initializer = categoryProp.getInitializer();
    if (!initializer || !initializer.isKind(SyntaxKind.ArrayLiteralExpression)) {
      throw new Error(`Views["${categoryKey}"] isn't an array literal — can't insert into it.`);
    }
    arr = initializer;
  } else {
    const added = viewsObj.addPropertyAssignment({ name: `"${categoryKey}"`, initializer: "[]" });
    arr = added.getInitializerIfKindOrThrow(SyntaxKind.ArrayLiteralExpression);
  }

  const alreadyExists = arr
    .getElements()
    .some((el) => el.isKind(SyntaxKind.ObjectLiteralExpression) && getStringPropertyValue(el, "id") === newKey);
  if (alreadyExists) {
    return sourceFile.getFullText();
  }

  arr.addElement(
    `{ id: "${escapeForDoubleQuotedString(newKey)}", label: "${escapeForDoubleQuotedString(newLabel)}" }`
  );

  return sourceFile.getFullText();
}

const HHLL_LETTER_TO_CATEGORY = {
  A: "levelsabove",
  B: "levelsbelow",
  C: "compressed",
  E: "expanded",
};
const COMPOUND_KEY_RE = /^[ABCE]-([ABCE])-[A-Za-z]+-[A-Za-z]+$/;

function resolveTopLevelCategoryKey(allViewObjs, attachKey) {
  const objMap = new Map();
  for (const obj of allViewObjs) {
    const k = getStringPropertyValue(obj, "key");
    if (k) objMap.set(k, obj);
  }

  let currKey = attachKey;
  const visited = new Set();
  while (currKey && !visited.has(currKey)) {
    visited.add(currKey);

    const obj = objMap.get(currKey);
    if (obj) {
      const kind = getStringPropertyValue(obj, "kind");
      if (kind === "category") return currKey;
      currKey = getStringPropertyValue(obj, "parentKey");
      continue;
    }

    const compound = COMPOUND_KEY_RE.exec(currKey);
    if (compound) return HHLL_LETTER_TO_CATEGORY[compound[1]] ?? null;

    break;
  }

  return null;
}

const BULLISH_TARGETS = {
  PH: { label: "PH (previous day's high)", prop: "prevHigh", cpr: "todayCPR" },
  R1: { label: "U1 (today's R1)", prop: "r1", cpr: "todayCPR" },
  R2: { label: "U2 (today's R2)", prop: "r2", cpr: "todayCPR" },
  R3: { label: "U3 (today's R3)", prop: "r3", cpr: "todayCPR" },
  R4: { label: "U4 (today's R4)", prop: "r4", cpr: "todayCPR" },
  PR4: { label: "PR4 (previous day's R4)", prop: "r4", cpr: "prevCPR" },
};
const BEARISH_TARGETS = {
  PL: { label: "PL (previous day's low)", prop: "prevLow", cpr: "todayCPR" },
  S1: { label: "L1 (today's S1)", prop: "s1", cpr: "todayCPR" },
  S2: { label: "L2 (today's S2)", prop: "s2", cpr: "todayCPR" },
  S3: { label: "L3 (today's S3)", prop: "s3", cpr: "todayCPR" },
  S4: { label: "L4 (today's S4)", prop: "s4", cpr: "todayCPR" },
  PS4: { label: "PS4 (previous day's S4)", prop: "s4", cpr: "prevCPR" },
};
const ENTRY_MAP = {
  R4: { label: "R4 (today's R4)", prop: "r4" },
  R3: { label: "R3 (today's R3)", prop: "r3" },
  R2: { label: "R2 (today's R2)", prop: "r2" },
  R1: { label: "R1 (today's R1)", prop: "r1" },
  PH: { label: "PH (previous day's high)", prop: "prevHigh" },
  TC: { label: "TC (today's TC)", prop: "tc" },
  Pivot: { label: "Pivot (today's Pivot)", prop: "pivot" },
  BC: { label: "BC (today's BC)", prop: "bc" },
  PL: { label: "PL (previous day's low)", prop: "prevLow" },
  S1: { label: "S1 (today's S1)", prop: "s1" },
  S2: { label: "S2 (today's S2)", prop: "s2" },
  S3: { label: "S3 (today's S3)", prop: "s3" },
  S4: { label: "S4 (today's S4)", prop: "s4" },
};

const CATEGORY_FILE_MAP = {
  levelsabove: { file: "categories/levelsAbove.ts", arr: "LEVELSABOVE_VIEWS" },
  levelsbelow: { file: "categories/levelsBelow.ts", arr: "LEVELSBELOW_VIEWS" },
  compressed: { file: "categories/compressed.ts", arr: "COMPRESSED_VIEWS" },
  expanded: { file: "categories/expanded.ts", arr: "EXPANDED_VIEWS" },
  R1AbovePR4: { file: "categories/r4s4.ts", arr: "R1ABOVEPR4_S1BELOWPS4_VIEWS" },
  BPS4: { file: "categories/r4s4.ts", arr: "R1ABOVEPR4_S1BELOWPS4_VIEWS" },
  S1BelowPS4: { file: "categories/r4s4.ts", arr: "R1ABOVEPR4_S1BELOWPS4_VIEWS" },
  "equal-cpr": { file: "categories/misc.ts", arr: "MISC_VIEWS" },
  top15gainers: { file: "categories/misc.ts", arr: "MISC_VIEWS" },
  top15losers: { file: "categories/misc.ts", arr: "MISC_VIEWS" },
  touch: { file: "categories/misc.ts", arr: "MISC_VIEWS" },
};
const DEFAULT_TARGET = { file: "categories/copyViews.ts", arr: "COPY_VIEWS" };

// --- Entry point ------------------------------------------------------
const isEdit = process.env.IS_EDIT === "true";
const sourceKey = process.env.SOURCE_KEY;
let newKey = process.env.NEW_KEY ?? sourceKey;
const newLabel = process.env.NEW_LABEL;
const levelCheckDefsB64 = process.env.LEVEL_CHECK_DEFS_B64;
const prevLevelCheckDefsB64 = process.env.PREV_LEVEL_CHECK_DEFS_B64;
const createdAtInput = (process.env.CREATED_AT || "").trim();
const attachKey = process.env.ATTACH_KEY && process.env.ATTACH_KEY.trim() !== "" ? process.env.ATTACH_KEY : sourceKey;
const viewsFilePath = process.env.VIEWS_FILE_PATH ?? process.env.BACKTEST_FILE_PATH ?? "artifacts/cpr-screener/src/lib/views.ts";
const viewsSidebarFilePathEnv = process.env.VIEWS_SIDEBAR_FILE_PATH ?? "artifacts/cpr-screener/src/lib/ViewsSidebar.tsx";

const overrides = {
  direction: process.env.DIRECTION,
  entry: process.env.ENTRY,
  stoploss: process.env.STOPLOSS,
  target: process.env.TARGET,
  candleCheck: process.env.CANDLE_CHECK,
  prevCPRSize: process.env.PREV_CPR_SIZE,
  todayCPRSize: process.env.TODAY_CPR_SIZE,
  gapBadge: process.env.GAP_BADGE,
  requireFullMatch: process.env.REQUIRE_FULL_MATCH,
  requirePrevFullMatch: process.env.REQUIRE_PREV_FULL_MATCH,
};

if (!sourceKey || !newKey || !newLabel) {
  console.error("SOURCE_KEY, NEW_KEY, and NEW_LABEL must all be set.");
  process.exit(1);
}

if (createdAtInput && !Number.isFinite(Date.parse(createdAtInput))) {
  throw new Error(`Invalid createdAt timestamp: "${createdAtInput}"`);
}

let levelCheckDefs = null;
if (levelCheckDefsB64 && levelCheckDefsB64.trim() !== "") {
  try {
    const json = Buffer.from(levelCheckDefsB64, "base64").toString("utf-8");
    levelCheckDefs = JSON.parse(json);
    if (!Array.isArray(levelCheckDefs)) {
      throw new Error("Decoded levelCheckDefs is not an array.");
    }
    for (const cond of levelCheckDefs) {
      if (
        typeof cond !== "object" ||
        cond === null ||
        typeof cond.key !== "string" ||
        (cond.subject !== "today" && cond.subject !== "previous") ||
        !Array.isArray(cond.bandKeys) ||
        cond.bandKeys.length !== 2
      ) {
        throw new Error(`Malformed levelCheckDefs entry: ${JSON.stringify(cond)}`);
      }
    }
  } catch (err) {
    console.error(`Couldn't decode LEVEL_CHECK_DEFS_B64: ${err.message}`);
    process.exit(1);
  }
}

let prevLevelCheckDefs = null;
if (prevLevelCheckDefsB64 && prevLevelCheckDefsB64.trim() !== "") {
  try {
    const json = Buffer.from(prevLevelCheckDefsB64, "base64").toString("utf-8");
    prevLevelCheckDefs = JSON.parse(json);
    if (!Array.isArray(prevLevelCheckDefs)) {
      throw new Error("Decoded prevLevelCheckDefs is not an array.");
    }
    for (const cond of prevLevelCheckDefs) {
      if (
        typeof cond !== "object" ||
        cond === null ||
        typeof cond.key !== "string" ||
        (cond.subject !== "today" && cond.subject !== "previous") ||
        !Array.isArray(cond.bandKeys) ||
        cond.bandKeys.length !== 2
      ) {
        throw new Error(`Malformed prevLevelCheckDefs entry: ${JSON.stringify(cond)}`);
      }
    }
  } catch (err) {
    console.error(`Couldn't decode PREV_LEVEL_CHECK_DEFS_B64: ${err.message}`);
    process.exit(1);
  }
}

const baseFilePath = resolve(process.cwd(), "../../../", viewsFilePath);
const viewsDir = existsSync(baseFilePath) && statSync(baseFilePath).isDirectory()
  ? baseFilePath
  : resolve(dirname(baseFilePath), "views");
const isModular = existsSync(resolve(viewsDir, "categories"));

const project = new Project();
let targetFile, targetArrayDecl, targetArray, allViewObjs, sourceObj, sourceFile;

if (isModular) {
  project.addSourceFilesAtPaths(`${viewsDir}/categories/*.ts`);
  allViewObjs = project.getSourceFiles().flatMap((sf) =>
    sf
      .getDescendantsOfKind(SyntaxKind.ObjectLiteralExpression)
      .filter((obj) => getStringPropertyValue(obj, "key") !== undefined)
  );

  for (const sf of project.getSourceFiles()) {
    const objs = sf
      .getDescendantsOfKind(SyntaxKind.ObjectLiteralExpression)
      .filter((el) => getStringPropertyValue(el, "key") === sourceKey);
    if (objs.length > 0) {
      sourceObj = objs[0];
      sourceFile = sf;
      break;
    }
  }
} else {
  sourceFile = project.addSourceFileAtPath(baseFilePath);
  allViewObjs = sourceFile
    .getDescendantsOfKind(SyntaxKind.ObjectLiteralExpression)
    .filter((obj) => getStringPropertyValue(obj, "key") !== undefined);
  sourceObj = allViewObjs.find((el) => getStringPropertyValue(el, "key") === sourceKey);
}

if (!sourceObj) {
  throw new Error(`No ViewDef entry with key "${sourceKey}" found.`);
}

function readBooleanProp(obj, propName) {
  try {
    const p = typeof obj.getProperty === "function" ? obj.getProperty(propName) : undefined;
    const init = p?.getInitializer?.();
    if (!init) return false;
    const t = init.getText?.() ?? "";
    return t === "true";
  } catch {
    return false;
  }
}

const wantFullMatch = String(process.env.REQUIRE_FULL_MATCH || "").toLowerCase() === "true";
const wantPrevFullMatch = String(process.env.REQUIRE_PREV_FULL_MATCH || "").toLowerCase() === "true";

function parseLevelCheckDefsFromObj(obj, propName = "levelCheckDefs") {
  const text = getInitializerText(obj, propName);
  if (!text || text === "undefined" || text === "null") return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Same resolver as the app's resolveCreateViewKey (see
// ../shared/resolveViewKey.mjs). On Edit the View being rewritten is left out
// so it can't collide with itself; on Copy the source stays in the list.
const existingViews = allViewObjs
  .filter((el) => !(isEdit && el === sourceObj))
  .map((el) => ({
    key: getStringPropertyValue(el, "key"),
    requireFullMatch: readBooleanProp(el, "requireFullMatch"),
    levelCheckDefs: parseLevelCheckDefsFromObj(el, "levelCheckDefs"),
    requirePrevFullMatch: readBooleanProp(el, "requirePrevFullMatch"),
    prevLevelCheckDefs: parseLevelCheckDefsFromObj(el, "prevLevelCheckDefs"),
  }));

const effectivePrevDefsForResolve =
  prevLevelCheckDefs !== null
    ? prevLevelCheckDefs
    : parseLevelCheckDefsFromObj(sourceObj, "prevLevelCheckDefs");

const resolvedKey = resolveViewKey(newKey, {
  requireFullMatch: wantFullMatch,
  levelCheckDefs,
  requirePrevFullMatch: wantPrevFullMatch,
  prevLevelCheckDefs: effectivePrevDefsForResolve,
  views: existingViews,
});
if (resolvedKey.conflict) {
  throw new Error(
    `"${resolvedKey.key}" already exists with the same 13/13 MATCH and Level Check conditions — change Entry, Gap Badge, Target, or Level Check conditions.`,
  );
}
// Edit that keeps its key only needs the duplicate check above; don't renumber
// it (e.g. X-LC3 -> X-LC2). Anything else adopts the resolved key.
if (!(isEdit && newKey === sourceKey)) {
  newKey = resolvedKey.key;
}

const effectiveAttachKey =
  attachKey && attachKey.trim() !== ""
    ? attachKey
    : getStringPropertyValue(sourceObj, "parentKey") ?? sourceKey;

// Grading key: on Edit, the attach/pattern dropdown is the source of truth
// (same as in-memory editBacktestView). On Copy, keep the source View's
// conditionKey / extracted passesView target, falling back to attach/parent.
let originalConditionKey;
if (isEdit) {
  originalConditionKey = effectiveAttachKey;
} else {
  originalConditionKey = getStringPropertyValue(sourceObj, "conditionKey");
  if (!originalConditionKey || originalConditionKey === sourceKey) {
    const condProp = getObjectProperty(sourceObj, "condition");
    if (condProp) {
      const condText = condProp.getInitializer()?.getText() ?? "";
      const match = condText.match(/passesView\(r,\s*[\"\']([^\"\']+)[\"\']\)/);
      if (match && match[1] && match[1] !== sourceKey) {
        originalConditionKey = match[1];
      }
    }
  }
  if (!originalConditionKey || originalConditionKey === sourceKey) {
    originalConditionKey = getStringPropertyValue(sourceObj, "parentKey") ?? effectiveAttachKey;
  }
}

const rawDirection = overrides.direction ?? getStringPropertyValue(sourceObj, "direction") ?? "Up";
const direction = rawDirection === "Down" || rawDirection === "bearish" ? "Down" : "Up";
const isUp = direction === "Up";

let targetLabel, getTargetText;
if (overrides.target) {
  const tDef = (isUp ? BULLISH_TARGETS : BEARISH_TARGETS)[overrides.target];
  targetLabel = tDef ? tDef.label : (isUp ? "U4 (today's R4)" : "L4 (today's S4)");
  getTargetText = tDef ? `(r) => r.${tDef.cpr ?? "todayCPR"}.${tDef.prop}` : (isUp ? "(r) => r.todayCPR.r4" : "(r) => r.todayCPR.s4");
} else {
  targetLabel = getStringPropertyValue(sourceObj, "targetLabel") ?? (isUp ? "U4 (today's R4)" : "L4 (today's S4)");
  getTargetText = getInitializerText(sourceObj, "getTarget") ?? (isUp ? "(r) => r.todayCPR.r4" : "(r) => r.todayCPR.s4");
}

let entryLabel, getEntryText;
if (overrides.entry && ENTRY_MAP[overrides.entry]) {
  const eDef = ENTRY_MAP[overrides.entry];
  entryLabel = eDef.label;
  getEntryText = `(r) => r.todayCPR.${eDef.prop}`;
} else {
  entryLabel = getStringPropertyValue(sourceObj, "entryLabel") ?? (isUp ? "TC (today's TC)" : "BC (today's BC)");
  getEntryText = getInitializerText(sourceObj, "getEntry") ?? (isUp ? "(r) => r.todayCPR.tc" : "(r) => r.todayCPR.bc");
}

// Stoploss: explicit override (same rungs as Entry) wins; otherwise keep the
// source View's own stoploss on edit; otherwise default from direction.
let stoplossLabel, getStoplossText;
const stoplossOverride = overrides.stoploss?.trim();
if (stoplossOverride && ENTRY_MAP[stoplossOverride]) {
  const sDef = ENTRY_MAP[stoplossOverride];
  stoplossLabel = sDef.label;
  getStoplossText = `(r) => r.todayCPR.${sDef.prop}`;
} else if (stoplossOverride) {
  throw new Error(`"${stoplossOverride}" isn't a valid Stoploss (see ENTRY_MAP).`);
} else {
  stoplossLabel =
    getStringPropertyValue(sourceObj, "stoplossLabel") ??
    (isUp ? "S1 (today's S1)" : "R1 (today's R1)");
  getStoplossText =
    getInitializerText(sourceObj, "getStoploss") ??
    (isUp ? "(r) => r.todayCPR.s1" : "(r) => r.todayCPR.r1");
}

let levelCheckDefsJson = "undefined";
if (levelCheckDefs !== null) {
  levelCheckDefsJson = JSON.stringify(levelCheckDefs, null, 2);
} else {
  levelCheckDefsJson = getInitializerText(sourceObj, "levelCheckDefs") ?? "undefined";
}

const gapBadge = overrides.gapBadge?.trim();
const candleCheck = overrides.candleCheck?.trim();
const prevCPRSize = normalizeCPRSize(overrides.prevCPRSize);
const todayCPRSize = normalizeCPRSize(overrides.todayCPRSize);
let conditionField;
if (gapBadge || candleCheck || prevCPRSize || todayCPRSize) {
  const parts = [`passesView(r, "${escapeForDoubleQuotedString(originalConditionKey)}")`];
  if (gapBadge) parts.push(`matchesGapBadge(r, "${escapeForDoubleQuotedString(gapBadge)}")`);
  if (candleCheck) parts.push(`matchesCandleCheck(r, "${escapeForDoubleQuotedString(candleCheck)}")`);
  if (prevCPRSize) parts.push(`matchesCPRSize(r, "${escapeForDoubleQuotedString(prevCPRSize)}", undefined)`);
  if (todayCPRSize) parts.push(`matchesCPRSize(r, undefined, "${escapeForDoubleQuotedString(todayCPRSize)}")`);
  conditionField = `condition: (r) => ${parts.join(" && ")},\n    standalone: true,`;
} else {
  conditionField = `conditionKey: "${escapeForDoubleQuotedString(originalConditionKey)}",`;
}

const candleCheckProperty = candleCheck ? `\n    candleCheck: "${escapeForDoubleQuotedString(candleCheck)}",` : "";
const prevCPRSizeProperty = prevCPRSize ? `\n    prevCPRSize: "${escapeForDoubleQuotedString(prevCPRSize)}",` : "";
const todayCPRSizeProperty = todayCPRSize ? `\n    todayCPRSize: "${escapeForDoubleQuotedString(todayCPRSize)}",` : "";
const requireFullMatchRaw = overrides.requireFullMatch?.trim()?.toLowerCase();
const requireFullMatchProperty =
  requireFullMatchRaw === "true"
    ? `\n    requireFullMatch: true,`
    : requireFullMatchRaw === "false"
      ? `\n    requireFullMatch: false,`
      : "";

let prevLevelCheckDefsJson = null;
if (prevLevelCheckDefs !== null) {
  prevLevelCheckDefsJson = JSON.stringify(prevLevelCheckDefs, null, 2);
} else {
  const existingPrevText = getInitializerText(sourceObj, "prevLevelCheckDefs");
  if (existingPrevText && existingPrevText !== "undefined" && existingPrevText !== "null") {
    prevLevelCheckDefsJson = existingPrevText;
  }
}
const prevLevelCheckDefsProperty = prevLevelCheckDefsJson
  ? `\n    prevLevelCheckDefs: ${prevLevelCheckDefsJson},`
  : "";
const requirePrevFullMatchRaw = overrides.requirePrevFullMatch?.trim()?.toLowerCase();
const requirePrevFullMatchProperty =
  requirePrevFullMatchRaw === "true"
    ? `\n    requirePrevFullMatch: true,`
    : requirePrevFullMatchRaw === "false"
      ? `\n    requirePrevFullMatch: false,`
      : "";
const createdAt =
  (isEdit ? getStringPropertyValue(sourceObj, "createdAt") : undefined) ??
  (createdAtInput ? new Date(createdAtInput).toISOString() : new Date().toISOString());

const newViewLiteral = `{
    key: "${escapeForDoubleQuotedString(newKey)}",
    createdAt: "${createdAt}",
    label: "${escapeForDoubleQuotedString(newLabel)}",
    parentKey: "${escapeForDoubleQuotedString(effectiveAttachKey)}",
    ${conditionField}${candleCheckProperty}${prevCPRSizeProperty}${todayCPRSizeProperty}
    kind: "view",
    direction: "${direction}",
    targetLabel: "${escapeForDoubleQuotedString(targetLabel)}",
    getTarget: ${getTargetText},
    entryLabel: "${escapeForDoubleQuotedString(entryLabel)}",
    getEntry: ${getEntryText},
    stoplossLabel: "${escapeForDoubleQuotedString(stoplossLabel)}",
    getStoploss: ${getStoplossText},
    levelCheckDefs: ${levelCheckDefsJson},${requireFullMatchProperty}${prevLevelCheckDefsProperty}${requirePrevFullMatchProperty}
  }`;

const topCat = resolveTopLevelCategoryKey(allViewObjs, effectiveAttachKey);
let arrName;

if (isModular) {
  const targetInfo = (topCat && CATEGORY_FILE_MAP[topCat]) || DEFAULT_TARGET;
  arrName = targetInfo.arr;
  const targetPath = resolve(viewsDir, targetInfo.file);
  targetFile = project.getSourceFileOrThrow(targetPath);
  targetArrayDecl = targetFile.getVariableDeclarationOrThrow(targetInfo.arr);
  targetArray = targetArrayDecl.getInitializerIfKindOrThrow(SyntaxKind.ArrayLiteralExpression);
} else {
  arrName = (topCat && CATEGORY_FILE_MAP[topCat]?.arr) || "COPY_VIEWS";
  targetFile = sourceFile;
  targetArrayDecl = sourceFile.getVariableDeclaration(arrName) ?? sourceFile.getVariableDeclarationOrThrow("COPY_VIEWS");
  targetArray = targetArrayDecl.getInitializerIfKindOrThrow(SyntaxKind.ArrayLiteralExpression);
}

if (candleCheck) {
  const gapImport = targetFile.getImportDeclaration((decl) =>
    decl.getModuleSpecifierValue().includes("gapBadges") || decl.getModuleSpecifierValue().includes("candleChecks")
  );
  if (gapImport) {
    if (!gapImport.getNamedImports().some((ni) => ni.getName() === "matchesCandleCheck")) {
      gapImport.addNamedImport("matchesCandleCheck");
    }
  } else {
    targetFile.addImportDeclaration({
      moduleSpecifier: "../gapBadges",
      namedImports: ["matchesCandleCheck"],
    });
  }
}

if (prevCPRSize || todayCPRSize) {
  const cprImport = targetFile.getImportDeclaration((decl) =>
    decl.getModuleSpecifierValue().includes("cprSizes")
  );
  if (cprImport) {
    if (!cprImport.getNamedImports().some((ni) => ni.getName() === "matchesCPRSize")) {
      cprImport.addNamedImport("matchesCPRSize");
    }
  } else {
    targetFile.addImportDeclaration({
      moduleSpecifier: "../cprSizes",
      namedImports: ["matchesCPRSize"],
    });
  }
}

if (isEdit) {
  const parentArr = sourceObj.getFirstAncestorByKind(SyntaxKind.ArrayLiteralExpression);
  if (parentArr && parentArr === targetArray) {
    sourceObj.replaceWithText(newViewLiteral);
  } else {
    if (!parentArr) {
      throw new Error(`Couldn't find the array literal containing "${sourceKey}".`);
    }
    parentArr.removeElement(sourceObj);
    targetArray.addElement(newViewLiteral);
  }
} else {
  targetArray.addElement(newViewLiteral);
}

targetFile.saveSync();
if (isEdit && sourceFile !== targetFile) {
  sourceFile.saveSync();
}

const viewsSidebarFilePath = resolve(process.cwd(), "../../../", viewsSidebarFilePathEnv);
const viewsSidebarText = readFileSync(viewsSidebarFilePath, "utf-8");

const levelCheckNote = levelCheckDefs ? ` with ${levelCheckDefs.length} symbol-derived levelCheckDefs` : "";
console.log(
  `Patched: "${sourceKey}" -> "${newKey}" under "${attachKey}" in ${arrName} (grades against "${originalConditionKey}")${levelCheckNote}`
);

if (isViewsStaticObjectLiteral(viewsSidebarText)) {
  const navIds = getScreenerNavCategoryIds(viewsSidebarText);
  const screenerCategoryKey = topCat && navIds.includes(topCat) ? topCat : "copyViews";
  if (screenerCategoryKey !== topCat) {
    console.warn(
      `"${topCat ?? attachKey}" has no entry in ViewsSidebar.tsx's pivotcategories — putting the nav chip in "copyViews" instead.`
    );
  }

  const patchedViewsSidebarText = updateScreenerNav(viewsSidebarText, screenerCategoryKey, sourceKey, newKey, newLabel, isEdit);
  writeFileSync(viewsSidebarFilePath, patchedViewsSidebarText, "utf-8");
  console.log(`Added "${newKey}" to ${viewsSidebarFilePathEnv}'s Views["${screenerCategoryKey}"]`);
} else {
  // Views is now derived automatically (see buildSidebarViews() in ViewsSidebar.tsx) from
  // each ViewDef's parentKey/navigationCategoryKey, so no separate sidebar patch is needed.
  console.log(
    `${viewsSidebarFilePathEnv}'s Views is auto-derived from the view registry — no sidebar patch needed for "${newKey}".`
  );
}
