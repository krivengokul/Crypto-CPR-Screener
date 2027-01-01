import type { CPRResult } from "../../cpr";
import type { ViewDef } from "../types";
import { pickOuterLevelPattern } from "../../cpr";
import { passesView } from "../registry";
import { matchesGapBadge, matchesCandleCheck } from "../gapBadges";
import { matchesCPRSize } from "../cprSizes";

export const R1ABOVEPR4_S1BELOWPS4_VIEWS: ViewDef[] = [
  // --- the two standalone top-level categories ---
  { key: "R1AbovePR4", label: "ABOVE LEVEL4", kind: "category", condition: (r) => r.R1AbovePR4,
      order: 6
},
  { key: "BPS4", label: "BELOW LEVEL4", kind: "category", condition: (r) => r.S1BelowPS4,
      order: 7
},

  // --- direct Pattern children of "R1AbovePR4" ---
  // No target-graded sub-patterns nested under EUPL2 yet — it's a
  // symbol-list-only scan in the Backtest dropdown.
  // (EL1L2 / EL2L1 used to be direct children of "R1AbovePR4" here; they now
  // live under "A-A-AA-AA" as A-A-AA-AA-EL1L2 / A-A-AA-AA-EL2L1 below.)
  // --- Pattern "A-E-AA-E" inside "ABOVE LEVEL4" and its subpatterns ---
  // Note: this key was previously declared a second time further below
  // (order: 12, with only the "EUBL2" child) — that second declaration
  // was a duplicate of this same node and caused "A-E-AA-E" (and its
  // subpatterns) to render twice in the tree/search. The duplicate
  // parent declaration has been removed; EU1L3/EU1L2 below now appear
  // once, and "EUBL2" further down is re-pointed at this declaration.
  {
    key: "APR4-A-E-AA-E",
    label: "A-E-AA-E",
    parentKey: "R1AbovePR4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-A" &&
      r.HHLLCategory === "HHLL-E" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-E",
    order: 8,
  },
  {
    key: "A-E-AA-E-EU1L3",
    label: "A-E-AA-E-EU1L3",
    parentKey: "APR4-A-E-AA-E",
    kind: "pattern",
    condition: (r) => r.EU1L3,
    order: 0,
  },
  {
    key: "A-E-AA-E-EU1L2",
    label: "A-E-AA-E-EU1L2",
    parentKey: "APR4-A-E-AA-E",
    kind: "pattern",
    condition: (r) => r.EU1L2,
    order: 1,
  },
  { key: "A-E-AA-E-EUTL2", label: "A-E-AA-E-EUTL2", parentKey: "APR4-A-E-AA-E", kind: "pattern", condition: (r) => r.EUTL2, order: 2 },
  { key: "A-E-AA-E-EUPL2", label: "A-E-AA-E-EUPL2", parentKey: "APR4-A-E-AA-E", kind: "pattern", condition: (r) => r.EUPL2, order: 3 },

  // --- Pattern "A-A-AA-AA" inside "ABOVE LEVEL4" and its subpatterns ---
  {
    key: "APR4-A-A-AA-AA",
    label: "A-A-AA-AA",
    parentKey: "R1AbovePR4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-A" &&
      r.HHLLCategory === "HHLL-A" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-AA",
    order: 9,
  },
  {
    key: "A-A-AA-AA-EU1L4",
    label: "A-A-AA-AA-EU1L4",
    parentKey: "APR4-A-A-AA-AA",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-A" &&
      r.HHLLCategory === "HHLL-A" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-AA" &&
      r.EU1L4,
    order: 0,
  },
  {
    key: "A-A-AA-AA-EUBL2",
    label: "A-A-AA-AA-EUBL2",
    parentKey: "APR4-A-A-AA-AA",
    kind: "pattern",
    condition: (r) => r.EUBL2,
    order: 1,
  },
  {
    key: "A-A-AA-AA-EU1L3",
    label: "A-A-AA-AA-EU1L3",
    parentKey: "APR4-A-A-AA-AA",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-A" &&
      r.HHLLCategory === "HHLL-A" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-AA" &&
      r.EU1L3,
    order: 2,
  },
  {
    key: "A-A-AA-AA-EUPL3",
    label: "A-A-AA-AA-EUPL3",
    parentKey: "APR4-A-A-AA-AA",
    kind: "pattern",
    condition: (r) => r.EUPL3,
    order: 3,
  },
  {
    key: "A-A-AA-AA-EUPL2",
    label: "A-A-AA-AA-EUPL2",
    parentKey: "APR4-A-A-AA-AA",
    kind: "pattern",
    condition: (r) => r.EUPL2,
    order: 4,
  },
  {
    // MOVED: previously the flat "EUBL3" pattern directly under
    // "R1AbovePR4" (no A-A-AA-AA gating at all). Renested here so it
    // properly ANDs in the A-A-AA-AA-AA compound (SSRR-A + HHLL-A +
    // RRHH-AA + SSLL-AA) via passesView's parentKey chain, same
    // treatment as its EUTL3 sibling below.
    key: "A-A-AA-AA-EUBL3",
    label: "A-A-AA-AA-EUBL3",
    parentKey: "APR4-A-A-AA-AA",
    kind: "pattern",
    condition: (r) => r.EUBL3,
    order: 5,
  },

  // MOVED from direct children of "R1AbovePR4" (was "EL1L2" / "EL2L1"):
  // now nested under the A-A-AA-AA Pattern in ABOVE LEVEL4. passesView
  // chains the parent, so each ANDs A-A-AA-AA (SSRR-A + HHLL-A + RRHH-AA +
  // SSLL-AA) and R1AbovePR4 with the raw flag.
  { key: "A-A-AA-AA-EL1L2", label: "A-A-AA-AA-EL1L2", parentKey: "APR4-A-A-AA-AA", kind: "pattern", condition: (r) => r.EL1L2,
      order: 8
},
  { key: "A-A-AA-AA-EL2L1", label: "A-A-AA-AA-EL2L1", parentKey: "APR4-A-A-AA-AA", kind: "pattern", condition: (r) => r.EL2L1,
      order: 9
},
  { key: "A-A-AA-AA-EUTL3", label: "A-A-AA-AA-EUTL3", parentKey: "APR4-A-A-AA-AA", kind: "pattern", condition: (r) => r.EUTL3, order: 7 },
  { key: "A-A-AA-AA-EUTL4", label: "A-A-AA-AA-EUTL4", parentKey: "APR4-A-A-AA-AA", kind: "pattern", condition: (r) => r.EUTL4, order: 10 },
  { key: "A-A-AA-AA-U1L4", label: "A-A-AA-AA-U1L4", parentKey: "APR4-A-A-AA-AA", kind: "pattern", condition: (r) => r.U1L4, order: 11 },
  { key: "A-A-AA-AA-None", label: "A-A-AA-AA-None", parentKey: "APR4-A-A-AA-AA", kind: "pattern", condition: (r) => !pickOuterLevelPattern(r), order: 12 },
  { key: "A-A-AA-AA-EU1L2", label: "A-A-AA-AA-EU1L2", parentKey: "APR4-A-A-AA-AA", kind: "pattern", condition: (r) => r.EU1L2, order: 13 },
  { key: "A-A-AA-AA-EUTL2", label: "A-A-AA-AA-EUTL2", parentKey: "APR4-A-A-AA-AA", kind: "pattern", condition: (r) => r.EUTL2, order: 14 },

  // --- Pattern "A-A-AA-OA" inside "ABOVE LEVEL4" and its subpatterns ---
  {
    key: "APR4-A-A-AA-OA",
    label: "A-A-AA-OA",
    parentKey: "R1AbovePR4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-A" &&
      r.HHLLCategory === "HHLL-A" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-OA",
    order: 9.5,
  },
  {
    key: "A-A-AA-OA-EU1L2",
    label: "A-A-AA-OA-EU1L2",
    parentKey: "APR4-A-A-AA-OA",
    kind: "pattern",
    condition: (r) => r.EU1L2,
    order: 0,
  },
  {
    key: "A-A-AA-OA-EU1L3",
    label: "A-A-AA-OA-EU1L3",
    parentKey: "APR4-A-A-AA-OA",
    kind: "pattern",
    condition: (r) => r.EU1L3,
    order: 1,
  },
  { key: "A-A-AA-OA-EUBL2", label: "A-A-AA-OA-EUBL2", parentKey: "APR4-A-A-AA-OA", kind: "pattern", condition: (r) => r.EUBL2, order: 2 },
  { key: "A-A-AA-OA-EUPL2", label: "A-A-AA-OA-EUPL2", parentKey: "APR4-A-A-AA-OA", kind: "pattern", condition: (r) => r.EUPL2, order: 3 },
  { key: "A-A-AA-OA-EUTL2", label: "A-A-AA-OA-EUTL2", parentKey: "APR4-A-A-AA-OA", kind: "pattern", condition: (r) => r.EUTL2, order: 4 },

  // --- Pattern "A-E-AA-LB" inside "ABOVE LEVEL4" and its subpatterns ---
  {
    key: "APR4-A-E-AA-LB",
    label: "A-E-AA-LB",
    parentKey: "R1AbovePR4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-A" &&
      r.HHLLCategory === "HHLL-E" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-LB",
    order: 10,
  },
  {
    key: "A-E-AA-LB-EUPL2",
    label: "A-E-AA-LB-EUPL2",
    parentKey: "APR4-A-E-AA-LB",
    kind: "pattern",
    condition: (r) => r.EUPL2,
    order: 0,
  },
  {
    key: "A-E-AA-LB-EUTL2",
    label: "A-E-AA-LB-EUTL2",
    parentKey: "APR4-A-E-AA-LB",
    kind: "pattern",
    condition: (r) => r.EUTL2,
    order: 1,
  },
  { key: "A-E-AA-LB-EU1L3", label: "A-E-AA-LB-EU1L3", parentKey: "APR4-A-E-AA-LB", kind: "pattern", condition: (r) => r.EU1L3, order: 2 },
  { key: "A-E-AA-LB-EUTL3", label: "A-E-AA-LB-EUTL3", parentKey: "APR4-A-E-AA-LB", kind: "pattern", condition: (r) => r.EUTL3, order: 3 },
  { key: "A-E-AA-LB-EU1L4", label: "A-E-AA-LB-EU1L4", parentKey: "APR4-A-E-AA-LB", kind: "pattern", condition: (r) => r.EU1L4, order: 4 },
  { key: "A-E-AA-LB-EU1L2", label: "A-E-AA-LB-EU1L2", parentKey: "APR4-A-E-AA-LB", kind: "pattern", condition: (r) => r.EU1L2, order: 5 },
  { key: "A-E-AA-LB-EUBL2", label: "A-E-AA-LB-EUBL2", parentKey: "APR4-A-E-AA-LB", kind: "pattern", condition: (r) => r.EUBL2, order: 6 },

  // --- Pattern "E-E-AA-OB" inside "ABOVE LEVEL4" and its subpatterns ---
  {
    key: "APR4-E-E-AA-OB",
    label: "E-E-AA-OB",
    parentKey: "R1AbovePR4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-E" &&
      r.HHLLCategory === "HHLL-E" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-OB",
    order: 11,
  },
  {
    key: "E-E-AA-OB-EU1L2",
    label: "E-E-AA-OB-EU1L2",
    parentKey: "APR4-E-E-AA-OB",
    kind: "pattern",
    condition: (r) => r.EU1L2,
    order: 0,
  },
  { key: "E-E-AA-OB-EUBL1", label: "E-E-AA-OB-EUBL1", parentKey: "APR4-E-E-AA-OB", kind: "pattern", condition: (r) => r.EUBL1, order: 1 },
  { key: "E-E-AA-OB-EU1L3", label: "E-E-AA-OB-EU1L3", parentKey: "APR4-E-E-AA-OB", kind: "pattern", condition: (r) => r.EU1L3, order: 2 },

  // --- "A-E-AA-E-EUBL2" subpattern, child of the single "A-E-AA-E" node
  // declared earlier under "ABOVE LEVEL4" (its duplicate parent-node
  // declaration, order: 12, was removed from here) ---
  {
    key: "A-E-AA-E-EUBL2",
    label: "A-E-AA-E-EUBL2",
    parentKey: "APR4-A-E-AA-E",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-A" &&
      r.HHLLCategory === "HHLL-E" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-E" &&
      r.EUBL2,
    order: 0,
  },

  // --- Pattern "E-A-AA-E" inside "ABOVE LEVEL4" and its subpatterns ---
  {
    key: "APR4-E-A-AA-E",
    label: "E-A-AA-E",
    parentKey: "R1AbovePR4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-E" &&
      r.HHLLCategory === "HHLL-A" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-E",
    order: 12,
  },
  {
    key: "APR4-E-A-AA-E-EUBL2",
    label: "E-A-AA-E-EUBL2",
    parentKey: "APR4-E-A-AA-E",
    kind: "pattern",
    condition: (r) => r.EUBL2,
    order: 0,
  },
  { key: "APR4-E-A-AA-E-EU1L2", label: "E-A-AA-E-EU1L2", parentKey: "APR4-E-A-AA-E", kind: "pattern", condition: (r) => r.EU1L2, order: 1 },
  { key: "APR4-E-A-AA-E-EU1L3", label: "E-A-AA-E-EU1L3", parentKey: "APR4-E-A-AA-E", kind: "pattern", condition: (r) => r.EU1L3, order: 2 },
  { key: "APR4-E-A-AA-E-EUTL2", label: "E-A-AA-E-EUTL2", parentKey: "APR4-E-A-AA-E", kind: "pattern", condition: (r) => r.EUTL2, order: 3 },
  { key: "APR4-E-A-AA-E-EUPL2", label: "E-A-AA-E-EUPL2", parentKey: "APR4-E-A-AA-E", kind: "pattern", condition: (r) => r.EUPL2, order: 4 },
  { key: "APR4-E-A-AA-E-EUBL1", label: "E-A-AA-E-EUBL1", parentKey: "APR4-E-A-AA-E", kind: "pattern", condition: (r) => r.EUBL1, order: 5 },

  // --- Compound Pattern children and their Subpatterns under "BPS4" ---
  {
    key: "BPS4-B-B-BB-BB",
    label: "B-B-BB-BB",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-B" &&
      r.HHLLCategory === "HHLL-B" &&
      r.RRHHCategory === "RRHH-BB" &&
      r.SSLLCategory === "SSLL-BB",
    order: 0,
  },
  { key: "BPS4-B-B-BB-BB-EL1U4", label: "B-B-BB-BB-EL1U4", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.EL1U4, order: 0 },
  { key: "BPS4-B-B-BB-BB-EL1U3", label: "B-B-BB-BB-EL1U3", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.EL1U3, order: 1 },
  { key: "BPS4-B-B-BB-BB-ELTU2", label: "B-B-BB-BB-ELTU2", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.ELTU2, order: 2 },
  { key: "BPS4-B-B-BB-BB-ELBU3", label: "B-B-BB-BB-ELBU3", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.ELBU3, order: 3 },
  { key: "BPS4-B-B-BB-BB-ELPU3", label: "B-B-BB-BB-ELPU3", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.ELPU3, order: 4 },
  { key: "BPS4-B-B-BB-BB-EL1U2", label: "B-B-BB-BB-EL1U2", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.EL1U2, order: 5 },
  { key: "BPS4-B-B-BB-BB-ELTU3", label: "B-B-BB-BB-ELTU3", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.ELTU3, order: 6 },
  { key: "BPS4-B-B-BB-BB-L1U4", label: "B-B-BB-BB-L1U4", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.L1U4, order: 7 },
  { key: "BPS4-B-B-BB-BB-ELBU4", label: "B-B-BB-BB-ELBU4", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.ELBU4, order: 8 },
  { key: "BPS4-B-B-BB-BB-ELPU2", label: "B-B-BB-BB-ELPU2", parentKey: "BPS4-B-B-BB-BB", kind: "pattern", condition: (r) => r.ELPU2, order: 9 },
  {
    key: "BPS4-B-E-E-BB",
    label: "B-E-E-BB",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-B" &&
      r.HHLLCategory === "HHLL-E" &&
      r.RRHHCategory === "RRHH-E" &&
      r.SSLLCategory === "SSLL-BB",
    order: 1,
  },
  { key: "BPS4-B-E-E-BB-EL1U3", label: "B-E-E-BB-EL1U3", parentKey: "BPS4-B-E-E-BB", kind: "pattern", condition: (r) => r.EL1U3, order: 0 },
  { key: "BPS4-B-E-E-BB-EL1U2", label: "B-E-E-BB-EL1U2", parentKey: "BPS4-B-E-E-BB", kind: "pattern", condition: (r) => r.EL1U2, order: 1 },
  { key: "BPS4-B-E-E-BB-ELBU2", label: "B-E-E-BB-ELBU2", parentKey: "BPS4-B-E-E-BB", kind: "pattern", condition: (r) => r.ELBU2, order: 2 },
  { key: "BPS4-B-E-E-BB-ELTU2", label: "B-E-E-BB-ELTU2", parentKey: "BPS4-B-E-E-BB", kind: "pattern", condition: (r) => r.ELTU2, order: 3 },
  {
    key: "BPS4-B-E-HA-BB",
    label: "B-E-HA-BB",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-B" &&
      r.HHLLCategory === "HHLL-E" &&
      r.RRHHCategory === "RRHH-HA" &&
      r.SSLLCategory === "SSLL-BB",
    order: 2,
  },
  { key: "BPS4-B-E-HA-BB-EL1U3", label: "B-E-HA-BB-EL1U3", parentKey: "BPS4-B-E-HA-BB", kind: "pattern", condition: (r) => r.EL1U3, order: 0 },
  { key: "BPS4-B-E-HA-BB-EL1U2", label: "B-E-HA-BB-EL1U2", parentKey: "BPS4-B-E-HA-BB", kind: "pattern", condition: (r) => r.EL1U2, order: 1 },
  { key: "BPS4-B-E-HA-BB-EL1U4", label: "B-E-HA-BB-EL1U4", parentKey: "BPS4-B-E-HA-BB", kind: "pattern", condition: (r) => r.EL1U4, order: 2 },
  { key: "BPS4-B-E-HA-BB-ELBU3", label: "B-E-HA-BB-ELBU3", parentKey: "BPS4-B-E-HA-BB", kind: "pattern", condition: (r) => r.ELBU3, order: 3 },
  {
    key: "BPS4-E-A-AA-E",
    label: "E-A-AA-E",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-E" &&
      r.HHLLCategory === "HHLL-A" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-E",
    order: 3,
  },
  { key: "BPS4-E-A-AA-E-EUBL1", label: "E-A-AA-E-EUBL1", parentKey: "BPS4-E-A-AA-E", kind: "pattern", condition: (r) => r.EUBL1, order: 0 },
  {
    key: "BPS4-E-E-AA-BB",
    label: "E-E-AA-BB",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-E" &&
      r.HHLLCategory === "HHLL-E" &&
      r.RRHHCategory === "RRHH-AA" &&
      r.SSLLCategory === "SSLL-BB",
    order: 4,
  },
  { key: "BPS4-E-E-AA-BB-EL1U2", label: "E-E-AA-BB-EL1U2", parentKey: "BPS4-E-E-AA-BB", kind: "pattern", condition: (r) => r.EL1U2, order: 0 },
  { key: "BPS4-E-E-AA-BB-EU1L1", label: "E-E-AA-BB-EU1L1", parentKey: "BPS4-E-E-AA-BB", kind: "pattern", condition: (r) => r.EU1L1, order: 1 },
  { key: "BPS4-E-E-AA-BB-EL1U1", label: "E-E-AA-BB-EL1U1", parentKey: "BPS4-E-E-AA-BB", kind: "pattern", condition: (r) => r.EL1U1, order: 2 },
  { key: "BPS4-E-E-AA-BB-EUBL1", label: "E-E-AA-BB-EUBL1", parentKey: "BPS4-E-E-AA-BB", kind: "pattern", condition: (r) => r.EUBL1, order: 3 },
  { key: "BPS4-E-E-AA-BB-ELBU2", label: "E-E-AA-BB-ELBU2", parentKey: "BPS4-E-E-AA-BB", kind: "pattern", condition: (r) => r.ELBU2, order: 4 },
  { key: "BPS4-E-E-AA-BB-EUTL1", label: "E-E-AA-BB-EUTL1", parentKey: "BPS4-E-E-AA-BB", kind: "pattern", condition: (r) => r.EUTL1, order: 5 },
  { key: "BPS4-E-E-AA-BB-EUPL1", label: "E-E-AA-BB-EUPL1", parentKey: "BPS4-E-E-AA-BB", kind: "pattern", condition: (r) => r.EUPL1, order: 6 },
  { key: "BPS4-E-E-AA-BB-EL1U3", label: "E-E-AA-BB-EL1U3", parentKey: "BPS4-E-E-AA-BB", kind: "pattern", condition: (r) => r.EL1U3, order: 7 },
  { key: "BPS4-E-E-AA-BB-ELPU2", label: "E-E-AA-BB-ELPU2", parentKey: "BPS4-E-E-AA-BB", kind: "pattern", condition: (r) => r.ELPU2, order: 8 },
  {
    key: "BPS4-E-B-E-BB",
    label: "E-B-E-BB",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-E" &&
      r.HHLLCategory === "HHLL-B" &&
      r.RRHHCategory === "RRHH-E" &&
      r.SSLLCategory === "SSLL-BB",
    order: 5,
  },
  { key: "BPS4-E-B-E-BB-ELPU2", label: "E-B-E-BB-ELPU2", parentKey: "BPS4-E-B-E-BB", kind: "pattern", condition: (r) => r.ELPU2, order: 0 },
  { key: "BPS4-E-B-E-BB-EL1U2", label: "E-B-E-BB-EL1U2", parentKey: "BPS4-E-B-E-BB", kind: "pattern", condition: (r) => r.EL1U2, order: 1 },
  { key: "BPS4-E-B-E-BB-EL1U3", label: "E-B-E-BB-EL1U3", parentKey: "BPS4-E-B-E-BB", kind: "pattern", condition: (r) => r.EL1U3, order: 2 },
  { key: "BPS4-E-B-E-BB-ELTU2", label: "E-B-E-BB-ELTU2", parentKey: "BPS4-E-B-E-BB", kind: "pattern", condition: (r) => r.ELTU2, order: 3 },
  { key: "BPS4-E-B-E-BB-ELBU2", label: "E-B-E-BB-ELBU2", parentKey: "BPS4-E-B-E-BB", kind: "pattern", condition: (r) => r.ELBU2, order: 4 },
  {
    key: "BPS4-B-E-C-BB",
    label: "B-E-C-BB",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-B" &&
      r.HHLLCategory === "HHLL-E" &&
      r.RRHHCategory === "RRHH-C" &&
      r.SSLLCategory === "SSLL-BB",
    order: 6,
  },
  { key: "BPS4-B-E-C-BB-EL1U3", label: "B-E-C-BB-EL1U3", parentKey: "BPS4-B-E-C-BB", kind: "pattern", condition: (r) => r.EL1U3, order: 0 },
  {
    key: "BPS4-E-B-RA-BB",
    label: "E-B-RA-BB",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-E" &&
      r.HHLLCategory === "HHLL-B" &&
      r.RRHHCategory === "RRHH-RA" &&
      r.SSLLCategory === "SSLL-BB",
    order: 7,
  },
  { key: "BPS4-E-B-RA-BB-EL1U2", label: "E-B-RA-BB-EL1U2", parentKey: "BPS4-E-B-RA-BB", kind: "pattern", condition: (r) => r.EL1U2, order: 0 },
  { key: "BPS4-E-B-RA-BB-EL1U3", label: "E-B-RA-BB-EL1U3", parentKey: "BPS4-E-B-RA-BB", kind: "pattern", condition: (r) => r.EL1U3, order: 1 },
  { key: "BPS4-E-B-RA-BB-ELTU2", label: "E-B-RA-BB-ELTU2", parentKey: "BPS4-E-B-RA-BB", kind: "pattern", condition: (r) => r.ELTU2, order: 2 },
  { key: "BPS4-E-B-RA-BB-ELBU2", label: "E-B-RA-BB-ELBU2", parentKey: "BPS4-E-B-RA-BB", kind: "pattern", condition: (r) => r.ELBU2, order: 3 },
  {
    key: "BPS4-E-B-C-BB",
    label: "E-B-C-BB",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-E" &&
      r.HHLLCategory === "HHLL-B" &&
      r.RRHHCategory === "RRHH-C" &&
      r.SSLLCategory === "SSLL-BB",
    order: 8,
  },
  { key: "BPS4-E-B-C-BB-EL1U3", label: "E-B-C-BB-EL1U3", parentKey: "BPS4-E-B-C-BB", kind: "pattern", condition: (r) => r.EL1U3, order: 0 },
  {
    key: "BPS4-B-B-OB-BB",
    label: "B-B-OB-BB",
    parentKey: "BPS4",
    kind: "pattern",
    condition: (r) =>
      r.SSRRCategory === "RRSS-B" &&
      r.HHLLCategory === "HHLL-B" &&
      r.RRHHCategory === "RRHH-OB" &&
      r.SSLLCategory === "SSLL-BB",
    order: 9,
  },
  { key: "BPS4-B-B-OB-BB-EL1U3", label: "B-B-OB-BB-EL1U3", parentKey: "BPS4-B-B-OB-BB", kind: "pattern", condition: (r) => r.EL1U3, order: 0 },
  { key: "BPS4-B-B-OB-BB-EL1U4", label: "B-B-OB-BB-EL1U4", parentKey: "BPS4-B-B-OB-BB", kind: "pattern", condition: (r) => r.EL1U4, order: 1 },
  { key: "BPS4-B-B-OB-BB-EL1U2", label: "B-B-OB-BB-EL1U2", parentKey: "BPS4-B-B-OB-BB", kind: "pattern", condition: (r) => r.EL1U2, order: 2 },
  { key: "BPS4-B-B-OB-BB-ELBU2", label: "B-B-OB-BB-ELBU2", parentKey: "BPS4-B-B-OB-BB", kind: "pattern", condition: (r) => r.ELBU2, order: 3 },
  { key: "BPS4-B-B-OB-BB-ELBU3", label: "B-B-OB-BB-ELBU3", parentKey: "BPS4-B-B-OB-BB", kind: "pattern", condition: (r) => r.ELBU3, order: 4 },

  // --- leaf Views ---
  {
      key: "TC-A-A-AA-AA-EUPL3-RH-ABGap-R4",
      label: "PTINYLARGE-R4AGAIN",
      parentKey: "A-A-AA-AA-EUPL3",
      condition: (r) => passesView(r, "A-A-AA-AA-EUPL3") && matchesGapBadge(r, "RH-ABGap"),
      standalone: true,
      kind: "view",
      direction: "Up",
      targetLabel: "U4 (today's R4)",
      getTarget: (r) => r.todayCPR.r4,
      entryLabel: "TC (today's TC)",
      getEntry: (r) => r.todayCPR.tc,
      stoplossLabel: "S1 (today's S1)",
      getStoploss: (r) => r.todayCPR.s1,
      levelCheckDefs: [
    {
      "key": "r4",
      "subject": "previous",
      "bandKeys": [
        "pivot",
        "bc"
      ]
    },
    {
      "key": "r3",
      "subject": "previous",
      "bandKeys": [
        "bc",
        "s1"
      ]
    },
    {
      "key": "r2",
      "subject": "previous",
      "bandKeys": [
        "bc",
        "s1"
      ]
    },
    {
      "key": "prevHigh",
      "subject": "previous",
      "bandKeys": [
        "bc",
        "s1"
      ]
    },
    {
      "key": "r1",
      "subject": "previous",
      "bandKeys": [
        "bc",
        "s1"
      ]
    },
    {
      "key": "tc",
      "subject": "previous",
      "bandKeys": [
        "s1",
        "prevLow"
      ]
    },
    {
      "key": "pivot",
      "subject": "previous",
      "bandKeys": [
        "s1",
        "prevLow"
      ]
    },
    {
      "key": "bc",
      "subject": "previous",
      "bandKeys": [
        "s1",
        "prevLow"
      ]
    },
    {
      "key": "prevLow",
      "subject": "previous",
      "bandKeys": [
        "prevLow",
        "s2"
      ]
    },
    {
      "key": "s1",
      "subject": "previous",
      "bandKeys": [
        "prevLow",
        "s2"
      ]
    },
    {
      "key": "s2",
      "subject": "previous",
      "bandKeys": [
        "prevLow",
        "s2"
      ]
    },
    {
      "key": "s3",
      "subject": "previous",
      "bandKeys": [
        "prevLow",
        "s2"
      ]
    },
    {
      "key": "s4",
      "subject": "previous",
      "bandKeys": [
        "s2",
        "s3"
      ]
    }
  ],
      requireFullMatch: true,
    },
    {
        key: "A-E-AA-E-EUBL2-GapB-S1",
        label: "A-E-AA-E-EUBL2-GapB-S1",
        parentKey: "A-E-AA-E-EUBL2",
        conditionKey: "A-E-AA-E-EUBL2",
        kind: "view",
        direction: "Down",
        targetLabel: "S2",
        getTarget: (r) => r.todayCPR.s2,
        entryLabel: "BC",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
      },
    {
        key: "A6-EUTL3-BGapB-Giant-S1",
        label: "A6-EUTL3-BGapB-Giant-S1",
        parentKey: "A-A-AA-AA-EUTL3",
        conditionKey: "R1AbovePR4",
        kind: "view",
        direction: "Down",
        targetLabel: "S1",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "BC",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
      },
    {
        key: "A5-EU1L2-AGapA-R3",
        label: "A5-EU1L2-AGapA-R3",
        parentKey: "A-A-AA-OA-EU1L2",
        conditionKey: "A-A-AA-OA-EU1L2",
        kind: "view",
        direction: "Up",
        targetLabel: "R3",
        getTarget: (r) => r.todayCPR.r3,
        entryLabel: "TC",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "s3",
          "s4"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      }
    ],
      },
    {
        key: "AE-EUBL2-RH-AGapB-R4",
        label: "AE-EUBL2-RH-AGapB-R4",
        parentKey: "A-E-AA-E-EUBL2",
        conditionKey: "A-E-AA-E-EUBL2",
        kind: "view",
        direction: "Up",
        targetLabel: "R4",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
      },
    {
        key: "TC-MA-Giant-A-A-AA-AA-EL2L1-RH-ABGap-R2",
        label: "PCPR-PLA-Giant-R2",
        parentKey: "A-A-AA-AA-EL2L1",
        condition: (r) => passesView(r, "A-A-AA-AA-EL2L1") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "MA") && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        candleCheck: "MA",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Up",
        targetLabel: "U2 (today's R2)",
        getTarget: (r) => r.todayCPR.r2,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-A-A-AA-AA-EUPL3-RH-BBGap-S2",
        label: "A6-EUPL3-Giant-S2",
        parentKey: "A-A-AA-AA-EUPL3",
        condition: (r) => passesView(r, "A-A-AA-AA-EUPL3") && matchesGapBadge(r, "RH-BBGap"),
        standalone: true,
        kind: "view",
        direction: "Down",
        targetLabel: "S2",
        getTarget: (r) => r.todayCPR.s2,
        entryLabel: "BC",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
      },
    {
        key: "PH-pMini+Giant-A-A-AA-AA-EUBL2-RH-BBGap-R4",
        createdAt: "2026-09-24T07:48:36.000Z",
        updatedAt: "2026-12-31T03:58:51.238Z",
        label: "6AM-MI4358G-12PM",
        parentKey: "A-A-AA-AA-EUBL2",
        conditionKey: "A-A-AA-AA-EUBL2",
        condition: (r) => passesView(r, "A-A-AA-AA-EUBL2") && matchesGapBadge(r, "RH-BBGap") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        prevCPRSize: "mini",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
        requirePrevFullMatch: false,
        carryT1: false,
      },
    {
        key: "S1-PPCB+MB-BPS4-B-B-BB-BB-ELPU3-SL-AAGap-S4",
        label: "MICRO904TINY-BIGFALL",
        parentKey: "BPS4-B-B-BB-BB-ELPU3",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-ELPU3") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "PPCB+MB"),
        standalone: true,
        candleCheck: "PPCB+MB",
        kind: "view",
        direction: "Down",
        targetLabel: "L4 (today's S4)",
        getTarget: (r) => r.todayCPR.s4,
        entryLabel: "S1 (today's S1)",
        getEntry: (r) => r.todayCPR.s1,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "S1-PPCA+MB-BPS4-B-B-BB-BB-ELBU3-SL-BAGap-S4",
        label: "Micro999Tiny-PPL4Fall",
        parentKey: "BPS4-B-B-BB-BB-ELBU3",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-ELBU3") && matchesGapBadge(r, "SL-BAGap") && matchesCandleCheck(r, "PPCA+MB"),
        standalone: true,
        candleCheck: "PPCA+MB",
        kind: "view",
        direction: "Down",
        targetLabel: "L4 (today's S4)",
        getTarget: (r) => r.todayCPR.s4,
        entryLabel: "S1 (today's S1)",
        getEntry: (r) => r.todayCPR.s1,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-A-E-AA-LB-EUTL2-RH-ABGap-S1",
        label: "EUTL2-2Giant",
        parentKey: "A-E-AA-LB-EUTL2",
        condition: (r) => passesView(r, "A-E-AA-LB-EUTL2") && matchesGapBadge(r, "RH-ABGap"),
        standalone: true,
        kind: "view",
        direction: "Down",
        targetLabel: "S1",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "BC",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
      },
    {
        key: "TC-A-E-AA-LB-EUTL2-RH-ABGap-R2",
        label: "EUTL2-Large",
        parentKey: "A-E-AA-LB-EUTL2",
        condition: (r) => passesView(r, "A-E-AA-LB-EUTL2") && matchesGapBadge(r, "RH-ABGap"),
        standalone: true,
        kind: "view",
        direction: "Up",
        targetLabel: "R2",
        getTarget: (r) => r.todayCPR.r2,
        entryLabel: "TC",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
      },
    {
        key: "BC-BPS4-E-A-AA-E-EUBL1-RH-AAGap-PL",
        label: "BPS4-EUBL1-GiantFall",
        parentKey: "BPS4-E-A-AA-E-EUBL1",
        condition: (r) => passesView(r, "BPS4-E-A-AA-E-EUBL1") && matchesGapBadge(r, "RH-AAGap"),
        standalone: true,
        kind: "view",
        direction: "Down",
        targetLabel: "PL",
        getTarget: (r) => r.todayCPR.prevLow,
        entryLabel: "BC",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      }
    ],
      },
    {
        key: "R1-MB-BPS4-B-B-BB-BB-ELBU3-SL-AAGap-R4",
        label: "pPHAR1-pPAPH-UpR4",
        parentKey: "BPS4-B-B-BB-BB-ELBU3",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-ELBU3") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "MB"),
        standalone: true,
        candleCheck: "MB",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-pLarge+Mega-A-E-AA-LB-EU1L3-RH-ABGap-R4",
        label: "10AM-PUPCONTINUE-4PM",
        parentKey: "A-E-AA-LB-EU1L3",
        condition: (r) => passesView(r, "A-E-AA-LB-EU1L3") && matchesGapBadge(r, "RH-ABGap") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        prevCPRSize: "large",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPCB+MA-pMini+Mega-APR4-E-A-AA-E-EUBL2-RH-BAGap-R4",
        createdAt: "2026-10-02T03:59:11.000Z",
        label: "10PM-PR4TA-NXTR4-10AM",
        parentKey: "APR4-E-A-AA-E-EUBL2",
        condition: (r) => passesView(r, "APR4-E-A-AA-E-EUBL2") && matchesGapBadge(r, "RH-BAGap") && matchesCandleCheck(r, "PPCB+MA") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        candleCheck: "PPCB+MA",
        prevCPRSize: "mini",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "R1-PPCA-pSmall+Medium-A-A-AA-AA-EUBL2-RH-ABGap-R4",
        createdAt: "2026-10-03T07:27:21.000Z",
        updatedAt: "2026-12-31T04:54:22.095Z",
        label: "8PM-S130MM-2R4-2AM",
        parentKey: "A-A-AA-AA-EUBL2",
        conditionKey: "A-A-AA-AA-EUBL2",
        condition: (r) => passesView(r, "A-A-AA-AA-EUBL2") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "PPCA") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        candleCheck: "PPCA",
        prevCPRSize: "small",
        todayCPRSize: "medium",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
        requirePrevFullMatch: false,
        carryT1: false,
      },
    {
        key: "TC-MB-BPS4-B-B-BB-BB-EL1U3-SL-BAGap-R4",
        label: "TAREVERSAL2R4",
        parentKey: "BPS4-B-B-BB-BB-EL1U3",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-EL1U3") && matchesGapBadge(r, "SL-BAGap") && matchesCandleCheck(r, "MB"),
        standalone: true,
        candleCheck: "MB",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S4 (today's S4)",
        getStoploss: (r) => r.todayCPR.s4,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-A-A-AA-AA-EU1L3-RH-AAGap-R4",
        label: "TinyLarge-UpMove",
        parentKey: "A-A-AA-AA-EU1L3",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L3") && matchesGapBadge(r, "RH-AAGap"),
        standalone: true,
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-A-E-AA-E-EUTL2-RH-ABGap-R2",
        label: "SmallGiant-UPTOR2",
        parentKey: "A-E-AA-E-EUTL2",
        condition: (r) => passesView(r, "A-E-AA-E-EUTL2") && matchesGapBadge(r, "RH-ABGap"),
        standalone: true,
        kind: "view",
        direction: "Up",
        targetLabel: "U2 (today's R2)",
        getTarget: (r) => r.todayCPR.r2,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-A-A-AA-AA-EU1L4-RH-ABGap-S1",
        label: "PDTACHIEVED-REVERSAL",
        parentKey: "A-A-AA-AA-EU1L4",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L4") && matchesGapBadge(r, "RH-ABGap"),
        standalone: true,
        kind: "view",
        direction: "Down",
        targetLabel: "L1 (today's S1)",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "R2 (today's R2)",
        getStoploss: (r) => r.todayCPR.r2,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-A-A-AA-AA-EU1L4-RH-BBGap-R4",
        label: "UPMOVECONTINUES-R4",
        parentKey: "A-A-AA-AA-EU1L4",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L4") && matchesGapBadge(r, "RH-BBGap"),
        standalone: true,
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-MA-A-A-AA-AA-EU1L3-RH-GapBA-R4",
        label: "LARGETINY-NXTR4",
        parentKey: "A-A-AA-AA-EU1L3",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L3") && matchesGapBadge(r, "RH-GapBA") && matchesCandleCheck(r, "MA"),
        standalone: true,
        candleCheck: "MA",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-MA-pTiny+Large-A-A-AA-AA-EU1L3-RH-ABGap-S1",
        createdAt: "2026-10-22T21:55:38.000Z",
        updatedAt: "2026-12-31T15:13:44.708Z",
        label: "7AM-T1953L-TAREV2S1-12PM",
        parentKey: "A-A-AA-AA-EU1L3",
        conditionKey: "A-A-AA-AA-EU1L3",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L3") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "MA") && matchesCPRSize(r, "tiny", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "MA",
        prevCPRSize: "tiny",
        todayCPRSize: "large",
        kind: "view",
        direction: "Down",
        targetLabel: "L1 (today's S1)",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "PH (previous day's high)",
        getStoploss: (r) => r.todayCPR.prevHigh,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
        requirePrevFullMatch: false,
        carryT1: false,
      },
    {
        key: "TC-PPCB+MB-BPS4-B-B-BB-BB-EL1U3-SL-BAGap-R4",
        label: "TINY999LARGE-TAREV-R4",
        parentKey: "BPS4-B-B-BB-BB-EL1U3",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-EL1U3") && matchesGapBadge(r, "SL-BAGap") && matchesCandleCheck(r, "PPCB+MB"),
        standalone: true,
        candleCheck: "PPCB+MB",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S2 (today's S2)",
        getStoploss: (r) => r.todayCPR.s2,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPCB+MB-pMicro+Large-BPS4-B-E-E-BB-EL1U3-SL-QAGap-R4",
        label: "12AM-6AM",
        parentKey: "BPS4-B-E-E-BB-EL1U3",
        condition: (r) => passesView(r, "BPS4-B-E-E-BB-EL1U3") && matchesGapBadge(r, "SL-QAGap") && matchesCandleCheck(r, "PPCB+MB") && matchesCPRSize(r, "micro", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "PPCB+MB",
        prevCPRSize: "micro",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-PPCA+MA-A-A-AA-AA-EU1L4-RH-BBGap-S4",
        label: "TA-REVERSALDOWN",
        parentKey: "A-A-AA-AA-EU1L4",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L4") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "PPCA+MA"),
        standalone: true,
        candleCheck: "PPCA+MA",
        kind: "view",
        direction: "Down",
        targetLabel: "L4 (today's S4)",
        getTarget: (r) => r.todayCPR.s4,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPCA+MB-pMicro+Micro-BPS4-SL-GapBA-R4",
        label: "530AM-ENTRY-EXIT-730AM",
        parentKey: "BPS4",
        condition: (r) => passesView(r, "BPS4") && matchesGapBadge(r, "SL-GapBA") && matchesCandleCheck(r, "PPCA+MB") && matchesCPRSize(r, "micro", undefined) && matchesCPRSize(r, undefined, "micro"),
        standalone: true,
        candleCheck: "PPCA+MB",
        prevCPRSize: "micro",
        todayCPRSize: "micro",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPCA+MB-pMicro+Micro-BPS4-SL-GapAB-R4",
        label: "530AM-730AM",
        parentKey: "BPS4",
        condition: (r) => passesView(r, "BPS4") && matchesGapBadge(r, "SL-GapAB") && matchesCandleCheck(r, "PPCA+MB") && matchesCPRSize(r, "micro", undefined) && matchesCPRSize(r, undefined, "micro"),
        standalone: true,
        candleCheck: "PPCA+MB",
        prevCPRSize: "micro",
        todayCPRSize: "micro",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
          {
            "key": "r4",
            "subject": "previous",
            "bandKeys": [
              "r2",
              "r1"
            ]
          },
          {
            "key": "r3",
            "subject": "previous",
            "bandKeys": [
              "r2",
              "r1"
            ]
          },
          {
            "key": "r2",
            "subject": "previous",
            "bandKeys": [
              "r2",
              "r1"
            ]
          },
          {
            "key": "prevHigh",
            "subject": "previous",
            "bandKeys": [
              "r2",
              "r1"
            ]
          },
          {
            "key": "r1",
            "subject": "previous",
            "bandKeys": [
              "r2",
              "r1"
            ]
          },
          {
            "key": "tc",
            "subject": "previous",
            "bandKeys": [
              "prevHigh",
              "tc"
            ]
          },
          {
            "key": "pivot",
            "subject": "previous",
            "bandKeys": [
              "prevHigh",
              "tc"
            ]
          },
          {
            "key": "bc",
            "subject": "previous",
            "bandKeys": [
              "prevHigh",
              "tc"
            ]
          },
          {
            "key": "prevLow",
            "subject": "previous",
            "bandKeys": [
              "prevHigh",
              "tc"
            ]
          },
          {
            "key": "s1",
            "subject": "previous",
            "bandKeys": [
              "prevHigh",
              "tc"
            ]
          },
          {
            "key": "s2",
            "subject": "previous",
            "bandKeys": [
              "prevHigh",
              "tc"
            ]
          },
          {
            "key": "s3",
            "subject": "previous",
            "bandKeys": [
              "prevHigh",
              "tc"
            ]
          },
          {
            "key": "s4",
            "subject": "previous",
            "bandKeys": [
              "bc",
              "s1"
            ]
          }
        ],
        requireFullMatch: false,
      },
    {
        key: "R1-PPMB+VA-pLarge+Mega-A-E-AA-LB-EUPL2-RH-ABGap-R4",
        label: "2PM-2AM",
        parentKey: "A-E-AA-LB-EUPL2",
        condition: (r) => passesView(r, "A-E-AA-LB-EUPL2") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "PPMB+VA") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        candleCheck: "PPMB+VA",
        prevCPRSize: "large",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-pMedium+Giant-A-A-AA-AA-EUTL3-RH-ABGap-R4",
        label: "3PM-GIANTUP-CNXT-6PM",
        parentKey: "A-A-AA-AA-EUTL3",
        condition: (r) => passesView(r, "A-A-AA-AA-EUTL3") && matchesGapBadge(r, "RH-ABGap") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        prevCPRSize: "medium",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-pMedium+Large-A-A-AA-AA-EUBL2-RH-BBGap-R4",
        label: "6AM-OPENDRIVE-CNXT-7AM",
        parentKey: "A-A-AA-AA-EUBL2",
        condition: (r) => passesView(r, "A-A-AA-AA-EUBL2") && matchesGapBadge(r, "RH-BBGap") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        prevCPRSize: "medium",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "S1",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-PPVA+MA-pMega+Mega-A-A-AA-AA-EU1L4-RH-BBGap-S1",
        label: "7AM-MEGAMEGA-12PM",
        parentKey: "A-A-AA-AA-EU1L4",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L4") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "PPVA+MA") && matchesCPRSize(r, "mega", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        candleCheck: "PPVA+MA",
        prevCPRSize: "mega",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Down",
        targetLabel: "L1 (today's S1)",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPMB+VA-pMedium+Mega-A-E-AA-LB-EUTL3-RH-ABGap-R4",
        label: "7PM-R4CNXTR4-2PM",
        parentKey: "A-E-AA-LB-EUTL3",
        condition: (r) => passesView(r, "A-E-AA-LB-EUTL3") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "PPMB+VA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        candleCheck: "PPMB+VA",
        prevCPRSize: "medium",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-PPCB+MB-pTiny+Tiny-BPS4-B-B-BB-BB-EL1U3-SL-BBGap-R4",
        label: "12PM-TINYTINY-P4R4-3PM",
        parentKey: "BPS4-B-B-BB-BB-EL1U3",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-EL1U3") && matchesGapBadge(r, "SL-BBGap") && matchesCandleCheck(r, "PPCB+MB") && matchesCPRSize(r, "tiny", undefined) && matchesCPRSize(r, undefined, "tiny"),
        standalone: true,
        candleCheck: "PPCB+MB",
        prevCPRSize: "tiny",
        todayCPRSize: "tiny",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-VA-pLarge+Giant-A-E-AA-LB-EUBL2-RH-ABGap-S1",
        label: "3PM-GIANTS1-10PM",
        parentKey: "A-E-AA-LB-EUBL2",
        condition: (r) => passesView(r, "A-E-AA-LB-EUBL2") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "VA") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        candleCheck: "VA",
        prevCPRSize: "large",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Down",
        targetLabel: "L1 (today's S1)",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "PH (previous day's high)",
        getStoploss: (r) => r.todayCPR.prevHigh,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-VA-pMedium+Large-A-A-AA-OA-EU1L3-RH-BBGap-R4",
        label: "1PM-CONTINUE-R4-4AM",
        parentKey: "A-A-AA-OA-EU1L3",
        condition: (r) => passesView(r, "A-A-AA-OA-EU1L3") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "VA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "VA",
        prevCPRSize: "medium",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "BC (today's BC)",
        getStoploss: (r) => r.todayCPR.bc,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-MA-pLarge+Large-A-A-AA-AA-EU1L4-RH-BBGap-PL",
        label: "9AM-2DTA-FALL-1PM",
        parentKey: "A-A-AA-AA-EU1L4",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L4") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "MA") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "MA",
        prevCPRSize: "large",
        todayCPRSize: "large",
        kind: "view",
        direction: "Down",
        targetLabel: "PL (previous day's low)",
        getTarget: (r) => r.todayCPR.prevLow,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-pMini+Giant-A-E-AA-E-EL2L1-RH-ABGap-S1",
        label: "7AM-R1REVERSAL-9AM",
        parentKey: "A-E-AA-E-EL2L1",
        condition: (r) => passesView(r, "A-E-AA-E-EL2L1") && matchesGapBadge(r, "RH-ABGap") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        prevCPRSize: "mini",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Down",
        targetLabel: "L1 (today's S1)",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: false,
      },
    {
        key: "TC-MB-pMedium+Large-BPS4-B-B-BB-BB-EL1U4-SL-AAGap-R4",
        label: "1PM-UPMOVE-7PM",
        parentKey: "BPS4-B-B-BB-BB-EL1U4",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-EL1U4") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "MB") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "MB",
        prevCPRSize: "medium",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "PL (previous day's low)",
        getStoploss: (r) => r.todayCPR.prevLow,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-MA-pSmall+Giant-APR4-E-A-AA-E-EUBL1-RH-BAGap-R1",
        label: "1PM-PCPRAPL-GIANT-8PM",
        parentKey: "APR4-E-A-AA-E-EUBL1",
        condition: (r) => passesView(r, "APR4-E-A-AA-E-EUBL1") && matchesGapBadge(r, "RH-BAGap") && matchesCandleCheck(r, "MA") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        candleCheck: "MA",
        prevCPRSize: "small",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Up",
        targetLabel: "U1 (today's R1)",
        getTarget: (r) => r.todayCPR.r1,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "PL (previous day's low)",
        getStoploss: (r) => r.todayCPR.prevLow,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PL-MB-pMini+Mega-BPS4-B-B-BB-BB-ELTU3-SL-AAGap-S4",
        label: "6AM-MEGAFALL-12PM",
        parentKey: "BPS4-B-B-BB-BB-ELTU3",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-ELTU3") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "MB") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        candleCheck: "MB",
        prevCPRSize: "mini",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Down",
        targetLabel: "L4 (today's S4)",
        getTarget: (r) => r.todayCPR.s4,
        entryLabel: "PL (previous day's low)",
        getEntry: (r) => r.todayCPR.prevLow,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-VA-pMedium+Large-A-E-AA-LB-EU1L3-RH-ABGap-R4",
        label: "11AM-SINGLECUP-1PM",
        parentKey: "A-E-AA-LB-EU1L3",
        condition: (r) => passesView(r, "A-E-AA-LB-EU1L3") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "VA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "VA",
        prevCPRSize: "medium",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-MA-pMedium+Large-A-A-AA-AA-EUBL2-RH-BBGap-R4",
        label: "11AM-PUPCONTINUE-11PM",
        parentKey: "A-A-AA-AA-EUBL2",
        condition: (r) => passesView(r, "A-A-AA-AA-EUBL2") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "MA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "MA",
        prevCPRSize: "medium",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "S1",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-MB-pMini+Mini-BPS4-B-B-BB-BB-EL1U3-SL-GapAB-S4",
        label: "6PM-NBL4-NXTODD-6AM",
        parentKey: "BPS4-B-B-BB-BB-EL1U3",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-EL1U3") && matchesGapBadge(r, "SL-GapAB") && matchesCandleCheck(r, "MB") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "mini"),
        standalone: true,
        candleCheck: "MB",
        prevCPRSize: "mini",
        todayCPRSize: "mini",
        kind: "view",
        direction: "Down",
        targetLabel: "L4 (today's S4)",
        getTarget: (r) => r.todayCPR.s4,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-MB-pSmall+Large-BPS4-B-B-BB-BB-EL1U3-SL-AAGap-R4",
        label: "3AM-NXTODRIVEUP-11AM",
        parentKey: "BPS4-B-B-BB-BB-EL1U3",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-EL1U3") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "MB") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "MB",
        prevCPRSize: "small",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPMA+MA-pMedium+Medium-R1AbovePR4-RH-BBGap-R4",
        createdAt: "2026-12-08T12:43:26.987Z",
        label: "6AM-R4CONTNXTR4-12PM",
        parentKey: "R1AbovePR4",
        condition: (r) => passesView(r, "R1AbovePR4") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "PPMA+MA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        candleCheck: "PPMA+MA",
        prevCPRSize: "medium",
        todayCPRSize: "medium",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "TC-PPCA+VA-pSmall+Mega-R1AbovePR4-RH-BBGap-R4",
        createdAt: "2026-12-08T18:06:38.821Z",
        label: "2PM-S628MEGA-UP-11PM",
        parentKey: "R1AbovePR4",
        condition: (r) => passesView(r, "R1AbovePR4") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "PPCA+VA") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        candleCheck: "PPCA+VA",
        prevCPRSize: "small",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "BC (today's BC)",
        getStoploss: (r) => r.todayCPR.bc,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "PH-pMini+Large-A-E-AA-LB-EUPL2-RH-ABGap-R4",
        createdAt: "2026-12-18T00:43:57.914Z",
        label: "2PM- MINI1275L-11PM",
        parentKey: "A-E-AA-LB-EUPL2",
        conditionKey: "A-E-AA-LB-EUPL2",
        condition: (r) => passesView(r, "A-E-AA-LB-EUPL2") && matchesGapBadge(r, "RH-ABGap") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        prevCPRSize: "mini",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "BC (today's BC)",
        getStoploss: (r) => r.todayCPR.bc,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "PH-PPMA+MA-pMedium+Large-A-A-AA-AA-EUTL3-RH-BBGap-R4",
        createdAt: "2026-12-18T14:19:30.598Z",
        label: "9AM-MM24MINI-7PM",
        parentKey: "A-A-AA-AA-EUTL3",
        conditionKey: "A-A-AA-AA-EUTL3",
        condition: (r) => passesView(r, "A-A-AA-AA-EUTL3") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "PPMA+MA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "PPMA+MA",
        prevCPRSize: "medium",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "TC-VB-pTiny+Large-BPS4-B-E-E-BB-EL1U3-SL-AAGap-R4",
        createdAt: "2026-12-20T12:57:57.969Z",
        label: "8AM-QUP-T2318L-10AM",
        parentKey: "BPS4-B-E-E-BB-EL1U3",
        conditionKey: "BPS4-B-E-E-BB-EL1U3",
        condition: (r) => passesView(r, "BPS4-B-E-E-BB-EL1U3") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "VB") && matchesCPRSize(r, "tiny", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "VB",
        prevCPRSize: "tiny",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-PPCA+MB-pMini+Small-BPS4-B-B-BB-BB-EL1U4-SL-AAGap-S4",
        createdAt: "2026-12-21T03:53:37.176Z",
        label: "6AM-MINI304S-NXT-9AM",
        parentKey: "BPS4-B-B-BB-BB-EL1U4",
        conditionKey: "BPS4-B-B-BB-BB-EL1U4",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-EL1U4") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "PPCA+MB") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "PPCA+MB",
        prevCPRSize: "mini",
        todayCPRSize: "small",
        kind: "view",
        direction: "Down",
        targetLabel: "L4 (today's S4)",
        getTarget: (r) => r.todayCPR.s4,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "BC-PPMB+VB-pMini+Small-B-E-E-BB-EL1U2-SL-BAGap-S4",
        createdAt: "2026-12-22T13:56:18.837Z",
        label: "7AM-MI310S-6PM",
        parentKey: "BPS4-B-E-E-BB-EL1U2",
        conditionKey: "BPS4-B-E-E-BB-EL1U2",
        condition: (r) => passesView(r, "BPS4-B-E-E-BB-EL1U2") && matchesGapBadge(r, "SL-BAGap") && matchesCandleCheck(r, "PPMB+VB") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "PPMB+VB",
        prevCPRSize: "mini",
        todayCPRSize: "small",
        kind: "view",
        direction: "Down",
        targetLabel: "L4 (today's S4)",
        getTarget: (r) => r.todayCPR.s4,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-PPMA+MA-pGiant+Giant-A-A-AA-AA-EU1L4-RH-BBGap-S2",
        createdAt: "2026-12-23T09:17:45.885Z",
        label: "1PM-G106G-5AM",
        parentKey: "A-A-AA-AA-EU1L4",
        conditionKey: "A-A-AA-AA-EU1L4",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L4") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "PPMA+MA") && matchesCPRSize(r, "giant", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        candleCheck: "PPMA+MA",
        prevCPRSize: "giant",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Down",
        targetLabel: "L2 (today's S2)",
        getTarget: (r) => r.todayCPR.s2,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "BC-MA-pGiant+Giant-A-A-AA-AA-EU1L4-RH-BBGap-S2",
        createdAt: "2026-12-23T09:20:16.003Z",
        label: "1PM-G106G-FALL2S2-5AM",
        parentKey: "A-A-AA-AA-EU1L4",
        conditionKey: "A-A-AA-AA-EU1L4",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L4") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "MA") && matchesCPRSize(r, "giant", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        candleCheck: "MA",
        prevCPRSize: "giant",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Down",
        targetLabel: "L2 (today's S2)",
        getTarget: (r) => r.todayCPR.s2,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
          {
            "key": "r4",
            "subject": "previous",
            "bandKeys": [
              "pivot",
              "bc"
            ]
          },
          {
            "key": "r3",
            "subject": "previous",
            "bandKeys": [
              "bc",
              "s1"
            ]
          },
          {
            "key": "r2",
            "subject": "previous",
            "bandKeys": [
              "bc",
              "s1"
            ]
          },
          {
            "key": "prevHigh",
            "subject": "previous",
            "bandKeys": [
              "s1",
              "prevLow"
            ]
          },
          {
            "key": "r1",
            "subject": "previous",
            "bandKeys": [
              "s1",
              "prevLow"
            ]
          },
          {
            "key": "tc",
            "subject": "previous",
            "bandKeys": [
              "s1",
              "prevLow"
            ]
          },
          {
            "key": "pivot",
            "subject": "previous",
            "bandKeys": [
              "s1",
              "prevLow"
            ]
          },
          {
            "key": "bc",
            "subject": "previous",
            "bandKeys": [
              "s1",
              "prevLow"
            ]
          },
          {
            "key": "prevLow",
            "subject": "previous",
            "bandKeys": [
              "prevLow",
              "s2"
            ]
          },
          {
            "key": "s1",
            "subject": "previous",
            "bandKeys": [
              "prevLow",
              "s2"
            ]
          },
          {
            "key": "s2",
            "subject": "previous",
            "bandKeys": [
              "prevLow",
              "s2"
            ]
          },
          {
            "key": "s3",
            "subject": "previous",
            "bandKeys": [
              "s2",
              "s3"
            ]
          },
          {
            "key": "s4",
            "subject": "previous",
            "bandKeys": [
              "s2",
              "s3"
            ]
          }
        ],
        requirePrevFullMatch: false,
        carryT1: false,
      },
    {
        key: "PH-MA-pSmall+Medium-A-A-AA-AA-EU1L3-RH-BBGap-R4",
        createdAt: "2026-12-25T08:27:34.317Z",
        label: "10AM-QUP-S248MM-12PM",
        parentKey: "A-A-AA-AA-EU1L3",
        conditionKey: "A-A-AA-AA-EU1L3",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L3") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "MA") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        candleCheck: "MA",
        prevCPRSize: "small",
        todayCPRSize: "medium",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PL-PPCA+MB-pMedium+Large-B-B-BB-BB-EL1U4-SL-AAGap-R4",
        createdAt: "2026-12-27T12:32:19.091Z",
        label: "8AM-100UP-MM202L-4PM",
        parentKey: "BPS4-B-B-BB-BB-EL1U4",
        conditionKey: "BPS4-B-B-BB-BB-EL1U4",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-EL1U4") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "PPCA+MB") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "PPCA+MB",
        prevCPRSize: "medium",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PL (previous day's low)",
        getEntry: (r) => r.todayCPR.prevLow,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPMA+MA-pGiant+Giant-A-A-AA-AA-EUTL3-RH-BBGap-R4",
        createdAt: "2026-12-29T17:31:54.486Z",
        label: "2PM-250UP-G63G-10PM",
        parentKey: "A-A-AA-AA-EUTL3",
        conditionKey: "A-A-AA-AA-EUTL3",
        condition: (r) => passesView(r, "A-A-AA-AA-EUTL3") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "PPMA+MA") && matchesCPRSize(r, "giant", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        candleCheck: "PPMA+MA",
        prevCPRSize: "giant",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-pSmall+Mega-R1AbovePR4-RH-AAGap-PH",
        createdAt: "2026-12-29T18:13:50.246Z",
        label: "12PM-S739ME-6PM",
        parentKey: "R1AbovePR4",
        conditionKey: "R1AbovePR4",
        condition: (r) => passesView(r, "R1AbovePR4") && matchesGapBadge(r, "RH-AAGap") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        prevCPRSize: "small",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Up",
        targetLabel: "PH (previous day's high)",
        getTarget: (r) => r.todayCPR.prevHigh,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "PL (previous day's low)",
        getStoploss: (r) => r.todayCPR.prevLow,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-PPMB+MA-pSmall+Medium-A-A-AA-AA-EUBL2-RH-ABGap-S1",
        createdAt: "2026-12-31T05:32:51.309Z",
        label: "10AM-S109MM-1AM",
        parentKey: "A-A-AA-AA-EUBL2",
        conditionKey: "A-A-AA-AA-EUBL2",
        condition: (r) => passesView(r, "A-A-AA-AA-EUBL2") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "PPMB+MA") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        candleCheck: "PPMB+MA",
        prevCPRSize: "small",
        todayCPRSize: "medium",
        kind: "view",
        direction: "Down",
        targetLabel: "L1 (today's S1)",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "s2",
          "s3"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "s3",
          "s4"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "BC-MB-pLarge+Giant-B-B-BB-BB-EL1U4-SL-AAGap-S2",
        createdAt: "2026-12-31T11:23:20.302Z",
        label: "6AM-L422G-GIANTS2-9PM",
        parentKey: "BPS4-B-B-BB-BB-EL1U4",
        conditionKey: "BPS4-B-B-BB-BB-EL1U4",
        condition: (r) => passesView(r, "BPS4-B-B-BB-BB-EL1U4") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "MB") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        candleCheck: "MB",
        prevCPRSize: "large",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Down",
        targetLabel: "L2 (today's S2)",
        getTarget: (r) => r.todayCPR.s2,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "r4",
          "r3"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "r3",
          "r2"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "r2",
          "prevHigh"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPCA-pMini+Mega-A-E-AA-E-EL2L1-RH-ABGap-S1",
        createdAt: "2026-12-31T12:09:40.412Z",
        label: "6PM-MI1997MEGAS1-11PM",
        parentKey: "A-E-AA-E-EL2L1",
        conditionKey: "A-E-AA-E-EL2L1",
        condition: (r) => passesView(r, "A-E-AA-E-EL2L1") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "PPCA") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        candleCheck: "PPCA",
        prevCPRSize: "mini",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Down",
        targetLabel: "L1 (today's S1)",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "PH (previous day's high)",
        getStoploss: (r) => r.todayCPR.prevHigh,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-MA-A-A-AA-AA-EU1L3-RH-ABGap-S1",
        createdAt: "2026-12-31T15:29:30.054Z",
        label: "7AM-TINYL-TAREV2S1-12PM",
        parentKey: "A-A-AA-AA-EU1L3",
        conditionKey: "A-A-AA-AA-EU1L3",
        condition: (r) => passesView(r, "A-A-AA-AA-EU1L3") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "MA"),
        standalone: true,
        candleCheck: "MA",
        kind: "view",
        direction: "Down",
        targetLabel: "L1 (today's S1)",
        getTarget: (r) => r.todayCPR.s1,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "PH (previous day's high)",
        getStoploss: (r) => r.todayCPR.prevHigh,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
        requirePrevFullMatch: false,
        carryT1: false,
      },
    {
        key: "PH-PPCA+MA-pMini+Large-A-A-AA-AA-EUPL3-RH-ABGap-R4",
        createdAt: "2027-01-01T14:31:08.381Z",
        label: "7AM-MINI1828L-PDAYCONT-9PM",
        parentKey: "A-A-AA-AA-EUPL3",
        conditionKey: "A-A-AA-AA-EUPL3",
        condition: (r) => passesView(r, "A-A-AA-AA-EUPL3") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "PPCA+MA") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "PPCA+MA",
        prevCPRSize: "mini",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "BC (today's BC)",
        getStoploss: (r) => r.todayCPR.bc,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r3",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "tc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "pivot",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "bc",
        "subject": "previous",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s3",
        "subject": "previous",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s4",
        "subject": "previous",
        "bandKeys": [
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      }
];
