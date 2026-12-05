import type { ProvincialDashboardRequest, ProvincialDirectoryCase } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import type { ApplicantItem } from "../../shared/types.js";
import type { WorkspaceListPerson } from "./SupervisorWorkspaceView.js";

type ProvincialApplicant = ApplicantItem & {
  accountStage?: WorkspaceListPerson["stage"] | null;
  cases?: ProvincialDirectoryCase[];
};

export function provincialProfilePath(id: string) {
  return `/admissions/people/${encodeURIComponent(id)}`;
}

export async function loadProvincialWorkspace() {
  const [applicants, requests] = await Promise.all([
    apiClient.get<ProvincialApplicant[]>("/reporting/provincial-people"),
    apiClient.get<ProvincialDashboardRequest[]>("/reporting/provincial-requests"),
  ]);
  const pending = new Map<string, ProvincialDashboardRequest[]>();
  for (const request of requests) {
    if (request.status === "APPROVED" || request.status === "REJECTED") continue;
    const matches = pending.get(request.applicantId) ?? [];
    matches.push(request);
    pending.set(request.applicantId, matches);
  }
  const users = applicants.flatMap(({ id, fullName, phoneNumber, accountStage, cases }) => {
    if (!accountStage) return [];
    const followUps = pending.get(id) ?? [];
    return [{
      id, fullName, phoneNumber, stage: accountStage, cases: cases ?? [],
      pendingCount: followUps.length,
      oldestPendingAt: followUps.map(({ createdAt }) => createdAt).sort()[0] ?? null,
    }];
  });
  users.sort((left, right) =>
    Number(right.pendingCount > 0) - Number(left.pendingCount > 0) ||
    (left.oldestPendingAt ?? "9999").localeCompare(right.oldestPendingAt ?? "9999"),
  );
  return { users, applicants };
}

export async function loadProvincialPeople() {
  return (await loadProvincialWorkspace()).users;
}
