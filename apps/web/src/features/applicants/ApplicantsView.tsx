import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle,
  ChevronLeft,
  SlidersHorizontal,
  RotateCcw,
  Search,
  UserPlus,
  XCircle,
  FileUp,
  Download,
} from "../../shared/icons/index.js";
import { Link } from "react-router-dom";
import { useDirectoryParams } from "../../shared/useDirectoryParams.js";
import { apiClient } from "../../shared/api-client.js";
import type { ApplicantItem } from "../../shared/types.js";
import { useAuth } from "../auth/AuthContext.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Modal } from "../../shared/ui/Modal.js";
import { StudyDocumentSelection } from "./StudyDocumentSelection.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { ProfileAvatar } from "../auth/ProfileAvatar.js";
import { needsAdmissionAction, needsAdmissionInterview } from "./admissions-priority.js";
import { ApplicantDetailPage } from "./ApplicantDetailPage.js";
import { ApplicantBulkImportModal } from "./ApplicantBulkImportModal.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

const PEOPLE_PAGE_SIZE = 5;

export interface ApplicantsViewProps {
  compact?: boolean;
  provinceId?: string;
  onNotify: (
    type: "success" | "error" | "info" | "warning",
    title: string,
    message?: string,
  ) => void;
}

export const ApplicantsView: React.FC<ApplicantsViewProps> = ({ onNotify, compact = false, provinceId }) => {
  const { currentUser } = useAuth();
  const provincialPeople = currentUser?.role === "PROVINCIAL_DIRECTOR";
  const trackingPeople = currentUser?.role === "TRACKING_DIRECTOR" || currentUser?.role === "EXECUTIVE_DIRECTOR";
  const canCreate = provincialPeople || trackingPeople || currentUser?.role === "SYSTEM_ADMIN";
  const canDecide = trackingPeople;
  const canProvinceAct = canCreate;

  const canStartReview = (applicant: ApplicantItem) =>
    canDecide && (applicant.status === "PENDING" || applicant.status === "REOPEN_REQUESTED");

  const [applicants, setApplicants] = useState<ApplicantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useDirectoryParams();
  const filterStatus = searchParams.get("status") ?? "ALL";
  const q = searchParams.get("q") ?? "";
  const collapsibleSearch = provincialPeople;
  const [searchOpen, setSearchOpen] = useState(false);

  const [decisionTarget, setDecisionTarget] = useState<{
    item: ApplicantItem;
    decision: "APPROVED" | "REJECTED";
  } | null>(null);
  const [studyDocumentIds, setStudyDocumentIds] = useState<string[]>([]);
  useEffect(() => { setStudyDocumentIds([]); }, [decisionTarget?.decision]);
  const [decisionReason, setDecisionReason] = useState("");
  const confirm = useConfirm();
  const [reopenTarget, setReopenTarget] = useState<ApplicantItem | null>(null);
  const [reopenReason, setReopenReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [resumeBusyId, setResumeBusyId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const restoreSearchFocus = useRef(false);

  const uploadResume = async (applicant: ApplicantItem, file?: File) => {
    if (!file) return;
    const confirmed = await confirm({
      title: "بارگذاری رزومه متقاضی",
      message: `آیا از ثبت فایل «${file.name}» به عنوان رزومه «${applicant.fullName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setResumeBusyId(applicant.id);
    try {
      const uploaded = await apiClient.upload<{ id: string; scanStatus: string }>("/files", file);
      if (uploaded.scanStatus !== "AVAILABLE") throw new Error("فایل هنوز از بررسی امنیتی عبور نکرده است؛ پس از تکمیل اسکن دوباره تلاش کنید.");
      await apiClient.post(`/applicants/${encodeURIComponent(applicant.id)}/resume`, { fileId: uploaded.id });
      onNotify("success", "رزومه ثبت شد", `رزومهٔ ${applicant.fullName} برای مدیران دارای دسترسی به پرونده قابل دریافت است.`);
      await loadApplicants();
    } catch (error) {
      onNotify("error", "ثبت رزومه انجام نشد", error instanceof Error ? error.message : undefined);
    } finally { setResumeBusyId(null); }
  };

  const downloadResume = async (applicant: ApplicantItem) => {
    try { await apiClient.download(`/applicants/${encodeURIComponent(applicant.id)}/resume/download`, applicant.resumeFileName || `رزومه-${applicant.fullName}`); }
    catch (error) { onNotify("error", "دریافت رزومه انجام نشد", error instanceof Error ? error.message : undefined); }
  };

  const loadApplicants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<typeof applicants>(
        provincialPeople ? "/reporting/provincial-people" : "/applicants",
      );
      setApplicants(data);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "دریافت متقاضیان ناموفق بود";
      setApplicants([]);
      setError(msg);
      onNotify(
        "error",
        "دریافت متقاضیان ناموفق بود",
        "اتصال به سرویس را بررسی و دوباره تلاش کنید.",
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify, provincialPeople]);

  useEffect(() => {
    void loadApplicants();
  }, [loadApplicants]);

  const setFilter = (nextStatus: string, nextQ: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextStatus && nextStatus !== "ALL") next.set("status", nextStatus);
    else next.delete("status");
    if (nextQ.trim()) next.set("q", nextQ);
    else next.delete("q");
    if (provincialPeople) next.delete("page");
    setSearchParams(next, { replace: true });
  };

  const handleSubmitForReview = async (id: string) => {
    const applicantName = applicants.find((item) => item.id === id)?.fullName ?? "متقاضی";
    const confirmed = await confirm({
      title: "ارسال به بررسی علمی",
      message: `آیا از ارسال پرونده «${applicantName}» به کارتابل بررسی علمی مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(`/applicants/${encodeURIComponent(id)}/submit`);
      onNotify(
        "success",
        "ارسال به بررسی علمی",
        "پرونده جهت ارزیابی به داور علمی ارجاع شد.",
      );
      await loadApplicants();
    } catch (err) {
      onNotify(
        "error",
        "خطا در ارجاع",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const submitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    const reasonText =
      decisionReason.trim() ||
      (decisionTarget.decision === "APPROVED"
        ? "تأیید صلاحیت بر اساس مصاحبه و مدارک علمی"
        : "");
    if (decisionTarget.decision === "REJECTED" && reasonText.length < 3) {
      onNotify("warning", "دلیل رد متقاضی الزامی است");
      return;
    }
    const confirmed = await confirm({
      title: decisionTarget.decision === "APPROVED" ? "تأیید صلاحیت متقاضی" : "رد پرونده متقاضی",
      message:
        decisionTarget.decision === "APPROVED"
          ? `آیا از تأیید علمی پرونده «${decisionTarget.item.fullName}» مطمئن هستید؟`
          : `آیا از رد پرونده «${decisionTarget.item.fullName}» مطمئن هستید؟ برای متقاضی ردشده حساب کاربری ساخته نمی‌شود.`,
      variant: decisionTarget.decision === "REJECTED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(
        `/applicants/${encodeURIComponent(decisionTarget.item.id)}/decisions`,
        {
          decision: decisionTarget.decision,
          ...(decisionTarget?.decision === "APPROVED" ? { studyDocumentIds } : {}),
          reason: reasonText,
        },
      );
      if (decisionTarget.decision === "APPROVED") {
        onNotify(
          "success",
          "تأیید علمی متقاضی",
          "اکنون مدیر علمی پرونده را تعیین کنید.",
        );
        if (compact) setSelectedId(decisionTarget.item.id);
      } else {
        onNotify(
          "info",
          "رد متقاضی",
          "پرونده متقاضی رد شد و هیچ حساب کاربری ساخته نشد.",
        );
      }
      setDecisionTarget(null);
      setDecisionReason("");
      await loadApplicants();
    } catch (err) {
      onNotify(
        "error",
        "خطا در ثبت تصمیم بررسی",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const submitReopen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTarget) return;
    if (reopenReason.trim().length < 10) {
      onNotify("warning", "دلیل درخواست بازگشایی باید حداقل ۱۰ کاراکتر باشد");
      return;
    }
    const confirmed = await confirm({
      title: "درخواست بازگشایی پرونده",
      message: `آیا از ثبت درخواست بازگشایی پرونده «${reopenTarget.fullName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(
        `/applicants/${encodeURIComponent(reopenTarget.id)}/reopen`,
        {
          reason: reopenReason.trim(),
        },
      );
      onNotify(
        "success",
        "درخواست بازگشایی",
        "درخواست بررسی مجدد پرونده ثبت گردید.",
      );
      setReopenTarget(null);
      setReopenReason("");
      await loadApplicants();
    } catch (err) {
      onNotify(
        "error",
        "خطا در درخواست بازگشایی",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const getStatusBadge = (applicant: ApplicantItem) => {
    switch (applicant.status) {
      case "APPROVED":
        return (
          <Badge variant="success" dot>
            تأیید شده
          </Badge>
        );
      case "IN_REVIEW":
        return (
          <Badge variant="warning" dot>
            در انتظار بررسی علمی
          </Badge>
        );
      case "PENDING":
        return <Badge variant="warning" dot>در صف پذیرش علمی</Badge>;
      case "APPROVED_PENDING_ASSIGNMENT":
        return <Badge variant="info" dot>پذیرفته‌شده، در انتظار تعیین مدیر علمی</Badge>;
      case "REJECTED":
        return (
          <Badge variant="danger">
            {applicant.archivedAt
              ? "رد و بایگانی‌شده · بدون حساب"
              : "ردشده · بدون حساب"}
          </Badge>
        );
      case "REOPEN_REQUESTED":
        return (
          <Badge variant="info" dot>
            درخواست بازگشایی
          </Badge>
        );
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const filteredApplicants = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const matches = applicants.filter((a) => {
      if (a.status === "APPROVED") return false;
      if (provinceId && a.provinceId !== provinceId) return false;
      if (filterStatus !== "ALL" && a.status !== filterStatus) return false;
      if (!needle) return true;
      return `${a.fullName} ${a.nationalId} ${a.phoneNumber} ${a.fieldOfStudy}`
        .toLowerCase()
        .includes(needle);
    });
    if (!compact) return matches;
    return matches.sort((a, b) =>
      Number(needsAdmissionAction(b.status)) - Number(needsAdmissionAction(a.status)),
    );
  }, [applicants, compact, filterStatus, provinceId, q]);

  const requestedPage = Number(searchParams.get("page") ?? 1);
  const pageCount = Math.max(1, Math.ceil(filteredApplicants.length / PEOPLE_PAGE_SIZE));
  const page = Number.isSafeInteger(requestedPage)
    ? Math.max(1, Math.min(requestedPage, pageCount))
    : 1;
  const firstItem = (page - 1) * PEOPLE_PAGE_SIZE;
  const visibleApplicants = provincialPeople
    ? filteredApplicants.slice(firstItem, firstItem + PEOPLE_PAGE_SIZE)
    : filteredApplicants;
  const pageNumbers = pageCount <= 7
    ? Array.from({ length: pageCount }, (_, index) => index + 1)
    : [...new Set([1, page - 1, page, page + 1, pageCount])].filter(
        (number) => number >= 1 && number <= pageCount,
      );

  const pageLink = (number: number) => {
    const next = new URLSearchParams(searchParams);
    if (number === 1) next.delete("page");
    else next.set("page", String(number));
    return `?${next.toString()}`;
  };

  const statusFilters = [
    { key: "ALL", label: "همه پرونده‌ها" },
    { key: "IN_REVIEW", label: "در انتظار بررسی" },
    { key: "PENDING", label: "در صف پذیرش علمی" },
    { key: "APPROVED_PENDING_ASSIGNMENT", label: "در انتظار تعیین مدیر علمی" },
    { key: "REJECTED", label: "ردشده" },
    { key: "REOPEN_REQUESTED", label: "درخواست بازگشایی" },
  ];

  const showInterviewQueue = compact && trackingPeople;
  const interviewApplicants = showInterviewQueue
    ? applicants.filter(({ status }) => needsAdmissionInterview(status))
    : [];

  if (compact && selectedId) {
    const selectedApplicant = applicants.find(({ id }) => id === selectedId);
    return (
      <section className="min-w-0 space-y-4 [overflow-wrap:anywhere]" aria-label="جزئیات پروندهٔ پذیرش">
        <div ref={(element) => element?.querySelector("a")?.focus()}>
          <PageHeader breadcrumbs={[
            {
              label: "پذیرش علمی",
              to: `?${searchParams.toString() || "tab=admissions"}`,
              onClick: (event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                restoreSearchFocus.current = true;
                setSelectedId(null);
                void loadApplicants();
              },
            },
            { label: selectedApplicant?.fullName ?? "جزئیات پرونده" },
          ]} />
        </div>
        <ApplicantDetailPage key={selectedId} embeddedApplicantId={selectedId} onNotify={onNotify} provincialPerson={provincialPeople} />
      </section>
    );
  }

  return (
    <div className={compact ? "min-w-0 space-y-3 [overflow-wrap:anywhere]" : "space-y-5"}>
      {provincialPeople && <h1 className="sr-only">کاربران</h1>}
      {!compact && !provincialPeople && <PageHeader
        title="پذیرش و ارزیابی علمی متقاضیان"
        subtitle="ثبت پرونده پیش از ساخت کاربر، اعتبارسنجی سن عدد صحیح و ایجاد حساب کاربری فقط پس از تأیید علمی"
        actions={
          canCreate ? (
            <Link
              to="/admissions/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#087674] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#07595E]"
            >
              <UserPlus className="h-4 w-4" />
              ثبت متقاضی جدید
            </Link>
          ) : undefined
        }
      />}

      {showInterviewQueue && (
        <>
          <Card variant="default" title="کاربران نیازمند مصاحبه">
            {loading ? <LoadingState message="در حال دریافت پرونده‌ها…" /> : error ? (
              <ErrorState message={error} onRetry={() => void loadApplicants()} />
            ) : interviewApplicants.length ? (
              <ul className="divide-y divide-[var(--line)]">
                {interviewApplicants.map((applicant) => (
                  <li key={applicant.id}>
                    <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-start"
                      onClick={() => setSelectedId(applicant.id)}>
                      <span className="font-semibold">{applicant.fullName}</span>
                      {getStatusBadge(applicant)}
                    </button>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="کاربری در انتظار مصاحبه نیست" />}
          </Card>
        </>
      )}

      {trackingPeople && (
        <Link to="/admissions/new"
          className="inline-flex items-center gap-2 rounded-xl bg-[#087674] px-4 py-2 text-sm font-semibold text-white hover:bg-[#07595E]">
          <UserPlus aria-hidden="true" className="h-4 w-4" />
          افزودن کاربر جدید
        </Link>
      )}
      {canCreate && !collapsibleSearch && <Button type="button" variant="secondary" size="sm" icon={<FileUp className="h-4 w-4" />} onClick={() => setBulkImportOpen(true)}>ثبت گروهی</Button>}
      {collapsibleSearch && (
        <Card variant="default" className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink)]">ثبت عضو جدید</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">برای فرد جدید یک پرونده پذیرش ثبت کنید.</p>
          </div>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <Link
              to="/admissions/new"
              className="inline-flex items-center gap-2 rounded-xl bg-[#087674] px-4 py-2 text-sm font-semibold text-white hover:bg-[#07595E]"
            >
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              ثبت پرونده
            </Link>
            <Button type="button" variant="secondary" size="sm" icon={<FileUp className="h-4 w-4" />} onClick={() => setBulkImportOpen(true)}>ثبت گروهی</Button>
            <button
              type="button"
              aria-label={q || filterStatus !== "ALL" ? "جست‌وجو و فیلتر پرونده‌ها، فیلتر فعال است" : "جست‌وجو و فیلتر پرونده‌ها"}
              aria-expanded={searchOpen}
              aria-controls="provincial-admissions-search"
              className={`relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#087674]/25 text-[#087674] hover:bg-[#087674]/10 ${searchOpen ? "bg-[#087674]/10" : ""}`}
              onClick={() => {
                restoreSearchFocus.current = !searchOpen;
                setSearchOpen(!searchOpen);
              }}
            >
              <Search aria-hidden="true" className="size-5" />
              {(q || filterStatus !== "ALL") && (
                <span aria-hidden="true" className="absolute end-1.5 top-1.5 size-2 rounded-full bg-[#087674]" />
              )}
            </button>
          </div>
        </Card>
      )}

      <Card
        id={collapsibleSearch ? "provincial-admissions-search" : undefined}
        hidden={collapsibleSearch && !searchOpen}
        variant="default"
        padding="sm"
        className="space-y-3"
      >
        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
          <input
            type="search"
            ref={(element) => {
              if (element && restoreSearchFocus.current) {
                restoreSearchFocus.current = false;
                element.focus();
              }
            }}
            aria-label="جست‌وجوی متقاضی"
            placeholder="جست‌وجو بر اساس نام، کد ملی، شماره همراه یا رشته..."
            value={q}
            onChange={(e) => setFilter(filterStatus, e.target.value)}
            className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2 pr-9 pl-3 text-sm text-[#162F48] placeholder:text-[#536E84] focus:border-[#087674] focus:outline-none"
          />
        </div>

        {compact ? (
          <Button type="button" size="sm" variant="secondary"
            icon={<SlidersHorizontal className="h-4 w-4" aria-hidden="true" />}
            aria-haspopup="dialog" onClick={() => setFiltersOpen(true)}>
            فیلتر وضعیت · {statusFilters.find(({ key }) => key === filterStatus)?.label ?? statusFilters[0]?.label}
          </Button>
        ) : <div className="flex flex-wrap gap-1.5 text-xs">
          {statusFilters.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key, q)}
              className={`rounded-xl px-3 py-1.5 font-semibold transition ${
                filterStatus === tab.key
                  ? "bg-[#087674] text-[#FFFFFF]"
                  : "border border-[#087674]/15 bg-[#EAF3FA]/60 text-[#496479] hover:text-[#162F48]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>}
      </Card>
      {compact && <Modal isOpen={filtersOpen} onClose={() => setFiltersOpen(false)}
        title="فیلتر وضعیت پرونده‌ها" placement="bottom">
        <div className="grid gap-2">
          {statusFilters.map(({ key, label }) => (
            <Button key={key} type="button" variant={filterStatus === key ? "primary" : "secondary"}
              aria-pressed={filterStatus === key} onClick={() => {
                setFilter(key, q);
                setFiltersOpen(false);
              }}>
              {label}
            </Button>
          ))}
        </div>
      </Modal>}

      {loading ? (
        <LoadingState message="در حال بارگذاری متقاضیان..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadApplicants()} />
      ) : filteredApplicants.length === 0 ? (
        <EmptyState
          title="متقاضی با این مشخصات یافت نشد"
          description="فیلتر وضعیت یا عبارت جست‌وجو را بررسی کنید."
        />
      ) : compact ? (
        <>
        <div className="space-y-3 min-[900px]:hidden">
          {visibleApplicants.map((app) => (
            <div key={app.id} className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
            <button type="button"
              className="block w-full text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--forest)]"
              aria-label={`جزئیات پروندهٔ ${app.fullName}`} onClick={() => setSelectedId(app.id)}>
              <span className="flex items-center gap-3">
                <span className="shrink-0 [&>span]:h-12 [&>span]:w-12 [&_svg]:h-6 [&_svg]:w-6"><ProfileAvatar large /></span>
                <span className="min-w-0 flex-1">
                  <strong className="block break-words text-sm">{app.fullName}</strong>
                  <span className="block text-xs text-[var(--muted)]"><bdi dir="ltr">{app.phoneNumber}</bdi></span>
                </span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--forest)]" aria-hidden="true" />
              </span>
              <span className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5">
                <span className="text-xs font-medium text-[var(--muted)]">{app.fieldOfStudy}</span>
                {getStatusBadge(app)}
              </span>
            </button>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-2.5">
              {app.resumeFileId ? <Button type="button" variant="secondary" size="sm" icon={<Download className="h-3.5 w-3.5" />} onClick={() => void downloadResume(app)}>دانلود رزومه</Button> : <span className="text-xs text-[var(--muted)]">رزومه ثبت نشده</span>}
              {canCreate && <label className="relative inline-flex min-h-11 max-w-full cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] px-3 text-xs hover:bg-[var(--surface)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--forest)]">
                <FileUp aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />{app.resumeFileId ? "جایگزینی رزومه" : "آپلود رزومه"}
                <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only start-0 top-0" disabled={resumeBusyId === app.id} onChange={(event) => { void uploadResume(app, event.target.files?.[0]); event.currentTarget.value = ""; }} />
              </label>}
            </div>
            </div>
          ))}
        </div>
        <Card variant="default" padding="none" className="hidden overflow-x-auto min-[900px]:block">
          <table className="w-full min-w-[30rem] text-start text-sm">
            <thead className="text-xs text-[var(--muted)]">
              <tr>
                <th scope="col" className="p-3 text-start">نام و مشخصات</th>
                <th scope="col" className="p-3 text-start">رشته</th>
                <th scope="col" className="p-3 text-start">وضعیت</th>
                <th scope="col" className="p-3 text-start">آپلود رزومه</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {visibleApplicants.map((app) => (
                <tr key={app.id}>
                  <th scope="row" className="p-3 text-start">
                    <button type="button" className="font-bold hover:underline" onClick={() => setSelectedId(app.id)}>
                      {app.fullName}
                    </button>
                    <div className="text-xs font-normal text-[var(--muted)]"><bdi dir="ltr">{app.phoneNumber}</bdi></div>
                  </th>
                  <td className="p-3">{app.fieldOfStudy}</td>
                  <td className="p-3">{getStatusBadge(app)}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      {app.resumeFileId ? <Button type="button" variant="secondary" size="sm" icon={<Download className="h-3.5 w-3.5" />} onClick={() => void downloadResume(app)}>دانلود رزومه</Button> : <span className="text-xs text-[var(--muted)]">ثبت نشده</span>}
                      {canCreate && <label className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1 text-xs ${resumeBusyId === app.id ? "opacity-50" : "hover:bg-[var(--surface)]"}`}>
                        <FileUp className="h-3.5 w-3.5" />{app.resumeFileId ? "جایگزینی" : "آپلود"}
                        <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" disabled={resumeBusyId === app.id} onChange={(event) => { void uploadResume(app, event.target.files?.[0]); event.currentTarget.value = ""; }} />
                      </label>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleApplicants.map((app) => (
            <Card
              key={app.id}
              variant="default"
              className="flex flex-col justify-between gap-4"
            >
              <div>
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#162F48]">
                      {app.fullName}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#496479]">
                      <span>
                        کد ملی:{" "}
                        <span className="font-mono text-[#162F48]">
                          {app.nationalId}
                        </span>
                      </span>
                      <span>·</span>
                      <span>
                        سن:{" "}
                        <strong className="text-[#162F48]">
                          {app.age === null ? "سن ثبت نشده" : `${app.age} سال`}
                        </strong>
                      </span>
                    </div>
                  </div>
                  {getStatusBadge(app)}
                </div>

                <div className="space-y-1.5 rounded-xl bg-[#EAF3FA]/55 p-3 text-xs text-[#162F48]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#496479]">تحصیلات و رشته:</span>
                    <span>
                      {app.educationLevel ?? app.education ?? "-"} -{" "}
                      {app.fieldOfStudy}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#496479]">شماره همراه:</span>
                    <span dir="ltr" className="font-mono">
                      {app.phoneNumber}
                    </span>
                  </div>
                  {app.rejectionReason && (
                    <div className="border-t border-[#B43A31]/20 pt-1.5 text-[#B83B2B]">
                      توضیح وضعیت: {app.rejectionReason}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#087674]/10 pt-3">
                <Link
                  to={`/admissions/${provincialPeople ? "people/" : ""}${encodeURIComponent(app.id)}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#087674] hover:underline"
                >
                  <span>جزئیات پرونده</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Link>

                <div className="flex flex-wrap items-center gap-2">
                  {canStartReview(app) && (
                    <Button
                      variant="primary"
                      size="sm"
                      loading={busy}
                      icon={<ArrowUpRight className="h-3.5 w-3.5" />}
                      onClick={() => void handleSubmitForReview(app.id)}
                    >
                      شروع بررسی علمی
                    </Button>
                  )}

                  {canDecide && app.status === "IN_REVIEW" && (
                    <>
                      <Button
                        variant="danger"
                        size="sm"
                        icon={<XCircle className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setDecisionTarget({
                            item: app,
                            decision: "REJECTED",
                          });
                          setDecisionReason("");
                        }}
                      >
                        رد پرونده
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<CheckCircle className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setDecisionTarget({
                            item: app,
                            decision: "APPROVED",
                          });
                          setDecisionReason("");
                        }}
                      >
                        تأیید شخص و انتساب مدیر علمی
                      </Button>
                    </>
                  )}

                  {canProvinceAct && app.status === "REJECTED" && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<RotateCcw className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setReopenTarget(app);
                        setReopenReason("");
                      }}
                    >
                      درخواست بازگشایی
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {provincialPeople && !loading && !error && pageCount > 1 && (
        <nav aria-label="صفحه‌بندی کاربران" className="flex flex-wrap items-center justify-center gap-2 text-sm font-semibold">
          {page > 1 && (
            <Link rel="prev" className="rounded-xl px-2 py-2 hover:bg-[var(--surface)]" to={pageLink(page - 1)}>قبلی</Link>
          )}
          {pageNumbers.map((number, index) => (
            <React.Fragment key={number}>
              {index > 0 && number - pageNumbers[index - 1]! > 1 && <span aria-hidden="true">…</span>}
              <Link
                to={pageLink(number)}
                aria-label={`صفحهٔ ${number.toLocaleString("fa-IR")}`}
                aria-current={page === number ? "page" : undefined}
                className={`inline-flex size-10 items-center justify-center rounded-xl ${page === number ? "bg-[var(--forest)] text-white" : "bg-[var(--surface)] text-[var(--ink)] hover:ring-1 hover:ring-[var(--forest)]"}`}
              >
                {number.toLocaleString("fa-IR")}
              </Link>
            </React.Fragment>
          ))}
          {page < pageCount && (
            <Link rel="next" className="rounded-xl px-2 py-2 hover:bg-[var(--surface)]" to={pageLink(page + 1)}>بعدی</Link>
          )}
        </nav>
      )}

      <Modal
        isOpen={!!decisionTarget}
        onClose={() => setDecisionTarget(null)}
        title={
          decisionTarget?.decision === "APPROVED"
            ? "تأیید شخص و انتساب مدیر علمی"
            : "رد پرونده متقاضی"
        }
        subtitle={
          decisionTarget ? `متقاضی: ${decisionTarget.item.fullName}` : undefined
        }
      >
        {decisionTarget && (
          <form onSubmit={submitDecision} className="space-y-4 text-right">
          {decisionTarget?.decision === "APPROVED" && <StudyDocumentSelection selected={studyDocumentIds} onChange={setStudyDocumentIds} />}
            <label className="block text-xs font-medium text-[#162F48]">
              {decisionTarget.decision === "REJECTED"
                ? "دلیل رد پرونده (الزامی)"
                : "توضیح ارزیابی علمی (اختیاری)"}
              <textarea
                rows={3}
                required={decisionTarget.decision === "REJECTED"}
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                placeholder={
                  decisionTarget.decision === "APPROVED"
                    ? "تایید بر اساس مصاحبه پذیرش و سوابق..."
                    : "ذکر دلیل عدم احراز شرایط..."
                }
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDecisionTarget(null)}
              >
                انصراف
              </Button>
              <Button
                type="submit"
                variant={
                  decisionTarget.decision === "REJECTED" ? "danger" : "primary"
                }
                disabled={decisionTarget?.decision === "APPROVED" && studyDocumentIds.length === 0}
                loading={busy}
              >
                {decisionTarget.decision === "APPROVED"
                  ? "تأیید نهایی"
                  : "ثبت رد پرونده"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={!!reopenTarget}
        onClose={() => setReopenTarget(null)}
        title="درخواست بازگشایی پرونده ردشده"
        subtitle={reopenTarget ? `متقاضی: ${reopenTarget.fullName}` : undefined}
      >
        <form onSubmit={submitReopen} className="space-y-4 text-right">
          <label className="block text-xs font-medium text-[#162F48]">
            دلیل درخواست بازگشایی (حداقل ۱۰ کاراکتر)
            <textarea
              rows={3}
              required
              minLength={10}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="ارائه مستندات تکمیلی یا تغییر شرایط..."
              className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setReopenTarget(null)}
            >
              انصراف
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              ثبت درخواست بازگشایی
            </Button>
          </div>
        </form>
      </Modal>
      <ApplicantBulkImportModal
        isOpen={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
        onNotify={onNotify}
        onComplete={() => { void loadApplicants(); }}
      />
    </div>
  );
};
