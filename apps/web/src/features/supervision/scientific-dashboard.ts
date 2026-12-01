import type {
  ResearchCaseSnapshot,
  SupervisorWorkspaceUser,
} from "@tstaff/contracts";
import type { ApplicantItem } from "../../shared/types.js";
import { needsScientificAdmissionAction } from "../applicants/admissions-priority.js";

const people = [
  { stage: "INTERN", label: "کارورز" },
  { stage: "APPRENTICE", label: "کارآموز" },
] as const;
const researchStatuses = [
  { key: "review", label: "نیازمند داوری", color: "var(--figma-gold)" },
  { key: "completed", label: "تکمیل‌شده", color: "var(--figma-blue)" },
  { key: "inactive", label: "تعلیق یا بایگانی", color: "var(--figma-teal)" },
  { key: "ongoing", label: "در حال پیشرفت", color: "var(--figma-sidebar)" },
] as const;

export const dashboardNumber = new Intl.NumberFormat("fa-IR");
const followUpDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  year: "2-digit",
  month: "2-digit",
  day: "2-digit",
});

export function formatDashboardFollowUp(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : followUpDate.format(date);
}

function researchStatus(project: ResearchCaseSnapshot) {
  if (project.status === "COMPLETED") return "completed";
  if (project.status === "SUSPENDED" || project.status === "ARCHIVED")
    return "inactive";
  return project.stages.some((stage) => stage.status === "SUBMITTED")
    ? "review"
    : "ongoing";
}

export function summarizeScientificDashboard(
  users: SupervisorWorkspaceUser[],
  applicants: ApplicantItem[],
  supervisorId: string,
) {
  const admissions = applicants.filter(
    (item) => needsScientificAdmissionAction(item, supervisorId),
  );
  const pendingUsers = users.filter((user) => user.pendingCount > 0);
  const projects = new Map(
    users
      .flatMap((user) => user.cases)
      .filter((project) => project.canReview)
      .map((project) => [project.id, researchStatus(project)]),
  );
  const statuses = [...projects.values()];

  return {
    rows: [
      ...admissions.map((item) => ({
        to: `/admissions/${encodeURIComponent(item.id)}`,
        name: item.fullName,
        phoneNumber: item.phoneNumber,
        group: "پذیرش علمی",
        count: 1,
        date: item.createdAt,
      })),
      ...pendingUsers.map((user) => ({
        to: `/supervision/users/${encodeURIComponent(user.id)}`,
        name: user.fullName,
        phoneNumber: user.phoneNumber,
        group: user.stage === "INTERN" ? "کارورز" : "کارآموز",
        count: user.pendingCount,
        date: user.oldestPendingAt,
      })),
    ],
    research: researchStatuses.map((status) => ({
      ...status,
      count: statuses.filter((key) => key === status.key).length,
    })),
    researchTotal: projects.size,
    groups: [
      ...people.map(({ stage, label }) => ({
        label,
        total: users.filter((user) => user.stage === stage).length,
        pending: pendingUsers.filter((user) => user.stage === stage).length,
      })),
      {
        label: "پذیرش علمی",
        total: admissions.length,
        pending: admissions.length,
      },
    ],
  };
}

export type ScientificDashboardData = ReturnType<
  typeof summarizeScientificDashboard
>;
