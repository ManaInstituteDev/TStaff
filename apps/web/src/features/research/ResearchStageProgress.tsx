import type { StageStatus, StageType } from "@tstaff/contracts";

const stageOrder: Array<{ type: StageType; label: string }> = [
  { type: "SOURCES", label: "مصاحبه" },
  { type: "EXPLANATION", label: "تبیین مسئله" },
  { type: "PRESCRIPTION", label: "تجویز راهکار" },
  { type: "SCENARIO", label: "سناریونویسی" },
];

const statusLabel: Record<StageStatus, string> = {
  PENDING: "انجام نشده",
  IN_PROGRESS: "در حال انجام",
  SUBMITTED: "در انتظار بازبینی",
  REVIEW_REQUIRED: "نیازمند بررسی",
  REVISION_REQUESTED: "نیازمند بررسی",
  APPROVED: "تأییدشده",
};

const statusColor: Record<StageStatus, string> = {
  PENDING: "bg-[#a0a9ad]",
  IN_PROGRESS: "bg-[#a0a9ad]",
  SUBMITTED: "bg-[#d3a12b]",
  REVIEW_REQUIRED: "bg-[#ba511d]",
  REVISION_REQUESTED: "bg-[#ba511d]",
  APPROVED: "bg-[#368253]",
};

export function ResearchStageProgress({ stages, className = "" }: {
  stages?: readonly { stageType: string; status: string }[];
  className?: string;
}) {
  return (
    <span role="list" aria-label="پیشرفت مراحل پژوهش" className={`inline-grid grid-cols-4 gap-1.5 ${className}`}>
      {stageOrder.map(({ type, label }) => {
        const rawStatus = stages?.find((stage) => stage.stageType === type)?.status;
        const status = rawStatus && rawStatus in statusColor ? rawStatus as StageStatus : "PENDING";
        const description = `${label}: ${statusLabel[status]}`;
        return (
          <span key={type} role="listitem" title={description} data-status={status} className={`h-1.5 rounded-full ${statusColor[status]}`}>
            <span className="sr-only">{description}</span>
          </span>
        );
      })}
    </span>
  );
}
