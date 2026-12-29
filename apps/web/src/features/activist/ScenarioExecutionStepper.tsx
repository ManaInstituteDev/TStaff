import React, { useState } from "react";
import {
  SCENARIO_EXECUTION_STAGE_LABELS,
  type ScenarioExecutionDto,
  type ScenarioExecutionStageDto,
  type ScenarioExecutionStageType,
} from "@tstaff/contracts";
import {
  CheckCircle2,
  Clock,
  Download,
  FileUp,
  Lock,
  RotateCcw,
} from "../../shared/icons/index.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

const STAGE_STATUS_META: Record<
  ScenarioExecutionStageDto["status"],
  { label: string; variant: "neutral" | "info" | "warning" | "danger" | "success" }
> = {
  LOCKED: { label: "قفل (در انتظار تأیید مرحله قبل)", variant: "neutral" },
  OPEN: { label: "آمادهٔ ارسال", variant: "info" },
  SUBMITTED: { label: "در انتظار تأیید مدیران", variant: "warning" },
  REVISION_REQUIRED: { label: "نیازمند اصلاح", variant: "danger" },
  APPROVED: { label: "تأیید نهایی شده", variant: "success" },
};

const OVERALL_STATUS_META: Record<
  ScenarioExecutionDto["status"],
  { label: string; variant: "neutral" | "info" | "warning" | "danger" | "success" }
> = {
  PENDING_APPROVAL: { label: "در انتظار تأیید مدیر پیگیری", variant: "warning" },
  ACTIVE: { label: "در حال اجرا", variant: "info" },
  REJECTED: { label: "رد شده", variant: "danger" },
  COMPLETED: { label: "تکمیل‌شده", variant: "success" },
};

