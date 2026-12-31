import type {
  ProvincialDirectoryCase,
} from "@tstaff/contracts";
import type { ApplicantItem } from "../../shared/types.js";

const people = [
  { stage: "INTERN", label: "کارورز" },
  { stage: "APPRENTICE", label: "کارآموز" },
] as const;
const researchStages = [
  { key: "SOURCES", label: "مصاحبه", color: "var(--figma-gold)" },
  { key: "EXPLANATION", label: "تبیین مسئله", color: "var(--figma-teal)" },
  { key: "PRESCRIPTION", label: "تجویز راهکار", color: "var(--figma-blue)" },
  { key: "SCENARIO", label: "سناریونویسی", color: "var(--figma-sidebar)" },
] as const;
const activeStageStatuses = new Set([
  "IN_PROGRESS",
  "SUBMITTED",
  "REVIEW_REQUIRED",
  "REVISION_REQUESTED",
]);

export const dashboardNumber = new Intl.NumberFormat("fa-IR");

type ScientificDashboardRow = {
  to: string;
  name: string;
  phoneNumber: string;
  group: string;
  count: number;
  date: string | null | undefined;
  reviewStage?: string;
};

export function paginateDashboardRows<T>(
  rows: T[],
  requestedPage: number,
  pageSize = 10,
) {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(
    Math.max(1, Math.floor(requestedPage) || 1),
    totalPages,
  );
  const start = (page - 1) * pageSize;
  return { page, totalPages, rows: rows.slice(start, start + pageSize) };
}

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

function currentResearchStage(project: ProvincialDirectoryCase) {
  if (["COMPLETED", "SUSPENDED", "ARCHIVED"].includes(project.status))
    return null;
  const stage =
    researchStages.find(({ key }) =>
      project.stages.some(
        (item) =>
          item.stageType === key && activeStageStatuses.has(item.status),
      ),
    ) ??
    researchStages.find(({ key }) =>
      project.stages.some(
        (item) => item.stageType === key && item.status !== "APPROVED",
      ),
    );
  return stage?.key ?? null;
}

export function summarizeScientificDashboard(
  users: {
    id: string;
    fullName: string;
    phoneNumber: string;
    stage: string;
    pendingCount: number;
    oldestPendingAt: string | null;
    cases: (Omit<ProvincialDirectoryCase, "stages"> & {
      canReview?: boolean;
      stages: (ProvincialDirectoryCase["stages"][number] & { updatedAt?: string })[];
    })[];
  }[],
  applicants: ApplicantItem[],
  provincial = false,
) {
  const admissions = provincial ? applicants.filter((item) =>
    item.status === "IN_REVIEW" || item.status === "REOPEN_REQUESTED"
  ) : [];
  const pendingUsers = users.filter((user) => user.pendingCount > 0);
  const projects = new Map(
    users
      .flatMap((user) => user.cases)
      .filter((project) => provincial || project.canReview)
      .map((project) => [project.id, currentResearchStage(project)]),
  );
  const activeProjects = [...projects.values()].filter(
    (stage): stage is NonNullable<typeof stage> => stage !== null,
  );

  const userAction = (user: (typeof users)[number]) => {
    const memberId = encodeURIComponent(user.id);
    if (provincial) return { to: `/admissions/people/${memberId}` };
    const actionable = user.cases
      .filter((project) => project.canReview && !["SUSPENDED", "ARCHIVED"].includes(project.status))
      .flatMap((project) => project.stages
        .filter((stage) => stage.status === "SUBMITTED")
        .map((stage) => ({ project, stage })))
      .sort((left, right) => (left.stage.updatedAt ?? "9999").localeCompare(right.stage.updatedAt ?? "9999"))[0];
    return actionable
      ? {
          to: `/projects/${encodeURIComponent(actionable.project.id)}/stages/${actionable.stage.stageType}?researcherId=${memberId}`,
          reviewStage: actionable.stage.stageType,
        }
      : { to: `/supervision/users/${memberId}` };
  };

  const rows: ScientificDashboardRow[] = [
    ...admissions.map((item) => ({
      to: `/admissions/people/${encodeURIComponent(item.id)}`,
      name: item.fullName,
      phoneNumber: item.phoneNumber,
      group: "پذیرش علمی",
      count: 1,
      date: item.createdAt,
    })),
    ...pendingUsers.map((user) => ({
      ...userAction(user),
      name: user.fullName,
      phoneNumber: user.phoneNumber,
      group: user.stage === "INTERN" ? "کارورز" : "کارآموز",
      count: user.pendingCount,
      date: user.oldestPendingAt,
    })),
  ];

  return {
    rows,
    research: researchStages.map((stage) => ({
      ...stage,
      count: activeProjects.filter((key) => key === stage.key).length,
    })),
    researchTotal: activeProjects.length,
    groups: [
      ...people.map(({ stage, label }) => ({
        label,
        total: users.filter((user) => user.stage === stage).length,
        pending: pendingUsers.filter((user) => user.stage === stage).length,
      })),
      ...(provincial ? [{ label: "پذیرش علمی", total: admissions.length, pending: admissions.length }] : []),
    ],
  };
}

export type ScientificDashboardData = ReturnType<
  typeof summarizeScientificDashboard
>;
