export type EventEligibilityAssignment = {
  subjectType: "GUEST" | "FAMILY";
  subjectId: string;
  eventId: string;
  isEligible: boolean;
};

export type EventEligibilitySubject =
  | { subjectType: "GUEST"; subjectId: string; familyGroupId?: string | null }
  | { subjectType: "FAMILY"; subjectId: string };

export function resolveEligibleEventIds(
  eventIds: readonly string[],
  subject: EventEligibilitySubject,
  assignments: readonly EventEligibilityAssignment[],
): Set<string> {
  const eligibility = new Map<string, boolean>();
  for (const assignment of assignments) {
    eligibility.set(`${assignment.subjectType}:${assignment.subjectId}:${assignment.eventId}`, assignment.isEligible);
  }

  const familyGroupId = subject.subjectType === "FAMILY" ? subject.subjectId : subject.familyGroupId;
  const eligibleEventIds = new Set<string>();

  for (const eventId of eventIds) {
    const individualKey = `GUEST:${subject.subjectId}:${eventId}`;
    const familyKey = familyGroupId ? `FAMILY:${familyGroupId}:${eventId}` : undefined;
    const isEligible = subject.subjectType === "GUEST" && eligibility.has(individualKey)
      ? eligibility.get(individualKey)!
      : familyKey && eligibility.has(familyKey)
        ? eligibility.get(familyKey)!
        : false;

    if (isEligible) eligibleEventIds.add(eventId);
  }

  return eligibleEventIds;
}
