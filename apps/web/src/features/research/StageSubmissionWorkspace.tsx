import {
  submitDemoStageReport,
  uploadDemoStageFeedback,
} from "../demo/demo-store.js";
import { isDemoMode } from "../demo/demo-mode.js";
import React, { useCallback, useEffect, useState } from "react";
import type { StageStatus } from "@tstaff/contracts";
import { ChevronDown, MessageSquare } from "lucide-react";
import { apiClient } from "../../shared/api-client.js";
import { useUnsavedChanges } from "../../shared/useUnsavedChanges.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { UnsavedChangesDialog } from "../../shared/ui/UnsavedChangesDialog.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";
import { ResearchStatus } from "./ResearchList.js";
import { researchStageStatus } from "./research-presentation.js";

interface StageSubmission {
  id: string;
  version: number;
  content: string;
  fileName?: string;
  storedObjectId?: string | null;
  status: string;
  submittedAt: string;
  decisions?: {
    id: string;
    decision: string;
    reason: string;
    decidedAt: string;
    feedbackFileId?: string | null;
  }[];
}

interface UploadResponse {
  id: string;
  originalName: string;
  scanStatus: "AVAILABLE" | "QUARANTINED" | "REJECTED";
}

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

export const StageSubmissionWorkspace: React.FC<{
  stageStatus: StageStatus;
  caseVersion: number;
  stageId: string;
  stageType: "EXPLANATION" | "PRESCRIPTION";
  canEdit: boolean;
  canReview: boolean;
  onWorkflowChanged: () => Promise<void>;
  onNotify: Notice;
}> = ({
  stageStatus,
  caseVersion,
  stageId,
  stageType,
  canEdit,
  canReview,
  onWorkflowChanged,
  onNotify,
}) => {
  const confirm = useConfirm();
  const [items, setItems] = useState<StageSubmission[]>([]);
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploaded, setUploaded] = useState<UploadResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewReason, setReviewReason] = useState("");
  const [feedbackFile, setFeedbackFile] = useState<File | null>(null);

  const blocker = useUnsavedChanges(
    !busy &&
      ((canEdit && (!!content.trim() || !!file || !!uploaded)) ||
        (canReview && (!!reviewReason.trim() || !!feedbackFile))),
  );
  const label = stageType === "EXPLANATION" ? "تبیین مسئله" : "تجویز راهکار";

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems(
        await apiClient.get<StageSubmission[]>(
          `/stages/${stageId}/submissions`,
        ),
      );
    } catch (error) {
      setItems([]);
      setLoadError(
        error instanceof Error
          ? error.message
          : "تاریخچهٔ ارسال‌ها بارگذاری نشد.",
      );
    } finally {
      setLoading(false);
    }
  }, [stageId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!content.trim() || (!file && !uploaded)) return;
    setBusy(true);
    try {
      if (isDemoMode()) {
        await submitDemoStageReport(
          stageId,
          { content: content.trim(), expectedVersion: caseVersion },
          file!,
        );
      } else {
        const fileInfo =
          uploaded ?? (await apiClient.upload<UploadResponse>("/files", file!));
        setUploaded(fileInfo);
        if (fileInfo.scanStatus !== "AVAILABLE") {
          onNotify(
            "warning",
            "فایل در قرنطینه است",
            "پس از پایان اسکن امنیتی، فرم را دوباره ارسال کنید.",
          );
          return;
        }
        await apiClient.post(`/stages/${stageId}/submissions`, {
          content: content.trim(),
          fileId: fileInfo.id,
          expectedVersion: caseVersion,
        });
      }
      setContent("");
      setFile(null);
      setUploaded(null);
      onNotify(
        "success",
        "گزارش برای مدیر علمی ارسال شد",
        "نسخه جدید ثبت و به کارتابل مدیران علمی منتسب منتقل شد.",
      );
      await load();
      await onWorkflowChanged();
    } catch (error) {
      onNotify(
        "error",
        "ارسال گزارش انجام نشد",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const review = async (decision: "APPROVED" | "CHANGES_REQUESTED") => {
    if (!latest || reviewReason.trim().length < 5) return;
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید گزارش مرحله" : "درخواست اصلاح گزارش",
      message:
        decision === "APPROVED"
          ? "آیا از تأیید این نسخه از گزارش مرحله مطمئن هستید؟"
          : "آیا از ثبت درخواست اصلاح برای این نسخه از گزارش مطمئن هستید؟",
      variant: decision === "CHANGES_REQUESTED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      let feedbackFileId: string | undefined;
      if (feedbackFile) {
        const uploadedFile = isDemoMode()
          ? await uploadDemoStageFeedback(feedbackFile)
          : await apiClient.upload<UploadResponse>("/files", feedbackFile);
        if (uploadedFile.scanStatus !== "AVAILABLE") {
          onNotify(
            "warning",
            "فایل در قرنطینه است",
            "پس از پایان اسکن امنیتی، درخواست را دوباره ثبت کنید.",
          );
          return;
        }
        feedbackFileId = uploadedFile.id;
      }
      await apiClient.post(`/submissions/${latest.id}/review`, {
        decision,
        reason: reviewReason.trim(),
        ...(feedbackFileId ? { feedbackFileId } : {}),
        expectedVersion: latest.version,
        caseVersion,
        idempotencyKey: crypto.randomUUID(),
      });
      setReviewReason("");
      setFeedbackFile(null);
      onNotify(
        "success",
        decision === "APPROVED" ? "مرحله تأیید شد" : "درخواست اصلاح ثبت شد",
        "بازخورد و پیوست در تاریخچهٔ مرحله ذخیره شد.",
      );
      await load();
      await onWorkflowChanged();
    } catch (error) {
      onNotify(
        "error",
        "ثبت بازخورد انجام نشد",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const retryScan = async () => {
    if (!uploaded) return;
    setBusy(true);
    try {
      const result = await apiClient.post<UploadResponse>(
        `/files/${uploaded.id}/rescan`,
      );
      setUploaded(result);
      onNotify(
        result.scanStatus === "AVAILABLE" ? "success" : "warning",
        result.scanStatus === "AVAILABLE"
          ? "اسکن فایل تأیید شد"
          : "فایل هنوز در قرنطینه است",
      );
    } catch (error) {
      onNotify(
        "error",
        "اسکن دوباره انجام نشد",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const ordered = [...items].sort((a, b) => b.version - a.version);
  const latest = ordered[0];
  const latestDecisions = [...(latest?.decisions ?? [])].sort((a, b) =>
    b.decidedAt.localeCompare(a.decidedAt),
  );
  const feedback = latestDecisions[0];
  const isRevision =
    stageStatus === "REVISION_REQUESTED" || stageStatus === "REVIEW_REQUIRED";
  const olderSubmissions = ordered.slice(1);
  const statuses: Record<string, string> = {
    APPROVED: "تأییدشده",
    SUBMITTED: "در انتظار بازبینی",
    UNDER_REVIEW: "در انتظار بررسی",
    REVISION_REQUIRED: "برگشت برای اصلاح",
    REVISION_REQUESTED: "نیازمند اصلاح",
    CHANGES_REQUESTED: "برگشت برای اصلاح",
    REVIEW_REQUIRED: "نیازمند بازبینی",
    REJECTED: "ردشده",
    PENDING: "شروع‌نشده",
    IN_PROGRESS: "در حال تکمیل",
    DRAFT: "پیش‌نویس",
  };
  const download = (
    endpoint: string,
    buttonLabel: string,
    filename: string,
  ) => (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => {
        void apiClient
          .download(endpoint, filename)
          .catch((error: unknown) =>
            onNotify(
              "error",
              "دریافت فایل انجام نشد",
              error instanceof Error ? error.message : undefined,
            ),
          );
      }}
    >
      {buttonLabel}
    </Button>
  );
  const submissionFile = (item: StageSubmission) =>
    item.storedObjectId
      ? download(`/files/${item.storedObjectId}/download`, "دریافت فایل", label)
      : isDemoMode() && (item.fileName || item.id.startsWith("87000000-"))
        ? download(
            `/stages/${stageId}/submissions/${item.id}/sample-download`,
            "دریافت فایل",
            item.fileName ?? `${label}.docx`,
          )
        : null;
  const decisionFile = (id?: string | null) =>
    id
      ? download(
          `/files/${id}/download`,
          "دریافت فایل اصلاحی مدیر علمی",
          "فایل اصلاحی",
        )
      : null;

  const editForm = (
    <Card variant="default">
      <form onSubmit={submit} className="space-y-3 text-right">
        <label className="block text-xs font-medium text-[#162F48]">
          ملاحظات کارورز
          <textarea
            required
            minLength={5}
            rows={4}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
            placeholder="ملاحظات مربوط به فایل و تغییرات این ارسال را بنویسید..."
          />
        </label>
        <label className="block text-xs font-medium text-[#162F48]">
          فایل سند (پی‌دی‌اف یا ورد)
          <input
            type="file"
            required={!uploaded}
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setUploaded(null);
            }}
            className="mt-2 block w-full text-xs text-[#162F48] file:ml-3 file:rounded-xl file:border-0 file:bg-[#087674] file:px-3 file:py-2 file:text-[#FFFFFF]"
          />
        </label>
        {uploaded?.scanStatus === "QUARANTINED" && (
          <div className="flex items-center justify-between rounded-xl border border-[#B43A31]/30 bg-[#B43A31]/10 p-2.5 text-xs text-[#B83B2B]">
            <span>فایل تا تکمیل اسکن امنیتی قرنطینه است.</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={busy}
              onClick={() => void retryScan()}
            >
              بررسی دوباره
            </Button>
          </div>
        )}
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={busy}>
            {stageStatus === "APPROVED"
              ? "ارسال فایل جدید برای بررسی"
              : "ارسال برای بررسی"}
          </Button>
        </div>
      </form>
    </Card>
  );

  return (
    <div className="space-y-3 sm:space-y-5">
      <UnsavedChangesDialog blocker={blocker} />
      {loading ? (
        <LoadingState message="در حال دریافت ارسال‌ها..." />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void load()} />
      ) : latest ? (
        <Card variant="default" className="maktab-stage-report">
          <header className="maktab-stage-heading">
            <h2>{label}</h2>
            <span>نسخهٔ {latest.version.toLocaleString("fa-IR")}</span>
            <ResearchStatus status={researchStageStatus[stageStatus]} />
          </header>
          <section
            className="maktab-stage-report__feedback"
            data-attention={isRevision || undefined}
          >
            <h3>
              <MessageSquare size={18} aria-hidden="true" /> بازخورد مدیر علمی
            </h3>
            {feedback ? (
              <>
                <p className="whitespace-pre-wrap">{feedback.reason}</p>
                <p className="maktab-stage-report__date">
                  {statuses[feedback.decision] ?? "بررسی"} ·{" "}
                  <time dateTime={feedback.decidedAt}>
                    {new Date(feedback.decidedAt).toLocaleString("fa-IR")}
                  </time>
                </p>
                {decisionFile(feedback.feedbackFileId)}
              </>
            ) : (
              <p>هنوز بازخوردی ثبت نشده است.</p>
            )}
          </section>
          <details
            className="maktab-stage-report__disclosure"
            open={!feedback || undefined}
          >
            <summary>
              ملاحظات و فایل کارورز <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <div className="space-y-2 pb-2">
              <p className="maktab-stage-report__date">
                آخرین ارسال ·{" "}
                <time dateTime={latest.submittedAt}>
                  {new Date(latest.submittedAt).toLocaleString("fa-IR")}
                </time>
              </p>
              <p className="whitespace-pre-wrap">{latest.content}</p>
              {submissionFile(latest)}
            </div>
          </details>
          {(latestDecisions.length > 1 || olderSubmissions.length > 0) && (
            <details className="maktab-stage-report__disclosure">
              <summary>
                نسخه‌ها و بازخوردهای پیشین{" "}
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <ol className="mt-2 space-y-3">
                {latestDecisions.slice(1).map((entry) => (
                  <li
                    key={entry.id}
                    className="space-y-1 border-t pt-2 text-sm"
                  >
                    <p className="font-semibold">
                      {statuses[entry.decision] ?? "بررسی"} ·{" "}
                      {new Date(entry.decidedAt).toLocaleString("fa-IR")}
                    </p>
                    <p className="whitespace-pre-wrap">{entry.reason}</p>
                    {decisionFile(entry.feedbackFileId)}
                  </li>
                ))}
                {olderSubmissions.map((item) => (
                  <li key={item.id} className="space-y-2 border-t pt-3 text-sm">
                    <p>
                      نسخهٔ {item.version.toLocaleString("fa-IR")} ·{" "}
                      {new Date(item.submittedAt).toLocaleString("fa-IR")}
                    </p>
                    <p className="whitespace-pre-wrap">{item.content}</p>
                    {submissionFile(item)}
                    {[...(item.decisions ?? [])]
                      .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt))
                      .map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-xl bg-[#EAF3FA]/60 p-3"
                        >
                          <p className="font-semibold">
                            {statuses[entry.decision] ?? "بررسی"} ·{" "}
                            {new Date(entry.decidedAt).toLocaleString("fa-IR")}
                          </p>
                          <p className="whitespace-pre-wrap">{entry.reason}</p>
                          {decisionFile(entry.feedbackFileId)}
                        </div>
                      ))}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </Card>
      ) : (
        <Card variant="default" className="maktab-stage-report">
          <header className="maktab-stage-heading">
            <h2>{label}</h2>
            <ResearchStatus status={researchStageStatus[stageStatus]} />
          </header>
          <p>هنوز گزارشی در این مرحله ثبت نشده است.</p>
        </Card>
      )}

      {canEdit &&
        (latest && isRevision ? (
          <details className="maktab-stage-edit">
            <summary>
              اصلاح نسخه <ChevronDown size={18} aria-hidden="true" />
            </summary>
            {editForm}
          </details>
        ) : (
          editForm
        ))}

      {canReview &&
        latest?.status === "SUBMITTED" &&
        stageStatus === "SUBMITTED" && (
          <Card variant="default">
            <form
              onSubmit={(event) => event.preventDefault()}
              className="space-y-3 text-right"
            >
              <h2 className="font-bold">بازخورد مدیر علمی · {label}</h2>
              <label className="block text-xs font-medium text-[#162F48]">
                توضیحات بازخورد
                <textarea
                  required
                  minLength={5}
                  maxLength={2000}
                  rows={4}
                  value={reviewReason}
                  onChange={(event) => setReviewReason(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
                  placeholder="نکات اصلاحی یا توضیح تأیید را بنویسید..."
                />
              </label>
              <label className="block text-xs font-medium text-[#162F48]">
                پیوست راهنما (اختیاری، PDF یا Word)
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(event) =>
                    setFeedbackFile(event.target.files?.[0] ?? null)
                  }
                  className="mt-2 block w-full text-xs text-[#162F48] file:ml-3 file:rounded-xl file:border-0 file:bg-[#087674] file:px-3 file:py-2 file:text-[#FFFFFF]"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  loading={busy}
                  disabled={reviewReason.trim().length < 5}
                  onClick={() => void review("CHANGES_REQUESTED")}
                >
                  درخواست اصلاح
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  loading={busy}
                  disabled={reviewReason.trim().length < 5}
                  onClick={() => void review("APPROVED")}
                >
                  تأیید مرحله
                </Button>
              </div>
            </form>
          </Card>
        )}
    </div>
  );
};
