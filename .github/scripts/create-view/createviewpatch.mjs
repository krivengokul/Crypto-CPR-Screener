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

/** Raw initializer source text for any property (used for levelCheckDefs JSON arrays). */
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

function addToScreenerNav(sourceText, categoryKey, newKey, newLabel) {
  const project = new Project({ useInMemoryFileSystem: true });
  const sourceFile = project.createSourceFile("ViewsSidebar.tsx", sourceText);

  const viewsDecl = sourceFile.getVariableDeclarationOrThrow("Views");
  const viewsObj = viewsDecl.getInitializerIfKindOrThrow(SyntaxKind.ObjectLiteralExpression);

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
  PH: { label: "PH (previous day's high)", key: "prevHigh", cpr: "todayCPR" },
  R1: { label: "U1 (today's R1)", key: "r1", cpr: "todayCPR" },
  R2: { label: "U2 (today's R2)", key: "r2", cpr: "todayCPR" },
  R3: { label: "U3 (today's R3)", key: "r3", cpr: "todayCPR" },
  R4: { label: "U4 (today's R4)", key: "r4", cpr: "todayCPR" },
  PR4: { label: "PR4 (previous day's R4)", key: "r4", cpr: "prevCPR" },
};
const BEARISH_TARGETS = {
  PL: { label: "PL (previous day's low)", key: "prevLow", cpr: "todayCPR" },
  S1: { label: "L1 (today's S1)", key: "s1", cpr: "todayCPR" },
  S2: { label: "L2 (today's S2)", key: "s2", cpr: "todayCPR" },
  S3: { label: "L3 (today's S3)", key: "s3", cpr: "todayCPR" },
  S4: { label: "L4 (today's S4)", key: "s4", cpr: "todayCPR" },
  PS4: { label: "PS4 (previous day's S4)", key: "s4", cpr: "prevCPR" },
};

const ENTRY_DEFS = {
  R4: { label: "R4 (today's R4)", key: "r4" },
  R3: { label: "R3 (today's R3)", key: "r3" },
  R2: { label: "R2 (today's R2)", key: "r2" },
  R1: { label: "R1 (today's R1)", key: "r1" },
  PH: { label: "PH (previous day's high)", key: "prevHigh" },
  TC: { label: "TC (today's TC)", key: "tc" },
  Pivot: { label: "Pivot (today's Pivot)", key: "pivot" },
  BC: { label: "BC (today's BC)", key: "bc" },
  PL: { label: "PL (previous day's low)", key: "prevLow" },
  S1: { label: "S1 (today's S1)", key: "s1" },
  S2: { label: "S2 (today's S2)", key: "s2" },
  S3: { label: "S3 (today's S3)", key: "s3" },
  S4: { label: "S4 (today's S4)", key: "s4" },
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

function normalizeDirection(raw) {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "down" || v === "bearish") return "Down";
  if (v === "up" || v === "bullish") return "Up";
  return null;
}

// --- Entry point ------------------------------------------------------
const patternKey = process.env.PATTERN_KEY;
let newKey = process.env.NEW_KEY;
const newLabel = process.env.NEW_LABEL;
const levelCheckDefsB64 = process.env.LEVEL_CHECK_DEFS_B64;
const prevLevelCheckDefsB64 = process.env.PREV_LEVEL_CHECK_DEFS_B64;
const createdAtInput = (process.env.CREATED_AT || "").trim();
const attachKey = process.env.ATTACH_KEY && process.env.ATTACH_KEY.trim() !== "" ? process.env.ATTACH_KEY : patternKey;
const direction = normalizeDirection(process.env.DIRECTION) ?? "Up";
const target = process.env.TARGET && process.env.TARGET.trim() !== "" ? process.env.TARGET.trim() : direction === "Up" ? "R4" : "S4";
const candleCheck = process.env.CANDLE_CHECK && process.env.CANDLE_CHECK.trim() !== "" ? process.env.CANDLE_CHECK.trim() : undefined;
const prevCPRSize = normalizeCPRSize(process.env.PREV_CPR_SIZE);
const todayCPRSize = normalizeCPRSize(process.env.TODAY_CPR_SIZE);
const gapBadge = process.env.GAP_BADGE && process.env.GAP_BADGE.trim() !== "" ? process.env.GAP_BADGE.trim() : undefined;
const entry = process.env.ENTRY && process.env.ENTRY.trim() !== "" ? process.env.ENTRY.trim() : direction === "Up" ? "TC" : "BC";
const stoploss = process.env.STOPLOSS && process.env.STOPLOSS.trim() !== "" ? process.env.STOPLOSS.trim() : direction === "Up" ? "S1" : "R1";
const viewsFilePath = process.env.VIEWS_FILE_PATH ?? process.env.BACKTEST_FILE_PATH ?? "artifacts/cpr-screener/src/lib/views.ts";
const viewsSidebarFilePathEnv = process.env.VIEWS_SIDEBAR_FILE_PATH ?? "artifacts/cpr-screener/src/lib/ViewsSidebar.tsx";

