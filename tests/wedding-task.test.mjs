import assert from "node:assert/strict";
import test from "node:test";
import { changedTaskDetails, createTaskSchema, maxTaskDescriptionLength, updateTaskSchema } from "../src/modules/tasks/task-schema.ts";

test("older clients can create tasks without description or priority", () => {
  assert.deepEqual(createTaskSchema.parse({ name: "Confirm caterer", assignee: "Asha" }), {
    name: "Confirm caterer", assignee: "Asha", description: "", priority: "NORMAL", dueDate: null, eventId: null,
  });
});

test("task updates preserve fields omitted by status and legacy edits", () => {
  assert.deepEqual(updateTaskSchema.parse({ status: "COMPLETED" }), { status: "COMPLETED" });
  assert.deepEqual(updateTaskSchema.parse({ description: "", priority: "LOW" }), { description: "", priority: "LOW" });
  assert.deepEqual(updateTaskSchema.parse({ description: "  Call the florist.  ", priority: "HIGH" }), {
    description: "Call the florist.", priority: "HIGH",
  });
  assert.equal(updateTaskSchema.safeParse({ priority: "URGENT" }).success, false);
  assert.equal(updateTaskSchema.safeParse({ description: "x".repeat(maxTaskDescriptionLength + 1) }).success, false);
});

test("editing a task sends only changed details, including intentionally cleared fields", () => {
  const original = createTaskSchema.parse({
    name: "Confirm florist", assignee: "Asha", priority: "NORMAL", dueDate: "2027-02-14", eventId: "reception",
  });
  const edited = createTaskSchema.parse({ ...original, description: "Confirm pickup", dueDate: null });
  const patch = updateTaskSchema.parse(changedTaskDetails(original, edited));
  assert.deepEqual(patch, { description: "Confirm pickup", dueDate: null });
  assert.equal({ ...original, priority: "HIGH", ...patch }.priority, "HIGH");
  assert.deepEqual(changedTaskDetails(original, original), {});
});
