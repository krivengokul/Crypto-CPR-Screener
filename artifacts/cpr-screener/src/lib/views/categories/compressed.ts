import type { CPRResult } from "../../cpr";
import type { ViewDef } from "../types";
import { dirTol, computePrevPattern, pickOuterLevelPattern } from "../../cpr";
import { passesView } from "../registry";
import { matchesGapBadge, matchesCandleCheck } from "../gapBadges";
import { matchesCPRSize } from "../cprSizes";

export const COMPRESSED_VIEWS: ViewDef[] = [
  { key: "A-C-C-AA-CU4L4", label: "A-C-C-AA-CU4L4", parentKey: "A-C-C-AA", kind: "pattern", condition: (r) => r.CU4L4, order: 100 },

  { key: "A-C-E-AA-CU3L2", label: "A-C-E-AA-CU3L2", parentKey: "A-C-E-AA", kind: "pattern", condition: (r) => r.CU3L2, order: 100 },

  { key: "A-C-RA-AA-CU4L3", label: "A-C-RA-AA-CU4L3", parentKey: "A-C-RA-AA", kind: "pattern", condition: (r) => r.CU4L3, order: 100 },

  { key: "A-C-C-AA-CU4L3", label: "A-C-C-AA-CU4L3", parentKey: "A-C-C-AA", kind: "pattern", condition: (r) => r.CU4L3, order: 101 },

  { key: "A-C-C-AA-CU3L2", label: "A-C-C-AA-CU3L2", parentKey: "A-C-C-AA", kind: "pattern", condition: (r) => r.CU3L2, order: 102 },

  { key: "A-C-C-AA-CU3L3", label: "A-C-C-AA-CU3L3", parentKey: "A-C-C-AA", kind: "pattern", condition: (r) => r.CU3L3, order: 103 },

  { key: "A-C-E-AA-CU4L3", label: "A-C-E-AA-CU4L3", parentKey: "A-C-E-AA", kind: "pattern", condition: (r) => r.CU4L3, order: 101 },

  { key: "A-C-E-AA-CU3L3", label: "A-C-E-AA-CU3L3", parentKey: "A-C-E-AA", kind: "pattern", condition: (r) => r.CU3L3, order: 102 },

  { key: "A-C-E-AA-CU4L4", label: "A-C-E-AA-CU4L4", parentKey: "A-C-E-AA", kind: "pattern", condition: (r) => r.CU4L4, order: 103 },

  { key: "A-C-RA-AA-CU3L2", label: "A-C-RA-AA-CU3L2", parentKey: "A-C-RA-AA", kind: "pattern", condition: (r) => r.CU3L2, order: 101 },

  { key: "A-C-RA-AA-CU3L3", label: "A-C-RA-AA-CU3L3", parentKey: "A-C-RA-AA", kind: "pattern", condition: (r) => r.CU3L3, order: 102 },

  { key: "A-C-RA-AA-CU4L4", label: "A-C-RA-AA-CU4L4", parentKey: "A-C-RA-AA", kind: "pattern", condition: (r) => r.CU4L4, order: 103 },

  { key: "A-C-RA-AA-U4L3", label: "A-C-RA-AA-U4L3", parentKey: "A-C-RA-AA", kind: "pattern", condition: (r) => r.U4L3, order: 104 },

  { key: "A-C-RA-AA-CU4L2", label: "A-C-RA-AA-CU4L2", parentKey: "A-C-RA-AA", kind: "pattern", condition: (r) => r.CU4L2, order: 105 },

  { key: "A-C-RA-AA-U4L4", label: "A-C-RA-AA-U4L4", parentKey: "A-C-RA-AA", kind: "pattern", condition: (r) => r.U4L4, order: 106 },

  // --- Additional LEVEL BELOW Pattern children ---
    { key: "B-C-BB-SB-CL3U2", label: "B-C-BB-SB-CL3U2", parentKey: "B-C-BB-SB", kind: "pattern", condition: (r) => r.CL3U2, order: 0 },

  { key: "B-C-BB-E-CL3U3", label: "B-C-BB-E-CL3U3", parentKey: "B-C-BB-E", kind: "pattern", condition: (r) => r.CL3U3, order: 0 },

  { key: "B-C-BB-C-CL4U3", label: "B-C-BB-C-CL4U3", parentKey: "B-C-BB-C", kind: "pattern", condition: (r) => r.CL4U3, order: 0 },

  // Missing Subpatterns added from PatternStats (B-C-BB-SB, 95 rows, 72 unclassified)
    { key: "B-C-BB-SB-CL4U3", label: "B-C-BB-SB-CL4U3", parentKey: "B-C-BB-SB", kind: "pattern", condition: (r) => r.CL4U3, order: 1 },

  { key: "B-C-BB-SB-CL4U4", label: "B-C-BB-SB-CL4U4", parentKey: "B-C-BB-SB", kind: "pattern", condition: (r) => r.CL4U4, order: 2 },

  { key: "B-C-BB-SB-CL3U3", label: "B-C-BB-SB-CL3U3", parentKey: "B-C-BB-SB", kind: "pattern", condition: (r) => r.CL3U3, order: 3 },

  { key: "B-C-BB-SB-CL4U2", label: "B-C-BB-SB-CL4U2", parentKey: "B-C-BB-SB", kind: "pattern", condition: (r) => r.CL4U2, order: 4 },

  { key: "B-C-BB-SB-L4U4", label: "B-C-BB-SB-L4U4", parentKey: "B-C-BB-SB", kind: "pattern", condition: (r) => r.L4U4, order: 5 },

  { key: "B-C-BB-SB-L4U3", label: "B-C-BB-SB-L4U3", parentKey: "B-C-BB-SB", kind: "pattern", condition: (r) => r.L4U3, order: 6 },

  // Missing Subpatterns added from PatternStats (B-C-BB-E, 60 rows, 49 unclassified)
    { key: "B-C-BB-E-CL3U2", label: "B-C-BB-E-CL3U2", parentKey: "B-C-BB-E", kind: "pattern", condition: (r) => r.CL3U2, order: 1 },

  { key: "B-C-BB-E-CL4U3", label: "B-C-BB-E-CL4U3", parentKey: "B-C-BB-E", kind: "pattern", condition: (r) => r.CL4U3, order: 2 },

  { key: "B-C-BB-E-CL4U4", label: "B-C-BB-E-CL4U4", parentKey: "B-C-BB-E", kind: "pattern", condition: (r) => r.CL4U4, order: 3 },

  { key: "B-C-BB-E-CL3U1", label: "B-C-BB-E-CL3U1", parentKey: "B-C-BB-E", kind: "pattern", condition: (r) => r.CL3U1, order: 4 },

  // Missing Subpatterns added from PatternStats (B-C-BB-C, 37 rows, 5 unclassified)
    { key: "B-C-BB-C-CL4U4", label: "B-C-BB-C-CL4U4", parentKey: "B-C-BB-C", kind: "pattern", condition: (r) => r.CL4U4, order: 1 },

  { key: "B-C-BB-C-CL3U2", label: "B-C-BB-C-CL3U2", parentKey: "B-C-BB-C", kind: "pattern", condition: (r) => r.CL3U2, order: 2 },

  { key: "B-C-BB-OB-L4U4", label: "B-C-BB-OB-L4U4", parentKey: "B-C-BB-OB", kind: "pattern", condition: (r) => r.L4U4, order: 0 },

  { key: "B-C-BB-OA-CL3U3", label: "B-C-BB-OA-CL3U3", parentKey: "B-C-BB-OA", kind: "pattern", condition: (r) => r.CL3U3, order: 0 },

  { key: "levelsbelow-B-C-BB-C-CL3U3", label: "B-C-BB-C-CL3U3", parentKey: "B-C-BB-C", kind: "pattern", condition: (r) => r.CL3U3, order: 100 },

  { key: "levelsbelow-B-C-BB-OB-CL4U3", label: "B-C-BB-OB-CL4U3", parentKey: "B-C-BB-OB", kind: "pattern", condition: (r) => r.CL4U3, order: 100 },

  { key: "levelsbelow-B-C-BB-OB-CL3U2", label: "B-C-BB-OB-CL3U2", parentKey: "B-C-BB-OB", kind: "pattern", condition: (r) => r.CL3U2, order: 101 },

  { key: "levelsbelow-B-C-BB-OB-CL3U3", label: "B-C-BB-OB-CL3U3", parentKey: "B-C-BB-OB", kind: "pattern", condition: (r) => r.CL3U3, order: 102 },

  { key: "levelsbelow-B-C-BB-OA-CL4U3", label: "B-C-BB-OA-CL4U3", parentKey: "B-C-BB-OA", kind: "pattern", condition: (r) => r.CL4U3, order: 100 },

  { key: "C-C-BB-OA-CL2U1", label: "C-C-BB-OA-CL2U1", parentKey: "C-C-BB-OA", kind: "pattern", condition: (r) => r.CL2U1, order: 0 },

  { key: "C-C-OB-AA-CU3L2", label: "C-C-OB-AA-CU3L2", parentKey: "C-C-OB-AA", kind: "pattern", condition: (r) => r.CU3L2, order: 0 },

  { key: "C-C-OB-AA-CU3L3", label: "C-C-OB-AA-CU3L3", parentKey: "C-C-OB-AA", kind: "pattern", condition: (r) => r.CU3L3, order: 1 },

  { key: "C-C-OB-AA-CU2L2", label: "C-C-OB-AA-CU2L2", parentKey: "C-C-OB-AA", kind: "pattern", condition: (r) => r.CU2L2, order: 2 },

  { key: "C-C-OB-AA-CU4L3", label: "C-C-OB-AA-CU4L3", parentKey: "C-C-OB-AA", kind: "pattern", condition: (r) => r.CU4L3, order: 3 },

  { key: "C-C-OB-AA-CU2L1", label: "C-C-OB-AA-CU2L1", parentKey: "C-C-OB-AA", kind: "pattern", condition: (r) => r.CU2L1, order: 4 },

  { key: "C-C-OB-AA-CU2BC", label: "C-C-OB-AA-CU2BC", parentKey: "C-C-OB-AA", kind: "pattern", condition: (r) => r.CU2BC, order: 5 },

  { key: "C-C-BB-OA-CL3U2", label: "C-C-BB-OA-CL3U2", parentKey: "C-C-BB-OA", kind: "pattern", condition: (r) => r.CL3U2, order: 1 },

  { key: "C-C-BB-OA-CL2U2", label: "C-C-BB-OA-CL2U2", parentKey: "C-C-BB-OA", kind: "pattern", condition: (r) => r.CL2U2, order: 2 },

  { key: "C-C-BB-OA-CL3U3", label: "C-C-BB-OA-CL3U3", parentKey: "C-C-BB-OA", kind: "pattern", condition: (r) => r.CL3U3, order: 3 },

  { key: "C-C-BB-OA-CL4U3", label: "C-C-BB-OA-CL4U3", parentKey: "C-C-BB-OA", kind: "pattern", condition: (r) => r.CL4U3, order: 4 },

  { key: "C-C-BB-OA-CL4U4", label: "C-C-BB-OA-CL4U4", parentKey: "C-C-BB-OA", kind: "pattern", condition: (r) => r.CL4U4, order: 5 },

  { key: "C-C-BB-OA-CL1U1", label: "C-C-BB-OA-CL1U1", parentKey: "C-C-BB-OA", kind: "pattern", condition: (r) => r.CL1U1, order: 6 },

  // --- "C-C-BB-AA"'s 14 nested Subpattern children (raw flag AND'd onto
    // the parent compound condition via parentKey) — none target-graded
    // yet (no BACKTEST_TARGETS entries for these 14), so each is currently
    // a symbol-list-only scan, same as any freshly-added Pattern. ---
    { key: "C-C-BB-AA-CU4L4", label: "C-C-BB-AA-CU4L4", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CU4L4,
        order: 0
  },

  { key: "C-C-BB-AA-CL4U4", label: "C-C-BB-AA-CL4U4", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CL4U4,
        order: 1
  },

  { key: "C-C-BB-AA-CU4L3", label: "C-C-BB-AA-CU4L3", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CU4L3,
        order: 2
  },

  { key: "C-C-BB-AA-CL4U3", label: "C-C-BB-AA-CL4U3", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CL4U3,
        order: 3
  },

  { key: "C-C-BB-AA-CU3L3", label: "C-C-BB-AA-CU3L3", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CU3L3,
        order: 4
  },

  { key: "C-C-BB-AA-CL3U3", label: "C-C-BB-AA-CL3U3", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CL3U3,
        order: 5
  },

  { key: "C-C-BB-AA-CU3L2", label: "C-C-BB-AA-CU3L2", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CU3L2,
        order: 6
  },

  { key: "C-C-BB-AA-CL3U2", label: "C-C-BB-AA-CL3U2", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CL3U2,
        order: 7
  },

  { key: "C-C-BB-AA-CU2L2", label: "C-C-BB-AA-CU2L2", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CU2L2,
        order: 8
  },

  { key: "C-C-BB-AA-CL2U2", label: "C-C-BB-AA-CL2U2", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CL2U2,
        order: 9
  },

  { key: "C-C-BB-AA-CU2L1", label: "C-C-BB-AA-CU2L1", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CU2L1,
        order: 10
  },

  { key: "C-C-BB-AA-CL2U1", label: "C-C-BB-AA-CL2U1", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CL2U1,
        order: 11
  },

  { key: "C-C-BB-AA-CU1L1", label: "C-C-BB-AA-CU1L1", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CU1L1,
        order: 12
  },

  { key: "C-C-BB-AA-CL1U1", label: "C-C-BB-AA-CL1U1", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => r.CL1U1,
        order: 13
  },

  { key: "C-C-BB-AA-None", label: "C-C-BB-AA-None", parentKey: "C-C-BB-AA", kind: "pattern", condition: (r) => !pickOuterLevelPattern(r), order: 14 },

  {
          key: "C-CL3U3-SH-AGapB-S4",
          label: "C-CL3U3-SH-AGapB-S4",
          parentKey: "C-C-BB-AA-CL3U3",
          conditionKey: "compressed",
          kind: "view",
          direction: "Down",
          targetLabel: "S4",
          getTarget: (r) => r.todayCPR.s4,
          entryLabel: "BC",
          getEntry: (r) => r.todayCPR.bc,
          stoplossLabel: "R1",
          getStoploss: (r) => r.todayCPR.r1,
          levelCheckDefs: [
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
            "pivot",
            "bc"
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
        },

  {
      key: "TC-PPCA+CB-C-C-BB-AA-CL2U2-R4",
      label: "MEGA8SMALL",
      parentKey: "C-C-BB-AA-CL2U2",
      condition: (r) => passesView(r, "C-C-BB-AA-CL2U2") && matchesCandleCheck(r, "PPCA+CB"),
      standalone: true,
      candleCheck: "PPCA+CB",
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
      "subject": "today",
      "bandKeys": [
        "r2",
        "prevHigh"
      ]
    },
    {
      "key": "r3",
      "subject": "today",
      "bandKeys": [
        "prevHigh",
        "r1"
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
        "bc",
        "prevLow"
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
        "prevLow",
        "s1"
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
        "s1",
        "s2"
      ]
    }
  ],
      requireFullMatch: true,
    },

  {
          key: "CBA-CL3U2-RH-GapAB-R4",
          label: "CBA-CL3U2-RH-GapAB-R4",
          parentKey: "C-C-BB-AA-CL3U2",
          conditionKey: "C-C-BB-AA-CL3U2",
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
          "subject": "today",
          "bandKeys": [
            "r2",
            "prevHigh"
          ]
        },
        {
          "key": "r3",
          "subject": "today",
          "bandKeys": [
            "prevHigh",
            "r1"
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
            "tc",
            "pivot"
          ]
        },
        {
          "key": "r1",
          "subject": "today",
          "bandKeys": [
            "tc",
            "pivot"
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
            "bc",
            "prevLow"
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
        },

  {
          key: "CBA-CL2U1-RH-AAGap-R4",
          label: "CBA-CL2U1-RH-AAGap-R4",
          parentKey: "C-C-BB-AA-CL2U1",
          conditionKey: "C-C-BB-AA-CL2U1",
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
          "subject": "today",
          "bandKeys": [
            "r1",
            "tc"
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
            "r1",
            "tc"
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
            "bc",
            "prevLow"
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
            "bc",
            "prevLow"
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
            "bc",
            "prevLow"
          ]
        },
        {
          "key": "s3",
          "subject": "today",
          "bandKeys": [
            "bc",
            "prevLow"
          ]
        },
        {
          "key": "s4",
          "subject": "today",
          "bandKeys": [
            "s1",
            "s2"
          ]
        }
      ],
        },
    {
        key: "TC-PPCB+CA-pTiny+Micro-A-C-RA-AA-CU4L3-SL-GapAB-R4",
        label: "8PM-NxR4-10AM",
        parentKey: "A-C-RA-AA-CU4L3",
        condition: (r) => passesView(r, "A-C-RA-AA-CU4L3") && matchesGapBadge(r, "SL-GapAB") && matchesCandleCheck(r, "PPCB+CA") && matchesCPRSize(r, "tiny", undefined) && matchesCPRSize(r, undefined, "micro"),
        standalone: true,
        candleCheck: "PPCB+CA",
        prevCPRSize: "tiny",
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
          "prevHigh",
          "r1"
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
          "r1",
          "tc"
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
          "bc",
          "prevLow"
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
        requireFullMatch: true,
      },
    {
        key: "R1-CA-A-C-RA-AA-CU3L2-SL-GapAB-R4",
        label: "JETROCKETUP",
        parentKey: "A-C-RA-AA-CU3L2",
        condition: (r) => passesView(r, "A-C-RA-AA-CU3L2") && matchesGapBadge(r, "SL-GapAB") && matchesCandleCheck(r, "CA"),
        standalone: true,
        candleCheck: "CA",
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
          "prevHigh",
          "r1"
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
          "bc",
          "prevLow"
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
          "s1",
          "s2"
        ]
      }
    ],
      },
    {
        key: "PH-CB-C-C-BB-AA-CL2U1-RH-GapAB-R4",
        label: "CPRBO-HEAVYABOVECROSSUP",
        parentKey: "C-C-BB-AA-CL2U1",
        condition: (r) => passesView(r, "C-C-BB-AA-CL2U1") && matchesGapBadge(r, "RH-GapAB") && matchesCandleCheck(r, "CB"),
        standalone: true,
        candleCheck: "CB",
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
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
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
          "bc",
          "prevLow"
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
          "bc",
          "prevLow"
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
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-B-C-BB-E-CL3U2-RH-AAGap-R3",
        label: "UPTO-R3",
        parentKey: "B-C-BB-E-CL3U2",
        condition: (r) => passesView(r, "B-C-BB-E-CL3U2") && matchesGapBadge(r, "RH-AAGap"),
        standalone: true,
        kind: "view",
        direction: "Up",
        targetLabel: "U3 (today's R3)",
        getTarget: (r) => r.todayCPR.r3,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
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
          "r1",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "tc",
          "pivot"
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
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-CB-C-C-BB-AA-CL2U2-RH-ABGap-R4",
        label: "MICROMINI-UPMOVE",
        parentKey: "C-C-BB-AA-CL2U2",
        condition: (r) => passesView(r, "C-C-BB-AA-CL2U2") && matchesGapBadge(r, "RH-ABGap") && matchesCandleCheck(r, "CB"),
        standalone: true,
        candleCheck: "CB",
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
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
          "r1",
          "tc"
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
          "bc",
          "prevLow"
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
          "prevLow",
          "s1"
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
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-VR-C-C-BB-AA-CU2L2-SL-QAGap-R4",
        label: "MICRO2-R4",
        parentKey: "C-C-BB-AA-CU2L2",
        condition: (r) => passesView(r, "C-C-BB-AA-CU2L2") && matchesGapBadge(r, "SL-QAGap") && matchesCandleCheck(r, "VR"),
        standalone: true,
        candleCheck: "VR",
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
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
          "r1",
          "tc"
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
          "tc",
          "prevLow"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "tc",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "tc",
          "prevLow"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "tc",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-B-C-BB-SB-CL3U2-RH-BAGap-R4",
        label: "CONB-UP-R4",
        parentKey: "B-C-BB-SB-CL3U2",
        condition: (r) => passesView(r, "B-C-BB-SB-CL3U2") && matchesGapBadge(r, "RH-BAGap"),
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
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
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s2"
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
        requireFullMatch: true,
      },
    {
        key: "S1-CA-C-C-BB-AA-CU2L2-SL-GapBA-PS4",
        label: "2MINI48-FALL",
        parentKey: "C-C-BB-AA-CU2L2",
        condition: (r) => passesView(r, "C-C-BB-AA-CU2L2") && matchesGapBadge(r, "SL-GapBA") && matchesCandleCheck(r, "CA"),
        standalone: true,
        candleCheck: "CA",
        kind: "view",
        direction: "Down",
        targetLabel: "PS4 (previous day's S4)",
        getTarget: (r) => r.prevCPR.s4,
        entryLabel: "S1 (today's S1)",
        getEntry: (r) => r.todayCPR.s1,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "bc",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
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
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "S1-PPCA+CB-C-C-BB-AA-CL1U1-RH-GapBA-S4",
        label: "MICRO54MICRO",
        parentKey: "C-C-BB-AA-CL1U1",
        condition: (r) => passesView(r, "C-C-BB-AA-CL1U1") && matchesGapBadge(r, "RH-GapBA") && matchesCandleCheck(r, "PPCA+CB"),
        standalone: true,
        candleCheck: "PPCA+CB",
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
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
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
          "bc",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPCB+CA-C-C-BB-AA-CU3L2-SL-GapAB-R4",
        label: "MEDI4MICRO",
        parentKey: "C-C-BB-AA-CU3L2",
        condition: (r) => passesView(r, "C-C-BB-AA-CU3L2") && matchesGapBadge(r, "SL-GapAB") && matchesCandleCheck(r, "PPCB+CA"),
        standalone: true,
        candleCheck: "PPCB+CA",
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
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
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
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "S1-PPMA+CB-pMini+Small-C-C-BB-AA-CL3U2-RH-BAGap-S4",
        label: "MINI115SMALL-TAREV-S4",
        parentKey: "C-C-BB-AA-CL3U2",
        condition: (r) => passesView(r, "C-C-BB-AA-CL3U2") && matchesGapBadge(r, "RH-BAGap") && matchesCandleCheck(r, "PPMA+CB") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "PPMA+CB",
        prevCPRSize: "mini",
        todayCPRSize: "small",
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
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
          "bc",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s2"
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
        requireFullMatch: true,
      },
    {
        key: "BC-PPCB+CA-pTiny+Micro-C-C-BB-AA-CU2L2-SL-GapBA-S4",
        label: "ENTRY9PM-INSTANT3AM",
        parentKey: "C-C-BB-AA-CU2L2",
        condition: (r) => passesView(r, "C-C-BB-AA-CU2L2") && matchesGapBadge(r, "SL-GapBA") && matchesCandleCheck(r, "PPCB+CA") && matchesCPRSize(r, "tiny", undefined) && matchesCPRSize(r, undefined, "micro"),
        standalone: true,
        candleCheck: "PPCB+CA",
        prevCPRSize: "tiny",
        todayCPRSize: "micro",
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "bc",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPMB+CB-pLarge+Medium-compressed-RH-GapAA-R4",
        label: "8AM-MJUMP-10AM",
        parentKey: "compressed",
        condition: (r) => passesView(r, "compressed") && matchesGapBadge(r, "RH-GapAA") && matchesCandleCheck(r, "PPMB+CB") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        candleCheck: "PPMB+CB",
        prevCPRSize: "large",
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
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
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
          "bc",
          "prevLow"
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
          "bc",
          "prevLow"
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
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-PPCA+CA-pMega+Mega-A-C-RA-AA-CU4L3-SL-ABGap-PR4",
        label: "10AM-2Mega-FAR4-6PM",
        parentKey: "A-C-RA-AA-CU4L3",
        condition: (r) => passesView(r, "A-C-RA-AA-CU4L3") && matchesGapBadge(r, "SL-ABGap") && matchesCandleCheck(r, "PPCA+CA") && matchesCPRSize(r, "mega", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        candleCheck: "PPCA+CA",
        prevCPRSize: "mega",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Up",
        targetLabel: "PR4 (previous day's R4)",
        getTarget: (r) => r.prevCPR.r4,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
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
          "prevHigh",
          "r1"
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
          "prevHigh",
          "r1"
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
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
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
        requireFullMatch: true,
      },
    {
        key: "R1-PPMB+VR-pMedium+Medium-A-C-RA-AA-CU4L3-SL-ABGap-R4",
        label: "5PM-11PM",
        parentKey: "A-C-RA-AA-CU4L3",
        condition: (r) => passesView(r, "A-C-RA-AA-CU4L3") && matchesGapBadge(r, "SL-ABGap") && matchesCandleCheck(r, "PPMB+VR") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        candleCheck: "PPMB+VR",
        prevCPRSize: "medium",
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
          "prevHigh",
          "r1"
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
          "r1",
          "tc"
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
          "pivot",
          "bc"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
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
        requireFullMatch: true,
      },
    {
        key: "TC-PPCB+VR-pLarge+Small-C-C-BB-AA-CU3L3-SL-GapAB-PR4",
        label: "1PM-JETUP-11PM",
        parentKey: "C-C-BB-AA-CU3L3",
        condition: (r) => passesView(r, "C-C-BB-AA-CU3L3") && matchesGapBadge(r, "SL-GapAB") && matchesCandleCheck(r, "PPCB+VR") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "PPCB+VR",
        prevCPRSize: "large",
        todayCPRSize: "small",
        kind: "view",
        direction: "Up",
        targetLabel: "PR4 (previous day's R4)",
        getTarget: (r) => r.prevCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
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
          "bc",
          "prevLow"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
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
        requireFullMatch: true,
      },
    {
        key: "BC-PPMA+CA-pSmall+Small-C-C-BB-AA-CU2L2-SL-GapBB-S4",
        label: "8AM-FALLBS4-3PM",
        parentKey: "C-C-BB-AA-CU2L2",
        condition: (r) => passesView(r, "C-C-BB-AA-CU2L2") && matchesGapBadge(r, "SL-GapBB") && matchesCandleCheck(r, "PPMA+CA") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "PPMA+CA",
        prevCPRSize: "small",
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "pivot",
          "bc"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-PPMA+CB-pLarge+Tiny-C-C-BB-AA-CU3L3-SL-GapBB-S3",
        label: "9PM-EV-R1REJ-6AM",
        parentKey: "C-C-BB-AA-CU3L3",
        condition: (r) => passesView(r, "C-C-BB-AA-CU3L3") && matchesGapBadge(r, "SL-GapBB") && matchesCandleCheck(r, "PPMA+CB") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "tiny"),
        standalone: true,
        candleCheck: "PPMA+CB",
        prevCPRSize: "large",
        todayCPRSize: "tiny",
        kind: "view",
        direction: "Down",
        targetLabel: "L3 (today's S3)",
        getTarget: (r) => r.todayCPR.s3,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "R2 (today's R2)",
        getStoploss: (r) => r.todayCPR.r2,
        levelCheckDefs: [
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
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "bc",
          "s1"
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
        requireFullMatch: true,
      },
    {
        key: "PH-PPVR+CA-pLarge+Small-C-C-OB-AA-CU2L2-SL-GapBB-R4",
        label: "8AM-HIGHHIGH-11AM",
        parentKey: "C-C-OB-AA-CU2L2",
        condition: (r) => passesView(r, "C-C-OB-AA-CU2L2") && matchesGapBadge(r, "SL-GapBB") && matchesCandleCheck(r, "PPVR+CA") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "PPVR+CA",
        prevCPRSize: "large",
        todayCPRSize: "small",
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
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
          "pivot",
          "bc"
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
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-CB-pMicro+Small-B-C-BB-E-CL3U2-RH-QAGap-PR4",
        label: "9AM-JETUP-10AM",
        parentKey: "B-C-BB-E-CL3U2",
        condition: (r) => passesView(r, "B-C-BB-E-CL3U2") && matchesGapBadge(r, "RH-QAGap") && matchesCandleCheck(r, "CB") && matchesCPRSize(r, "micro", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "CB",
        prevCPRSize: "micro",
        todayCPRSize: "small",
        kind: "view",
        direction: "Up",
        targetLabel: "PR4 (previous day's R4)",
        getTarget: (r) => r.prevCPR.r4,
        entryLabel: "PH (previous day's high)",
        getEntry: (r) => r.todayCPR.prevHigh,
        stoplossLabel: "BC (today's BC)",
        getStoploss: (r) => r.todayCPR.bc,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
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
          "r1",
          "tc"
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
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PL-CA-pMedium+Mini-C-C-BB-AA-CU2L2-SL-GapBA-PS4",
        label: "12PM-BIGFALL-CNXT-5AM",
        parentKey: "C-C-BB-AA-CU2L2",
        condition: (r) => passesView(r, "C-C-BB-AA-CU2L2") && matchesGapBadge(r, "SL-GapBA") && matchesCandleCheck(r, "CA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "mini"),
        standalone: true,
        candleCheck: "CA",
        prevCPRSize: "medium",
        todayCPRSize: "mini",
        kind: "view",
        direction: "Down",
        targetLabel: "PS4 (previous day's S4)",
        getTarget: (r) => r.prevCPR.s4,
        entryLabel: "PL (previous day's low)",
        getEntry: (r) => r.todayCPR.prevLow,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "pivot",
          "bc"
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
          "bc",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "R1-VR-pMega+Mega-A-C-RA-AA-U4L4-SL-ABGap-S2",
        label: "9PM-R1REJ-NXTS2-8PM",
        parentKey: "A-C-RA-AA-U4L4",
        condition: (r) => passesView(r, "A-C-RA-AA-U4L4") && matchesGapBadge(r, "SL-ABGap") && matchesCandleCheck(r, "VR") && matchesCPRSize(r, "mega", undefined) && matchesCPRSize(r, undefined, "mega"),
        standalone: true,
        candleCheck: "VR",
        prevCPRSize: "mega",
        todayCPRSize: "mega",
        kind: "view",
        direction: "Down",
        targetLabel: "L2 (today's S2)",
        getTarget: (r) => r.todayCPR.s2,
        entryLabel: "R1 (today's R1)",
        getEntry: (r) => r.todayCPR.r1,
        stoplossLabel: "R2 (today's R2)",
        getStoploss: (r) => r.todayCPR.r2,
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
          "prevHigh",
          "r1"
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
          "r1",
          "tc"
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
          "s3",
          "s4"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-CB-pSmall+Mini-C-C-BB-AA-CL2U1-RH-GapAB-R4",
        label: "3AM-NXT-PR3-6AM",
        parentKey: "C-C-BB-AA-CL2U1",
        condition: (r) => passesView(r, "C-C-BB-AA-CL2U1") && matchesGapBadge(r, "RH-GapAB") && matchesCandleCheck(r, "CB") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "mini"),
        standalone: true,
        candleCheck: "CB",
        prevCPRSize: "small",
        todayCPRSize: "mini",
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
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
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
          "bc",
          "prevLow"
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
          "prevLow",
          "s1"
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
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-CA-pMedium+Mini-C-C-BB-AA-CU3L2-SL-GapAA-R4",
        label: "1AM-NIGHTBO-8AM",
        parentKey: "C-C-BB-AA-CU3L2",
        condition: (r) => passesView(r, "C-C-BB-AA-CU3L2") && matchesGapBadge(r, "SL-GapAA") && matchesCandleCheck(r, "CA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "mini"),
        standalone: true,
        candleCheck: "CA",
        prevCPRSize: "medium",
        todayCPRSize: "mini",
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
          "bc",
          "prevLow"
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
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "TC-PPVR+VR-pSmall+Small-C-C-BB-AA-CL3U3-RH-GapAA-R4",
        createdAt: "2026-12-07T06:28:58.483Z",
        label: "2PM-JETUP-4PM",
        parentKey: "C-C-BB-AA-CL3U3",
        condition: (r) => passesView(r, "C-C-BB-AA-CL3U3") && matchesGapBadge(r, "RH-GapAA") && matchesCandleCheck(r, "PPVR+VR") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "PPVR+VR",
        prevCPRSize: "small",
        todayCPRSize: "small",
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
          "bc",
          "prevLow"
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
          "bc",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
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
        key: "PH-PPMB+CB-pLarge+Large-A-C-RA-AA-CU4L3-SL-ABGap-R4",
        label: "6AM-PDUPCONT-11AM",
        parentKey: "A-C-RA-AA-CU4L3",
        condition: (r) => passesView(r, "A-C-RA-AA-CU4L3") && matchesGapBadge(r, "SL-ABGap") && matchesCandleCheck(r, "PPMB+CB") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "PPMB+CB",
        prevCPRSize: "large",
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
          "prevHigh",
          "r1"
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
          "r1",
          "tc"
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
        requireFullMatch: true,
      },
    {
        key: "BC-CA-pMini+Large-C-C-BB-AA-CU2L1-SL-BBGap-S4",
        createdAt: "2026-12-07T12:54:23.986Z",
        label: "8AM-MI373L-4PM",
        parentKey: "C-C-BB-AA-CU2L1",
        condition: (r) => passesView(r, "C-C-BB-AA-CU2L1") && matchesGapBadge(r, "SL-BBGap") && matchesCandleCheck(r, "CA") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "CA",
        prevCPRSize: "mini",
        todayCPRSize: "large",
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "PH-PPMA+VR-pSmall+Large-compressed-SL-ABGap-R4",
        createdAt: "2026-12-08T11:34:02.068Z",
        label: "8AM-UPMOVE-12PM",
        parentKey: "compressed",
        condition: (r) => passesView(r, "compressed") && matchesGapBadge(r, "SL-ABGap") && matchesCandleCheck(r, "PPMA+VR") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "PPMA+VR",
        prevCPRSize: "small",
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
          "r2",
          "prevHigh"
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
          "pivot",
          "bc"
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
          "r1",
          "tc"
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
          "s3",
          "s4"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "TC-PPCA+CB-pMini+Large-B-C-BB-E-CL4U3-RH-BAGap-PR4",
        createdAt: "2026-12-09T03:45:08.993Z",
        label: "9PM-NIGHTUP-2AM",
        parentKey: "B-C-BB-E-CL4U3",
        condition: (r) => passesView(r, "B-C-BB-E-CL4U3") && matchesGapBadge(r, "RH-BAGap") && matchesCandleCheck(r, "PPCA+CB") && matchesCPRSize(r, "mini", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "PPCA+CB",
        prevCPRSize: "mini",
        todayCPRSize: "large",
        kind: "view",
        direction: "Up",
        targetLabel: "PR4 (previous day's R4)",
        getTarget: (r) => r.prevCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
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
          "r1"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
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
          "prevLow",
          "s2"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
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
          "r1",
          "prevHigh"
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
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "PL-VR-pSmall+Medium-B-C-BB-E-CL3U2-RH-AAGap-PR4",
        createdAt: "2026-12-12T08:22:13.463Z",
        label: "10AM-JETUP-S203MED-2PM",
        parentKey: "B-C-BB-E-CL3U2",
        condition: (r) => passesView(r, "B-C-BB-E-CL3U2") && matchesGapBadge(r, "RH-AAGap") && matchesCandleCheck(r, "VR") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        candleCheck: "VR",
        prevCPRSize: "small",
        todayCPRSize: "medium",
        kind: "view",
        direction: "Up",
        targetLabel: "PR4 (previous day's R4)",
        getTarget: (r) => r.prevCPR.r4,
        entryLabel: "PL (previous day's low)",
        getEntry: (r) => r.todayCPR.prevLow,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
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
          "r1",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "tc",
          "pivot"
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
          "pivot",
          "bc"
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
          "bc",
          "prevLow"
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
        requirePrevFullMatch: true,
      },
    {
        key: "BC-CA-pGiant+Mini-C-C-BB-AA-CU2L1-SL-GapBB-S4",
        createdAt: "2026-12-13T10:42:14.207Z",
        label: "12PM-QFALL-2PM",
        parentKey: "C-C-BB-AA-CU2L1",
        condition: (r) => passesView(r, "C-C-BB-AA-CU2L1") && matchesGapBadge(r, "SL-GapBB") && matchesCandleCheck(r, "CA") && matchesCPRSize(r, "giant", undefined) && matchesCPRSize(r, undefined, "mini"),
        standalone: true,
        candleCheck: "CA",
        prevCPRSize: "giant",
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "tc",
          "pivot"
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
        "subject": "today",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      }
    ],
        requireFullMatch: true,
      },
    {
        key: "BC-CB-pMega+Medium-C-C-BB-AA-CL2U1-RH-GapAA-S4",
        createdAt: "2026-12-13T10:54:47.551Z",
        label: "2PM-QFALL-R1REJ-4PM",
        parentKey: "C-C-BB-AA-CL2U1",
        condition: (r) => passesView(r, "C-C-BB-AA-CL2U1") && matchesGapBadge(r, "RH-GapAA") && matchesCandleCheck(r, "CB") && matchesCPRSize(r, "mega", undefined) && matchesCPRSize(r, undefined, "medium"),
        standalone: true,
        candleCheck: "CB",
        prevCPRSize: "mega",
        todayCPRSize: "medium",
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
        "subject": "today",
        "bandKeys": [
          "r1",
          "tc"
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
          "r1",
          "tc"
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
          "bc",
          "prevLow"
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
          "prevLow",
          "s1"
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
          "s1",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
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
          "s1",
          "s2"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "PL-B-C-BB-E-CL3U2-RH-AAGap-PR4",
        createdAt: "2026-12-16T05:22:46.690Z",
        label: "10AM-S203MED-2PM",
        parentKey: "B-C-BB-E-CL3U2",
        condition: (r) => passesView(r, "B-C-BB-E-CL3U2") && matchesGapBadge(r, "RH-AAGap"),
        standalone: true,
        kind: "view",
        direction: "Up",
        targetLabel: "PR4 (previous day's R4)",
        getTarget: (r) => r.prevCPR.r4,
        entryLabel: "PL (previous day's low)",
        getEntry: (r) => r.todayCPR.prevLow,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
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
          "r1",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "tc",
          "pivot"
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
          "s2",
          "s3"
        ]
      }
    ],
        requireFullMatch: true,
        requirePrevFullMatch: false,
      },
    {
        key: "BC-CB-pMedium+Mini-C-C-BB-AA-CL2U2-RH-GapAA-S4",
        createdAt: "2026-12-18T08:56:39.494Z",
        label: "7AM-QFALL-MM30MINI-9AM",
        parentKey: "C-C-BB-AA-CL2U2",
        conditionKey: "C-C-BB-AA-CL2U2",
        condition: (r) => passesView(r, "C-C-BB-AA-CL2U2") && matchesGapBadge(r, "RH-GapAA") && matchesCandleCheck(r, "CB") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "mini"),
        standalone: true,
        candleCheck: "CB",
        prevCPRSize: "medium",
        todayCPRSize: "mini",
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
          "r1",
          "tc"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "tc",
          "pivot"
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
          "bc",
          "prevLow"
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
          "prevLow",
          "s1"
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
          "r1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "bc",
        "subject": "today",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "prevLow",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s2"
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
        key: "PH-PPCB-pMedium+Mini-C-C-BB-AA-CU2L2-SL-GapAA-R4",
        createdAt: "2026-12-19T02:00:43.630Z",
        label: "3PM-MM24MI-10PM",
        parentKey: "C-C-BB-AA-CU2L2",
        conditionKey: "C-C-BB-AA-CU2L2",
        condition: (r) => passesView(r, "C-C-BB-AA-CU2L2") && matchesGapBadge(r, "SL-GapAA") && matchesCandleCheck(r, "PPCB") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "mini"),
        standalone: true,
        candleCheck: "PPCB",
        prevCPRSize: "medium",
        todayCPRSize: "mini",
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
        "subject": "today",
        "bandKeys": [
          "r2",
          "prevHigh"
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
          "bc",
          "prevLow"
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
          "tc",
          "pivot"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "pivot",
          "bc"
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
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s1"
        ]
      }
    ],
        requirePrevFullMatch: true,
      },
    {
        key: "BC-PPCB+CB-pSmall+Small-C-C-BB-AA-CU3L3-SL-GapAA-S4",
        createdAt: "2026-12-20T15:36:28.408Z",
        label: "2PM-S69S-8PM",
        parentKey: "C-C-BB-AA-CU3L3",
        conditionKey: "C-C-BB-AA-CU3L3",
        condition: (r) => passesView(r, "C-C-BB-AA-CU3L3") && matchesGapBadge(r, "SL-GapAA") && matchesCandleCheck(r, "PPCB+CB") && matchesCPRSize(r, "small", undefined) && matchesCPRSize(r, undefined, "small"),
        standalone: true,
        candleCheck: "PPCB+CB",
        prevCPRSize: "small",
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
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "tc",
          "pivot"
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
          "bc",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s2"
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
        key: "S2-PPMA+CA-pMedium+Tiny-C-C-BB-AA-CU1L1-SL-GapBA-PR4",
        createdAt: "2026-12-21T05:44:30.199Z",
        label: "9PM-MM9T-NXT-9AM",
        parentKey: "C-C-BB-AA-CU1L1",
        conditionKey: "C-C-BB-AA-CU1L1",
        condition: (r) => passesView(r, "C-C-BB-AA-CU1L1") && matchesGapBadge(r, "SL-GapBA") && matchesCandleCheck(r, "PPMA+CA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "tiny"),
        standalone: true,
        candleCheck: "PPMA+CA",
        prevCPRSize: "medium",
        todayCPRSize: "tiny",
        kind: "view",
        direction: "Up",
        targetLabel: "PR4 (previous day's R4)",
        getTarget: (r) => r.prevCPR.r4,
        entryLabel: "S2 (today's S2)",
        getEntry: (r) => r.todayCPR.s2,
        stoplossLabel: "S4 (today's S4)",
        getStoploss: (r) => r.todayCPR.s4,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "tc",
          "pivot"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "pivot",
          "bc"
        ]
      }
    ],
        requireFullMatch: true,
        prevLevelCheckDefs: [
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
          "r3",
          "r2"
        ]
      },
      {
        "key": "tc",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "pivot",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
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
          "tc",
          "pivot"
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
          "s3",
          "s4"
        ]
      }
    ],
        requirePrevFullMatch: true,
        carryT1: true,
      },
    {
        key: "TC-CA-pMedium+Mini-C-C-BB-AA-CU2L2-SL-GapBA-PR4",
        createdAt: "2027-01-01T14:25:19.912Z",
        label: "1PM-MM20MINI-NXT-10AM",
        parentKey: "C-C-BB-AA-CU2L2",
        conditionKey: "C-C-BB-AA-CU2L2",
        condition: (r) => passesView(r, "C-C-BB-AA-CU2L2") && matchesGapBadge(r, "SL-GapBA") && matchesCandleCheck(r, "CA") && matchesCPRSize(r, "medium", undefined) && matchesCPRSize(r, undefined, "mini"),
        standalone: true,
        candleCheck: "CA",
        prevCPRSize: "medium",
        todayCPRSize: "mini",
        kind: "view",
        direction: "Up",
        targetLabel: "PR4 (previous day's R4)",
        getTarget: (r) => r.prevCPR.r4,
        entryLabel: "TC (today's TC)",
        getEntry: (r) => r.todayCPR.tc,
        stoplossLabel: "S1 (today's S1)",
        getStoploss: (r) => r.todayCPR.s1,
        levelCheckDefs: [
      {
        "key": "r4",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r3",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r1",
          "prevHigh"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "bc",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "bc",
          "s1"
        ]
      },
      {
        "key": "s3",
        "subject": "today",
        "bandKeys": [
          "s1",
          "prevLow"
        ]
      },
      {
        "key": "s4",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s2"
        ]
      }
    ],
        requireFullMatch: true,
        carryT1: true,
      },
    {
        key: "BC-pTiny+Micro-C-C-BB-AA-CU3L3-SL-GapBB-PS4",
        createdAt: "2027-01-01T16:36:46.290Z",
        label: "2AM-TINY46MO-4AM",
        parentKey: "C-C-BB-AA-CU3L3",
        conditionKey: "C-C-BB-AA-CU3L3",
        condition: (r) => passesView(r, "C-C-BB-AA-CU3L3") && matchesGapBadge(r, "SL-GapBB") && matchesCPRSize(r, "tiny", undefined) && matchesCPRSize(r, undefined, "micro"),
        standalone: true,
        prevCPRSize: "tiny",
        todayCPRSize: "micro",
        kind: "view",
        direction: "Down",
        targetLabel: "PS4 (previous day's S4)",
        getTarget: (r) => r.prevCPR.s4,
        entryLabel: "BC (today's BC)",
        getEntry: (r) => r.todayCPR.bc,
        stoplossLabel: "R1 (today's R1)",
        getStoploss: (r) => r.todayCPR.r1,
        levelCheckDefs: [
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
          "r3",
          "r2"
        ]
      },
      {
        "key": "r2",
        "subject": "today",
        "bandKeys": [
          "r2",
          "r1"
        ]
      },
      {
        "key": "prevHigh",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
        ]
      },
      {
        "key": "r1",
        "subject": "today",
        "bandKeys": [
          "prevHigh",
          "tc"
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
          "bc",
          "s1"
        ]
      },
      {
        "key": "s2",
        "subject": "today",
        "bandKeys": [
          "prevLow",
          "s2"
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
        requireFullMatch: true,
      },
    {
        key: "PL-CB-pLarge+Large-C-C-BB-OA-CL2U2-RH-GapAA-R4",
        createdAt: "2027-01-02T07:49:40.203Z",
        label: "6AM-L59L-1PM",
        parentKey: "C-C-BB-OA-CL2U2",
        conditionKey: "C-C-BB-OA-CL2U2",
        condition: (r) => passesView(r, "C-C-BB-OA-CL2U2") && matchesGapBadge(r, "RH-GapAA") && matchesCandleCheck(r, "CB") && matchesCPRSize(r, "large", undefined) && matchesCPRSize(r, undefined, "large"),
        standalone: true,
        candleCheck: "CB",
        prevCPRSize: "large",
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
          "r1",
          "tc"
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
          "bc",
          "prevLow"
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
          "s1",
          "s2"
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
          "s2",
          "s3"
        ]
      }
    ],
        requirePrevFullMatch: true,
      }
];
