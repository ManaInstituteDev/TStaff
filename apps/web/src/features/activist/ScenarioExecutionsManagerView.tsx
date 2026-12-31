import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  SCENARIO_EXECUTION_STAGE_LABELS,
  type ActivistOptionDto,
  type ScenarioBankForActivistItem,
  type ScenarioExecutionDto,
  type ScenarioExecutionReviewerRole,
  type ScenarioExecutionStageDto,
} from "@tstaff/contracts";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Plus,
  RotateCcw,
} from "../../shared/icons/index.js";
import { useAuth } from "../auth/AuthContext.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Modal } from "../../shared/ui/Modal.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

const STATUS_BADGE: Record<
  ScenarioExecutionDto["status"],
  { label: string; variant: "neutral" | "info" | "warning" | "danger" | "success" }
> = {
  PENDING_APPROVAL: { label: "در انتظار تأیید مدیر پیگیری", variant: "warning" },
  ACTIVE: { label: "در حال اجرا", variant: "info" },
  REJECTED: { label: "رد شده", variant: "danger" },
  COMPLETED: { label: "تکمیل‌شده", variant: "success" },
};

const STAGE_BADGE: Record<
  ScenarioExecutionStageDto["status"],
  { label: string; variant: "neutral" | "info" | "warning" | "danger" | "success" }
> = {
  LOCKED: { label: "قفل", variant: "neutral" },
  OPEN: { label: "باز", variant: "info" },
  SUBMITTED: { label: "منتظر تأیید", variant: "warning" },
  REVISION_REQUIRED: { label: "اصلاح", variant: "danger" },
  APPROVED: { label: "تأییدشده", variant: "success" },
};

