import React, { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, CheckCircle, RotateCcw, XCircle, Download, FileUp } from "../../shared/icons/index.js";
import { useParams } from "react-router-dom";
import { provinceNameFromId, type ApplicantStatus, type ProvincialPersonActivity } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import type { ApplicantItem } from "../../shared/types.js";
import { useAuth } from "../auth/AuthContext.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Modal } from "../../shared/ui/Modal.js";
import { ApplicantAllocationQueue } from "./ApplicantAllocationQueue.js";
import { StudyDocumentSelection } from "./StudyDocumentSelection.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { ApplicantActivity } from "./ApplicantActivity.js";
import { SupervisorUserProfileView } from "../supervision/SupervisorUserProfileView.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

const STATUS_BADGES: Record<
  ApplicantStatus,
  {
    label: string;
    variant: "success" | "warning" | "neutral" | "danger" | "info";
  }
> = {
  APPROVED: { label: "تأیید علمی (کارآموز فعال)", variant: "success" },
  IN_REVIEW: { label: "در انتظار بررسی علمی", variant: "warning" },
  PENDING: { label: "در صف پذیرش علمی", variant: "neutral" },
  APPROVED_PENDING_ASSIGNMENT: { label: "پذیرفته‌شده، در انتظار تعیین مدیر علمی", variant: "info" },
  REJECTED: { label: "ردشده (بدون حساب)", variant: "danger" },
  ARCHIVED: { label: "بایگانی‌شده", variant: "neutral" },
  REOPEN_REQUESTED: { label: "درخواست بازگشایی", variant: "info" },
};

