import { RecordedAt } from "../../shared/ui/RecordedAt.js";
import React, { useCallback, useEffect, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { RotateCcw } from "../../shared/icons/index.js";
import type { ResearchChangeRequestDto, StageType } from "@tstaff/contracts";
import { ApiError, apiClient } from "../../shared/api-client.js";
import { useAuth } from "../../features/auth/AuthContext.js";
import type { ResearchCaseItem } from "../../shared/types.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Modal } from "../../shared/ui/Modal.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { ResourcesManager } from "../resources/ResourcesManager.js";
import { ResearchCasesList } from "./ResearchCasesList.js";
import { ResearchStageNavigation } from "./ResearchStageNavigation.js";
import { ResearchStatus } from "./ResearchList.js";
import {
  currentResearchStage,
  researchCaseState,
  researchCaseStates,
  researchStages as stages,
  researchStageStatus,
} from "./research-presentation.js";
import { StageSubmissionWorkspace } from "./StageSubmissionWorkspace.js";
import { ScenarioWorkspace } from "./ScenarioWorkspace.js";
import { isDemoMode } from "../demo/demo-mode.js";
import { isManagerRole, useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

const projectBreadcrumb = (code: string) => {
  const ordinal =
    /^(?:\d{13}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})([1-9]\d*)$/i.exec(
      code,
    )?.[1];
  return ordinal ? `پژوهش ${BigInt(ordinal).toLocaleString("fa-IR")}` : "پژوهش";
};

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
  const [query] = useSearchParams();
  const isProvincial = currentUser?.role === "PROVINCIAL_DIRECTOR";
  const isTracking = currentUser?.role === "TRACKING_DIRECTOR";
  const applicantId = isProvincial ? query.get("applicantId") : null;
  const context = applicantId
    ? `?applicantId=${encodeURIComponent(applicantId)}`
    : researcherId
      ? `?researcherId=${encodeURIComponent(researcherId)}`
      : "";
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
    ? applicantId
      ? `/admissions/people/${encodeURIComponent(applicantId)}`
      : "/admissions?tab=researchers"
    : isTracking
      ? researcherId
        ? `/supervision/users/${encodeURIComponent(researcherId)}`
        : "/tracking/users"
      : researcherId
        ? `/supervision/users/${encodeURIComponent(researcherId)}`
        : "/projects";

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

  const stagePath = (id: string, type: StageType) =>
    `/projects/${encodeURIComponent(id)}/stages/${type}${context}`;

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
      <div className="research-detail maktab-research-detail">
        <PageHeader
          title={selectedCase.title}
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

        <div className="maktab-research-detail__layout">
          <ResearchStageNavigation
            stages={selectedCase.stages}
            active={selectedStage.stageType}
            stagePath={(type) => stagePath(selectedCase.id, type)}
          />
          <section
            className="maktab-research-detail__content"
            aria-label={stageLabel}
          >
            {(selectedStage.stageType === "SOURCES" ||
              selectedStage.stageType === "SCENARIO") && (
              <header className="maktab-stage-heading">
                <h2>{stageLabel}</h2>
                <ResearchStatus
                  status={researchStageStatus[selectedStage.status]}
                />
              </header>
            )}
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
          </section>
        </div>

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
    const current = currentResearchStage(selectedCase.stages);
    return (
      <div className="research-detail maktab-research-detail">
        <PageHeader
          title={selectedCase.title}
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

        <div className="maktab-research-detail__layout">
          <ResearchStageNavigation
            stages={selectedCase.stages}
            stagePath={(type) => stagePath(selectedCase.id, type)}
          />
          <div className="maktab-research-detail__content">
            <Card variant="default" className="maktab-research-overview">
              <header className="maktab-stage-heading">
                <h2>خلاصهٔ پرونده</h2>
                <ResearchStatus
                  status={researchCaseStates[researchCaseState(selectedCase)]}
                />
              </header>
              {selectedCase.subject &&
                selectedCase.subject !== selectedCase.title && (
                  <p>{selectedCase.subject}</p>
                )}
              {current && (
                <p className="maktab-research-overview__current">
                  <Link to={stagePath(selectedCase.id, current.type)}>
                    مشاهدهٔ {current.label}
                  </Link>
                  <ResearchStatus
                    status={researchStageStatus[current.stage.status]}
                  />
                </p>
              )}
            </Card>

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
              selectedCase.stages.some(
                (stage) => stage.status === "APPROVED",
              ) && (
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
                      <p className="text-[#162F48]">
                        دلیل درخواست: {req.reason}
                      </p>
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
          </div>
        </div>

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

  return (
    <ResearchCasesList
      cases={cases}
      role={currentUser?.role}
      ownerId={ownerId}
      canManage={canManage}
      loading={loading}
      error={loadError}
      onRetry={() => void loadCases()}
      casePath={casePath}
    />
  );
};
