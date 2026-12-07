import { provincialStageFollowUps, summarizePendingWork, type TrackingWorklistPerson } from "@tstaff/contracts";
import { readDemoState, requireDemoSession } from "./demo-store.js";

export function getDemoTrackingWorklist(overdueAsOf?: number): TrackingWorklistPerson[] {
  const state = readDemoState();
  if (!["TRACKING_DIRECTOR", "EXECUTIVE_DIRECTOR"].includes(requireDemoSession(state).role)) {
    throw new Error("کارتابل شبکه برای مدیر پیگیری در دسترس است.");
  }
  if (overdueAsOf !== undefined && requireDemoSession(state).role !== "EXECUTIVE_DIRECTOR") {
    throw new Error("دسترسی به کارتابل اجرایی مجاز نیست.");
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
        }).filter(({ status }) => overdueAsOf === undefined || status === "SUBMITTED").map(({ createdAt }) => createdAt)),
        ...state.evaluations.filter((item) => item.userId === id && item.status === "PENDING").map(({ createdAt }) => createdAt),
        ...state.changeRequests.filter((item) => caseIds.has(item.researchCaseId) && item.status === "PENDING").map(({ createdAt }) => createdAt),
      ];
      return {
        id, fullName, phoneNumber, role, kind: "account",
        scientificManager: names.get(applicant?.initialSupervisorId ?? "") ?? null,
        provincialManager: names.get(state.provincialManagerAssignments[id]?.managerId ?? "") ?? null,
        ...summarizePendingWork(pending, overdueAsOf),
        cases,
      };
    }),
    ...state.applicants.filter(({ status }) => status !== "APPROVED").map((item): TrackingWorklistPerson => {
      const pending = ["PENDING", "IN_REVIEW", "REOPEN_REQUESTED", "APPROVED_PENDING_ASSIGNMENT"].includes(item.status);
      return {
        id: item.id, fullName: item.fullName, phoneNumber: item.phoneNumber, kind: "applicant", role: null,
        scientificManager: names.get(item.initialSupervisorId ?? "") ?? null,
        provincialManager: names.get(item.createdById ?? "") ?? null,
        ...summarizePendingWork(pending ? [(overdueAsOf === undefined ? item.createdAt : item.updatedAt ?? item.createdAt) ?? ""] : [], overdueAsOf),
      };
    }),
  ].filter((row) => overdueAsOf === undefined || row.pendingCount > 0);
}