export const ScenarioExecutionsManagerView: React.FC<{ onNotify: Notice }> = ({
  onNotify,
}) => {
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  const userRoles = useMemo(
    () => (currentUser?.roles?.length ? currentUser.roles : currentUser?.role ? [currentUser.role] : []),
    [currentUser],
  );
  const canDecideRequests =
    userRoles.includes("TRACKING_DIRECTOR") || userRoles.includes("EXECUTIVE_DIRECTOR");
  const isExecutive = userRoles.includes("EXECUTIVE_DIRECTOR");
  const isScientificEligible =
    userRoles.includes("SCIENTIFIC_SUPERVISOR") ||
    userRoles.includes("TRACKING_DIRECTOR") ||
    userRoles.includes("EXECUTIVE_DIRECTOR");

  const [tab, setTab] = useState<"reviews" | "requests" | "all">("reviews");
  const [executions, setExecutions] = useState<ScenarioExecutionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  // Assign modal state
  const [assignOpen, setAssignOpen] = useState(false);
  const [bankOptions, setBankOptions] = useState<ScenarioBankForActivistItem[]>([]);
  const [activistOptions, setActivistOptions] = useState<ActivistOptionDto[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState("");
  const [selectedActivistId, setSelectedActivistId] = useState("");
  const [assignNote, setAssignNote] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiClient.get<ScenarioExecutionDto[]>("/scenario-executions");
      setExecutions(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت فهرست تخصیص سناریوها ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openAssignModal = async () => {
    setAssignOpen(true);
    setSelectedScenarioId("");
    setSelectedActivistId("");
    setAssignNote("");
    try {
      const [bank, activists] = await Promise.all([
        apiClient.get<ScenarioBankForActivistItem[]>("/scenario-executions/bank"),
        apiClient.get<ActivistOptionDto[]>("/scenario-executions/activists"),
      ]);
      setBankOptions(bank);
      setActivistOptions(activists);
    } catch (err) {
      onNotify(
        "error",
        "بارگذاری اطلاعات تخصیص ناموفق بود",
        err instanceof Error ? err.message : undefined,
      );
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedScenarioId || !selectedActivistId) return;
    const scenarioTitle = bankOptions.find((s) => s.id === selectedScenarioId)?.title ?? "سناریوی انتخاب‌شده";
    const activistName = activistOptions.find((a) => a.id === selectedActivistId)?.fullName ?? "کنشگر انتخاب‌شده";
    const confirmed = await confirm({
      title: "تخصیص سناریو به کنشگر",
      message: `آیا از تخصیص سناریوی «${scenarioTitle}» به «${activistName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusyKey("assign");
    try {
      await apiClient.post("/scenario-executions/assign", {
        scenarioId: selectedScenarioId,
        activistId: selectedActivistId,
        ...(assignNote.trim() ? { note: assignNote.trim() } : {}),
      });
      onNotify(
        "success",
        "سناریو با موفقیت تخصیص داده شد",
        "مرحلهٔ برنامه‌ریزی اجرایی برای کنشگر باز شد.",
      );
      setAssignOpen(false);
      await loadData();
      setTab("all");
    } catch (err) {
      onNotify(
        "error",
        "تخصیص سناریو انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDecideRequest = async (
    executionId: string,
    decision: "APPROVED" | "REJECTED",
  ) => {
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید درخواست تخصیص سناریو" : "رد درخواست تخصیص سناریو",
      message:
        decision === "APPROVED"
          ? "آیا از تأیید این درخواست و تخصیص سناریو به کنشگر مطمئن هستید؟"
          : "آیا از رد این درخواست انتخاب سناریو مطمئن هستید؟",
      variant: decision === "REJECTED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusyKey(`req-${executionId}`);
    try {
      await apiClient.post(
        `/scenario-executions/${encodeURIComponent(executionId)}/decide-request`,
        {
          decision,
          ...(reasons[executionId]?.trim() ? { reason: reasons[executionId].trim() } : {}),
        },
      );
      onNotify(
        decision === "APPROVED" ? "success" : "warning",
        decision === "APPROVED" ? "تخصیص سناریو تأیید شد" : "درخواست انتخاب سناریو رد شد",
      );
      setReasons((prev) => ({ ...prev, [executionId]: "" }));
      await loadData();
    } catch (err) {
      onNotify(
        "error",
        "ثبت تصمیم انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewStage = async (
    executionId: string,
    stage: ScenarioExecutionStageDto,
    decision: "APPROVED" | "REVISION_REQUIRED",
    reviewerRole: ScenarioExecutionReviewerRole,
  ) => {
    const key = stage.id;
    const reason = (reasons[key] ?? "").trim();
    if (decision === "REVISION_REQUIRED" && !reason) {
      onNotify("warning", "ثبت دلیل اصلاح الزامی است");
      return;
    }
    const stageLabel = SCENARIO_EXECUTION_STAGE_LABELS[stage.stageType] ?? stage.stageType;
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید مرحله اجرای سناریو" : "درخواست اصلاح مرحله",
      message:
        decision === "APPROVED"
          ? `آیا از تأیید مرحله «${stageLabel}» مطمئن هستید؟`
          : `آیا از ثبت درخواست اصلاح برای مرحله «${stageLabel}» مطمئن هستید؟`,
      variant: decision === "REVISION_REQUIRED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusyKey(`${stage.id}-${reviewerRole}`);
    try {
      await apiClient.post(
        `/scenario-executions/${encodeURIComponent(executionId)}/stages/${stage.stageType}/review`,
        {
          decision,
          reviewerRole,
          ...(reason ? { reason } : {}),
        },
      );
      onNotify(
        decision === "APPROVED" ? "success" : "warning",
        decision === "APPROVED" ? "تأیید مرحله ثبت شد" : "درخواست اصلاح به کنشگر ارسال شد",
      );
      setReasons((prev) => ({ ...prev, [key]: "" }));
      await loadData();
    } catch (err) {
      onNotify(
        "error",
        "ثبت بررسی مرحله انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusyKey(null);
    }
  };

  const downloadFile = async (fileId: string, originalName: string) => {
    try {
      await apiClient.download(`/files/${encodeURIComponent(fileId)}/download`, originalName);
    } catch (err) {
      onNotify(
        "error",
        "دانلود فایل انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    }
  };

  const pendingRequests = executions.filter((e) => e.status === "PENDING_APPROVAL");
  const pendingReviews = executions.flatMap((ex) =>
    ex.status === "ACTIVE"
      ? ex.stages
          .filter((s) => s.status === "SUBMITTED")
          .map((stage) => ({ execution: ex, stage }))
      : [],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="تخصیص و اجرای سناریوها"
        subtitle="تخصیص مستقیم سناریو به کنشگر، تأیید انتخاب‌های کنشگران و بررسی سه‌مرحله‌ای (برنامه‌ریزی اجرایی، گزارش اجرایی، ثبت تجربه)."
        actions={
          <Button
            type="button"
            variant="primary"
            size="sm"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => void openAssignModal()}
          >
            تخصیص سناریو به کنشگر
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === "reviews" ? "primary" : "secondary"}
          onClick={() => setTab("reviews")}
        >
          مراحل در انتظار تأیید ({pendingReviews.length.toLocaleString("fa-IR")})
        </Button>
        {canDecideRequests && (
          <Button
            type="button"
            size="sm"
            variant={tab === "requests" ? "primary" : "secondary"}
            onClick={() => setTab("requests")}
          >
            درخواست‌های انتخاب سناریو ({pendingRequests.length.toLocaleString("fa-IR")})
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant={tab === "all" ? "primary" : "secondary"}
          onClick={() => setTab("all")}
        >
          همه تخصیص‌ها ({executions.length.toLocaleString("fa-IR")})
        </Button>
      </div>

      {loading ? (
        <LoadingState message="در حال دریافت تخصیص‌های سناریو..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : tab === "reviews" ? (
        pendingReviews.length === 0 ? (
          <EmptyState
            title="مرحله‌ای در انتظار بررسی نیست"
            description="به‌محض ارسال فایل توسط کنشگران در هر یک از سه مرحله، اینجا نمایش داده می‌شود."
            icon={<CheckCircle2 className="h-8 w-8 text-[#087674]" />}
          />
        ) : (
          <div className="space-y-3">
            {pendingReviews.map(({ execution, stage }) => {
              const showExecButtons = isExecutive && !stage.executiveApproved;
              const showSciButtons = isScientificEligible && !stage.scientificApproved;
              return (
                <Card key={stage.id} variant="elevated" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#294749]">
                        {execution.scenarioTitle} · مرحله «
                        {SCENARIO_EXECUTION_STAGE_LABELS[stage.stageType]}»
                      </h3>
                      <p className="mt-0.5 text-xs text-[#526e70]">
                        کنشگر: <strong className="text-[#294749]">{execution.activistName}</strong>{" "}
                        · کد: <span className="font-mono">{execution.code}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={stage.executiveApproved ? "success" : "warning"} size="sm">
                        مدیر اجرایی: {stage.executiveApproved ? "تأیید شد" : "در انتظار"}
                      </Badge>
                      <Badge variant={stage.scientificApproved ? "success" : "warning"} size="sm">
                        مدیر علمی: {stage.scientificApproved ? "تأیید شد" : "در انتظار"}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {stage.file && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        icon={<Download className="h-3.5 w-3.5" />}
                        onClick={() => void downloadFile(stage.file!.id, stage.file!.originalName)}
                      >
                        دانلود فایل: {stage.file.originalName}
                      </Button>
                    )}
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

                  {(showExecButtons || showSciButtons) && (
                    <div className="space-y-2 border-t border-[var(--line)] pt-3">
                      <textarea
                        rows={2}
                        placeholder="توضیح بررسی (برای درخواست اصلاح الزامی است)..."
                        value={reasons[stage.id] ?? ""}
                        onChange={(e) =>
                          setReasons((prev) => ({ ...prev, [stage.id]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-[var(--line)] bg-white p-2.5 text-xs"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        {showExecButtons && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              icon={<RotateCcw className="h-3.5 w-3.5" />}
                              loading={busyKey === `${stage.id}-EXECUTIVE_DIRECTOR`}
                              onClick={() =>
                                void handleReviewStage(
                                  execution.id,
                                  stage,
                                  "REVISION_REQUIRED",
                                  "EXECUTIVE_DIRECTOR",
                                )
                              }
                            >
                              اصلاح (اجرایی)
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              loading={busyKey === `${stage.id}-EXECUTIVE_DIRECTOR`}
                              onClick={() =>
                                void handleReviewStage(
                                  execution.id,
                                  stage,
                                  "APPROVED",
                                  "EXECUTIVE_DIRECTOR",
                                )
                              }
                            >
                              تأیید اجرایی
                            </Button>
                          </>
                        )}
                        {showSciButtons && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              icon={<RotateCcw className="h-3.5 w-3.5" />}
                              loading={busyKey === `${stage.id}-SCIENTIFIC_SUPERVISOR`}
                              onClick={() =>
                                void handleReviewStage(
                                  execution.id,
                                  stage,
                                  "REVISION_REQUIRED",
                                  "SCIENTIFIC_SUPERVISOR",
                                )
                              }
                            >
                              اصلاح (علمی)
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              loading={busyKey === `${stage.id}-SCIENTIFIC_SUPERVISOR`}
                              onClick={() =>
                                void handleReviewStage(
                                  execution.id,
                                  stage,
                                  "APPROVED",
                                  "SCIENTIFIC_SUPERVISOR",
                                )
                              }
                            >
                              تأیید علمی
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )
      ) : tab === "requests" ? (
        pendingRequests.length === 0 ? (
          <EmptyState
            title="درخواست انتخاب سناریویی در صف نیست"
            description="هنگامی که کنشگران از بانک سناریو گزینه‌ای را انتخاب کنند، اینجا برای تأیید نمایش داده می‌شود."
            icon={<ClipboardCheck className="h-8 w-8 text-[#355657]" />}
          />
        ) : (
          <div className="space-y-3">
            {pendingRequests.map((ex) => (
              <Card key={ex.id} variant="elevated" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#294749]">{ex.scenarioTitle}</h3>
                    <p className="mt-0.5 text-xs text-[#526e70]">
                      متقاضی (کنشگر): <strong className="text-[#294749]">{ex.activistName}</strong>{" "}
                      ({ex.activistPhone})
                      {ex.supervisorName ? ` · مدیر علمی: ${ex.supervisorName}` : ""}
                    </p>
                  </div>
                  <Badge variant="warning" size="sm">
                    در انتظار تأیید مدیر پیگیری
                  </Badge>
                </div>
                {ex.requestNote && (
                  <p className="rounded-xl bg-[#edf6f6]/70 p-2.5 text-xs text-[#294749]">
                    <strong>یادداشت کنشگر: </strong>
                    {ex.requestNote}
                  </p>
                )}
                <textarea
                  rows={2}
                  placeholder="توضیح تأیید یا رد (اختیاری)..."
                  value={reasons[ex.id] ?? ""}
                  onChange={(e) =>
                    setReasons((prev) => ({ ...prev, [ex.id]: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[var(--line)] bg-white p-2.5 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={busyKey === `req-${ex.id}`}
                    onClick={() => void handleDecideRequest(ex.id, "REJECTED")}
                  >
                    رد درخواست
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    loading={busyKey === `req-${ex.id}`}
                    onClick={() => void handleDecideRequest(ex.id, "APPROVED")}
                  >
                    تأیید تخصیص و باز کردن مراحل
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : executions.length === 0 ? (
        <EmptyState
          title="هنوز سناریویی تخصیص داده نشده است"
          description="از دکمهٔ «تخصیص سناریو به کنشگر» استفاده کنید."
          icon={<ClipboardCheck className="h-8 w-8 text-[#355657]" />}
        />
      ) : (
        <div className="space-y-3">
          {executions.map((ex) => {
            const meta = STATUS_BADGE[ex.status];
            return (
              <Card key={ex.id} variant="default" className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#294749]">
                      {ex.scenarioTitle}{" "}
                      <span className="font-mono text-xs font-normal text-[#526e70]">
                        ({ex.code})
                      </span>
                    </h3>
                    <p className="text-xs text-[#526e70]">
                      کنشگر: {ex.activistName}
                      {ex.supervisorName ? ` · مدیر علمی: ${ex.supervisorName}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="neutral" size="sm">
                      {ex.origin === "MANAGER_ASSIGNED" ? "تخصیص مدیر" : "انتخاب کنشگر"}
                    </Badge>
                    <Badge variant={meta.variant} size="sm">
                      {meta.label}
                    </Badge>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {ex.stages.map((st, idx) => (
                    <Badge key={st.id} variant={STAGE_BADGE[st.status].variant} size="sm">
                      {(idx + 1).toLocaleString("fa-IR")}.{" "}
                      {SCENARIO_EXECUTION_STAGE_LABELS[st.stageType]}:{" "}
                      {STAGE_BADGE[st.status].label}
                    </Badge>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={assignOpen}
        onClose={() => {
          if (busyKey !== "assign") setAssignOpen(false);
        }}
        title="تخصیص مستقیم سناریو به کنشگر"
        maxWidth="md"
      >
        <form onSubmit={(e) => void handleAssign(e)} className="space-y-4">
          <label className="block text-xs font-bold text-[#294749]">
            سناریو (از بانک داخلی)
            <select
              required
              value={selectedScenarioId}
              onChange={(e) => setSelectedScenarioId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white p-2.5 text-sm font-normal"
            >
              <option value="">انتخاب سناریو...</option>
              {bankOptions.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-bold text-[#294749]">
            کنشگر
            <select
              required
              value={selectedActivistId}
              onChange={(e) => setSelectedActivistId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white p-2.5 text-sm font-normal"
            >
              <option value="">انتخاب کنشگر...</option>
              {activistOptions.map((act) => (
                <option key={act.id} value={act.id}>
                  {act.fullName} ({act.phoneNumber})
                </option>
              ))}
            </select>
          </label>
          {activistOptions.length === 0 && (
            <p className="rounded-xl bg-[#fff8e8] p-2.5 text-xs text-[#7a4b07]">
              کنشگر فعالی در محدوده دسترسی شما یافت نشد. ابتدا یک پژوهشگر را به کنشگر ارتقا دهید.
            </p>
          )}
          <label className="block text-xs font-bold text-[#294749]">
            توضیح برای کنشگر (اختیاری)
            <textarea
              rows={2}
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
              maxLength={2000}
              className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white p-2.5 text-sm font-normal"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAssignOpen(false)}
              disabled={busyKey === "assign"}
            >
              انصراف
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={busyKey === "assign"}
              disabled={!selectedScenarioId || !selectedActivistId}
            >
              ثبت تخصیص و باز کردن مراحل
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
