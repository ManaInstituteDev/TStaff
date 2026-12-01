import type { ApplicantItem } from "../../shared/types.js";

export function needsScientificAdmissionAction(
  applicant: Pick<ApplicantItem, "status" | "initialSupervisorId">,
  supervisorId: string | undefined,
): boolean {
  return Boolean(supervisorId) && applicant.initialSupervisorId === supervisorId &&
    (applicant.status === "PENDING" || applicant.status === "REOPEN_REQUESTED" || applicant.status === "IN_REVIEW");
}