if (!patternKey || !newKey || !newLabel || !levelCheckDefsB64) {
  console.error("PATTERN_KEY, NEW_KEY, NEW_LABEL, and LEVEL_CHECK_DEFS_B64 must all be set.");
  process.exit(1);
}

if (createdAtInput && !Number.isFinite(Date.parse(createdAtInput))) {
  throw new Error(`Invalid createdAt timestamp: "${createdAtInput}"`);
}
const createdAt = createdAtInput
  ? new Date(createdAtInput).toISOString()
  : new Date().toISOString();

if (process.env.DIRECTION && !normalizeDirection(process.env.DIRECTION)) {
  console.error(`DIRECTION "${process.env.DIRECTION}" isn't one of Up/Down (bullish/bearish also accepted).`);
  process.exit(1);
}

let levelCheckDefs;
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
let targetFile, targetArrayDecl, targetArray, allViewObjs;

if (isModular) {
  project.addSourceFilesAtPaths(`${viewsDir}/categories/*.ts`);
  allViewObjs = project.getSourceFiles().flatMap((sf) =>
    sf
      .getDescendantsOfKind(SyntaxKind.ObjectLiteralExpression)
      .filter((obj) => getStringPropertyValue(obj, "key") !== undefined)
  );
} else {
  const sourceFile = project.addSourceFileAtPath(baseFilePath);
  allViewObjs = sourceFile
    .getDescendantsOfKind(SyntaxKind.ObjectLiteralExpression)
    .filter((obj) => getStringPropertyValue(obj, "key") !== undefined);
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

function parseLevelCheckDefsFromObj(obj, propName = "levelCheckDefs") {
  const text = getInitializerText(obj, propName);
  if (!text || text === "undefined" || text === "null") return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const wantFullMatch = String(process.env.REQUIRE_FULL_MATCH || "").toLowerCase() === "true";
const wantPrevFullMatch = String(process.env.REQUIRE_PREV_FULL_MATCH || "").toLowerCase() === "true";

// Same resolver as the app's resolveCreateViewKey (see ../shared/resolveViewKey.mjs).
const resolvedKey = resolveViewKey(newKey, {
  requireFullMatch: wantFullMatch,
  levelCheckDefs,
  requirePrevFullMatch: wantPrevFullMatch,
  prevLevelCheckDefs,
  views: allViewObjs.map((el) => ({
    key: getStringPropertyValue(el, "key"),
    requireFullMatch: readBooleanProp(el, "requireFullMatch"),
    levelCheckDefs: parseLevelCheckDefsFromObj(el, "levelCheckDefs"),
    requirePrevFullMatch: readBooleanProp(el, "requirePrevFullMatch"),
    prevLevelCheckDefs: parseLevelCheckDefsFromObj(el, "prevLevelCheckDefs"),
  })),
});
if (resolvedKey.conflict) {
  throw new Error(
    `"${resolvedKey.key}" already exists with the same 13/13 MATCH and Level Check conditions — change Entry, Gap Badge, Target, or Level Check conditions.`,
  );
}
newKey = resolvedKey.key;

const targetDef = direction === "Up" ? BULLISH_TARGETS[target] : BEARISH_TARGETS[target];
if (!targetDef) {
  throw new Error(`"${target}" isn't a valid target for direction "${direction}".`);
}

const entryDef = ENTRY_DEFS[entry ?? (direction === "Up" ? "TC" : "BC")];
if (!entryDef) {
  throw new Error(`"${entry}" isn't a valid Entry (see createviewpatch.mjs's ENTRY_DEFS).`);
}

const effectiveAttachKey = attachKey && attachKey.trim() !== "" ? attachKey : patternKey;

const stoplossDef = ENTRY_DEFS[stoploss] || ENTRY_DEFS[direction === "Up" ? "S1" : "R1"];
if (!stoplossDef) {
  throw new Error(`"${stoploss}" isn't a valid Stoploss (see ENTRY_DEFS).`);
}
const entryText = `entryLabel: "${entryDef.label}",\n    getEntry: (r) => r.todayCPR.${entryDef.key},\n    stoplossLabel: "${stoplossDef.label}",\n    getStoploss: (r) => r.todayCPR.${stoplossDef.key},`;

let conditionText;
if (gapBadge || candleCheck || prevCPRSize || todayCPRSize) {
  const parts = [`passesView(r, "${escapeForDoubleQuotedString(patternKey)}")`];
  if (gapBadge) parts.push(`matchesGapBadge(r, "${escapeForDoubleQuotedString(gapBadge)}")`);
  if (candleCheck) parts.push(`matchesCandleCheck(r, "${escapeForDoubleQuotedString(candleCheck)}")`);
  if (prevCPRSize) parts.push(`matchesCPRSize(r, "${escapeForDoubleQuotedString(prevCPRSize)}", undefined)`);
  if (todayCPRSize) parts.push(`matchesCPRSize(r, undefined, "${escapeForDoubleQuotedString(todayCPRSize)}")`);
  conditionText = `condition: (r) => ${parts.join(" && ")},\n    standalone: true,`;
} else {
  conditionText = `conditionKey: "${escapeForDoubleQuotedString(patternKey)}",`;
}

const candleCheckProperty = candleCheck ? `\n    candleCheck: "${escapeForDoubleQuotedString(candleCheck)}",` : "";
const prevCPRSizeProperty = prevCPRSize ? `\n    prevCPRSize: "${escapeForDoubleQuotedString(prevCPRSize)}",` : "";
const todayCPRSizeProperty = todayCPRSize ? `\n    todayCPRSize: "${escapeForDoubleQuotedString(todayCPRSize)}",` : "";
const requireFullMatchRaw = (process.env.REQUIRE_FULL_MATCH || "").trim().toLowerCase();
const requireFullMatchProperty =
  requireFullMatchRaw === "true"
    ? `\n    requireFullMatch: true,`
    : requireFullMatchRaw === "false"
      ? `\n    requireFullMatch: false,`
      : "";
const prevLevelCheckDefsProperty = prevLevelCheckDefs
  ? `\n    prevLevelCheckDefs: ${JSON.stringify(prevLevelCheckDefs, null, 2)},`
  : "";
const requirePrevFullMatchRaw = (process.env.REQUIRE_PREV_FULL_MATCH || "").trim().toLowerCase();
const requirePrevFullMatchProperty =
  requirePrevFullMatchRaw === "true"
    ? `\n    requirePrevFullMatch: true,`
    : requirePrevFullMatchRaw === "false"
      ? `\n    requirePrevFullMatch: false,`
      : "";

const newViewLiteral = `{
    key: "${escapeForDoubleQuotedString(newKey)}",
    createdAt: "${createdAt}",
    label: "${escapeForDoubleQuotedString(newLabel)}",
    parentKey: "${escapeForDoubleQuotedString(effectiveAttachKey)}",
    ${conditionText}${candleCheckProperty}${prevCPRSizeProperty}${todayCPRSizeProperty}
    kind: "view",
    direction: "${direction}",
    targetLabel: "${targetDef.label}",
    getTarget: (r) => r.${targetDef.cpr ?? "todayCPR"}.${targetDef.key},
    ${entryText}
    levelCheckDefs: ${JSON.stringify(levelCheckDefs, null, 2)},${requireFullMatchProperty}${prevLevelCheckDefsProperty}${requirePrevFullMatchProperty}
  }`;

const topCat = resolveTopLevelCategoryKey(allViewObjs, effectiveAttachKey);
if (!topCat) {
  throw new Error(
    `Couldn't resolve a top-level category for attach point "${effectiveAttachKey}" — its parentKey chain doesn't reach a kind:"category" node.`
  );
}

let arrName;
if (isModular) {
  const targetInfo = CATEGORY_FILE_MAP[topCat] || DEFAULT_TARGET;
  arrName = targetInfo.arr;
  const targetPath = resolve(viewsDir, targetInfo.file);
  targetFile = project.getSourceFileOrThrow(targetPath);
  targetArrayDecl = targetFile.getVariableDeclarationOrThrow(targetInfo.arr);
  targetArray = targetArrayDecl.getInitializerIfKindOrThrow(SyntaxKind.ArrayLiteralExpression);
} else {
  arrName = CATEGORY_FILE_MAP[topCat]?.arr || "COPY_VIEWS";
  targetFile = project.getSourceFiles()[0];
  targetArrayDecl = targetFile.getVariableDeclarationOrThrow(arrName);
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

targetArray.addElement(newViewLiteral);
targetFile.saveSync();

const viewsSidebarFilePath = resolve(process.cwd(), "../../../", viewsSidebarFilePathEnv);
const viewsSidebarText = readFileSync(viewsSidebarFilePath, "utf-8");

console.log(
  `Created "${newKey}" (direction ${direction}, entry ${entry}, target ${target}, grades against "${patternKey}"${
    gapBadge ? ` AND Gap Badge "${gapBadge}"` : ""
  }) under "${attachKey}" in ${arrName} with ${levelCheckDefs.length} symbol-derived levelCheckDefs`
);

if (isViewsStaticObjectLiteral(viewsSidebarText)) {
  const navIds = getScreenerNavCategoryIds(viewsSidebarText);
  const screenerCategoryKey = navIds.includes(topCat) ? topCat : "copyViews";
  if (screenerCategoryKey !== topCat) {
    console.warn(
      `"${topCat}" has no entry in ViewsSidebar.tsx's pivotcategories — putting the nav chip in "copyViews" instead.`
    );
  }

  const patchedViewsSidebarText = addToScreenerNav(viewsSidebarText, screenerCategoryKey, newKey, newLabel);
  writeFileSync(viewsSidebarFilePath, patchedViewsSidebarText, "utf-8");
  console.log(`Added "${newKey}" to ${viewsSidebarFilePathEnv}'s Views["${screenerCategoryKey}"]`);
} else {
  // Views is now derived automatically (see buildSidebarViews() in ViewsSidebar.tsx) from
  // each ViewDef's parentKey/navigationCategoryKey, so no separate sidebar patch is needed.
  console.log(
    `${viewsSidebarFilePathEnv}'s Views is auto-derived from the view registry — no sidebar patch needed for "${newKey}".`
  );
}
