import { RecordedAt } from "../../shared/ui/RecordedAt.js";
import React, { useCallback, useEffect, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { ChevronLeft, FolderGit2, Plus, RotateCcw, Search } from "../../shared/icons/index.js";
import type {
  ResearchChangeRequestDto,
  StageStatus,
  StageType,
} from "@tstaff/contracts";
import { ApiError, apiClient } from "../../shared/api-client.js";
import { useAuth } from "../../features/auth/AuthContext.js";
import type { ResearchCaseItem } from "../../shared/types.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Modal } from "../../shared/ui/Modal.js";
import { DailyCalendar } from "../../shared/ui/DailyCalendar.js";
import { MetricStrip } from "../../shared/ui/MetricStrip.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { ResourcesManager } from "../resources/ResourcesManager.js";
import { ResearchStageProgress } from "./ResearchStageProgress.js";
import { StageSubmissionWorkspace } from "./StageSubmissionWorkspace.js";
import { ScenarioWorkspace } from "./ScenarioWorkspace.js";
import { isDemoMode } from "../demo/demo-mode.js";
import { isManagerRole, useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

const stages: Array<{ type: StageType; label: string }> = [
  { type: "SOURCES", label: "مصاحبه" },
  { type: "EXPLANATION", label: "تبیین مسئله" },
  { type: "PRESCRIPTION", label: "تجویز راهکار" },
  { type: "SCENARIO", label: "سناریونویسی" },
];

const projectBreadcrumb = (code: string) => {
  const ordinal =
    /^(?:\d{13}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})([1-9]\d*)$/i.exec(
      code,
    )?.[1];
  return ordinal ? `پژوهش ${BigInt(ordinal).toLocaleString("fa-IR")}` : "پژوهش";
};

const statusLabel: Record<StageStatus, string> = {
  PENDING: "انجام نشده",
  IN_PROGRESS: "در حال انجام",
  SUBMITTED: "در انتظار بازبینی",
  REVIEW_REQUIRED: "نیازمند بررسی",
  APPROVED: "تأییدشده",
  REVISION_REQUESTED: "نیازمند بررسی",
};

const stageAppearance: Record<StageStatus, { marker: string; tile: string }> = {
  PENDING: {
    marker: "bg-[#a0a9ad]",
    tile: "border-[var(--line)] bg-transparent",
  },
  IN_PROGRESS: {
    marker: "bg-[#a0a9ad]",
    tile: "border-[var(--line)] bg-transparent",
  },
  SUBMITTED: {
    marker: "bg-[#d3a12b]",
    tile: "border-[#bb8a22]/50 bg-[#efc551]/15",
  },
  REVIEW_REQUIRED: {
    marker: "bg-[#ba511d]",
    tile: "border-[#ba511d]/55 bg-[#ba511d]/15",
  },
  REVISION_REQUESTED: {
    marker: "bg-[#ba511d]",
    tile: "border-[#ba511d]/55 bg-[#ba511d]/15",
  },
  APPROVED: {
    marker: "bg-[#368253]",
    tile: "border-[#368253]/45 bg-[#368253]/10",
  },
};

const caseStates = {
  active: { label: "در جریان", tone: "info" },
  waiting: { label: "نیازمند اقدام", tone: "warning" },
  completed: { label: "تکمیل‌شده", tone: "success" },
  suspended: { label: "معلق", tone: "danger" },
  archived: { label: "بایگانی‌شده", tone: "neutral" },
} as const;

function caseState(item: ResearchCaseItem): keyof typeof caseStates {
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

export interface ResearchCasesViewProps {
  onNotify: Notice;
  researcherId?: string;
  canManage?: boolean;
}

export const ResearchCasesView: React.FC<ResearchCasesViewProps> = ({
  onNotify,
  researcherId,
  canManage = false,
}) => {
  const { currentUser } = useAuth();
  const { caseId, stageType, resourceId } = useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useSearchParams();
  const isProvincial = currentUser?.role === "PROVINCIAL_DIRECTOR";
  const isTracking = currentUser?.role === "TRACKING_DIRECTOR";
  const applicantId = isProvincial ? query.get("applicantId") : null;
  const context = applicantId
    ? `?applicantId=${encodeURIComponent(applicantId)}`
    : researcherId ? `?researcherId=${encodeURIComponent(researcherId)}` : "";
  const casePath = (id: string) =>
    `/projects/${encodeURIComponent(id)}${context}`;
  const demoMode = isDemoMode();
  const ownerId = researcherId ?? currentUser?.id;

  const [cases, setCases] = useState<ResearchCaseItem[]>([]);
  const [changeRequests, setChangeRequests] = useState<
    ResearchChangeRequestDto[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const selectedCase = cases.find((item) => item.id === caseId) ?? null;
  const selectedStage =
    selectedCase?.stages.find(
      (item) => item.stageType === (resourceId ? "SOURCES" : stageType),
    ) ?? null;
  const canReview = canManage && selectedCase?.canReview === true;
  const parentPath = isProvincial
    ? applicantId ? `/admissions/people/${encodeURIComponent(applicantId)}` : "/admissions?tab=researchers"
    : isTracking ? (researcherId ? `/supervision/users/${encodeURIComponent(researcherId)}` : "/tracking/users")
      : researcherId ? `/supervision/users/${encodeURIComponent(researcherId)}` : "/projects";

  const [changeOpen, setChangeOpen] = useState(false);
  const [changeReason, setChangeReason] = useState("");
  const [changeTarget, setChangeTarget] = useState<StageType>("SOURCES");
  const [changeDecisionNotes, setChangeDecisionNotes] = useState<
    Record<string, string>
  >({});
  const [rollbackOpen, setRollbackOpen] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<StageType>("SOURCES");
  const [rollbackReason, setRollbackReason] = useState("");
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  const loadCases = useCallback(async () => {
    if (!ownerId && !caseId) {
      setCases([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const updatedCases = caseId
        ? [
            await apiClient.get<ResearchCaseItem>(
              `/research-cases/${encodeURIComponent(caseId)}`,
            ),
          ]
        : await apiClient.get<ResearchCaseItem[]>(
            `/research-cases?researcherId=${encodeURIComponent(ownerId!)}`,
          );
      setCases(updatedCases);
      if (caseId && updatedCases[0]) {
        try {
          const reqs = await apiClient.get<ResearchChangeRequestDto[]>(
            `/research-cases/${encodeURIComponent(caseId)}/change-requests`,
          );
          setChangeRequests(reqs);
        } catch {
          setChangeRequests([]);
        }
      } else {
        setChangeRequests([]);
      }
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "دریافت پرونده‌ها ناموفق بود.";
      setCases([]);
      setLoadError(msg);
      onNotify("error", "پرونده‌ها بارگذاری نشدند", msg);
    } finally {
      setLoading(false);
    }
  }, [onNotify, ownerId, caseId]);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  const submitRollback = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedCase) return;
    const targetLabel = stages.find((s) => s.type === rollbackTarget)?.label ?? rollbackTarget;
    const confirmed = await confirm({
      title: "بازگشت مرحله پژوهش",
      message: `آیا از بازگشت پرونده «${selectedCase.title}» به مرحله «${targetLabel}» مطمئن هستید؟ مراحل وابسته به وضعیت نیازمند بازبینی می‌روند.`,
      variant: "danger",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(
        `/research-cases/${selectedCase.id}/rollback-stage`,
        {
          targetStage: rollbackTarget,
          reason: rollbackReason,
          expectedVersion: selectedCase.version,
        },
      );
      onNotify(
        "success",
        "بازگشت مرحله ثبت شد",
        "نسخه‌های گذشته حفظ شدند و مراحل وابسته برای بازبینی علامت خوردند.",
      );
      setRollbackOpen(false);
      setRollbackReason("");
      navigate(casePath(selectedCase.id));
      await loadCases();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.problem.status === 409 ||
          error.problem.code === "STALE_REVISION")
      ) {
        onNotify(
          "warning",
          "تضاد نسخه (409)",
          "نسخه پرونده تغییر کرده است. اطلاعات مجدداً بارگذاری می‌شود.",
        );
        setRollbackOpen(false);
        await loadCases();
      } else {
        onNotify(
          "error",
          "بازگشت مرحله انجام نشد",
          error instanceof Error ? error.message : undefined,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const decideChangeRequest = async (
    req: ResearchChangeRequestDto,
    decision: "APPROVED" | "REJECTED",
  ) => {
    if (!selectedCase) return;
    const reasonText = (changeDecisionNotes[req.id] ?? "").trim();
    if (reasonText.length < 5) {
      onNotify(
        "warning",
        "توضیح تصمیم الزامی است",
        "حداقل ۵ کاراکتر توضیح بنویسید.",
      );
      return;
    }
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید درخواست بازگشایی مرحله" : "رد درخواست بازگشایی مرحله",
      message:
        decision === "APPROVED"
          ? `آیا از تأیید بازگشایی مرحله برای پرونده «${selectedCase.title}» مطمئن هستید؟ مراحل وابسته به وضعیت نیازمند بازبینی می‌روند.`
          : `آیا از رد درخواست بازگشایی مرحله برای پرونده «${selectedCase.title}» مطمئن هستید؟`,
      variant: decision === "REJECTED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(
        `/research-cases/${encodeURIComponent(selectedCase.id)}/change-requests/${encodeURIComponent(req.id)}/decide`,
        {
          decision,
          reason: reasonText,
          expectedVersion: req.version,
          caseVersion: selectedCase.version,
        },
      );
      onNotify(
        decision === "APPROVED" ? "success" : "info",
        decision === "APPROVED"
          ? "درخواست بازگشایی تأیید شد"
          : "درخواست بازگشایی رد شد",
      );
      await loadCases();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.problem.status === 409 ||
          error.problem.code === "STALE_REVISION")
      ) {
        onNotify(
          "warning",
          "تضاد هم‌زمان (نسخهٔ قدیمی)",
          "این درخواست قبلاً تصمیم‌گیری شده است.",
        );
        await loadCases();
      } else {
        onNotify(
          "error",
          "ثبت تصمیم انجام نشد",
          error instanceof Error ? error.message : undefined,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const stageNavigation = selectedCase ? (
    <div className="space-y-3">
      <h1 className="break-words text-xl font-bold tracking-tight text-[var(--ink)] md:text-2xl">
        {selectedCase.title}
      </h1>
      <Card variant="default" padding={selectedStage ? "sm" : "md"}>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {stages.map(({ type, label }) => {
            const stage = selectedCase.stages.find(
              (item) => item.stageType === type,
            );
            if (!stage) return null;
            const tileStyle = stageAppearance[stage.status].tile;
            return (
              <button
                type="button"
                key={stage.id}
                aria-current={selectedStage?.id === stage.id ? "page" : undefined}
                onClick={() =>
                  navigate(
                    `/projects/${selectedCase.id}/stages/${stage.stageType}${context}`,
                  )
                }
                className={`rounded-xl border ${selectedStage ? "p-2" : "p-4"} text-right transition hover:-translate-y-0.5 hover:border-[#087674] ${tileStyle}`}
              >
                <div className="text-xs font-bold text-[#162F48]">{label}</div>
                <div className="mt-2 text-xs font-medium text-[#496479]">
                  {statusLabel[stage.status]}
                </div>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  ) : null;

  if (selectedCase && selectedStage) {
    const canEdit =
      (!demoMode || selectedStage.stageType === "SOURCES") &&
      selectedCase.researcherId === currentUser?.id &&
      selectedCase.status !== "COMPLETED" &&
      [
        "PENDING",
        "IN_PROGRESS",
        "REVIEW_REQUIRED",
        "REVISION_REQUESTED",
      ].includes(selectedStage.status);
    const stageLabel =
      stages.find((stage) => stage.type === selectedStage.stageType)?.label ??
      "مرحله پژوهش";

    return (
      <div className="research-detail space-y-3">
        <PageHeader
          breadcrumbs={[
            ...(isTracking
              ? [{ label: "کارتابل مدیریت", to: "/tracking/pipeline" }]
              : isProvincial
              ? [{ label: "پروفایل پژوهشگر", to: parentPath }]
              : researcherId
              ? [
                  { label: "پژوهشگران", to: "/supervision/users" },
                  { label: "پروفایل پژوهشگر", to: parentPath },
                ]
              : [{ label: "مسئله‌پژوهی", to: "/projects" }]),
            {
              label: projectBreadcrumb(selectedCase.code),
              to: casePath(selectedCase.id),
            },
            { label: stageLabel },
          ]}
          actions={
            canReview ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => setRollbackOpen(true)}
              >
                بازگشت به مرحله قبلی
              </Button>
            ) : undefined
          }
        />

        {stageNavigation}
        {selectedStage.stageType === "SOURCES" && (
          <ResourcesManager
            caseId={selectedCase.id}
            canAddApproved={
              selectedCase.researcherId === currentUser?.id &&
              selectedStage.status === "APPROVED" &&
              selectedCase.status !== "COMPLETED"
            }
            caseVersion={selectedCase.version}
            canEdit={canEdit}
            canReview={canReview}
            stageStatus={selectedStage.status}
            onWorkflowChanged={loadCases}
            onNotify={onNotify}
          />
        )}
        {(selectedStage.stageType === "EXPLANATION" ||
          selectedStage.stageType === "PRESCRIPTION") && (
          <StageSubmissionWorkspace
            key={selectedStage.id}
            stageStatus={selectedStage.status}
            caseVersion={selectedCase.version}
            stageId={selectedStage.id}
            stageType={selectedStage.stageType}
            canReview={canReview}
            canEdit={
              selectedCase.researcherId === currentUser?.id &&
              [
                "APPROVED",
                "PENDING",
                "IN_PROGRESS",
                "REVIEW_REQUIRED",
                "REVISION_REQUESTED",
              ].includes(selectedStage.status)
            }
            onWorkflowChanged={loadCases}
            onNotify={onNotify}
          />
        )}
        {selectedStage.stageType === "SCENARIO" && (
          <ScenarioWorkspace
            caseId={selectedCase.id}
            caseVersion={selectedCase.version}
            canReview={canReview}
            canEdit={selectedCase.researcherId === currentUser?.id}
            canSubmit={selectedStage.status !== "SUBMITTED"}
            onWorkflowChanged={loadCases}
            onNotify={onNotify}
          />
        )}

        <Modal
          isOpen={rollbackOpen}
          onClose={() => setRollbackOpen(false)}
          title="بازگردانی مرحله و بازبینی خروجی‌های وابسته"
          subtitle="تاریخچه نسخه‌ها حذف نمی‌شود."
        >
          <form onSubmit={submitRollback} className="space-y-4 text-right">
            <label className="block text-xs font-medium text-[#162F48]">
              مرحله مقصد
              <select
                value={rollbackTarget}
                onChange={(event) =>
                  setRollbackTarget(event.target.value as StageType)
                }
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-sm text-[#162F48]"
              >
                {stages.slice(0, 3).map((stage) => (
                  <option key={stage.type} value={stage.type}>
                    {stage.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-[#162F48]">
              دلیل بازگشت
              <textarea
                required
                minLength={5}
                rows={3}
                value={rollbackReason}
                onChange={(event) => setRollbackReason(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRollbackOpen(false)}
              >
                انصراف
              </Button>
              <Button type="submit" variant="primary" loading={busy}>
                ثبت بازگشت
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  if (selectedCase) {
    return (
      <div className="research-detail space-y-3">
        <PageHeader
          breadcrumbs={[
            ...(isTracking
              ? [{ label: "کارتابل مدیریت", to: "/tracking/pipeline" }]
              : isProvincial
              ? [{ label: "پروفایل پژوهشگر", to: parentPath }]
              : researcherId
              ? [
                  { label: "پژوهشگران", to: "/supervision/users" },
                  { label: "پروفایل پژوهشگر", to: parentPath },
                ]
              : [{ label: "مسئله‌پژوهی", to: "/projects" }]),
            { label: projectBreadcrumb(selectedCase.code) },
          ]}
        />

        {stageNavigation}

        {canReview && (
          <Button
            variant="secondary"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => setRollbackOpen(true)}
          >
            بازگشت به مرحله قبلی
          </Button>
        )}

        {selectedCase.researcherId === currentUser?.id &&
          !demoMode &&
          selectedCase.stages.some((stage) => stage.status === "APPROVED") && (
            <div className="flex justify-start">
              <Button
                variant="secondary"
                onClick={() => {
                  setChangeTarget(
                    selectedCase.stages.find(
                      (stage) => stage.status === "APPROVED",
                    )!.stageType,
                  );
                  setChangeOpen(true);
                }}
              >
                درخواست بازبینی و بازگشایی مرحله تأییدشده
              </Button>
            </div>
          )}

        {changeRequests.length > 0 && (
          <Card variant="default" className="space-y-3">
            <h2 className="text-sm font-bold text-[#162F48]">
              درخواست‌های بازگشایی مراحل ({changeRequests.length})
            </h2>
            <div className="space-y-3">
              {changeRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-[#087674]/15 bg-[#EAF3FA]/50 p-3 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="info" size="sm">
                        {stages.find((s) => s.type === req.targetStage)
                          ?.label ?? req.targetStage}
                      </Badge>
                      <Badge
                        variant={
                          req.status === "PENDING"
                            ? "danger"
                            : req.status === "APPROVED"
                              ? "success"
                              : "neutral"
                        }
                        size="sm"
                      >
                        {req.status === "PENDING"
                          ? "در انتظار بررسی"
                          : req.status === "APPROVED"
                            ? "تأییدشده"
                            : "ردشده"}
                      </Badge>
                    </div>
                    <span className="text-[#496479]">
                      <RecordedAt value={req.createdAt} />
                    </span>
                  </div>
                  <p className="text-[#162F48]">دلیل درخواست: {req.reason}</p>
                  {req.decisionReason && (
                    <p className="font-medium text-[#087674]">
                      پاسخ مدیر علمی: {req.decisionReason}
                    </p>
                  )}

                  {canReview && req.status === "PENDING" && !demoMode && (
                    <div className="space-y-2 border-t border-[#087674]/10 pt-2">
                      <input
                        type="text"
                        placeholder="توضیح تصمیم مدیر علمی (حداقل ۵ کاراکتر)..."
                        value={changeDecisionNotes[req.id] ?? ""}
                        onChange={(e) =>
                          setChangeDecisionNotes((prev) => ({
                            ...prev,
                            [req.id]: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2 text-xs text-[#162F48]"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={busy}
                          onClick={() =>
                            void decideChangeRequest(req, "REJECTED")
                          }
                        >
                          رد درخواست
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          loading={busy}
                          onClick={() =>
                            void decideChangeRequest(req, "APPROVED")
                          }
                        >
                          تأیید و بازگشایی مرحله
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        <Modal
          isOpen={changeOpen}
          onClose={() => setChangeOpen(false)}
          title="درخواست بازگشایی مرحله تأییدشده"
        >
          <form
            className="space-y-4 text-right"
            onSubmit={async (event) => {
              event.preventDefault();
              if (isManagerRole(currentUser?.role)) {
                const confirmed = await confirm({
                  title: "ثبت درخواست بازگشایی مرحله",
                  message: `آیا از ثبت درخواست بازگشایی مرحله برای پرونده «${selectedCase.title}» مطمئن هستید؟`,
                });
                if (!confirmed) return;
              }
              setBusy(true);
              try {
                await apiClient.post(
                  `/research-cases/${selectedCase.id}/change-requests`,
                  {
                    targetStage: changeTarget,
                    reason: changeReason.trim(),
                    expectedVersion: selectedCase.version,
                  },
                );
                setChangeOpen(false);
                setChangeReason("");
                onNotify(
                  "success",
                  "درخواست بازبینی ثبت شد",
                  "پس از تصمیم مدیر علمی امکان اصلاح مرحله فراهم می‌شود.",
                );
                await loadCases();
              } catch (error) {
                onNotify(
                  "error",
                  "درخواست ثبت نشد",
                  error instanceof Error ? error.message : undefined,
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="block text-xs font-medium text-[#162F48]">
              مرحله مقصد
              <select
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
                value={changeTarget}
                onChange={(event) =>
                  setChangeTarget(event.target.value as StageType)
                }
              >
                {selectedCase.stages
                  .filter((stage) => stage.status === "APPROVED")
                  .map((stage) => (
                    <option key={stage.id} value={stage.stageType}>
                      {
                        stages.find((item) => item.type === stage.stageType)
                          ?.label
                      }
                    </option>
                  ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-[#162F48]">
              دلیل درخواست (حداقل ۵ کاراکتر)
              <textarea
                required
                minLength={5}
                maxLength={2000}
                rows={4}
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
                value={changeReason}
                onChange={(event) => setChangeReason(event.target.value)}
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setChangeOpen(false)}
              >
                انصراف
              </Button>
              <Button type="submit" variant="primary" loading={busy}>
                ارسال برای مدیر علمی
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          isOpen={rollbackOpen}
          onClose={() => setRollbackOpen(false)}
          title="بازگردانی مرحله و بازبینی خروجی‌های وابسته"
          subtitle="تاریخچه نسخه‌ها حذف نمی‌شود."
        >
          <form onSubmit={submitRollback} className="space-y-4 text-right">
            <label className="block text-xs font-medium text-[#162F48]">
              مرحله مقصد
              <select
                value={rollbackTarget}
                onChange={(event) =>
                  setRollbackTarget(event.target.value as StageType)
                }
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-sm text-[#162F48]"
              >
                {stages.slice(0, 3).map((stage) => (
                  <option key={stage.type} value={stage.type}>
                    {stage.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-[#162F48]">
              دلیل بازگشت
              <textarea
                required
                minLength={5}
                rows={3}
                value={rollbackReason}
                onChange={(event) => setRollbackReason(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRollbackOpen(false)}
              >
                انصراف
              </Button>
              <Button type="submit" variant="primary" loading={busy}>
                ثبت بازگشت
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  if (caseId && loading)
    return <LoadingState message="در حال دریافت پرونده..." />;
  if (caseId && !selectedCase) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="پرونده پژوهش"
          backTo={{ label: "بازگشت به فهرست", to: parentPath }}
        />
        <ErrorState
          title="پرونده در دسترس نیست"
          message={loadError ?? "پرونده پیدا نشد یا اجازه مشاهده آن را ندارید."}
          action={
            <Link
              className="text-xs font-semibold text-[#087674] underline"
              to={parentPath}
            >
              بازگشت به فهرست
            </Link>
          }
        />
      </div>
    );
  }

  const isIntern = currentUser?.role === "INTERN";
  const searchTerm = (query.get("q") ?? "").trim().toLowerCase();
  const requestedState = query.get("state");
  const stateFilter =
    requestedState && Object.hasOwn(caseStates, requestedState)
      ? requestedState
      : "";
  const caseRows = cases.map((item) => ({ item, state: caseState(item) }));
  const history = isIntern
    ? caseRows
        .filter(({ state }) => state === "archived" || state === "completed")
        .sort((a, b) =>
          (b.item.updatedAt ?? b.item.createdAt ?? "").localeCompare(
            a.item.updatedAt ?? a.item.createdAt ?? "",
          ),
        )
    : [];
  const filteredCases = caseRows.filter(({ item, state }) =>
    isIntern
      ? state !== "archived" && state !== "completed"
      : (!stateFilter || state === stateFilter) &&
        `${item.title} ${item.subject}`
          .toLowerCase()
          .includes(searchTerm),
  );
  function setCaseFilter(key: "q" | "state", value: string) {
    const next = new URLSearchParams(query);
    if (value) next.set(key, value);
    else next.delete(key);
    setQuery(next, { replace: true });
  }

  return (
    <div className="space-y-5">
      {currentUser?.role === "INTERN" ? (
        <DailyCalendar title="کارنما" />
      ) : (
        <PageHeader
          title="پرونده‌های پژوهش"
          subtitle="چرخه منابع، تبیین، تجویز و سناریو · پیشرفت بین مراحل با تأیید مدیر علمی"
          actions={
            canManage && ownerId ? (
              <Link
                to={`/projects/new?researcherId=${encodeURIComponent(ownerId)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#087674] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#07595E]"
              >
                <Plus className="h-4 w-4" />
                ایجاد پرونده جدید
              </Link>
            ) : undefined
          }
        />
      )}

      {currentUser?.role !== "INTERN" &&
        !loading &&
        !loadError &&
        cases.length > 0 && (
          <div>
            <MetricStrip
              className="workspace-metrics"
              label="خلاصه پژوهش‌ها"
              items={[
                {
                  label: "پژوهش‌های فعال",
                  value: caseRows.filter(
                    ({ state }) => state === "active" || state === "waiting",
                  ).length,
                },
                {
                  label: "نیازمند اقدام",
                  value: caseRows.filter(({ state }) => state === "waiting")
                    .length,
                  tone: "warning",
                },
                {
                  label: "تکمیل‌شده",
                  value: caseRows.filter(({ state }) => state === "completed")
                    .length,
                  tone: "success",
                },
              ]}
            />
          </div>
        )}
      {!isIntern && (
        <Card variant="default" padding="sm">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-44 flex-1">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
              <input
                type="search"
                aria-label="جست‌وجوی پژوهش"
                placeholder="جست‌وجو بر اساس عنوان، کد یا موضوع..."
                value={query.get("q") ?? ""}
                onChange={(event) => setCaseFilter("q", event.target.value)}
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2.5 pr-9 pl-3 text-sm text-[#162F48] placeholder:text-[#536E84] focus:border-[#087674] focus:outline-none"
              />
            </div>
            <select
              className="rounded-xl border px-3 py-2 text-sm"
              value={stateFilter}
              aria-label="وضعیت پژوهش"
              onChange={(event) => setCaseFilter("state", event.target.value)}
            >
              <option value="">همهٔ وضعیت‌ها</option>
              {Object.entries(caseStates).map(([key, state]) => (
                <option key={key} value={key}>
                  {state.label}
                </option>
              ))}
            </select>
          </div>
        </Card>
      )}

      <div className={isIntern ? "grid items-start gap-4 min-[1100px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : undefined}>
      {!ownerId && canManage ? (
        <EmptyState
          title="پژوهشگری انتخاب نشده است"
          description="ابتدا از کارتابل پژوهشگران یک فرد را انتخاب کنید."
        />
      ) : loading ? (
        <LoadingState message="در حال بارگذاری پرونده‌ها..." />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void loadCases()} />
      ) : filteredCases.length === 0 ? (
        <EmptyState
          title={
            isIntern
              ? "پژوهش فعالی وجود ندارد"
              : cases.length === 0
                ? "پرونده‌ای ثبت نشده است"
                : "پژوهشی با این فیلترها یافت نشد"
          }
          description={
            isIntern
              ? undefined
              : cases.length === 0
                ? "هنوز پروندهٔ پژوهشی برای این کاربر وجود ندارد."
                : "جست‌وجو یا وضعیت را تغییر دهید."
          }
          icon={<FolderGit2 className="h-8 w-8 text-[#087674]" />}
        />
      ) : (
        <Card
          title={isIntern ? "پژوهش فعال" : "پرونده‌ها"}
          variant="default"
        >
          {isIntern && (
            <ul className="grid gap-3">
              {filteredCases.map(({ item, state }) => {
                const current =
                  item.stages.find(
                    ({ status }) =>
                      status !== "APPROVED" && status !== "PENDING",
                  ) ??
                  item.stages.find(({ status }) => status === "PENDING") ??
                  item.stages.at(-1);
                const label = stages.find(
                  ({ type }) => type === current?.stageType,
                )?.label;
                return (
                  <li key={item.id} className="min-w-0">
                    <Link
                      to={casePath(item.id)}
                      className="motion-control grid min-w-0 gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-3 hover:border-[var(--forest)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--forest)] sm:p-4"
                    >
                      <div className="flex items-start gap-2">
                        <FolderGit2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--forest)]" />
                        <h4 className="min-w-0 break-words font-bold">{item.title}</h4>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {current && label && (
                          <span className="text-sm text-[var(--muted)]">{label} · {statusLabel[current.status]}</span>
                        )}
                        {state !== "waiting" && (
                          <Badge size="sm" variant={caseStates[state].tone}>{caseStates[state].label}</Badge>
                        )}
                      </div>
                      <ResearchStageProgress stages={item.stages} className="w-full" />
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      {item.createdAt && (
                        <p className="text-xs text-[var(--muted)]">
                          تاریخ تخصیص ·{" "}
                          <time dateTime={item.createdAt}>
                            {new Date(item.createdAt).toLocaleDateString(
                              "fa-IR",
                            )}
                          </time>
                        </p>
                      )}
                        <span className="ms-auto flex min-h-8 items-center gap-1 text-sm font-bold text-[var(--forest)]">
                          مشاهدهٔ پژوهش <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {!isIntern && <div className="min-w-0 sm:overflow-x-auto">
            <table
              className="workspace-table workspace-table--research"
              role="table"
            >
              <thead>
                <tr>
                  <th scope="col">عنوان پژوهش</th>
                  <th scope="col">مرحله</th>
                  <th scope="col">تاریخ تخصیص</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {filteredCases.map(({ item }) => {
                  const currentStage =
                    item.stages.find(
                      ({ status }) =>
                        status !== "APPROVED" && status !== "PENDING",
                    ) ??
                    item.stages.find(({ status }) => status === "PENDING") ??
                    item.stages.at(-1);
                  const stage = stages.find(
                    ({ type }) => type === currentStage?.stageType,
                  );
                  const href = casePath(item.id);
                  return (
                    <tr key={item.id} role="row">
                      <th scope="row" role="rowheader">
                        <Link to={href} className="font-bold hover:underline">
                          {item.title}
                        </Link>
                        {!isIntern && (
                          <>
                            <span className="block text-xs font-normal text-[var(--muted)]">
                              {item.subject}
                            </span>
                            <ResearchStageProgress stages={item.stages} className="mt-1 w-20" />
                          </>
                        )}
                      </th>
                      <td role="cell" data-label="مرحله">
                        {stage?.label ?? "—"}
                        {currentStage && (
                          <span className="block text-xs text-[var(--muted)]">
                            {statusLabel[currentStage.status]}
                          </span>
                        )}
                      </td>
                      <td role="cell" data-label="تاریخ تخصیص">
                        {item.createdAt ? (
                          <time dateTime={item.createdAt}>
                            {new Date(item.createdAt).toLocaleDateString(
                              "fa-IR",
                            )}
                          </time>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>}
        </Card>
      )}
      {isIntern && !loading && !loadError && (
        <Card title="تاریخچه" variant="default">
          {history.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              هنوز پژوهشی در تاریخچه نیست.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {history.map(({ item, state }) => (
                <li key={item.id}>
                  <Link
                    to={casePath(item.id)}
                    className="flex items-center justify-between gap-3 py-3 text-sm hover:underline"
                  >
                    <span
                      className="min-w-0 truncate font-semibold"
                      title={item.title}
                    >
                      {item.title}
                    </span>
                    <span className="shrink-0">
                      <Badge size="sm" variant={caseStates[state].tone}>
                        {caseStates[state].label}
                      </Badge>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      </div>
    </div>
  );
};
