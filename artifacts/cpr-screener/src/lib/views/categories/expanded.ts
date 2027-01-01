import type { CPRResult } from "../../cpr";
import type { ViewDef } from "../types";
import { dirTol, computePrevPattern, pickOuterLevelPattern } from "../../cpr";
import { passesView } from "../registry";
import { matchesGapBadge, matchesCandleCheck } from "../gapBadges";
import { matchesCPRSize } from "../cprSizes";

export const EXPANDED_VIEWS: ViewDef[] = [
  { key: "A-E-AA-C-EU3L4", label: "A-E-AA-C-EU3L4", parentKey: "A-E-AA-C", kind: "pattern", condition: (r) => r.EU3L4, order: 100 },

  { key: "A-E-AA-E-EU3L3", label: "A-E-AA-E-EU3L3", parentKey: "A-E-AA-E", kind: "pattern", condition: (r) => r.EU3L3, order: 100 },

  { key: "A-E-AA-LB-EU2L3", label: "A-E-AA-LB-EU2L3", parentKey: "A-E-AA-LB", kind: "pattern", condition: (r) => r.EU2L3, order: 100 },

  { key: "A-E-AA-C-EU2L3", label: "A-E-AA-C-EU2L3", parentKey: "A-E-AA-C", kind: "pattern", condition: (r) => r.EU2L3, order: 101 },

  { key: "A-E-AA-C-EU3L3", label: "A-E-AA-C-EU3L3", parentKey: "A-E-AA-C", kind: "pattern", condition: (r) => r.EU3L3, order: 102 },

  { key: "A-E-AA-C-EU4L4", label: "A-E-AA-C-EU4L4", parentKey: "A-E-AA-C", kind: "pattern", condition: (r) => r.EU4L4, order: 103 },

  { key: "A-E-AA-E-EU3L4", label: "A-E-AA-E-EU3L4", parentKey: "A-E-AA-E", kind: "pattern", condition: (r) => r.EU3L4, order: 101 },

  { key: "A-E-AA-E-EU2L3", label: "A-E-AA-E-EU2L3", parentKey: "A-E-AA-E", kind: "pattern", condition: (r) => r.EU2L3, order: 102 },

  { key: "A-E-AA-E-EU2L4", label: "A-E-AA-E-EU2L4", parentKey: "A-E-AA-E", kind: "pattern", condition: (r) => r.EU2L4, order: 103 },

  { key: "A-E-AA-E-None", label: "A-E-AA-E-None", parentKey: "A-E-AA-E", kind: "pattern", condition: (r) => !pickOuterLevelPattern(r), order: 104 },

  { key: "A-E-AA-E-EL2L1", label: "A-E-AA-E-EL2L1", parentKey: "APR4-A-E-AA-E", kind: "pattern", condition: (r) => r.EL2L1, order: 4 },

  { key: "A-E-AA-LB-EU3L4", label: "A-E-AA-LB-EU3L4", parentKey: "A-E-AA-LB", kind: "pattern", condition: (r) => r.EU3L4, order: 101 },

  { key: "A-E-AA-LB-EU2L4", label: "A-E-AA-LB-EU2L4", parentKey: "A-E-AA-LB", kind: "pattern", condition: (r) => r.EU2L4, order: 102 },

  { key: "A-E-AA-LB-EU4L4", label: "A-E-AA-LB-EU4L4", parentKey: "A-E-AA-LB", kind: "pattern", condition: (r) => r.EU4L4, order: 103 },

  { key: "A-E-AA-LB-U3L4", label: "A-E-AA-LB-U3L4", parentKey: "A-E-AA-LB", kind: "pattern", condition: (r) => r.U3L4, order: 104 },

  { key: "A-E-AA-LB-EU3L3", label: "A-E-AA-LB-EU3L3", parentKey: "A-E-AA-LB", kind: "pattern", condition: (r) => r.EU3L3, order: 105 },

  { key: "A-E-AA-LB-U4L4", label: "A-E-AA-LB-U4L4", parentKey: "A-E-AA-LB", kind: "pattern", condition: (r) => r.U4L4, order: 106 },

  // --- B-E-HA-BB's nested Pattern children (LEVEL BELOW) ---
    { key: "B-E-HA-BB-EL3U4", label: "B-E-HA-BB-EL3U4", parentKey: "B-E-HA-BB", kind: "pattern", condition: (r) => r.EL3U4, order: 0 },

  // Missing Subpatterns added from PatternStats (B-E-HA-BB, 49 unclassified rows)
    { key: "B-E-HA-BB-EL2U4", label: "B-E-HA-BB-EL2U4", parentKey: "B-E-HA-BB", kind: "pattern", condition: (r) => r.EL2U4, order: 1 },

  { key: "B-E-HA-BB-EL2U3", label: "B-E-HA-BB-EL2U3", parentKey: "B-E-HA-BB", kind: "pattern", condition: (r) => r.EL2U3, order: 2 },

  { key: "B-E-HA-BB-EL3U3", label: "B-E-HA-BB-EL3U3", parentKey: "B-E-HA-BB", kind: "pattern", condition: (r) => r.EL3U3, order: 3 },

  { key: "B-E-HA-BB-EL4U4", label: "B-E-HA-BB-EL4U4", parentKey: "B-E-HA-BB", kind: "pattern", condition: (r) => r.EL4U4, order: 4 },

  // Missing Subpatterns added from PatternStats (B-E-HA-BB, 211 rows, 6 unclassified)
    { key: "B-E-HA-BB-L4U4", label: "B-E-HA-BB-L4U4", parentKey: "B-E-HA-BB", kind: "pattern", condition: (r) => r.L4U4, order: 5 },

  { key: "B-E-HA-BB-L3U4", label: "B-E-HA-BB-L3U4", parentKey: "B-E-HA-BB", kind: "pattern", condition: (r) => r.L3U4, order: 6 },

  // --- B-E-E-BB's nested Pattern children (LEVEL BELOW) ---
    { key: "B-E-E-BB-EL2U3", label: "B-E-E-BB-EL2U3", parentKey: "B-E-E-BB", kind: "pattern", condition: (r) => r.EL2U3, order: 0 },

  // --- B-E-C-BB's nested Pattern children (LEVEL BELOW) ---
    { key: "B-E-C-BB-EL2U3", label: "B-E-C-BB-EL2U3", parentKey: "B-E-C-BB", kind: "pattern", condition: (r) => r.EL2U3, order: 0 },

  // Missing Subpatterns added from PatternStats (B-E-E-BB, 175 rows, 70 unclassified)
    { key: "B-E-E-BB-EL3U4", label: "B-E-E-BB-EL3U4", parentKey: "B-E-E-BB", kind: "pattern", condition: (r) => r.EL3U4, order: 1 },

  { key: "B-E-E-BB-EL2U4", label: "B-E-E-BB-EL2U4", parentKey: "B-E-E-BB", kind: "pattern", condition: (r) => r.EL2U4, order: 2 },

  { key: "B-E-E-BB-EL3U3", label: "B-E-E-BB-EL3U3", parentKey: "B-E-E-BB", kind: "pattern", condition: (r) => r.EL3U3, order: 3 },

  { key: "B-E-E-BB-EL4U4", label: "B-E-E-BB-EL4U4", parentKey: "B-E-E-BB", kind: "pattern", condition: (r) => r.EL4U4, order: 4 },

  { key: "B-E-OB-BB-EL2U3", label: "B-E-OB-BB-EL2U3", parentKey: "B-E-OB-BB", kind: "pattern", condition: (r) => r.EL2U3, order: 0 },

  { key: "B-E-OA-BB-EL3U3", label: "B-E-OA-BB-EL3U3", parentKey: "B-E-OA-BB", kind: "pattern", condition: (r) => r.EL3U3, order: 0 },

  { key: "levelsbelow-B-E-C-BB-EL3U4", label: "B-E-C-BB-EL3U4", parentKey: "B-E-C-BB", kind: "pattern", condition: (r) => r.EL3U4, order: 100 },

  { key: "levelsbelow-B-E-C-BB-EL3U3", label: "B-E-C-BB-EL3U3", parentKey: "B-E-C-BB", kind: "pattern", condition: (r) => r.EL3U3, order: 101 },

  { key: "levelsbelow-B-E-C-BB-EL4U4", label: "B-E-C-BB-EL4U4", parentKey: "B-E-C-BB", kind: "pattern", condition: (r) => r.EL4U4, order: 102 },

  { key: "levelsbelow-B-E-OB-BB-EL3U4", label: "B-E-OB-BB-EL3U4", parentKey: "B-E-OB-BB", kind: "pattern", condition: (r) => r.EL3U4, order: 100 },

  { key: "levelsbelow-B-E-OB-BB-EL2U4", label: "B-E-OB-BB-EL2U4", parentKey: "B-E-OB-BB", kind: "pattern", condition: (r) => r.EL2U4, order: 101 },

  { key: "levelsbelow-B-E-OB-BB-EL4U4", label: "B-E-OB-BB-EL4U4", parentKey: "B-E-OB-BB", kind: "pattern", condition: (r) => r.EL4U4, order: 102 },

  { key: "levelsbelow-B-E-OB-BB-L4U4", label: "B-E-OB-BB-L4U4", parentKey: "B-E-OB-BB", kind: "pattern", condition: (r) => r.L4U4, order: 103 },

  { key: "levelsbelow-B-E-OA-BB-EL2U3", label: "B-E-OA-BB-EL2U3", parentKey: "B-E-OA-BB", kind: "pattern", condition: (r) => r.EL2U3, order: 100 },

  // --- "E-E-AA-BB"'s five nested Subpattern children — all target-graded
    // bullish against today's own R2 (U2), per user request. ---
    {
      key: "E-E-AA-BB-EL1U2", label: "E-E-AA-BB-EL1U2", parentKey: "E-E-AA-BB", kind: "pattern",
      condition: (r) => r.EL1U2,
      direction: "Up", targetLabel: "R2", getTarget: (r) => r.todayCPR.r2,
      entryLabel: "TC", getEntry: (r) => r.todayCPR.tc,
      stoplossLabel: "S1", getStoploss: (r) => r.todayCPR.s1,
        order: 0
  },

  {
      key: "E-E-AA-BB-EU1L2", label: "E-E-AA-BB-EU1L2", parentKey: "E-E-AA-BB", kind: "pattern",
      condition: (r) => r.EU1L2,
      direction: "Up", targetLabel: "R2", getTarget: (r) => r.todayCPR.r2,
      entryLabel: "TC", getEntry: (r) => r.todayCPR.tc,
      stoplossLabel: "S1", getStoploss: (r) => r.todayCPR.s1,
        order: 1
  },

  {
      key: "E-E-AA-BB-EU2L2", label: "E-E-AA-BB-EU2L2", parentKey: "E-E-AA-BB", kind: "pattern",
      condition: (r) => r.EU2L2,
      direction: "Up", targetLabel: "R2", getTarget: (r) => r.todayCPR.r2,
      entryLabel: "TC", getEntry: (r) => r.todayCPR.tc,
      stoplossLabel: "S1", getStoploss: (r) => r.todayCPR.s1,
        order: 2
  },

  {
      key: "E-E-AA-BB-EU1L3", label: "E-E-AA-BB-EU1L3", parentKey: "E-E-AA-BB", kind: "pattern",
      condition: (r) => r.EU1L3,
      direction: "Up", targetLabel: "R2", getTarget: (r) => r.todayCPR.r2,
      entryLabel: "TC", getEntry: (r) => r.todayCPR.tc,
      stoplossLabel: "S1", getStoploss: (r) => r.todayCPR.s1,
        order: 3
  },

  {
      key: "E-E-AA-BB-EL1U1", label: "E-E-AA-BB-EL1U1", parentKey: "E-E-AA-BB", kind: "pattern",
      condition: (r) => r.EL1U1,
      direction: "Up", targetLabel: "R2", getTarget: (r) => r.todayCPR.r2,
      entryLabel: "TC", getEntry: (r) => r.todayCPR.tc,
      stoplossLabel: "S1", getStoploss: (r) => r.todayCPR.s1,
        order: 4
  },

  // --- "E-E-AA-BB"'s remaining Subpattern children — the 8 "Missing
    // Subpatterns" chips (95 previously-unclassified rows) from the Filter
    // Scan / Pattern Stats breakdown. Plain pattern entries (no target
    // grading requested), matching the style used for other categories'
    // Subpatterns (e.g. "B-E-HA-BB-EL2U4" in views.ts). ---
    { key: "E-E-AA-BB-EL2U3", label: "E-E-AA-BB-EL2U3", parentKey: "E-E-AA-BB", kind: "pattern", condition: (r) => r.EL2U3, order: 5 },

  { key: "E-E-AA-BB-EU2L3", label: "E-E-AA-BB-EU2L3", parentKey: "E-E-AA-BB", kind: "pattern", condition: (r) => r.EU2L3, order: 6 },

  { key: "E-E-AA-BB-EL3U3", label: "E-E-AA-BB-EL3U3", parentKey: "E-E-AA-BB", kind: "pattern", condition: (r) => r.EL3U3, order: 7 },

  { key: "E-E-AA-BB-EU3L3", label: "E-E-AA-BB-EU3L3", parentKey: "E-E-AA-BB", kind: "pattern", condition: (r) => r.EU3L3, order: 8 },

  { key: "E-E-AA-BB-EL3U4", label: "E-E-AA-BB-EL3U4", parentKey: "E-E-AA-BB", kind: "pattern", condition: (r) => r.EL3U4, order: 9 },

  { key: "E-E-AA-BB-EL4U4", label: "E-E-AA-BB-EL4U4", parentKey: "E-E-AA-BB", kind: "pattern", condition: (r) => r.EL4U4, order: 10 },

  { key: "E-E-AA-BB-EU3L4", label: "E-E-AA-BB-EU3L4", parentKey: "E-E-AA-BB", kind: "pattern", condition: (r) => r.EU3L4, order: 11 },

  { key: "E-E-AA-BB-EU4L4", label: "E-E-AA-BB-EU4L4", parentKey: "E-E-AA-BB", kind: "pattern", condition: (r) => r.EU4L4, order: 12 },

  { key: "E-E-AA-BB-EUBL2", label: "E-E-AA-BB-EUBL2", parentKey: "E-E-AA-BB", kind: "pattern", condition: (r) => r.EUBL2, order: 13 },

  { key: "E-E-OA-BB-EL2U3", label: "E-E-OA-BB-EL2U3", parentKey: "E-E-OA-BB", kind: "pattern", condition: (r) => r.EL2U3, order: 0 },

  { key: "E-E-OA-BB-EL3U3", label: "E-E-OA-BB-EL3U3", parentKey: "E-E-OA-BB", kind: "pattern", condition: (r) => r.EL3U3, order: 1 },

  { key: "E-E-OA-BB-EL3U4", label: "E-E-OA-BB-EL3U4", parentKey: "E-E-OA-BB", kind: "pattern", condition: (r) => r.EL3U4, order: 2 },

  { key: "E-E-AA-OB-EU2L3", label: "E-E-AA-OB-EU2L3", parentKey: "E-E-AA-OB", kind: "pattern", condition: (r) => r.EU2L3, order: 0 },

  { key: "E-E-AA-OB-EU3L3", label: "E-E-AA-OB-EU3L3", parentKey: "E-E-AA-OB", kind: "pattern", condition: (r) => r.EU3L3, order: 1 },

  { key: "E-E-AA-OB-EU2L2", label: "E-E-AA-OB-EU2L2", parentKey: "E-E-AA-OB", kind: "pattern", condition: (r) => r.EU2L2, order: 2 },

  { key: "E-E-AA-OB-EU3L4", label: "E-E-AA-OB-EU3L4", parentKey: "E-E-AA-OB", kind: "pattern", condition: (r) => r.EU3L4, order: 3 },
    {
        key: "BC-E-E-AA-OB-EU3L4-RH-BBGap-S4",
        label: "DOWNMOVE-NXTDAY-S2S4",
        parentKey: "E-E-AA-OB-EU3L4",
        condition: (r) => passesView(r, "E-E-AA-OB-EU3L4") && matchesGapBadge(r, "RH-BBGap"),
        standalone: true,
        kind: "view",
        direction: "Down",
        targetLabel: "L4 (today's S4)",
        getTarget: (r) => r.todayCPR.s4,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "PH (previous day's high)",
        getStoploss: (r) => r.todayCPR.prevHigh,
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
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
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
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-PPCB+CB-A-E-AA-E-EU2L3-RH-ABGap-R4",
        label: "MICRO336TINY",
        parentKey: "A-E-AA-E-EU2L3",
        condition: (r) => passesView(r, "A-E-AA-E-EU2L3") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "PPCB+CB"),
        standalone: true,
        candleCheck: "PPCB+CB",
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
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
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
        key: "PL-PPCB+MA-E-E-AA-OB-EU2L2-RH-AAGap-S4",
        label: "TADAYREV-MINI366MEDI",
        parentKey: "E-E-AA-OB-EU2L2",
        condition: (r) => passesView(r, "E-E-AA-OB-EU2L2") && matchesGapBadge(r, "RH-AAGap") && matchesCandleCheck(r, "PPCB+MA"),
        standalone: true,
        candleCheck: "PPCB+MA",
        kind: "view",
        direction: "Down",
        targetLabel: "L4 (today's S4)",
        getTarget: (r) => r.todayCPR.s4,
        entryLabel: "PL (previous day's low)",
        getEntry: (r) => r.todayCPR.prevLow,
        stoplossLabel: "TC (today's TC)",
        getStoploss: (r) => r.todayCPR.tc,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "r1"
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
          "r1",
          "tc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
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
      },
    {
        key: "R1-PPCB+MA-A-E-AA-E-EU2L3-RH-BBGap-R4",
        label: "TINY956LARGE",
        parentKey: "A-E-AA-E-EU2L3",
        condition: (r) => passesView(r, "A-E-AA-E-EU2L3") && matchesGapBadge(r, "RH-BBGap") && matchesCandleCheck(r, "PPCB+MA"),
        standalone: true,
        candleCheck: "PPCB+MA",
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
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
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
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-VA-pSmall+Large-A-E-AA-E-EU2L3-RH-ABGap-S1",
        label: "5PM-S297L-TAREV-R1TOS1-11PM",
        parentKey: "A-E-AA-E-EU2L3",
        condition: (r) => passesView(r, "A-E-AA-E-EU2L3") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "VA") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "VA",
        prevCPRSize: "small",
        todayCPRSize: "large",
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
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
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
        requirePrevFullMatch: false,
      },
    {
        key: "R1-PPCB+CB-A-E-AA-E-EU2L3-RH-ABGap-R4-LC2",
        label: "S269MEDI-3UP",
        parentKey: "A-E-AA-E-EU2L3",
        condition: (r) => passesView(r, "A-E-AA-E-EU2L3") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "PPCB+CB"),
        standalone: true,
        candleCheck: "PPCB+CB",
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
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "tc",
          "pivot"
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
        key: "TC-PPCA+CB-pMini+Large-B-E-E-BB-EL2U4-SL-AAGap-R4",
        label: "3PM-2NDENTRY-9PM",
        parentKey: "B-E-E-BB-EL2U4",
        condition: (r) => passesView(r, "B-E-E-BB-EL2U4") && matchesGapBadge(r, "SL-AAGap") && matchesCandleCheck(r, "PPCA+CB") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "PPCA+CB",
        prevCPRSize: "mini",
        todayCPRSize: "large",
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
          "pivot",
          "bc"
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
      },
    {
        key: "S1-pGiant+Giant-A-E-AA-LB-EU3L4-RH-ABGap-R4",
        label: "12PM-GIANTGIANT-12AM",
        parentKey: "A-E-AA-LB-EU3L4",
        condition: (r) => passesView(r, "A-E-AA-LB-EU3L4") && matchesGapBadge(r, "RH-ABGap") && matchesCPRSize(r, "giant", undefined) && matchesCPRSize(r, undefined, "giant"),
        standalone: true,
        prevCPRSize: "giant",
        todayCPRSize: "giant",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "S1 (today's S1)",
        getEntry: (r) => r.todayCPR.s1,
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
          "r1"
        ]
      },
      {
        "key": "r2",
        "subject": "previous",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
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
        key: "PH-MA-pLarge+Tiny-A-E-AA-C-EU3L4-RH-GapAA-R4",
        createdAt: "2026-12-13T05:12:26.061Z",
        label: "9AM-QUPAR4-11AM",
        parentKey: "A-E-AA-C-EU3L4",
        condition: (r) => passesView(r, "A-E-AA-C-EU3L4") && matchesGapBadge(r, "RH-GapAA") && matchesCandleCheck(r, "MA") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "tiny"),
        standalone: true,
        candleCheck: "MA",
        prevCPRSize: "large",
        todayCPRSize: "tiny",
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
          "r1",
          "tc"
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
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "S1-MB-pMedium+Large-B-E-HA-BB-EL3U4-SL-BAGap-R2",
        createdAt: "2026-12-13T10:32:32.095Z",
        label: "1PM-S1REV-11PM",
        parentKey: "B-E-HA-BB-EL3U4",
        condition: (r) => passesView(r, "B-E-HA-BB-EL3U4") && matchesGapBadge(r, "SL-BAGap") && matchesCandleCheck(r, "MB") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "MB",
        prevCPRSize: "medium",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "U2 (today's R2)",
        getTarget: (r) => r.todayCPR.r2,
        entryLabel: "S1 (today's S1)",
        getEntry: (r) => r.todayCPR.s1,
        stoplossLabel: "S2 (today's S2)",
        getStoploss: (r) => r.todayCPR.s2,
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
          "prevHigh",
          "r1"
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
          "r1",
          "tc"
        ]
      },
      {
        "key": "prevLow",
        "subject": "previous",
        "bandKeys": [
          "pivot",
          "bc"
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
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-PPCB+MB-pSmall+Medium-B-E-HA-BB-EL2U4-SL-BAGap-R4",
        createdAt: "2026-12-16T13:01:26.858Z",
        label: "1PM-JUP-S120MM-P6R4-3PM",
        parentKey: "B-E-HA-BB-EL2U4",
        condition: (r) => passesView(r, "B-E-HA-BB-EL2U4") && matchesGapBadge(r, "SL-BAGap") && matchesCandleCheck(r, "PPCB+MB") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        candleCheck: "PPCB+MB",
        prevCPRSize: "small",
        todayCPRSize: "medium",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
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
          "pivot",
          "bc"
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
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-PPCB+VB-pMini+Small-E-E-AA-BB-EU2L2-SL-ABGap-S4",
        createdAt: "2026-12-17T00:15:20.107Z",
        updatedAt: "2026-12-17T00:20:55.935Z",
        label: "10PM-MINI138S-FALL-5AM",
        parentKey: "E-E-AA-BB-EU2L2",
        conditionKey: "E-E-AA-BB-EU2L2",
        condition: (r) => passesView(r, "E-E-AA-BB-EU2L2") && matchesGapBadge(r, "SL-ABGap") && matchesCandleCheck(r, "PPCB+VB") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "PPCB+VB",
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
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "previous",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s2",
        "subject": "previous",
        "bandKeys": [
          "bc",
          "s1"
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
          "s1",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
        requirePrevFullMatch: false,
      },
    {
        key: "BC-pTiny+Medium-B-E-E-BB-EL3U4-SL-BAGap-R4",
        createdAt: "2027-01-01T14:16:33.942Z",
        label: "11AM-TINY908MM-5PM",
        parentKey: "B-E-E-BB-EL3U4",
        conditionKey: "B-E-E-BB-EL3U4",
        condition: (r) => passesView(r, "B-E-E-BB-EL3U4") && matchesGapBadge(r, "SL-BAGap") && matchesCPRSize(r, "tiny", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        prevCPRSize: "tiny",
        todayCPRSize: "medium",
        kind: "view",
        direction: "Up",
        targetLabel: "U4 (today's R4)",
        getTarget: (r) => r.todayCPR.r4,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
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
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      }
];
