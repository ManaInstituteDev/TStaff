import {
  SCENARIO_EXECUTION_STAGE_LABELS,
  SCENARIO_EXECUTION_STAGE_ORDER,
  type ScenarioExecutionStageStatus,
} from "@tstaff/contracts";

const statusLabel: Record<ScenarioExecutionStageStatus, string> = {
  LOCKED: "قفل",
  OPEN: "در حال انجام",
  SUBMITTED: "در انتظار تأیید",
  REVISION_REQUIRED: "نیازمند اصلاح",
  APPROVED: "تأییدشده",
};

const statusColor: Record<ScenarioExecutionStageStatus, string> = {
  LOCKED: "bg-[#a0a9ad]",
  OPEN: "bg-[#a0a9ad]",
  SUBMITTED: "bg-[#d3a12b]",
  REVISION_REQUIRED: "bg-[#ba511d]",
  APPROVED: "bg-[#368253]",
};

export function ScenarioStageProgress({
  stages,
  className = "",
}: {
  stages?: readonly { stageType: string; status: string }[];
  className?: string;
}) {
  return (
    <span
      role="list"
      aria-label="پیشرفت مراحل سناریو"
      className={`inline-grid grid-cols-3 gap-1.5 ${className}`}
    >
      {SCENARIO_EXECUTION_STAGE_ORDER.map((type) => {
        const rawStatus = stages?.find((stage) => stage.stageType === type)?.status;
        const status =
          rawStatus && rawStatus in statusColor
            ? (rawStatus as ScenarioExecutionStageStatus)
            : "LOCKED";
        const description = `${SCENARIO_EXECUTION_STAGE_LABELS[type]}: ${statusLabel[status]}`;
        return (
          <span
            key={type}
            role="listitem"
            title={description}
            className={`h-1.5 rounded-full ${statusColor[status]}`}
          >
            <span className="sr-only">{description}</span>
          </span>
        );
      })}
    </span>
  );
}
