import { auditActionLabelFa, auditEntityLabelFa } from "../../shared/labels-fa.js";
import React, { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { Pencil } from "lucide-react";
import {
  Clock,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "../../shared/icons/index.js";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import type {
  AuditEventDto,
  GeneralDirectorSummary,
  TrackingWorklistPerson,
} from "@tstaff/contracts";
import { IRAN_PROVINCES, provinceNameFromId } from "@tstaff/contracts";
import { getRoleLabel } from "../../app/navigation.js";
import { useAuth } from "../../features/auth/AuthContext.js";
import { UserCredentialsButton } from "../../features/auth/UserCredentialsButton.js";
import { usePortalSection } from "../../app/usePortalSection.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Input } from "../../shared/ui/Input.js";
import { PasswordInput } from "../../shared/ui/PasswordInput.js";
import { Modal } from "../../shared/ui/Modal.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { TrackingAssignmentsTab } from "./TrackingAssignmentsTab.js";
import { WorkQueue } from "../../features/supervision/ScientificSupervisorDashboard.js";
import { SupervisorPeopleView } from "../../features/supervision/SupervisorPeopleView.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

interface TrackingDirectorPortalProps {
  onNotify: (
    type: "success" | "error" | "info" | "warning",
    title: string,
    message?: string,
  ) => void;
}

interface ManagerRecord {
  id: string;
  fullName: string;
  phoneNumber: string;
  role: string;
  stage: string;
  isActive: boolean;
  createdAt?: string;
}

interface ExecutiveScenarioApproval {
  id: string;
  title: string;
  caseTitle: string;
  caseCode: string;
}

interface ProvincialScopeRow {
  managerId: string;
  provinceId: string;
  assignedAt: string;
  revokedAt?: string | null;
}

const trackingTitles = {
  pipeline: "پایش شبکه",
  users: "کاربران",
  managers: "مدیران",
  assignments: "انتساب‌ها",
  audit: "تاریخچهٔ نظارت",
};

export const TrackingDirectorPortal: React.FC<TrackingDirectorPortalProps> = ({
  onNotify,
}) => {
  const { currentUser } = useAuth();
  const activeTab = usePortalSection<
    "pipeline" | "users" | "managers" | "assignments" | "audit"
  >(
    {
      "/tracking/pipeline": "pipeline",
      "/tracking/users": "users",
      "/tracking/managers": "managers",
      "/tracking/assignments": "assignments",
      "/tracking/audit": "audit",
    },
    "pipeline",
  );
  const [query] = useSearchParams();
  const navigate = useNavigate();

  const [managers, setManagers] = useState<ManagerRecord[]>([]);
  const [scopes, setScopes] = useState<ProvincialScopeRow[]>([]);
  const [summary, setSummary] = useState<GeneralDirectorSummary | null>(null);
  const [worklist, setWorklist] = useState<TrackingWorklistPerson[]>([]);
  const [pendingScenarios, setPendingScenarios] = useState<ExecutiveScenarioApproval[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEventDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newMgrName, setNewMgrName] = useState("");
  const [newMgrPhone, setNewMgrPhone] = useState("");
  const [newMgrRole, setNewMgrRole] = useState("SCIENTIFIC_SUPERVISOR");
  const [newMgrProvinceId, setNewMgrProvinceId] = useState("");
  const [newMgrPassword, setNewMgrPassword] = useState("");
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  const [scopePickByManager, setScopePickByManager] = useState<
    Record<string, string>
  >({});
  const [suspendTarget, setSuspendTarget] = useState<ManagerRecord | null>(
    null,
  );
  const [suspendReason, setSuspendReason] = useState("");
  const [editingMgr, setEditingMgr] = useState<ManagerRecord | null>(null);
  const [editMgrName, setEditMgrName] = useState("");
  const [editMgrPhone, setEditMgrPhone] = useState("");
  const [editMgrRole, setEditMgrRole] = useState("SCIENTIFIC_SUPERVISOR");
  const [editMgrPassword, setEditMgrPassword] = useState("");

  const executive = currentUser?.role === "EXECUTIVE_DIRECTOR";
  const managerGroup = query.get("group") === "scientific" ? "scientific" : "provincial";
  const managerRole = managerGroup === "scientific" ? "SCIENTIFIC_SUPERVISOR" : "PROVINCIAL_DIRECTOR";
  const viewedUserId = activeTab === "users" ? query.get("userId") : null;
  const searchTerm = query.get("q") ?? "";

  const loadTabData = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    if (!background) setError(null);
    try {
      if (activeTab === "pipeline") {
        const [sumRes, worklistRes, scenarioRes] = await Promise.all(
          [
            apiClient.get<GeneralDirectorSummary>(
              "/reporting/general-director-summary",
            ),
            apiClient.get<TrackingWorklistPerson[]>(executive ? "/reporting/executive-overdue-worklist" : "/reporting/tracking-worklist"),
            executive
              ? apiClient.get<ExecutiveScenarioApproval[]>("/executive/scenarios/pending")
              : Promise.resolve([] as ExecutiveScenarioApproval[]),
          ],
        );
        setSummary(sumRes);
        setWorklist(worklistRes);
        setPendingScenarios(scenarioRes);
      } else if (activeTab === "managers") {
        const [mgrRes, scopeRes] = await Promise.all([
          apiClient.get<ManagerRecord[]>("/users/managers"),
          apiClient.get<ProvincialScopeRow[]>("/organization/scopes"),
        ]);
        setManagers(mgrRes);
        setScopes(scopeRes.filter((s) => !s.revokedAt));
      } else if (activeTab === "assignments" || viewedUserId) {
        setManagers(await apiClient.get<ManagerRecord[]>("/users/managers"));
      } else if (activeTab === "audit") {
        const qs = new URLSearchParams({ limit: "50" });
        if (searchTerm.trim()) qs.set("q", searchTerm.trim());
        setAuditEvents(
          await apiClient.get<AuditEventDto[]>(
            `/audit-events?${qs.toString()}`,
          ),
        );
      }
      setError(null);
    } catch (err) {
      if (background) return;
      setError(
        err instanceof Error ? err.message : "دریافت اطلاعات شبکه ناموفق بود.",
      );
    } finally {
      if (!background) setLoading(false);
    }
  }, [activeTab, executive, searchTerm, viewedUserId]);

  useAutoRefresh(() => loadTabData(true), !loading && !busy && !isCreateModalOpen && !suspendTarget);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  const setSearchQuery = (value: string) => {
    const next = new URLSearchParams(query);
    value ? next.set("q", value) : next.delete("q");
    navigate({ search: next.toString() }, { replace: true });
  };

  const handleCreateManager = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^09\d{9}$/.test(newMgrPhone.trim())) {
      onNotify(
        "error",
        "خطا در شماره همراه",
        "شماره همراه باید ۱۱ رقم بوده و با 09 آغاز شود.",
      );
      return;
    }
    const confirmed = await confirm({
      title: "تعریف مدیر جدید",
      message: `آیا از ایجاد حساب کاربری برای «${newMgrName.trim()}» با نقش «${getRoleLabel(newMgrRole)}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const created = await apiClient.post<{ id: string }>("/users/managers", {
        fullName: newMgrName.trim(),
        phoneNumber: newMgrPhone.trim(),
        role: newMgrRole,
        password: newMgrPassword,
      });
      if (newMgrRole === "PROVINCIAL_DIRECTOR" && newMgrProvinceId) {
        await apiClient.post("/organization/provincial-scopes", {
          managerId: created.id,
          provinceId: newMgrProvinceId,
        });
      }
      onNotify(
        "success",
        "مدیر جدید ایجاد شد",
        `حساب «${newMgrName}» فعال گردید.`,
      );
      setIsCreateModalOpen(false);
      setNewMgrName("");
      setNewMgrPhone("");
      setNewMgrPassword("");
      setNewMgrProvinceId("");
      if (executive) {
        const next = new URLSearchParams(query);
        next.set("group", newMgrRole === "SCIENTIFIC_SUPERVISOR" ? "scientific" : "provincial");
        next.delete("q");
        navigate({ search: next.toString() }, { replace: true });
      }
      await loadTabData();
    } catch (err) {
      onNotify(
        "error",
        "ایجاد مدیر انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const openEditManager = (m: ManagerRecord) => {
    setEditingMgr(m);
    setEditMgrName(m.fullName);
    setEditMgrPhone(m.phoneNumber);
    setEditMgrRole(m.role);
    setEditMgrPassword("");
  };

  const handleEditManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMgr) return;
    if (!/^09\d{9}$/.test(editMgrPhone.trim())) {
      onNotify("error", "شماره همراه معتبر نیست", "شماره همراه باید ۱۱ رقم بوده و با 09 آغاز شود.");
      return;
    }
    const confirmed = await confirm({
      title: "ذخیره تغییرات مدیر",
      message: `آیا از به‌روزرسانی مشخصات «${editingMgr.fullName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.patch(`/users/managers/${encodeURIComponent(editingMgr.id)}`, {
        fullName: editMgrName.trim(),
        phoneNumber: editMgrPhone.trim(),
        role: editMgrRole,
        ...(editMgrPassword.trim() ? { password: editMgrPassword } : {}),
      });
      onNotify("success", "مشخصات مدیر به‌روزرسانی شد");
      setEditingMgr(null);
      await loadTabData();
    } catch (err) {
      onNotify("error", "ویرایش مدیر انجام نشد", err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleAssignProvinceScope = async (managerId: string) => {
    const provinceId = scopePickByManager[managerId];
    if (!provinceId) return;
    const managerName = managers.find((m) => m.id === managerId)?.fullName ?? "مدیر";
    const provinceName = provinceNameFromId(provinceId) ?? provinceId;
    const confirmed = await confirm({
      title: "افزودن قلمرو استان",
      message: `آیا از افزودن قلمرو «${provinceName}» به «${managerName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post("/organization/provincial-scopes", {
        managerId,
        provinceId,
      });
      setScopePickByManager((prev) => ({ ...prev, [managerId]: "" }));
      onNotify("success", "قلمرو استان ثبت شد");
      await loadTabData();
    } catch (err) {
      onNotify(
        "error",
        "ثبت قلمرو استان انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeProvinceScope = async (
    managerId: string,
    provinceId: string,
  ) => {
    const managerName = managers.find((m) => m.id === managerId)?.fullName ?? "مدیر";
    const provinceName = provinceNameFromId(provinceId) ?? provinceId;
    const confirmed = await confirm({
      title: "لغو قلمرو استان",
      message: `آیا از لغو قلمرو «${provinceName}» برای «${managerName}» مطمئن هستید؟`,
      variant: "danger",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.delete(
        `/organization/provincial-scopes/${encodeURIComponent(managerId)}/${encodeURIComponent(provinceId)}`,
      );
      onNotify("info", "قلمرو استان لغو شد");
      await loadTabData();
    } catch (err) {
      onNotify(
        "error",
        "لغو قلمرو انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleManagerActive = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!suspendTarget || suspendReason.trim().length < 5) return;
    const confirmed = await confirm({
      title: suspendTarget.isActive ? "تعلیق حساب مدیر" : "فعال‌سازی مجدد مدیر",
      message: suspendTarget.isActive
        ? `آیا از تعلیق حساب «${suspendTarget.fullName}» مطمئن هستید؟`
        : `آیا از فعال‌سازی مجدد حساب «${suspendTarget.fullName}» مطمئن هستید؟`,
      variant: suspendTarget.isActive ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      if (suspendTarget.isActive) {
        await apiClient.post(
          `/users/${encodeURIComponent(suspendTarget.id)}/suspend`,
          { reason: suspendReason.trim() },
        );
        onNotify("warning", "حساب مدیر تعلیق شد");
      } else {
        await apiClient.post(
          `/users/${encodeURIComponent(suspendTarget.id)}/reactivate`,
          { reason: suspendReason.trim() },
        );
        onNotify("success", "حساب مدیر فعال شد");
      }
      setSuspendTarget(null);
      setSuspendReason("");
      await loadTabData();
    } catch (err) {
      onNotify(
        "error",
        "تغییر وضعیت حساب انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const filteredManagers = managers.filter((m) => {
    if (executive && m.role !== managerRole) return false;
    const q = searchTerm.trim().toLowerCase();
    return (
      !q ||
      `${m.fullName} ${m.phoneNumber} ${getRoleLabel(m.role as never)}`
        .toLowerCase()
        .includes(q)
    );
  });

  const peopleQueueRows = [
    ...worklist.map(({ id, fullName, phoneNumber, role, kind, pendingCount, oldestPendingAt, scientificManager, provincialManager }) => {
        const key = encodeURIComponent(id);
        const isTrainee = role === "INTERN" || role === "APPRENTICE";
        const assignmentPath = isTrainee ? `/tracking/users?userId=${key}` : undefined;
        return {
          to: kind === "applicant" ? `/admissions/${key}`
            : isTrainee ? `/tracking/users?userId=${key}` : `/tracking/managers?q=${encodeURIComponent(fullName || phoneNumber)}`,
          name: fullName || "کاربر بدون نام",
          phoneNumber, group: role ? getRoleLabel(role) : "پذیرش علمی",
          count: pendingCount, date: oldestPendingAt,
          managers: { scientific: scientificManager, provincial: provincialManager },
          assignmentPath,
        };
      }),
    ...pendingScenarios.map((scenario) => ({
        to: `/executive/scenarios?scenarioId=${encodeURIComponent(scenario.id)}`,
        name: scenario.title,
        phoneNumber: scenario.caseCode ?? "",
        group: "تأیید اجرایی سناریو",
        count: 1,
        date: null,
        searchText: scenario.caseTitle,
      })),
  ].sort((left, right) => Number(right.count > 0) - Number(left.count > 0)
        || (left.date ?? "9999").localeCompare(right.date ?? "9999")
        || left.name.localeCompare(right.name, "fa"));

  const peopleQueue = activeTab === "pipeline" ? (
    <WorkQueue tracking rows={peopleQueueRows} />
  ) : null;

  const createManagerButton = (
    <Button variant="primary" size="sm" icon={<UserPlus className="h-3.5 w-3.5" />}
      onClick={() => {
        if (executive) setNewMgrRole(managerRole);
        setIsCreateModalOpen(true);
      }}>
      تعریف مدیر جدید
    </Button>
  );

  if (activeTab === "assignments" &&
    (currentUser?.role === "TRACKING_DIRECTOR" || currentUser?.role === "EXECUTIVE_DIRECTOR")) {
    const userId = query.get("userId");
    return <Navigate replace to={userId ? `/tracking/users?userId=${encodeURIComponent(userId)}` : "/tracking/users"} />;
  }

  return (
    <div className="space-y-5">
      {activeTab !== "pipeline" && activeTab !== "users" && <PageHeader
        title={trackingTitles[activeTab]}
        actions={activeTab === "managers" && !executive ? createManagerButton : undefined}
      />}

      {loading ? (
        <LoadingState message="در حال دریافت داده‌های شبکه..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadTabData()} />
      ) : activeTab === "users" ? (
        viewedUserId ? (
          <TrackingAssignmentsTab key={viewedUserId} managers={managers} onNotify={onNotify} embedded />
        ) : <SupervisorPeopleView onNotify={onNotify} tracking />
      ) : activeTab === "pipeline" &&
        summary ? (
        <div className="space-y-5">
          <div className="scientific-dashboard">
            {peopleQueue}
          </div>

          <div className="space-y-2">
            <p className="text-xs text-[var(--muted)]">
              {summary.totalUsers.toLocaleString("fa-IR")} کاربر و{" "}
              {summary.totalApplicants.toLocaleString("fa-IR")} پروندهٔ پذیرش در
              شبکه
            </p>
          </div>

        </div>
      ) : activeTab === "managers" ? (
        <div className="space-y-4">
          {executive && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2" role="group" aria-label="گروه مدیران">
              {(["provincial", "scientific"] as const).map((group) => (
                <Button key={group} aria-pressed={managerGroup === group}
                  variant={managerGroup === group ? "primary" : "secondary"}
                  onClick={() => {
                    const next = new URLSearchParams(query);
                    next.set("group", group);
                    navigate({ search: next.toString() });
                  }}>
                  {group === "provincial" ? "استان" : "علمی"}
                </Button>
              ))}
              </div>
              {createManagerButton}
            </div>
          )}
          <Card variant="default" padding="sm">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
              <input
                type="search"
                aria-label="جست‌وجوی مدیران"
                value={searchTerm}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جست‌وجوی نام، شماره همراه یا نقش..."
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2 pr-9 pl-3 text-sm text-[#162F48]"
              />
            </div>
          </Card>

          {filteredManagers.length === 0 ? (
            <EmptyState
              title="مدیری یافت نشد"
              description="عبارت جست‌وجو را تغییر دهید یا مدیر جدید بسازید."
              icon={<Users className="h-6 w-6" />}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredManagers.map((m) => {
                const mgrScopes = scopes.filter((s) => s.managerId === m.id);
                return (
                  <Card key={m.id} variant="default" className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#162F48]">
                          {m.fullName}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant={m.isActive ? "success" : "danger"}
                          size="sm"
                        >
                          {m.isActive ? "فعال" : "معلق"}
                        </Badge>
                        <Badge variant="info" size="sm">
                          {getRoleLabel(m.role as never)}
                        </Badge>
                      </div>
                    </div>

                    {m.role === "PROVINCIAL_DIRECTOR" && (
                      <div className="space-y-2 border-t border-[#087674]/10 pt-2.5 text-xs">
                        <div className="font-semibold text-[#162F48]">
                          قلمرو استان‌ها:
                        </div>
                        {mgrScopes.length === 0 ? (
                          <p className="text-[#496479]">
                            استانی منتسب نشده است.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {mgrScopes.map((s) => (
                              <span
                                key={s.provinceId}
                                className="inline-flex items-center gap-1 rounded-full border border-[#087674]/20 bg-[#EAF3FA] px-2.5 py-1 text-[11px] font-medium text-[#162F48]"
                              >
                                {provinceNameFromId(s.provinceId) ??
                                  s.provinceId}
                                <button
                                  type="button"
                                  aria-label={`لغو قلمرو ${provinceNameFromId(s.provinceId) ?? ""}`}
                                  onClick={() =>
                                    void handleRevokeProvinceScope(
                                      m.id,
                                      s.provinceId,
                                    )
                                  }
                                  className="text-[#B43A31] hover:opacity-75"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`افزودن استان برای ${m.fullName}`}
                            value={scopePickByManager[m.id] ?? ""}
                            onChange={(e) =>
                              setScopePickByManager((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            className="flex-1 rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#162F48]"
                          >
                            <option value="">انتخاب استان...</option>
                            {IRAN_PROVINCES.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={busy}
                            disabled={!scopePickByManager[m.id]}
                            onClick={() => void handleAssignProvinceScope(m.id)}
                          >
                            افزودن قلمرو
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#087674]/10 pt-2">
                      {(executive || !["SUPPORT_DIRECTOR", "EXECUTIVE_DIRECTOR", "SYSTEM_ADMIN"].includes(m.role)) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          icon={<Pencil className="h-3.5 w-3.5" />}
                          onClick={() => openEditManager(m)}
                        >
                          ویرایش
                        </Button>
                      )}
                      <UserCredentialsButton
                        userId={m.id}
                        userName={m.fullName}
                        targetRoles={[m.role]}
                      />
                      <Button
                        variant={m.isActive ? "danger" : "primary"}
                        size="sm"
                        onClick={() => {
                          setSuspendTarget(m);
                          setSuspendReason("");
                        }}
                      >
                        {m.isActive ? "تعلیق مدیر" : "فعال‌سازی مجدد"}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === "assignments" ? (
        <TrackingAssignmentsTab managers={managers} onNotify={onNotify} />
      ) : (
        <div className="space-y-4">
          <Card variant="default" padding="sm">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-56">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
                <input
                  type="search"
                  aria-label="جست‌وجو در تاریخچه نظارت"
                  value={searchTerm}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جست‌وجو بر اساس نوع رخداد یا شناسه..."
                  className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2 pr-9 pl-3 text-sm text-[#162F48]"
                />
              </div>
              <Badge variant="info" size="sm">
                D-04 · ممیزی تغییرناپذیر
              </Badge>
            </div>
          </Card>

          {auditEvents.length === 0 ? (
            <EmptyState
              title="رخداد ممیزی یافت نشد"
              description="هنوز رخدادی مطابق فیلتر ثبت نشده است."
              icon={<ShieldCheck className="h-6 w-6" />}
            />
          ) : (
            <Card variant="default" padding="none">
              <ul className="divide-y divide-[#087674]/10 text-xs">
                {auditEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex flex-col gap-1.5 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="neutral" size="sm">
                          {auditActionLabelFa(ev.action)}
                        </Badge>
                        <span className="font-semibold text-[#162F48]">
                          {auditEntityLabelFa(ev.aggregateType)}
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono text-[11px] text-[#496479]"
                        >
                          {ev.aggregateId}
                        </span>
                      </div>
                      {ev.payload != null && (
                        <div
                          dir="ltr"
                          className="max-w-2xl truncate font-mono text-[11px] text-[#496479]"
                        >
                          {JSON.stringify(ev.payload)}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1 text-[11px] text-[#496479]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {new Date(ev.createdAt).toLocaleString("fa-IR")}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {isCreateModalOpen && (
        <Modal
          isOpen
          onClose={() => setIsCreateModalOpen(false)}
          title="تعریف مدیر جدید در شبکه"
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
              placeholder="09123456789"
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
                {!executive && (
                  <option value="TRACKING_DIRECTOR">مدیر پیگیری</option>
                )}
              </select>
            </label>
            {newMgrRole === "PROVINCIAL_DIRECTOR" && (
              <label className="block space-y-1 text-xs font-medium text-[#162F48]">
                استان قلمرو اولیه (اختیاری)
                <select
                  value={newMgrProvinceId}
                  onChange={(e) => setNewMgrProvinceId(e.target.value)}
                  className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-xs text-[#162F48]"
                >
                  <option value="">انتخاب پس از ایجاد...</option>
                  {IRAN_PROVINCES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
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
                onClick={() => setIsCreateModalOpen(false)}
              >
                انصراف
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                icon={<UserPlus className="h-4 w-4" />}
              >
                ایجاد و فعال‌سازی
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {suspendTarget && (
        <Modal
          isOpen
          onClose={() => setSuspendTarget(null)}
          title={
            suspendTarget.isActive
              ? `تعلیق ${suspendTarget.fullName}`
              : `فعال‌سازی ${suspendTarget.fullName}`
          }
          maxWidth="md"
        >
          <form
            onSubmit={(e) => void handleToggleManagerActive(e)}
            className="space-y-4 text-right"
          >
            <label className="block space-y-1.5 text-xs font-medium text-[#162F48]">
              دلیل اقدام (حداقل ۵ کاراکتر · D-04)
              <textarea
                required
                minLength={5}
                rows={3}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <div className="flex justify-end gap-2 border-t border-[#087674]/10 pt-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setSuspendTarget(null)}
              >
                انصراف
              </Button>
              <Button
                type="submit"
                variant={suspendTarget.isActive ? "danger" : "primary"}
                loading={busy}
              >
                تأیید و ثبت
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
              placeholder="09123456789"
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
                <option value="TRACKING_DIRECTOR">مدیر پیگیری</option>
                {executive && <option value="SUPPORT_DIRECTOR">مدیر پشتیبانی</option>}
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
                loading={busy}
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