export const ScenarioExecutionStepper: React.FC<{
  execution: ScenarioExecutionDto;
  onUpdated: (next: ScenarioExecutionDto) => void;
  onBack: () => void;
  onNotify: Notice;
}> = ({ execution, onUpdated, onBack, onNotify }) => {
  const [selectedFiles, setSelectedFiles] = useState<
    Partial<Record<ScenarioExecutionStageType, File | null>>
  >({});
  const [selectedVisualReport, setSelectedVisualReport] = useState<File | null>(null);
  const [submittingStage, setSubmittingStage] =
    useState<ScenarioExecutionStageType | null>(null);

  const statusMeta = OVERALL_STATUS_META[execution.status];

  const downloadFile = async (fileId: string, originalName: string) => {
    try {
      await apiClient.download(`/files/${encodeURIComponent(fileId)}/download`, originalName);
    } catch (error) {
      onNotify(
        "error",
        "دانلود فایل ناموفق بود",
        error instanceof Error ? error.message : undefined,
      );
    }
  };

  const handleSubmitStage = async (stage: ScenarioExecutionStageDto) => {
    const file = selectedFiles[stage.stageType];
    if (!file) {
      onNotify("warning", "انتخاب فایل الزامی است", "ابتدا فایل مربوط به این مرحله را انتخاب کنید.");
      return;
    }
    setSubmittingStage(stage.stageType);
    try {
      const uploaded = await apiClient.upload<{ id: string }>("/files", file);
      let visualReportFileId: string | undefined;
      if (stage.stageType === "EXPERIENCE_RECORD" && selectedVisualReport) {
        const uploadedVisual = await apiClient.upload<{ id: string }>(
          "/files/visual-report",
          selectedVisualReport,
        );
        visualReportFileId = uploadedVisual.id;
      }
      const updated = await apiClient.post<ScenarioExecutionDto>(
        `/scenario-executions/${encodeURIComponent(execution.id)}/stages/${stage.stageType}/submit`,
        {
          fileId: uploaded.id,
          ...(visualReportFileId ? { visualReportFileId } : {}),
        },
      );
      setSelectedFiles((prev) => ({ ...prev, [stage.stageType]: null }));
      if (stage.stageType === "EXPERIENCE_RECORD") setSelectedVisualReport(null);
      onUpdated(updated);
      onNotify(
        "success",
        `مرحله «${SCENARIO_EXECUTION_STAGE_LABELS[stage.stageType]}» ارسال شد`,
        "پس از تأیید مدیر اجرایی و مدیر علمی، مرحلهٔ بعدی باز خواهد شد.",
      );
    } catch (error) {
      onNotify(
        "error",
        "ارسال مرحله انجام نشد",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setSubmittingStage(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onBack}>
          بازگشت به فهرست
        </Button>
        <span className="font-mono text-xs text-[#526e70]">{execution.code}</span>
      </div>

      <Card variant="elevated" className="space-y-2 border-[#355657]/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#294749]">{execution.scenarioTitle}</h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="neutral" size="sm">
              {execution.origin === "MANAGER_ASSIGNED" ? "تخصیص مدیر" : "انتخاب کنشگر"}
            </Badge>
            <Badge variant={statusMeta.variant} size="sm">
              {statusMeta.label}
            </Badge>
          </div>
        </div>
        <p className="text-sm leading-6 text-[#526e70]">{execution.scenarioSummary}</p>
        {execution.supervisorName && (
          <p className="text-xs text-[#526e70]">
            مدیر علمی: <strong className="text-[#294749]">{execution.supervisorName}</strong>
          </p>
        )}
        {execution.decisionReason && (
          <p className="rounded-xl border border-[var(--line)] bg-[#edf6f6]/70 p-2.5 text-xs text-[#294749]">
            <strong>توضیح مدیر: </strong>
            {execution.decisionReason}
          </p>
        )}
      </Card>

      {execution.status === "PENDING_APPROVAL" && (
        <Card variant="default" className="border-[#d2a332]/40 bg-[#fff8e8] text-sm text-[#7a4b07]">
          درخواست اجرای این سناریو ثبت شده است. پس از تأیید مدیر پیگیری، مراحل سه‌گانه برای شما باز خواهد شد.
        </Card>
      )}

      {execution.status === "REJECTED" && (
        <Card variant="default" className="border-[#B43A31]/30 bg-red-50 text-sm text-[#B43A31]">
          این درخواست توسط مدیر پیگیری رد شده است و مراحل آن باز نشده‌اند.
        </Card>
      )}

      <div className="space-y-3">
        {execution.stages.map((stage, index) => {
          const meta = STAGE_STATUS_META[stage.status];
          const canUpload =
            execution.status === "ACTIVE" &&
            (stage.status === "OPEN" || stage.status === "REVISION_REQUIRED");
          const currentReviews = stage.reviews.filter(
            (r) => r.submissionVersion === stage.version,
          );
          const isBusy = submittingStage === stage.stageType;

          return (
            <Card key={stage.id} variant="default" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {stage.status === "APPROVED" ? (
                    <CheckCircle2 className="h-5 w-5 text-[#087674]" />
                  ) : stage.status === "LOCKED" ? (
                    <Lock className="h-5 w-5 text-[#526e70]" />
                  ) : stage.status === "REVISION_REQUIRED" ? (
                    <RotateCcw className="h-5 w-5 text-[#B43A31]" />
                  ) : (
                    <Clock className="h-5 w-5 text-[#355657]" />
                  )}
                  <h3 className="text-sm font-bold text-[#294749]">
                    مرحله {(index + 1).toLocaleString("fa-IR")}:{" "}
                    {SCENARIO_EXECUTION_STAGE_LABELS[stage.stageType]}
                  </h3>
                </div>
                <Badge variant={meta.variant} size="sm">
                  {meta.label}
                </Badge>
              </div>

              {(stage.status === "SUBMITTED" || stage.status === "APPROVED") && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant={stage.executiveApproved ? "success" : "warning"} size="sm">
                    مدیر اجرایی: {stage.executiveApproved ? "تأیید شد" : "در انتظار تأیید"}
                  </Badge>
                  <Badge variant={stage.scientificApproved ? "success" : "warning"} size="sm">
                    مدیر علمی: {stage.scientificApproved ? "تأیید شد" : "در انتظار تأیید"}
                  </Badge>
                </div>
              )}

              {stage.file && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => void downloadFile(stage.file!.id, stage.file!.originalName)}
                  >
                    فایل ارسالی: {stage.file.originalName}
                  </Button>
                  {stage.visualReportFile && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      icon={<Download className="h-3.5 w-3.5" />}
                      onClick={() =>
                        void downloadFile(
                          stage.visualReportFile!.id,
                          stage.visualReportFile!.originalName,
                        )
                      }
                    >
                      گزارش تصویری: {stage.visualReportFile.originalName}
                    </Button>
                  )}
                </div>
              )}

              {currentReviews.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[var(--line)] bg-[#f9fcfc] p-2.5 text-xs">
                  {currentReviews.map((rev) => (
                    <div key={rev.id} className="space-y-0.5">
                      <span className="font-bold text-[#294749]">
                        {rev.reviewerRole === "EXECUTIVE_DIRECTOR" ? "مدیر اجرایی" : "مدیر علمی"}
                        {rev.reviewerName ? ` (${rev.reviewerName})` : ""}:{" "}
                      </span>
                      <span
                        className={
                          rev.decision === "APPROVED" ? "text-[#087674]" : "text-[#B43A31]"
                        }
                      >
                        {rev.decision === "APPROVED" ? "تأیید" : "نیازمند اصلاح"}
                      </span>
                      {rev.reason && <p className="text-[#526e70]">{rev.reason}</p>}
                    </div>
                  ))}
                </div>
              )}

              {canUpload && (
                <div className="space-y-3 rounded-xl border border-[#355657]/15 bg-[#edf6f6]/50 p-3">
                  <label className="block text-xs font-bold text-[#294749]">
                    آپلود فایل (PDF یا DOCX)
                    <input
                      type="file"
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={(e) =>
                        setSelectedFiles((prev) => ({
                          ...prev,
                          [stage.stageType]: e.target.files?.[0] ?? null,
                        }))
                      }
                      className="mt-1.5 block w-full rounded-lg border border-[var(--line)] bg-white p-2 text-xs font-normal"
                    />
                  </label>

                  {stage.stageType === "EXPERIENCE_RECORD" && (
                    <>
                      <label className="block text-xs font-bold text-[#294749]">
                        آپلود گزارش تصویری (PNG / JPG / WEBP / PDF / DOCX)
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,.pdf,.docx,image/png,image/jpeg,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                          onChange={(e) => setSelectedVisualReport(e.target.files?.[0] ?? null)}
                          className="mt-1.5 block w-full rounded-lg border border-[var(--line)] bg-white p-2 text-xs font-normal"
                        />
                      </label>
                      <div className="rounded-xl border border-dashed border-[#355657]/30 bg-white/80 p-3 text-xs text-[#526e70]">
                        <strong className="block text-[#294749]">سؤالات ثبت تجربه</strong>
                        <p className="mt-1">
                          فهرست سؤالات ثبت تجربه پس از نهایی شدن به این بخش اضافه خواهد شد.
                        </p>
                      </div>
                    </>
                  )}

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      icon={<FileUp className="h-4 w-4" />}
                      loading={isBusy}
                      disabled={!selectedFiles[stage.stageType]}
                      onClick={() => void handleSubmitStage(stage)}
                    >
                      {stage.status === "REVISION_REQUIRED"
                        ? "ارسال مجدد برای بررسی"
                        : "ارسال برای تأیید مدیران"}
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
};
