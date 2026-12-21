import type { CPRResult } from "../cpr";
import type { ViewDef, ViewTreeNode } from "./types";
import { matchesCPRSize } from "./cprSizes.ts";

export const VIEWS: ViewDef[] = [];

/**
 * key -> index into VIEWS. getView() sits on the hottest path in the app
 * (passesPattern/passesView run for every symbol x every View, and recurse up
 * parentKey/conditionKey chains), so a linear VIEWS.find() made scans O(N^2).
 * The index is self-validating: an entry is only trusted if VIEWS[idx].key
 * still matches, otherwise the index is rebuilt. That keeps it correct even
 * when VIEWS is mutated directly (push/splice) without going through the
 * register/replace helpers. First occurrence of a key wins, as with find().
 */
let viewIndex = new Map<string, number>();

function rebuildViewIndex(): void {
  const next = new Map<string, number>();
  for (let i = 0; i < VIEWS.length; i++) {
    const k = VIEWS[i].key;
    if (!next.has(k)) next.set(k, i);
  }
  viewIndex = next;
}

export function getView(key: string): ViewDef | undefined {
  let idx = viewIndex.get(key);
  if (idx !== undefined && VIEWS[idx]?.key === key) return VIEWS[idx];
  // Miss or stale entry: rebuild once, then answer from the fresh index.
  rebuildViewIndex();
  idx = viewIndex.get(key);
  return idx === undefined ? undefined : VIEWS[idx];
}

/**
 * Whether a View (`viewKey` or fallback `viewLabel`) has `Carry T+1` enabled.
 * Returns false when the View is missing or `carryT1` is unset/false.
 */
export function isViewCarryT1Enabled(viewKey?: string, viewLabel?: string): boolean {
  if (viewKey) {
    const byKey = getView(viewKey);
    if (byKey) return byKey.carryT1 === true;
  }
  if (viewLabel) {
    const byLabel = VIEWS.find((v) => v.kind === "view" && v.label === viewLabel);
    if (byLabel) return byLabel.carryT1 === true;
  }
  return false;
}

/** Bumped when a View is registered/updated in this browser session (Create/Copy/Edit). */
let sessionViewsVersion = 0;
const sessionViewsListeners = new Set<() => void>();

export function getSessionViewsVersion(): number {
  return sessionViewsVersion;
}

/** Subscribe to in-session View list changes (Backtest dropdown / Run). */
export function subscribeSessionViews(listener: () => void): () => void {
  sessionViewsListeners.add(listener);
  return () => {
    sessionViewsListeners.delete(listener);
  };
}

function notifySessionViewsChanged() {
  sessionViewsVersion += 1;
  sessionViewsListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

/**
 * Add or replace a View in the in-memory VIEWS list for this session so
 * Run Backtest / dropdowns see it without a hard refresh or waiting for
 * GitHub Pages deploy. The workflow still persists to the repo for next load.
 */
export function registerSessionView(view: ViewDef): void {
  if (!view?.key) return;
  const idx = VIEWS.findIndex((v) => v.key === view.key);
  if (idx >= 0) {
    VIEWS[idx] = view;
  } else {
    VIEWS.push(view);
  }
  notifySessionViewsChanged();
}

/** Replace an existing session View, including its registry key when renamed. */
export function replaceSessionView(oldKey: string, view: ViewDef): boolean {
  if (!view?.key) return false;
  const oldIndex = VIEWS.findIndex((v) => v.key === oldKey);
  if (oldIndex < 0) return false;

  const duplicateIndex = VIEWS.findIndex((v) => v.key === view.key);
  if (duplicateIndex >= 0 && duplicateIndex !== oldIndex) return false;

  VIEWS.splice(oldIndex, 1);
  VIEWS.splice(Math.min(oldIndex, VIEWS.length), 0, view);
  notifySessionViewsChanged();
  return true;
}

const activeEvaluationKeys = new Set<string>();

export function passesView(r: CPRResult, key: string): boolean {
  if (activeEvaluationKeys.has(key)) return false;
  activeEvaluationKeys.add(key);
  try {
    const v = getView(key);
    if (!v) return false;
    if (v.prevCPRSize && !matchesCPRSize(r, v.prevCPRSize, undefined)) return false;
    if (v.todayCPRSize && !matchesCPRSize(r, undefined, v.todayCPRSize)) return false;
    if (!v.condition && v.conditionKey && v.conditionKey !== key) return passesView(r, v.conditionKey);
    if (v.parentKey && !v.standalone && v.parentKey !== key && !passesView(r, v.parentKey)) return false;
    return v.condition ? v.condition(r) : false;
  } finally {
    activeEvaluationKeys.delete(key);
  }
}

export function childrenOf(parentKey: string | undefined): ViewDef[] {
  return VIEWS.filter((v) => v.parentKey === parentKey).sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0)
  );
}

function buildViewTreeNode(v: ViewDef): ViewTreeNode {
  return {
    key: v.key,
    label: v.label,
    kind: v.kind,
    order: v.order,
    children: childrenOf(v.key).map(buildViewTreeNode),
    viewDef: v,
  };
}

export function buildViewTree(): ViewTreeNode[] {
  const rootCategories = VIEWS.filter((v) => v.kind === "category");

  const buildNode = (def: ViewDef): ViewTreeNode => {
    const rawChildren = VIEWS.filter((v) => v.parentKey === def.key);
    const children = rawChildren
      .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))
      .map(buildNode);

    return {
      key: def.key,
      label: def.label,
      kind: def.kind ?? "view",
      order: def.order,
      children,
      viewDef: def,
    };
  };

  return rootCategories
    .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))
    .map(buildNode);
}

export function ancestorChain(key: string): ViewDef[] {
  const chain: ViewDef[] = [];
  let curr = getView(key);
  while (curr?.parentKey) {
    const parent = getView(curr.parentKey);
    if (!parent) break;
    chain.unshift(parent);
    curr = parent;
  }
  return chain;
}

export function topLevelCategoryOf(key: string): ViewDef | undefined {
  const chain = ancestorChain(key);
  return chain.find((v) => v.kind === "category") ?? (getView(key)?.kind === "category" ? getView(key) : undefined);
}
