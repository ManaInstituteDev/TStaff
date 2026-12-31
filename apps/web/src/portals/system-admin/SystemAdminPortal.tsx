import { statusLabelFa } from "../../shared/labels-fa.js";
import React, { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { Pencil } from "lucide-react";
import {
  Activity,
  Archive,
  Clock,
  Database,
  Save,
  Search,
  UserPlus,
} from "../../shared/icons/index.js";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type {
  ArchiveJobDto,
  ArchiveTargetType,
  DirectoryUserDto,
  GeneralDirectorSummary,
  HealthResponse,
  SupervisorHealth,
  SystemSetting,
  TrackingDirectorBacklog,
} from "@tstaff/contracts";
import { UserCredentialsButton } from "../../features/auth/UserCredentialsButton.js";
import { getRoleLabel } from "../../app/navigation.js";
import { usePortalSection } from "../../app/usePortalSection.js";
import { apiClient } from "../../shared/api-client.js";
import { researchStageLabels } from "../../shared/research-stage-labels.js";
import { supervisorIssueLabel } from "../../shared/supervisor-health.js";
import type { ResearchCaseItem } from "../../shared/types.js";
import { useUnsavedChanges } from "../../shared/useUnsavedChanges.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { CountBars } from "../../shared/ui/CountBars.js";
import { Input } from "../../shared/ui/Input.js";
import { PasswordInput } from "../../shared/ui/PasswordInput.js";
import { Modal } from "../../shared/ui/Modal.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { UnsavedChangesDialog } from "../../shared/ui/UnsavedChangesDialog.js";
import { MetricStrip } from "../../shared/ui/MetricStrip.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

interface SystemAdminPortalProps {
  onNotify: (
    type: "success" | "error" | "info" | "warning",
    title: string,
    message?: string,
  ) => void;
}

interface ManagerRow {
  id: string;
  fullName: string;
  phoneNumber: string;
  role: string;
  isActive: boolean;
}

const DEADLINE_KEYS = [
  {
    key: "deadline_days.SOURCES",
    label: "مهلت مرحله ۱: مصاحبه (روز)",
    fallback: "14",
  },
  {
    key: "deadline_days.EXPLANATION",
    label: "مهلت مرحله ۲: تبیین مسئله (روز)",
    fallback: "21",
  },
  {
    key: "deadline_days.PRESCRIPTION",
    label: "مهلت مرحله ۳: تجویز راهکار (روز)",
    fallback: "21",
  },
  {
    key: "deadline_days.SCENARIO",
    label: "مهلت مرحله ۴: سناریونویسی (روز)",
    fallback: "14",
  },
] as const;

const managementTitles = {
  overview: "نمای کلی سامانه",
  settings: "تنظیمات سامانه",
  archive: "بایگانی",
  managers: "مدیران",
  users: "کاربران",
  health: "سلامت سامانه",
};

export const SystemAdminPortal: React.FC<SystemAdminPortalProps> = ({
  onNotify,
}) => {
  const activeTab = usePortalSection<
    "overview" | "settings" | "archive" | "managers" | "users" | "health"
  >(
    {
      "/management/overview": "overview",
      "/management/settings": "settings",
      "/management/archive": "archive",
      "/management/managers": "managers",
      "/management/users": "users",
      "/management/health": "health",
    },
    "overview",
  );
  const [query] = useSearchParams();
  const navigate = useNavigate();

  const [deadlines, setDeadlines] = useState<Record<string, string>>({
    "deadline_days.SOURCES": "14",
    "deadline_days.EXPLANATION": "21",
    "deadline_days.PRESCRIPTION": "21",
    "deadline_days.SCENARIO": "14",
  });
  const [savedDeadlines, setSavedDeadlines] = useState<Record<string, string>>({
    ...deadlines,
  });
  const [extraSettings, setExtraSettings] = useState<SystemSetting[]>([]);
  const confirm = useConfirm();
  const [savingSettings, setSavingSettings] = useState(false);

  const [archiveJobs, setArchiveJobs] = useState<ArchiveJobDto[]>([]);
  const [caseOptions, setCaseOptions] = useState<ResearchCaseItem[]>([]);
  const [archiveTargetType, setArchiveTargetType] =
    useState<ArchiveTargetType>("RESEARCH_CASE");
  const [archiveTargetId, setArchiveTargetId] = useState("");
  const [runningArchive, setRunningArchive] = useState(false);

  const [managers, setManagers] = useState<ManagerRow[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUserDto[]>([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newMgrName, setNewMgrName] = useState("");
  const [newMgrPhone, setNewMgrPhone] = useState("");
  const [newMgrRole, setNewMgrRole] = useState("SCIENTIFIC_SUPERVISOR");
  const [newMgrPassword, setNewMgrPassword] = useState("");
  const [creatingMgr, setCreatingMgr] = useState(false);

  const [editingMgr, setEditingMgr] = useState<ManagerRow | null>(null);
  const [editMgrName, setEditMgrName] = useState("");
  const [editMgrPhone, setEditMgrPhone] = useState("");
  const [editMgrRole, setEditMgrRole] = useState("SCIENTIFIC_SUPERVISOR");
  const [editMgrPassword, setEditMgrPassword] = useState("");
  const [savingEditMgr, setSavingEditMgr] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [summary, setSummary] = useState<GeneralDirectorSummary | null>(null);
  const [backlog, setBacklog] = useState<TrackingDirectorBacklog | null>(null);
  const [supervisorHealth, setSupervisorHealth] =
    useState<SupervisorHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const settingsDirty =
    activeTab === "settings" &&
    JSON.stringify(deadlines) !== JSON.stringify(savedDeadlines);
  const blocker = useUnsavedChanges(settingsDirty);

  const loadTab = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    if (!background) setError(null);
    try {
      if (activeTab === "overview") {
        const [nextSummary, nextBacklog, nextHealth, nextSupervisorHealth] =
          await Promise.all([
            apiClient.get<GeneralDirectorSummary>(
              "/reporting/general-director-summary",
            ),
            apiClient.get<TrackingDirectorBacklog>(
              "/reporting/tracking-director-backlog",
            ),
            apiClient.get<HealthResponse>("/health"),
            apiClient.get<SupervisorHealth>("/reporting/supervisor-health"),
          ]);
        setSummary(nextSummary);
        setBacklog(nextBacklog);
        setHealth(nextHealth);
        setSupervisorHealth(nextSupervisorHealth);
      } else if (activeTab === "settings") {
        const list = await apiClient.get<SystemSetting[]>("/settings");
        const next: Record<string, string> = {};
        for (const item of DEADLINE_KEYS) {
          next[item.key] =
            list.find((s) => s.key === item.key)?.value ?? item.fallback;
        }
        setDeadlines(next);
        setSavedDeadlines(next);
        setExtraSettings(
          list.filter((s) => !DEADLINE_KEYS.some((k) => k.key === s.key)),
        );
      } else if (activeTab === "archive") {
        const [jobs, cases] = await Promise.all([
          apiClient.get<ArchiveJobDto[]>("/archives/jobs"),
          apiClient
            .get<ResearchCaseItem[]>("/research-cases/directory")
            .catch(() => []),
        ]);
        setArchiveJobs(jobs);
        setCaseOptions(cases);
        if (!archiveTargetId && cases[0]) setArchiveTargetId(cases[0].id);
      } else if (activeTab === "managers") {
        setManagers(await apiClient.get<ManagerRow[]>("/users/managers"));
      } else if (activeTab === "users") {
        const all = await apiClient.get<DirectoryUserDto[]>("/users");
        setDirectoryUsers(
          all.filter((u) => u.role === "APPRENTICE" || u.role === "INTERN"),
        );
      } else if (activeTab === "health") {
        setHealth(await apiClient.get<HealthResponse>("/health"));
      }
      setError(null);
    } catch (err) {
      if (background) return;
      setError(
        err instanceof Error
          ? err.message
          : "دریافت داده‌های مدیریتی ناموفق بود.",
      );
    } finally {
      if (!background) setLoading(false);
    }
  }, [activeTab]);

  useAutoRefresh(() => loadTab(true), !loading && activeTab !== "settings" && !runningArchive && !isCreateOpen);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const handleSaveDeadlines = async (event: React.FormEvent) => {
    event.preventDefault();
    const confirmed = await confirm({
      title: "ذخیره تنظیمات سامانه",
      message: "آیا از ذخیره تغییرات مهلت استاندارد مراحل پژوهش مطمئن هستید؟",
    });
    if (!confirmed) return;
    setSavingSettings(true);
    try {
      await Promise.all(
        DEADLINE_KEYS.map((item) =>
          apiClient.put(`/settings/${encodeURIComponent(item.key)}`, {
            value: String(deadlines[item.key] ?? item.fallback),
            description: item.label,
          }),
        ),
      );
      setSavedDeadlines({ ...deadlines });
      onNotify(
        "success",
        "تنظیمات زمان‌بندی ذخیره شد",
        "مقادیر مهلت مراحل در پایگاه‌داده ثبت گردید.",
      );
    } catch (err) {
      onNotify(
        "error",
        "ذخیره تنظیمات ناموفق بود",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRunArchive = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!archiveTargetId.trim()) return;
    const confirmed = await confirm({
      title: "ثبت کار آرشیو",
      message: "آیا از انجماد و آرشیو کردن رکورد انتخاب‌شده مطمئن هستید؟",
      variant: "danger",
    });
    if (!confirmed) return;
    setRunningArchive(true);
    try {
      await apiClient.post("/archives/jobs", {
        targetType: archiveTargetType,
        targetId: archiveTargetId.trim(),
      });
      onNotify(
        "success",
        "فرایند آرشیو اجرا شد",
        "اسنپ‌شات تغییرناپذیر بدون حذف فیزیکی رکورد ذخیره گردید (BR-19).",
      );
      await loadTab();
    } catch (err) {
      onNotify(
        "error",
        "اجرای آرشیو ناموفق بود",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setRunningArchive(false);
    }
  };

  const handleCreateManager = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newMgrName.trim() || !newMgrPhone.trim()) return;
    const confirmed = await confirm({
      title: "تعریف مدیر جدید",
      message: `آیا از ایجاد حساب کاربری برای «${newMgrName.trim()}» با نقش «${getRoleLabel(newMgrRole)}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setCreatingMgr(true);
    try {
      await apiClient.post("/users/managers", {
        fullName: newMgrName.trim(),
        phoneNumber: newMgrPhone.trim(),
        role: newMgrRole,
        password: newMgrPassword,
      });
      onNotify(
        "success",
        "حساب مدیر جدید ایجاد شد",
        `کاربر «${newMgrName}» فعال گردید.`,
      );
      setIsCreateOpen(false);
      setNewMgrName("");
      setNewMgrPhone("");
      setNewMgrPassword("");
      await loadTab();
    } catch (err) {
      onNotify(
        "error",
        "ایجاد حساب مدیر انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setCreatingMgr(false);
    }
  };

  const openEditManager = (m: ManagerRow) => {
    setEditingMgr(m);
    setEditMgrName(m.fullName);
    setEditMgrPhone(m.phoneNumber);
    setEditMgrRole(m.role);
    setEditMgrPassword("");
  };

  const handleEditManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMgr) return;
    const confirmed = await confirm({
      title: "ذخیره تغییرات مدیر",
      message: `آیا از به‌روزرسانی مشخصات «${editingMgr.fullName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setSavingEditMgr(true);
    try {
      await apiClient.patch(`/users/managers/${encodeURIComponent(editingMgr.id)}`, {
        fullName: editMgrName.trim(),
        phoneNumber: editMgrPhone.trim(),
        role: editMgrRole,
        ...(editMgrPassword.trim() ? { password: editMgrPassword } : {}),
      });
      onNotify("success", "مشخصات مدیر به‌روزرسانی شد");
      setEditingMgr(null);
      await loadTab();
    } catch (err) {
      onNotify(
        "error",
        "ویرایش مدیر انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setSavingEditMgr(false);
    }
  };

  const searchTerm = (query.get("q") ?? "").trim().toLowerCase();
  const filteredManagers = managers.filter(
    (m) =>
      !searchTerm ||
      `${m.fullName} ${m.phoneNumber} ${m.role}`
        .toLowerCase()
        .includes(searchTerm),
  );
  const filteredDirectoryUsers = directoryUsers.filter(
    (u) =>
      !searchTerm ||
      `${u.fullName} ${u.phoneNumber} ${u.userCode ?? ""}`
        .toLowerCase()
        .includes(searchTerm),
  );

  return (
    <div className="space-y-5">
      <UnsavedChangesDialog blocker={blocker} />
      <PageHeader
        title={managementTitles[activeTab]}
        subtitle={
          activeTab === "overview"
            ? "شاخص‌های عملیاتی زنده، موارد نیازمند توجه و سلامت زیرساخت"
            : "تنظیمات پویای مهلت‌ها، بایگانی و اسنپ‌شات تغییرناپذیر (BR-19)، مدیران و پایش سلامت زیرساخت"
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "overview" && (
              <Link className="atlas-cta" to="/management/health">
                سلامت سامانه
              </Link>
            )}

            {activeTab === "managers" && (
              <Button
                variant="primary"
                size="sm"
                icon={<UserPlus className="h-3.5 w-3.5" />}
                onClick={() => setIsCreateOpen(true)}
              >
                تعریف مدیر جدید
              </Button>
            )}
          </div>
        }
      />

      {loading ? (
        <LoadingState message="در حال دریافت داده‌های مدیریتی..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadTab()} />
      ) : activeTab === "overview" &&
        summary &&
        backlog &&
        health &&
        supervisorHealth ? (
        <div className="space-y-5">
          <MetricStrip
            className="workspace-metrics"
            label="شاخص‌های زنده سامانه"
            items={[
              {
                label: "کل کاربران",
                value: summary.totalUsers,
                detail: "حساب‌های ثبت‌شده",
              },
              {
                label: "پرونده‌های پژوهش",
                value: summary.totalResearchCases,
                detail: "همه مراحل",
              },
              {
                label: "مدیران علمی فعال",
                value: summary.activeSupervisorsCount,
                detail: "دارای انتساب فعال",
                tone: "success",
              },
              {
                label: "سناریوهای مصوب",
                value: summary.completedScenariosCount,
                detail: "بانک داخلی",
              },
            ]}
          />
          <div className="atlas-grid">
            <section
              aria-labelledby="system-actions-title"
              className="space-y-2"
            >
              <h2
                id="system-actions-title"
                className="text-sm font-bold text-[var(--ink)]"
              >
                عملیات نیازمند پیگیری
              </h2>
              <p className="text-xs text-[var(--muted)]">
                {summary.totalApplicants.toLocaleString("fa-IR")} پروندهٔ پذیرش
                · {backlog.reviewRequiredCasesCount.toLocaleString("fa-IR")}{" "}
                نیازمند بازبینی ·{" "}
                {backlog.delayedCasesCount.toLocaleString("fa-IR")} معطل
              </p>
              {backlog.backlogItems.length === 0 ? (
                <p className="border-b border-[var(--line)] py-3 text-sm text-[var(--muted)]">
                  پرونده‌ای در انتظار بازبینی نیست.
                </p>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {backlog.backlogItems.map((item) => (
                    <Link
                      key={`${item.caseId}-${item.currentStage}`}
                      to={`/projects/${encodeURIComponent(item.caseId)}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm hover:text-[var(--forest)]"
                    >
                      <span className="font-semibold">
                        {item.caseCode} · {item.subject}
                      </span>
                      <span className="text-[var(--muted)]">
                        {item.daysInCurrentStage} روز · {statusLabelFa(item.status)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
            <Card variant="default" title="پژوهش بر اساس مرحله">
              <CountBars
                items={Object.entries(summary.casesByStage).map(
                  ([stage, value]) => ({
                    label: researchStageLabels[stage] ?? stage,
                    value,
                  }),
                )}
              />
            </Card>
          </div>

          <section
            aria-label="وضعیت سرویس‌های اصلی"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-[var(--line)] py-3 text-sm"
          >
            <span className="font-semibold">سلامت سامانه</span>
            <span className="inline-flex items-center gap-2">
              سرویس سامانه{" "}
              <Badge
                variant={health.status === "ok" ? "success" : "danger"}
                size="sm"
              >
                {health.status === "ok" ? "فعال" : "نیازمند بررسی"}
              </Badge>
            </span>
            <span className="inline-flex items-center gap-2">
              PostgreSQL{" "}
              <Badge
                variant={health.database === "connected" ? "success" : "danger"}
                size="sm"
              >
                {health.database === "connected" ? "متصل" : "قطع"}
              </Badge>
            </span>
            <Link
              to="/management/health"
              className="font-semibold text-[var(--forest)] underline"
            >
              جزئیات سلامت
            </Link>
          </section>

          <section
            aria-label="سلامت انتساب مدیران علمی"
            className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--ink)]">
                سلامت انتساب مدیران علمی
              </h2>
              <Link
                to="/management/health"
                className="text-xs font-semibold text-[var(--forest)] underline"
              >
                وضعیت زیرساخت
              </Link>
            </div>
            <MetricStrip
              label="تعداد هشدارهای انتساب"
              items={[
                {
                  label: "مدیر غیرفعال یا بدون نقش",
                  value: supervisorHealth.inactiveSupervisorAssignmentsCount,
                  tone: supervisorHealth.inactiveSupervisorAssignmentsCount
                    ? "warning"
                    : "success",
                },
                {
                  label: "انتساب لغوشده",
                  value: supervisorHealth.revokedSupervisorAssignmentsCount,
                  tone: supervisorHealth.revokedSupervisorAssignmentsCount
                    ? "warning"
                    : "success",
                },
                {
                  label: "همکار قدیمی",
                  value: supervisorHealth.legacyCollaboratorAssignmentsCount,
                  tone: supervisorHealth.legacyCollaboratorAssignmentsCount
                    ? "warning"
                    : "success",
                },
                {
                  label: "پرونده ناسازگار",
                  value: supervisorHealth.caseSupervisorMismatchCount,
                  tone: supervisorHealth.caseSupervisorMismatchCount
                    ? "warning"
                    : "success",
                },
              ]}
            />
            {supervisorHealth.issues.length > 0 ? (
              <div className="divide-y divide-[var(--line)] text-xs">
                {supervisorHealth.issues.slice(0, 8).map((issue, index) => (
                  <div
                    key={`${issue.type}-${issue.entityId}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span>{supervisorIssueLabel(issue.type)}</span>
                    {issue.type.startsWith("CASE_") ||
                    issue.type === "LEGACY_COLLABORATOR_ASSIGNMENT" ? (
                      <Link
                        className="font-mono text-[var(--forest)] underline"
                        to={`/projects/${encodeURIComponent(issue.entityId)}`}
                      >
                        {issue.caseCode ?? issue.entityId}
                      </Link>
                    ) : (
                      <Link
                        className="font-mono text-[var(--forest)] underline"
                        to={`/tracking/assignments?userId=${encodeURIComponent(issue.entityId)}`}
                      >
                        {issue.entityId}
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--muted)]">
                ناسازگاری فعالی پیدا نشد.
              </p>
            )}
          </section>

          <nav
            aria-label="دسترسی‌های مدیریتی"
            className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[var(--line)] pt-3 text-sm font-semibold text-[var(--forest)]"
          >
            <Link to="/management/managers">مدیریت حساب‌های مدیران</Link>
            <Link to="/management/settings">تنظیمات سامانه</Link>
            <Link to="/management/archive">آرشیو داده‌ها</Link>
          </nav>
        </div>
      ) : activeTab === "settings" ? (
        <div className="space-y-4">
          <Card
            variant="default"
            title="پیکربندی مهلت استاندارد مراحل پژوهش"
          >
            <form
              onSubmit={(e) => void handleSaveDeadlines(e)}
              className="max-w-2xl space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {DEADLINE_KEYS.map((item) => (
                  <Input
                    key={item.key}
                    label={item.label}
                    type="number"
                    min={1}
                    max={365}
                    dir="ltr"
                    required
                    value={deadlines[item.key] ?? item.fallback}
                    onChange={(e) =>
                      setDeadlines((prev) => ({
                        ...prev,
                        [item.key]: e.target.value,
                      }))
                    }
                  />
                ))}
              </div>
              <Button
                type="submit"
                variant="primary"
                loading={savingSettings}
                icon={<Save className="h-4 w-4" />}
              >
                ذخیره تنظیمات در سرور
              </Button>
            </form>
          </Card>

          {extraSettings.length > 0 && (
            <Card variant="default" title="سایر تنظیمات ثبت‌شده">
              <div className="divide-y divide-[#087674]/10 text-xs">
                {extraSettings.map((setting) => (
                  <div
                    key={setting.key}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <div
                        dir="ltr"
                        className="font-mono font-semibold text-[#162F48]"
                      >
                        {setting.key}
                      </div>
                      {setting.description && (
                        <div className="text-[#496479]">
                          {setting.description}
                        </div>
                      )}
                    </div>
                    <Badge variant="neutral" size="sm">
                      {setting.value}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      ) : activeTab === "archive" ? (
        <div className="space-y-4">
          <Card
            variant="default"
            title="انجماد و آرشیو داده‌ها بدون حذف فیزیکی (BR-19)"
          >
            <form
              onSubmit={(e) => void handleRunArchive(e)}
              className="grid gap-3 md:grid-cols-3 md:items-end"
            >
              <label className="block space-y-1 text-xs font-medium text-[#162F48]">
                نوع موجودیت
                <select
                  value={archiveTargetType}
                  onChange={(e) =>
                    setArchiveTargetType(e.target.value as ArchiveTargetType)
                  }
                  className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-xs text-[#162F48]"
                >
                  <option value="RESEARCH_CASE">پرونده پژوهش</option>
                  <option value="APPLICANT">پرونده متقاضی</option>
                  <option value="CONVERSATION">گفت‌وگو</option>
                </select>
              </label>

              {archiveTargetType === "RESEARCH_CASE" &&
              caseOptions.length > 0 ? (
                <label className="block space-y-1 text-xs font-medium text-[#162F48]">
                  انتخاب پرونده پژوهشی
                  <select
                    value={archiveTargetId}
                    onChange={(e) => setArchiveTargetId(e.target.value)}
                    className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-xs text-[#162F48]"
                  >
                    {caseOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <Input
                  label="شناسه UUID هدف"
                  dir="ltr"
                  required
                  value={archiveTargetId}
                  onChange={(e) => setArchiveTargetId(e.target.value)}
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                />
              )}

              <Button
                type="submit"
                variant="primary"
                loading={runningArchive}
                icon={<Archive className="h-4 w-4" />}
              >
                ثبت کار آرشیو
              </Button>
            </form>
          </Card>

          {archiveJobs.length === 0 ? (
            <EmptyState
              title="سابقه آرشیوی ثبت نشده است"
              description="هنوز عملیات انجمادی در سرور اجرا نشده است."
            />
          ) : (
            <Card
              variant="default"
              title={`تاریخچه اسنپ‌شات‌ها (${archiveJobs.length})`}
            >
              <div className="space-y-2.5">
                {archiveJobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#087674]/15 bg-[#EAF3FA]/45 p-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            job.status === "COMPLETED"
                              ? "success"
                              : job.status === "FAILED"
                                ? "danger"
                                : "warning"
                          }
                          size="sm"
                        >
                          {statusLabelFa(job.status)}
                        </Badge>
                        <span className="font-semibold text-[#162F48]">
                          {job.targetType}
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono text-[11px] text-[#496479]"
                        >
                          {job.targetId}
                        </span>
                      </div>
                      {job.storageLocation && (
                        <div
                          dir="ltr"
                          className="font-mono text-[11px] text-[#496479]"
                        >
                          {job.storageLocation}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-[#496479]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {new Date(job.createdAt).toLocaleString("fa-IR")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      ) : activeTab === "managers" ? (
        <div className="space-y-4">
          <Card variant="default" padding="sm">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
              <input
                type="search"
                aria-label="جست‌وجوی مدیران"
                value={query.get("q") ?? ""}
                onChange={(e) => {
                  const next = new URLSearchParams(query);
                  e.target.value
                    ? next.set("q", e.target.value)
                    : next.delete("q");
                  navigate({ search: next.toString() }, { replace: true });
                }}
                placeholder="جست‌وجوی نام، شماره همراه یا نقش..."
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2 pr-9 pl-3 text-sm text-[#162F48]"
              />
            </div>
          </Card>

          {filteredManagers.length === 0 ? (
            <EmptyState
              title="مدیری یافت نشد"
              description="عبارت جست‌وجو را تغییر دهید یا مدیر جدید بسازید."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredManagers.map((m) => (
                <Card key={m.id} variant="default" className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#162F48]">
                        {m.fullName}
                      </h3>
                    </div>
                    <Badge variant="info" size="sm">
                      {getRoleLabel(m.role as never)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#087674]/10 pt-2 text-[11px] text-[#496479]">
                    <span>
                      وضعیت:{" "}
                      <strong
                        className={
                          m.isActive ? "text-[#087674]" : "text-[#B43A31]"
                        }
                      >
                        {m.isActive ? "فعال" : "معلق"}
                      </strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        icon={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => openEditManager(m)}
                      >
                        ویرایش
                      </Button>
                      <UserCredentialsButton
                        userId={m.id}
                        userName={m.fullName}
                        targetRoles={[m.role]}
                      />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "users" ? (
        <div className="space-y-4">
          <Card variant="default" padding="sm">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
              <input
                type="search"
                aria-label="جست‌وجوی کاربران"
                value={query.get("q") ?? ""}
                onChange={(e) => {
                  const next = new URLSearchParams(query);
                  e.target.value
                    ? next.set("q", e.target.value)
                    : next.delete("q");
                  navigate({ search: next.toString() }, { replace: true });
                }}
                placeholder="جست‌وجوی نام، شماره همراه یا کد کاربری..."
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2 pr-9 pl-3 text-sm text-[#162F48]"
              />
            </div>
          </Card>

          {filteredDirectoryUsers.length === 0 ? (
            <EmptyState
              title="کاربری یافت نشد"
              description="عبارت جست‌وجو را تغییر دهید."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredDirectoryUsers.map((u) => (
                <Card key={u.id} variant="default" className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#162F48]">
                        {u.fullName}
                      </h3>
                      <p dir="ltr" className="text-right font-mono text-xs text-[#496479]">
                        {u.phoneNumber}
                      </p>
                    </div>
                    <Badge variant="info" size="sm">
                      {getRoleLabel(u.role)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#087674]/10 pt-2 text-[11px] text-[#496479]">
                    <span>
                      وضعیت:{" "}
                      <strong
                        className={
                          u.isActive ? "text-[#087674]" : "text-[#B43A31]"
                        }
                      >
                        {u.isActive ? "فعال" : "معلق"}
                      </strong>
                      {" · "}
                      سطح: {u.stage === "INTERN" ? "کارورز" : "کارآموز"}
                    </span>
                    <UserCredentialsButton
                      userId={u.id}
                      userName={u.fullName}
                      targetRoles={u.roles}
                    />
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card variant="default" className="space-y-3">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-[#087674]" />
              <h3 className="text-sm font-bold text-[#162F48]">
                وضعیت پایگاه‌داده و سرویس سامانه
              </h3>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span>وضعیت سرویس:</span>
              <Badge
                variant={health?.status === "ok" ? "success" : "danger"}
                size="sm"
              >
                {health?.status === "ok" ? "سالم و فعال" : "نیازمند بررسی"}
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span>پایگاه‌داده PostgreSQL:</span>
              <Badge
                variant={
                  health?.database === "connected" ? "success" : "danger"
                }
                size="sm"
              >
                {health?.database === "connected" ? "متصل" : "قطع"}
              </Badge>
            </div>
          </Card>

          <Card variant="default" className="space-y-3">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-[#087674]" />
              <h3 className="text-sm font-bold text-[#162F48]">مشخصات اجرا</h3>
            </div>
            <dl className="space-y-1.5 text-xs text-[#496479]">
              <div className="flex justify-between">
                <dt>نسخه سرویس:</dt>
                <dd className="font-mono font-semibold text-[#162F48]">
                  {health?.version ?? "-"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>مدت کارکرد پیوسته (ثانیه):</dt>
                <dd className="font-mono font-semibold text-[#162F48]">
                  {health?.uptime ?? 0}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>آخرین بررسی:</dt>
                <dd className="font-semibold text-[#162F48]">
                  {health?.timestamp
                    ? new Date(health.timestamp).toLocaleString("fa-IR")
                    : "-"}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      )}

      {isCreateOpen && (
        <Modal
          isOpen
          onClose={() => setIsCreateOpen(false)}
          title="تعریف مدیر سیستمی جدید"
          maxWidth="md"
        >
          <form
            onSubmit={(e) => void handleCreateManager(e)}
            className="space-y-4 text-right"
          >
            <Input
              label="نام و نام خانوادگی"
              required
              value={newMgrName}
              onChange={(e) => setNewMgrName(e.target.value)}
            />
            <Input
              label="شماره همراه"
              type="tel"
              dir="ltr"
              required
              value={newMgrPhone}
              onChange={(e) => setNewMgrPhone(e.target.value)}
              placeholder="09121234567"
            />
            <label className="block space-y-1 text-xs font-medium text-[#162F48]">
              نقش سازمانی
              <select
                value={newMgrRole}
                onChange={(e) => setNewMgrRole(e.target.value)}
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-xs text-[#162F48]"
              >
                <option value="SCIENTIFIC_SUPERVISOR">مدیر علمی</option>
                <option value="PROVINCIAL_DIRECTOR">مدیر استانی</option>
                <option value="SUPPORT_DIRECTOR">مدیر پشتیبانی</option>
                <option value="TRACKING_DIRECTOR">مدیر پیگیری</option>
                <option value="SYSTEM_ADMIN">مدیر سامانه</option>
                <option value="EXECUTIVE_DIRECTOR">مدیر اجرایی</option>
              </select>
            </label>
            <PasswordInput
              label="گذرواژه اولیه (حداقل ۸ کاراکتر)"
              required
              minLength={8}
              value={newMgrPassword}
              onChange={(e) => setNewMgrPassword(e.target.value)}
            />
            <div className="flex justify-end gap-2 border-t border-[#087674]/10 pt-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsCreateOpen(false)}
              >
                انصراف
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={creatingMgr}
                icon={<UserPlus className="h-4 w-4" />}
              >
                ایجاد حساب
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {editingMgr && (
        <Modal
          isOpen
          onClose={() => setEditingMgr(null)}
          title={`ویرایش مدیر: ${editingMgr.fullName}`}
          maxWidth="md"
        >
          <form
            onSubmit={(e) => void handleEditManager(e)}
            className="space-y-4 text-right"
          >
            <Input
              label="نام و نام خانوادگی"
              required
              value={editMgrName}
              onChange={(e) => setEditMgrName(e.target.value)}
            />
            <Input
              label="شماره همراه"
              type="tel"
              dir="ltr"
              required
              value={editMgrPhone}
              onChange={(e) => setEditMgrPhone(e.target.value)}
              placeholder="09121234567"
            />
            <label className="block space-y-1 text-xs font-medium text-[#162F48]">
              نقش سازمانی
              <select
                value={editMgrRole}
                onChange={(e) => setEditMgrRole(e.target.value)}
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-xs text-[#162F48]"
              >
                <option value="SCIENTIFIC_SUPERVISOR">مدیر علمی</option>
                <option value="PROVINCIAL_DIRECTOR">مدیر استانی</option>
                <option value="SUPPORT_DIRECTOR">مدیر پشتیبانی</option>
                <option value="TRACKING_DIRECTOR">مدیر پیگیری</option>
                <option value="SYSTEM_ADMIN">مدیر سامانه</option>
                <option value="EXECUTIVE_DIRECTOR">مدیر اجرایی</option>
              </select>
            </label>
            <PasswordInput
              label="رمز عبور جدید (اختیاری - در صورت خالی بودن تغییر نمی‌کند)"
              minLength={8}
              value={editMgrPassword}
              onChange={(e) => setEditMgrPassword(e.target.value)}
            />
            <div className="flex justify-end gap-2 border-t border-[#087674]/10 pt-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditingMgr(null)}
              >
                انصراف
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={savingEditMgr}
                icon={<Save className="h-4 w-4" />}
              >
                ذخیره تغییرات
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
