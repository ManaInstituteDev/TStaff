import type { StageStatus, StageType } from "@tstaff/contracts";

export const researchStages: readonly {
  type: StageType;
  label: string;
  shortLabel: string;
}[] = [
  { type: "SOURCES", label: "مصاحبه", shortLabel: "منابع" },
  { type: "EXPLANATION", label: "تبیین مسئله", shortLabel: "تبیین" },
  { type: "PRESCRIPTION", label: "تجویز راهکار", shortLabel: "تجویز" },
  { type: "SCENARIO", label: "سناریونویسی", shortLabel: "سناریو" },
];

export const researchStageStatus = {
  PENDING: { label: "شروع‌نشده", tone: "neutral" },
  IN_PROGRESS: { label: "در حال انجام", tone: "info" },
  SUBMITTED: { label: "در انتظار بررسی", tone: "warning" },
  REVIEW_REQUIRED: { label: "نیازمند بازبینی", tone: "warning" },
  REVISION_REQUESTED: { label: "نیازمند اصلاح", tone: "warning" },
  APPROVED: { label: "تأییدشده", tone: "success" },
} as const satisfies Record<StageStatus, { label: string; tone: string }>;

export const researchCaseStates = {
  active: { label: "در جریان", tone: "info" },
  waiting: { label: "نیازمند اقدام", tone: "warning" },
  completed: { label: "تکمیل‌شده", tone: "success" },
  suspended: { label: "تعلیق‌شده", tone: "danger" },
  archived: { label: "بایگانی‌شده", tone: "neutral" },
} as const;

type ResearchStageSummary = { stageType: StageType; status: StageStatus };
type ResearchSummary = {
  status: string;
  stages: readonly ResearchStageSummary[];
};

export function orderedResearchStages<T extends ResearchStageSummary>(
  stages: readonly T[],
) {
  return researchStages.flatMap((definition) => {
    const stage = stages.find(({ stageType }) => stageType === definition.type);
    return stage ? [{ ...definition, stage }] : [];
  });
}

export function currentResearchStage(stages: readonly ResearchStageSummary[]) {
  const ordered = orderedResearchStages(stages);
  return (
    ordered.find(
      ({ stage }) => stage.status !== "APPROVED" && stage.status !== "PENDING",
    ) ??
    ordered.find(({ stage }) => stage.status === "PENDING") ??
    ordered.at(-1)
  );
}

export function researchCaseState(
  item: ResearchSummary,
): keyof typeof researchCaseStates {
  if (item.status === "COMPLETED") return "completed";
  if (item.status === "SUSPENDED") return "suspended";
  if (item.status === "ARCHIVED") return "archived";
  return item.stages.some(
    ({ status }) =>
      status === "SUBMITTED" ||
      status === "REVIEW_REQUIRED" ||
      status === "REVISION_REQUESTED",
  )
    ? "waiting"
    : "active";
}

export function researchDisplayStatus(
  item: ResearchSummary,
  stage: ResearchStageSummary | undefined,
) {
  const state = researchCaseState(item);
  if (state === "completed" || state === "suspended" || state === "archived") {
    return researchCaseStates[state];
  }
  return stage ? researchStageStatus[stage.status] : researchCaseStates[state];
}