export const ApplicantDetailPage: React.FC<{ onNotify: Notice; provincialPerson?: boolean; embeddedApplicantId?: string }> = ({
  onNotify,
  provincialPerson = false,
  embeddedApplicantId,
}) => {
  const params = useParams();
  const applicantId = embeddedApplicantId ?? params.applicantId;
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  const canDecide = currentUser?.role === "TRACKING_DIRECTOR" || currentUser?.role === "EXECUTIVE_DIRECTOR";
  const admissionsPath = canDecide ? "/tracking/users?tab=admissions" : "/admissions";
  const canProvinceAct = canDecide || currentUser?.role === "PROVINCIAL_DIRECTOR" || currentUser?.role === "SYSTEM_ADMIN";

  const [applicant, setApplicant] = useState<ApplicantItem | null>(null);
  const [activity, setActivity] = useState<ProvincialPersonActivity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [decisionOpen, setDecisionOpen] = useState<
    "APPROVED" | "REJECTED" | null
  >(null);
  const [studyDocumentIds, setStudyDocumentIds] = useState<string[]>([]);
  useEffect(() => { setStudyDocumentIds([]); }, [decisionOpen]);
  const [decisionReason, setDecisionReason] = useState("");
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!applicantId) return;
    setLoading(true);
    setError(null);
    try {
      const id = encodeURIComponent(applicantId);
      if (provincialPerson) {
        const data = await apiClient.get<{ applicant: ApplicantItem; activity: ProvincialPersonActivity }>(
          `/reporting/provincial-people/${id}`,
        );
        setApplicant(data.applicant);
        setActivity(data.activity);
      } else {
        setApplicant(await apiClient.get<ApplicantItem>(`/applicants/${id}`));
        setActivity(null);
      }
    } catch (err) {
      setApplicant(null);
      setError(
        err instanceof Error
          ? err.message
          : "دریافت جزئیات پرونده متقاضی ناموفق بود.",
      );
    } finally {
      setLoading(false);
    }
  }, [applicantId, provincialPerson]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitForReview = async () => {
    if (!applicant) return;
    const confirmed = await confirm({
      title: "ارسال به بررسی علمی",
      message: `آیا از ارسال پرونده «${applicant.fullName}» به کارتابل بررسی علمی مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(
        `/applicants/${encodeURIComponent(applicant.id)}/submit`,
      );
      onNotify(
        "success",
        "ارسال به بررسی علمی",
        "پرونده در کارتابل پذیرش علمی آمادهٔ بررسی است.",
      );
      await load();
    } catch (err) {
      onNotify(
        "error",
        "ارسال انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const uploadResume = async (file?: File) => {
    if (!applicant || !file) return;
    const confirmed = await confirm({
      title: "بارگذاری رزومه متقاضی",
      message: `آیا از ثبت فایل «${file.name}» به عنوان رزومه «${applicant.fullName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const uploaded = await apiClient.upload<{ id: string; scanStatus: string }>("/files", file);
      if (uploaded.scanStatus !== "AVAILABLE") throw new Error("فایل تا پایان اسکن امنیتی قابل استفاده نیست.");
      await apiClient.post(`/applicants/${encodeURIComponent(applicant.id)}/resume`, { fileId: uploaded.id });
      onNotify("success", "رزومه ثبت شد", `رزومهٔ ${applicant.fullName} برای مدیران دارای دسترسی به پرونده قابل دریافت است.`);
      await load();
    } catch (error) {
      onNotify("error", "ثبت رزومه انجام نشد", error instanceof Error ? error.message : undefined);
    } finally { setBusy(false); }
  };

  const submitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicant || !decisionOpen) return;
    const reasonText =
      decisionReason.trim() ||
      (decisionOpen === "APPROVED"
        ? "تأیید صلاحیت علمی برای تعیین مدیر علمی"
        : "");
    if (decisionOpen === "REJECTED" && reasonText.length < 3) {
      onNotify("warning", "ذکر دلیل رد الزامی است");
      return;
    }
    const confirmed = await confirm({
      title: decisionOpen === "APPROVED" ? "تأیید صلاحیت متقاضی" : "رد پرونده متقاضی",
      message:
        decisionOpen === "APPROVED"
          ? `آیا از تأیید علمی پرونده «${applicant.fullName}» مطمئن هستید؟`
          : `آیا از رد پرونده «${applicant.fullName}» مطمئن هستید؟ برای متقاضی ردشده حساب کاربری ساخته نمی‌شود.`,
      variant: decisionOpen === "REJECTED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(
        `/applicants/${encodeURIComponent(applicant.id)}/decisions`,
        {
          decision: decisionOpen,
          ...(decisionOpen === "APPROVED" ? { studyDocumentIds } : {}),
          reason: reasonText,
        },
      );
      onNotify(
        decisionOpen === "APPROVED" ? "success" : "info",
        decisionOpen === "APPROVED" ? "متقاضی تأیید شد" : "پرونده متقاضی رد شد",
      );
      setDecisionOpen(null);
      setDecisionReason("");
      await load();
    } catch (err) {
      onNotify(
        "error",
        "ثبت تصمیم انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const submitReopen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicant || reopenReason.trim().length < 10) {
      onNotify("warning", "دلیل درخواست بازگشایی باید حداقل ۱۰ کاراکتر باشد");
      return;
    }
    const confirmed = await confirm({
      title: "درخواست بازگشایی پرونده",
      message: `آیا از ثبت درخواست بازگشایی پرونده «${applicant.fullName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(
        `/applicants/${encodeURIComponent(applicant.id)}/reopen`,
        { reason: reopenReason.trim() },
      );
      onNotify("success", "درخواست بازگشایی ثبت شد");
      setReopenOpen(false);
      setReopenReason("");
      await load();
    } catch (err) {
      onNotify(
        "error",
        "ثبت درخواست انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading)
    return <LoadingState message="در حال بارگذاری پرونده متقاضی..." />;
  if (error || !applicant) {
    return (
      <div className="space-y-4">
        {!embeddedApplicantId && <PageHeader
          title="جزئیات متقاضی"
          breadcrumbs={provincialPerson ? undefined : [
            { label: "پذیرش متقاضیان", to: admissionsPath },
            { label: "جزئیات" },
          ]}
          backTo={{ label: provincialPerson ? "بازگشت به کاربران" : "بازگشت به فهرست پذیرش", to: admissionsPath }}
        />}
        <ErrorState
          message={error ?? "پرونده یافت نشد یا دسترسی ندارید."}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  if (provincialPerson && activity?.account) {
    const pending = (activity.requests ?? []).filter(({ status }) =>
      status !== "APPROVED" && status !== "REJECTED",
    );
    const history = [
      ...activity.admission.map((event) => ({ ...event, aggregateType: "Applicant", aggregateId: applicant.id })),
      ...activity.research.flatMap(({ id, history }) =>
        (history ?? []).map((event) => ({ ...event, aggregateType: "ResearchCase", aggregateId: id })),
      ),
    ];
    return (
      <SupervisorUserProfileView
        onNotify={onNotify}
        provincial={{
          activity,
          embedded: Boolean(embeddedApplicantId),
          profile: {
            id: applicant.id,
            fullName: applicant.fullName,
            phoneNumber: applicant.phoneNumber,
            stage: activity.account.stage,
            researcherScore: activity.account.researcherScore ?? null,
            nationalId: applicant.nationalId,
            age: applicant.age,
            provinceName: provinceNameFromId(applicant.provinceId) ?? applicant.provinceId,
            city: activity.account.city ?? applicant.city ?? null,
            education: applicant.educationLevel ?? applicant.education,
            fieldOfStudy: applicant.fieldOfStudy,
            cases: activity.research.flatMap(({ snapshot }) => snapshot ? [snapshot] : []),
            pendingCount: pending.length,
            oldestPendingAt: pending.map(({ createdAt }) => createdAt).sort()[0] ?? null,
            pendingStudyEvaluationId: null,
            changeRequests: [],
            canCreateResearch: false,
            history: history.map(({ occurredAt, ...event }, index) => ({
              ...event,
              id: `${event.aggregateId}-${occurredAt}-${index}`,
              createdAt: occurredAt,
            })),
          },
        }}
      />
    );
  }

  const badge = applicant.status === "REJECTED" && applicant.archivedAt
    ? { label: "رد و بایگانی‌شده · بدون حساب", variant: "danger" as const }
    : STATUS_BADGES[applicant.status];

  return (
    <div className="space-y-5">
      {embeddedApplicantId ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{applicant.fullName}</h2>
          <Badge variant={badge.variant} dot>{badge.label}</Badge>
        </div>
      ) : <PageHeader
        title={applicant.fullName}
        subtitle={`کد ملی: ${applicant.nationalId} · سن: ${applicant.age === null ? "ثبت نشده" : `${applicant.age} سال`}`}
        breadcrumbs={provincialPerson ? undefined : [
          { label: "پذیرش متقاضیان", to: admissionsPath },
          { label: applicant.fullName },
        ]}
        backTo={{ label: provincialPerson ? "بازگشت به کاربران" : "بازگشت به فهرست پذیرش", to: admissionsPath }}
        actions={
          <Badge variant={badge.variant} dot>
            {badge.label}
          </Badge>
        }
      />}

      <Card variant="default" className="space-y-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
            <dt className="text-xs text-[#496479]">کد ملی</dt>
            <dd className="mt-1 font-mono font-semibold text-[#162F48]">
              {applicant.nationalId}
            </dd>
          </div>
          <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
            <dt className="text-xs text-[#496479]">شماره همراه</dt>
            <dd
              dir="ltr"
              className="mt-1 text-right font-mono font-semibold text-[#162F48]"
            >
              {applicant.phoneNumber}
            </dd>
          </div>
          <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
            <dt className="text-xs text-[#496479]">سن (عدد صحیح D-01)</dt>
            <dd className="mt-1 font-semibold text-[#162F48]">
              {applicant.age === null ? "ثبت نشده" : `${applicant.age} سال`}
            </dd>
          </div>
          <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
            <dt className="text-xs text-[#496479]">استان</dt>
            <dd className="mt-1 font-semibold text-[#162F48]">
              {provinceNameFromId(applicant.provinceId) ?? applicant.provinceId}
            </dd>
          </div>
          <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
            <dt className="text-xs text-[#496479]">شهر</dt>
            <dd className="mt-1 font-semibold text-[#162F48]">{applicant.city ?? "ثبت نشده"}</dd>
          </div>
          <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
            <dt className="text-xs text-[#496479]">مقطع و رشته</dt>
            <dd className="mt-1 font-semibold text-[#162F48]">
              {applicant.educationLevel ?? applicant.education ?? "-"} ·{" "}
              {applicant.fieldOfStudy}
            </dd>
          </div>
          <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
            <dt className="text-xs text-[#496479]">تاریخ ثبت پرونده</dt>
            <dd className="mt-1 font-semibold text-[#162F48]">
              {applicant.createdAt
                ? new Date(applicant.createdAt).toLocaleString("fa-IR")
                : "-"}
            </dd>
          </div>
        </dl>

        {applicant.notes && (
          <div className="rounded-xl border border-[#087674]/15 bg-[#FFFFFF] p-3 text-xs leading-6 text-[#162F48]">
            <strong className="text-[#496479]">یادداشت ثبت‌شده: </strong>
            {applicant.notes}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
          <strong className="me-auto text-xs text-[var(--muted)]">رزومه</strong>
          {applicant.resumeFileId ? <Button type="button" variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={() => void apiClient.download(`/applicants/${encodeURIComponent(applicant.id)}/resume/download`, applicant.resumeFileName || `رزومه-${applicant.fullName}`).catch((error: unknown) => onNotify("error", "دریافت رزومه انجام نشد", error instanceof Error ? error.message : undefined))}>دانلود {applicant.resumeFileName ?? "فایل رزومه"}</Button> : <span className="text-xs text-[var(--muted)]">ثبت نشده</span>}
          {canProvinceAct && <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-semibold hover:bg-[var(--surface)]">
            <FileUp className="h-4 w-4" />{applicant.resumeFileId ? "جایگزینی رزومه" : "آپلود رزومه"}
            <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" disabled={busy} onChange={(event) => { void uploadResume(event.target.files?.[0]); event.currentTarget.value = ""; }} />
          </label>}
        </div>

        {applicant.rejectionReason && (
          <div className="rounded-xl border border-[#B43A31]/30 bg-[#B43A31]/10 p-3 text-xs leading-6 text-[#B83B2B]">
            <strong>دلیل / وضعیت بررسی: </strong>
            {applicant.rejectionReason}
          </div>
        )}

        {applicant.status === "APPROVED_PENDING_ASSIGNMENT" && (
          <p
            role="status"
            className="border-r-2 border-[var(--accent)] pr-3 text-sm text-[var(--muted)]"
          >
            پذیرش تأیید شده است. حساب کارآموز هنگام تعیین مدیر علمی ساخته می‌شود.
          </p>
        )}

        {applicant.archivedAt && (
          <p className="text-xs text-[var(--muted)]">
            زمان آرشیو پرونده ردشده:{" "}
            {new Date(applicant.archivedAt).toLocaleString("fa-IR")}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-[#087674]/10 pt-3">
          {canDecide &&
            (applicant.status === "PENDING" ||
              applicant.status === "REOPEN_REQUESTED") && (
              <Button
                variant="primary"
                loading={busy}
                icon={<ArrowUpRight className="h-4 w-4" />}
                onClick={() => void submitForReview()}
              >
                شروع بررسی علمی
              </Button>
            )}
          {canDecide && applicant.status === "IN_REVIEW" && (
            <>
              <Button
                variant="danger"
                icon={<XCircle className="h-4 w-4" />}
                onClick={() => setDecisionOpen("REJECTED")}
              >
                رد پرونده
              </Button>
              <Button
                variant="primary"
                icon={<CheckCircle className="h-4 w-4" />}
                onClick={() => setDecisionOpen("APPROVED")}
              >
                تأیید شخص و انتساب مدیر علمی
              </Button>
            </>
          )}
          {canProvinceAct && applicant.status === "REJECTED" && (
            <Button
              variant="secondary"
              icon={<RotateCcw className="h-4 w-4" />}
              onClick={() => setReopenOpen(true)}
            >
              درخواست بازگشایی پرونده
            </Button>
          )}
        </div>
      </Card>

      {provincialPerson && activity && <ApplicantActivity activity={activity} />}

      {canDecide && applicant.status === "APPROVED_PENDING_ASSIGNMENT" && (
        <ApplicantAllocationQueue key={applicant.id} applicantId={applicant.id} onAllocated={load} onNotify={onNotify} />
      )}

      <Modal
        isOpen={!!decisionOpen}
        onClose={() => setDecisionOpen(null)}
        title={
          decisionOpen === "APPROVED" ? "تأیید شخص و انتساب مدیر علمی" : "رد پرونده متقاضی"
        }
      >
        <form onSubmit={submitDecision} className="space-y-4 text-right">
          {decisionOpen === "APPROVED" && <StudyDocumentSelection selected={studyDocumentIds} onChange={setStudyDocumentIds} />}
          <label className="block text-xs font-medium text-[#162F48]">
            {decisionOpen === "REJECTED"
              ? "دلیل رد پرونده (الزامی)"
              : "توضیح ارزیابی (اختیاری)"}
            <textarea
              rows={3}
              required={decisionOpen === "REJECTED"}
              value={decisionReason}
              onChange={(e) => setDecisionReason(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDecisionOpen(null)}
            >
              انصراف
            </Button>
            <Button
              type="submit"
              variant={decisionOpen === "REJECTED" ? "danger" : "primary"}
                disabled={decisionOpen === "APPROVED" && studyDocumentIds.length === 0}
              loading={busy}
            >
              ثبت تصمیم
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={reopenOpen}
        onClose={() => setReopenOpen(false)}
        title="درخواست بازگشایی پرونده"
      >
        <form onSubmit={submitReopen} className="space-y-4 text-right">
          <label className="block text-xs font-medium text-[#162F48]">
            دلیل درخواست (حداقل ۱۰ کاراکتر)
            <textarea
              rows={3}
              required
              minLength={10}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setReopenOpen(false)}
            >
              انصراف
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              ارسال درخواست
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
