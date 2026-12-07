import type { ApplicantStatus } from "@tstaff/contracts";

export function needsAdmissionAction(status: ApplicantStatus): boolean {
  return ["PENDING", "IN_REVIEW", "REOPEN_REQUESTED", "APPROVED_PENDING_ASSIGNMENT"].includes(status);
}
