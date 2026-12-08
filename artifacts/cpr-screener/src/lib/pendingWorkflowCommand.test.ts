import assert from "node:assert/strict";
import test from "node:test";
import {
  clearPendingWorkflowCommand,
  completePendingWorkflowCommand,
  getPendingWorkflowCommand,
  setPendingWorkflowCommand,
} from "./pendingWorkflowCommand.ts";

test("completing a pending command closes its originating form", () => {
  clearPendingWorkflowCommand();
  let formClosed = false;
  setPendingWorkflowCommand(
    { title: "View created", command: "gh workflow run create-view.yml" },
    () => {
      formClosed = true;
    },
  );

  completePendingWorkflowCommand();

  assert.equal(formClosed, true);
  assert.equal(getPendingWorkflowCommand(), null);
});

test("clearing a pending command does not invoke its completion handler", () => {
  let formClosed = false;
  setPendingWorkflowCommand(
    { title: "View created", command: "gh workflow run create-view.yml" },
    () => {
      formClosed = true;
    },
  );

  clearPendingWorkflowCommand();

  assert.equal(formClosed, false);
  assert.equal(getPendingWorkflowCommand(), null);
});
