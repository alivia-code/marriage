import test from "node:test";
import assert from "node:assert/strict";
import { resolveEligibleEventIds } from "../src/modules/guests/domain/event-eligibility.ts";

const guest = { subjectType: "GUEST", subjectId: "guest-1", familyGroupId: null };
const familyAssignment = (eventId, isEligible) => ({
  subjectType: "FAMILY",
  subjectId: "family-1",
  eventId,
  isEligible,
});
const guestAssignment = (eventId, isEligible) => ({
  subjectType: "GUEST",
  subjectId: "guest-1",
  eventId,
  isEligible,
});

test("a guest without individual or family assignments is ineligible for every event", () => {
  const eligible = resolveEligibleEventIds(["mehndi", "ceremony"], guest, []);

  assert.deepEqual([...eligible], []);
});

test("family event defaults determine eligibility when no individual override exists", () => {
  const eligible = resolveEligibleEventIds(
    ["mehndi", "ceremony"],
    { ...guest, familyGroupId: "family-1" },
    [familyAssignment("mehndi", true), familyAssignment("ceremony", false)],
  );

  assert.deepEqual([...eligible], ["mehndi"]);
});

test("individual assignments override family defaults in either direction", () => {
  const eligible = resolveEligibleEventIds(
    ["mehndi", "ceremony"],
    { ...guest, familyGroupId: "family-1" },
    [
      familyAssignment("mehndi", true),
      familyAssignment("ceremony", false),
      guestAssignment("mehndi", false),
      guestAssignment("ceremony", true),
    ],
  );

  assert.deepEqual([...eligible], ["ceremony"]);
});

test("a partially assigned family does not make unassigned events eligible", () => {
  const eligible = resolveEligibleEventIds(
    ["mehndi", "ceremony", "reception"],
    { subjectType: "FAMILY", subjectId: "family-1" },
    [familyAssignment("mehndi", true)],
  );

  assert.deepEqual([...eligible], ["mehndi"]);
});

test("a newly published event without an assignment remains ineligible", () => {
  const eligible = resolveEligibleEventIds(
    ["mehndi", "newly-published-reception"],
    { ...guest, familyGroupId: "family-1" },
    [familyAssignment("mehndi", true)],
  );

  assert.deepEqual([...eligible], ["mehndi"]);
});
