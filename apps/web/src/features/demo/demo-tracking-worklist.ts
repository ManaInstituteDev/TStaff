import { provincialStageFollowUps, type TrackingWorklistPerson } from "@tstaff/contracts";
import { readDemoState, requireDemoSession } from "./demo-store.js";

export function getDemoTrackingWorklist(): TrackingWorklistPerson[] {
  const state = readDemoState();
  if (!["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR"].includes(requireDemoSession(state).role)) {
    throw new Error("کارتابل شبکه برای مدیر پیگیری در دسترس است.");
  }
  const names = new Map(state.users.map(({ id, fullName }) => [id, fullName]));
  return [
    ...state.users.map(({ id, fullName, phoneNumber, role }): TrackingWorklistPerson => {
      const applicant = state.applicants.find((item) => item.status === "APPROVED" && item.phoneNumber === phoneNumber);
      const cases = state.researchCases.filter(({ researcherId }) => researcherId === id);
      const caseIds = new Set(cases.map((item) => item.id));
      const pending = [
        ...cases.flatMap((item) => provincialStageFollowUps({
          ...item, updatedAt: item.updatedAt ?? item.createdAt ?? "",
        }).map(({ createdAt }) => createdAt)),
        ...state.evaluations.filter((item) => item.userId === id && item.status === "PENDING").map(({ createdAt }) => createdAt),
        ...state.changeRequests.filter((item) => caseIds.has(item.researchCaseId) && item.status === "PENDING").map(({ createdAt }) => createdAt),
      ];
      return {
        id, fullName, phoneNumber, role, kind: "account",
        scientificManager: names.get(applicant?.initialSupervisorId ?? "") ?? null,
        provincialManager: names.get(state.provincialManagerAssignments[id]?.managerId ?? "") ?? null,
        pendingCount: pending.length, oldestPendingAt: pending.sort()[0] || null,
        cases,
      };
    }),
    ...state.applicants.filter(({ status }) => status !== "APPROVED").map((item): TrackingWorklistPerson => {
      const pending = ["PENDING", "IN_REVIEW", "REOPEN_REQUESTED", "APPROVED_PENDING_ASSIGNMENT"].includes(item.status);
      return {
        id: item.id, fullName: item.fullName, phoneNumber: item.phoneNumber, kind: "applicant", role: null,
        scientificManager: names.get(item.initialSupervisorId ?? "") ?? null,
        provincialManager: names.get(item.createdById ?? "") ?? null,
        pendingCount: Number(pending), oldestPendingAt: pending ? item.createdAt ?? null : null,
      };
    }),
  ];
}
