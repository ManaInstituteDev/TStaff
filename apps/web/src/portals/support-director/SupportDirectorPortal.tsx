import React, { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import {
  CheckCircle2,
  LifeBuoy,
  Search,
  Send,
  UserX,
} from "../../shared/icons/index.js";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { IRAN_PROVINCES, type DirectoryUserDto } from "@tstaff/contracts";
import { SegmentedSwitch } from "../../shared/ui/SegmentedSwitch.js";
import { getRoleLabel } from "../../app/navigation.js";
import { usePortalSection } from "../../app/usePortalSection.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Modal } from "../../shared/ui/Modal.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { ResponsiveDisclosure } from "../../shared/ui/ResponsiveDisclosure.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { MetricStrip } from "../../shared/ui/MetricStrip.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

interface SupportDirectorPortalProps {
  onNotify: (
    type: "success" | "error" | "info" | "warning",
    title: string,
    message?: string,
  ) => void;
}

interface SupportTicketItem {
  id: string;
  userId: string;
  subject: string;
  description: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  response?: string;
  createdAt: string;
  updatedAt: string;
  userFullName?: string;
  userPhone?: string;
  user?: {
    id: string;
    fullName?: string;
    phoneNumber: string;
  };
}

const ticketStatuses = {
  OPEN: { label: "در انتظار پاسخ", tone: "warning", priority: 0 },
  IN_PROGRESS: { label: "در حال رسیدگی", tone: "info", priority: 1 },
  RESOLVED: { label: "حل‌شده", tone: "success", priority: 2 },
  CLOSED: { label: "بسته‌شده", tone: "neutral", priority: 3 },
} as const;

function TicketQueue({ tickets }: { tickets: SupportTicketItem[] }) {
  return (
    <Card id="ticket-queue" title="صف تیکت‌ها" variant="default">
      <ul className="grid gap-2 min-[900px]:hidden">
        {tickets.map((ticket) => {
          const status = ticketStatuses[ticket.status];
          return (
            <li key={ticket.id}>
              <ResponsiveDisclosure
                title={ticket.subject}
                subtitle={ticket.userFullName || ticket.user?.fullName || ticket.userId}
                status={<Badge variant={status.tone} size="sm">{status.label}</Badge>}
              >
                <div className="flex flex-wrap gap-2 text-xs text-[var(--muted)]">
                  <bdi>{ticket.userPhone || ticket.user?.phoneNumber || "—"}</bdi>
                  <time dateTime={ticket.updatedAt || ticket.createdAt}>
                    {new Date(ticket.updatedAt || ticket.createdAt).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" })}
                  </time>
                </div>
                <Link
                  to={`/support/tickets/${encodeURIComponent(ticket.id)}`}
                  className="flex min-h-11 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-muted)] px-3 text-sm font-semibold text-[var(--forest)]"
                >
                  {ticket.response ? "مشاهده پاسخ" : "بررسی و پاسخ"}
                </Link>
              </ResponsiveDisclosure>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto overscroll-x-contain min-[900px]:block" role="region" aria-label="جدول تیکت‌ها" tabIndex={0}>
        <table className="workspace-table">
          <thead>
            <tr>
              <th scope="col">موضوع و کاربر</th>
              <th scope="col">آخرین تغییر</th>
              <th scope="col">وضعیت</th>
              <th scope="col">پرونده</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((ticket) => {
              const status = ticketStatuses[ticket.status];
              const href = `/support/tickets/${encodeURIComponent(ticket.id)}`;
              return (
                <tr key={ticket.id}>
                  <th scope="row">
                    <Link to={href} className="font-bold hover:underline">
                      {ticket.subject}
                    </Link>
                    <span className="block text-xs font-normal text-[var(--muted)]">
                      {ticket.userFullName ||
                        ticket.user?.fullName ||
                        ticket.userId}{" "}
                      ·{" "}
                      <bdi>
                        {ticket.userPhone || ticket.user?.phoneNumber || "—"}
                      </bdi>
                    </span>
                  </th>
                  <td>
                    <time dateTime={ticket.updatedAt || ticket.createdAt}>
                      {new Date(
                        ticket.updatedAt || ticket.createdAt,
                      ).toLocaleDateString("fa-IR", {
                        timeZone: "Asia/Tehran",
                      })}
                    </time>
                  </td>
                  <td>
                    <Badge variant={status.tone} size="sm">
                      {status.label}
                    </Badge>
                  </td>
                  <td>
                    <Link
                      to={href}
                      className="text-xs font-semibold hover:underline"
                    >
                      {ticket.response ? "مشاهده پاسخ" : "بررسی و پاسخ"}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export const SupportDirectorPortal: React.FC<SupportDirectorPortalProps> = ({
  onNotify,
}) => {
  const activeTab = usePortalSection<"tickets" | "users">(
    { "/support/tickets": "tickets", "/support/users": "users" },
    "tickets",
  );
  const { ticketId, userId } = useParams();
  const [query] = useSearchParams();
  const [userSearch, setUserSearch] = useState(query.get("q") ?? "");
  const [userDirectory, setUserDirectory] = useState<"list" | "province">("list");
  const [userProvince, setUserProvince] = useState("");
  const [userGroup, setUserGroup] = useState<"all" | "active" | "suspended">("all");
  const navigate = useNavigate();

  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [users, setUsers] = useState<DirectoryUserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [ticketResponse, setTicketResponse] = useState("");
  const [ticketResolutionStatus, setTicketResolutionStatus] = useState<
    "RESOLVED" | "CLOSED"
  >("RESOLVED");
  const confirm = useConfirm();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [statusModalUser, setStatusModalUser] =
    useState<DirectoryUserDto | null>(null);
  const [statusReason, setStatusReason] = useState("");

  const searchTerm = (query.get("q") ?? "").trim().toLowerCase();

  const loadTickets = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    if (!background) setError(null);
    try {
      const data = await apiClient.get<SupportTicketItem[]>(
        "/users/support-tickets",
      );
      setTickets(data);
      setError(null);
    } catch (err) {
      if (background) return;
      setTickets([]);
      setError(
        err instanceof Error
          ? err.message
          : "دریافت تیکت‌های پشتیبانی ناموفق بود.",
      );
    } finally {
      if (!background) setLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    if (!background) setError(null);
    try {
      const data = await apiClient.get<DirectoryUserDto[]>("/users");
      setUsers(data);
      setError(null);
    } catch (err) {
      if (background) return;
      setUsers([]);
      setError(
        err instanceof Error ? err.message : "دریافت فهرست کاربران ناموفق بود.",
      );
    } finally {
      if (!background) setLoading(false);
    }
  }, []);

  useAutoRefresh(() => (activeTab === "tickets" ? loadTickets : loadUsers)(true), !loading && !ticketId && !userId && !isSubmitting && !statusModalUser);

  useEffect(() => {
    if (activeTab === "tickets") {
      void loadTickets();
    } else {
      void loadUsers();
    }
  }, [activeTab, loadTickets, loadUsers]);

  const activeTicket = ticketId
    ? (tickets.find((t) => t.id === ticketId) ?? null)
    : null;
  const activeUser = userId
    ? (users.find((u) => u.id === userId) ?? null)
    : null;

  useEffect(() => {
    if (activeTicket) {
      setTicketResponse(activeTicket.response ?? "");
      setTicketResolutionStatus(
        activeTicket.status === "CLOSED" ? "CLOSED" : "RESOLVED",
      );
    }
  }, [activeTicket]);

  const handleResolveTicket = async (
    event: React.FormEvent,
    targetId: string,
  ) => {
    event.preventDefault();
    if (ticketResponse.trim().length < 5) {
      onNotify("warning", "پاسخ کوتاه است", "پاسخ باید حداقل ۵ کاراکتر باشد.");
      return;
    }
    const statusText = ticketResolutionStatus === "CLOSED" ? "بستن" : "پاسخ‌داده‌شدن";
    const confirmed = await confirm({
      title: "ثبت پاسخ تیکت پشتیبانی",
      message: `آیا از ثبت پاسخ و ${statusText} این تیکت پشتیبانی مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setIsSubmitting(true);
    try {
      await apiClient.post(
        `/users/support-tickets/${encodeURIComponent(targetId)}/resolve`,
        {
          status: ticketResolutionStatus,
          response: ticketResponse.trim(),
        },
      );
      onNotify("success", "تیکت تعیین تکلیف شد");
      await loadTickets();
    } catch (err) {
      onNotify(
        "error",
        "ثبت پاسخ تیکت ناموفق بود",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleSuspension = async (
    target: DirectoryUserDto,
    reason: string,
  ) => {
    if (reason.trim().length < 5) {
      onNotify(
        "warning",
        "علت الزامی است",
        "حداقل ۵ کاراکتر دلیل برای تغییر وضعیت حساب ثبت کنید.",
      );
      return;
    }
    const confirmed = await confirm({
      title: target.isActive ? "تعلیق حساب کاربر" : "رفع تعلیق حساب کاربر",
      message: target.isActive
        ? `آیا از تعلیق حساب «${target.fullName}» مطمئن هستید؟ دسترسی کاربر تا رفع تعلیق مسدود می‌شود.`
        : `آیا از رفع تعلیق و فعال‌سازی مجدد حساب «${target.fullName}» مطمئن هستید؟`,
      variant: target.isActive ? "danger" : "default",
    });
    if (!confirmed) return;
    setIsSubmitting(true);
    try {
      if (target.isActive) {
        await apiClient.post(
          `/users/${encodeURIComponent(target.id)}/suspend`,
          { reason: reason.trim() },
        );
        onNotify(
          "warning",
          "حساب کاربر تعلیق شد",
          "دسترسی کاربر تا زمان رفع تعلیق مسدود شد.",
        );
      } else {
        await apiClient.post(
          `/users/${encodeURIComponent(target.id)}/reactivate`,
          { reason: reason.trim() },
        );
        onNotify("success", "حساب کاربر فعال شد");
      }
      setStatusModalUser(null);
      setStatusReason("");
      await loadUsers();
    } catch (err) {
      onNotify(
        "error",
        "تغییر وضعیت کاربر انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const setListFilter = (key: "q" | "status" | "sort", val: string) => {
    const next = new URLSearchParams(query);
    val ? next.set(key, val) : next.delete(key);
    navigate({ search: next.toString() }, { replace: true });
  };

  // Detail route: /support/tickets/:ticketId
  if (activeTab === "tickets" && ticketId) {
    if (loading) return <LoadingState message="در حال دریافت جزئیات تیکت..." />;
    if (error || !activeTicket) {
      return (
        <div className="space-y-4">
          <PageHeader
            title="جزئیات تیکت پشتیبانی"
            breadcrumbs={[
              { label: "تیکت‌ها", to: "/support/tickets" },
              { label: "جزئیات" },
            ]}
            backTo={{ to: "/support/tickets", label: "بازگشت به تیکت‌ها" }}
          />
          <ErrorState
            message={error ?? "تیکت مورد نظر یافت نشد."}
            onRetry={() => void loadTickets()}
          />
        </div>
      );
    }
    return (
      <div className="space-y-5">
        <PageHeader
          title={activeTicket.subject}
          subtitle={`ارسال‌کننده: ${activeTicket.userFullName || activeTicket.user?.fullName || activeTicket.userId}`}
          breadcrumbs={[
            { label: "درخواست‌های پشتیبانی", to: "/support/tickets" },
            { label: activeTicket.subject },
          ]}
          backTo={{ to: "/support/tickets", label: "بازگشت به تیکت‌ها" }}
        />

        <Card variant="default" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge
              variant={
                activeTicket.status === "OPEN"
                  ? "warning"
                  : activeTicket.status === "RESOLVED"
                    ? "success"
                    : "neutral"
              }
              size="sm"
            >
              {activeTicket.status === "OPEN"
                ? "در انتظار پاسخ"
                : activeTicket.status === "RESOLVED"
                  ? "پاسخ‌داده‌شده"
                  : "بسته‌شده"}
            </Badge>
            <span className="text-xs text-[#496479]">
              {new Date(activeTicket.createdAt).toLocaleString("fa-IR")}
            </span>
          </div>

          <div className="rounded-xl border border-[#087674]/15 bg-[#EAF3FA]/60 p-4 text-sm leading-7 text-[#162F48]">
            {activeTicket.description}
          </div>

          <form
            onSubmit={(e) => void handleResolveTicket(e, activeTicket.id)}
            className="space-y-3 border-t border-[#087674]/10 pt-4"
          >
            <label className="block space-y-1.5 text-xs font-medium text-[#162F48]">
              پاسخ پشتیبانی (حداقل ۵ کاراکتر)
              <textarea
                required
                minLength={5}
                rows={4}
                value={ticketResponse}
                onChange={(e) => setTicketResponse(e.target.value)}
                placeholder="پاسخ و راهنمایی لازم را بنویسید..."
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <label className="block space-y-1 text-xs font-medium text-[#162F48]">
                وضعیت پس از ثبت
                <select
                  value={ticketResolutionStatus}
                  onChange={(e) =>
                    setTicketResolutionStatus(
                      e.target.value as "RESOLVED" | "CLOSED",
                    )
                  }
                  className="block rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2 text-xs text-[#162F48]"
                >
                  <option value="RESOLVED">پاسخ‌داده‌شده</option>
                  <option value="CLOSED">بسته‌شده</option>
                </select>
              </label>
              <Button
                type="submit"
                variant="primary"
                loading={isSubmitting}
                icon={<Send className="h-4 w-4" />}
              >
                ثبت پاسخ پشتیبانی
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  // Detail route: /support/users/:userId
  if (activeTab === "users" && userId) {
    if (loading)
      return <LoadingState message="در حال دریافت مشخصات کاربر..." />;
    if (error || !activeUser) {
      return (
        <div className="space-y-4">
          <PageHeader
            title="جزئیات حساب کاربر"
            breadcrumbs={[
              { label: "کاربران", to: "/support/users" },
              { label: "جزئیات" },
            ]}
            backTo={{ to: "/support/users", label: "بازگشت به کاربران" }}
          />
          <ErrorState
            message={error ?? "کاربر یافت نشد."}
            onRetry={() => void loadUsers()}
          />
        </div>
      );
    }
    return (
      <div className="space-y-5">
        <PageHeader
          title={activeUser.fullName}
          subtitle={`${getRoleLabel(activeUser.role)} · ${activeUser.phoneNumber}`}
          breadcrumbs={[
            { label: "کاربران", to: "/support/users" },
            { label: activeUser.fullName },
          ]}
          backTo={{ to: "/support/users", label: "بازگشت به فهرست کاربران" }}
        />

        <Card variant="default" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge
              variant={activeUser.isActive ? "success" : "danger"}
              size="sm"
            >
              {activeUser.isActive ? "حساب فعال" : "حساب معلق"}
            </Badge>
            <span className="text-xs text-[#496479]">
              عضویت:{" "}
              {new Date(activeUser.createdAt).toLocaleDateString("fa-IR")}
            </span>
          </div>

          <dl className="grid gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
              <dt className="text-[#496479]">شماره همراه</dt>
              <dd
                dir="ltr"
                className="mt-1 text-right font-mono font-semibold text-[#162F48]"
              >
                {activeUser.phoneNumber}
              </dd>
            </div>
            <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
              <dt className="text-[#496479]">نقش اصلی</dt>
              <dd className="mt-1 font-semibold text-[#162F48]">
                {getRoleLabel(activeUser.role)}
              </dd>
            </div>
            <div className="rounded-xl bg-[#EAF3FA]/55 p-3">
              <dt className="text-[#496479]">مرحله رشد</dt>
              <dd className="mt-1 font-semibold text-[#162F48]">
                {activeUser.stage === "INTERN" ? "کارورز" : "کارآموز"}
              </dd>
            </div>
          </dl>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleToggleSuspension(activeUser, statusReason);
            }}
            className="space-y-3 border-t border-[#087674]/10 pt-4"
          >
            <label className="block space-y-1.5 text-xs font-medium text-[#162F48]">
              دلیل {activeUser.isActive ? "تعلیق حساب" : "رفع تعلیق"} (حداقل ۵
              کاراکتر · ثبت در ممیزی D-04)
              <textarea
                required
                minLength={5}
                rows={3}
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="علت دقیق تغییر وضعیت حساب..."
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <div className="flex justify-end">
              <Button
                type="submit"
                variant={activeUser.isActive ? "danger" : "primary"}
                loading={isSubmitting}
              >
                {activeUser.isActive
                  ? "تعلیق حساب کاربری"
                  : "رفع تعلیق و فعال‌سازی"}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  const requestedStatus = query.get("status");
  const statusFilter =
    requestedStatus && Object.hasOwn(ticketStatuses, requestedStatus)
      ? requestedStatus
      : "";
  const newestFirst = query.get("sort") === "recent";
  const filteredTickets = tickets
    .filter((ticket) => !statusFilter || ticket.status === statusFilter)
    .filter(
      (t) =>
        !searchTerm ||
        `${t.subject} ${t.description} ${t.userFullName ?? t.user?.fullName ?? ""} ${t.userPhone ?? t.user?.phoneNumber ?? ""}`
          .toLowerCase()
          .includes(searchTerm),
    )
    .sort((a, b) => {
      if (newestFirst)
        return (
          Date.parse(b.updatedAt || b.createdAt) -
          Date.parse(a.updatedAt || a.createdAt)
        );
      return (
        ticketStatuses[a.status].priority - ticketStatuses[b.status].priority ||
        Date.parse(a.createdAt) - Date.parse(b.createdAt)
      );
    });

  const userSearchTerm = userSearch.trim().toLowerCase();
  const visibleProvinces = IRAN_PROVINCES.filter(({ id }) =>
    users.some(({ provinceId }) => provinceId === id),
  );
  const filteredUsers = users.filter((user) =>
    (userDirectory === "list" || !userProvince || user.provinceId === userProvince) &&
    (userGroup === "all" || user.isActive === (userGroup === "active")) &&
    (!userSearchTerm ||
      `${user.fullName} ${user.phoneNumber} ${getRoleLabel(user.role)}`
        .toLowerCase()
        .includes(userSearchTerm)),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {activeTab === "tickets" ? (
              <LifeBuoy className="h-5 w-5 text-[#087674]" />
            ) : (
              <UserX className="h-5 w-5 text-[#087674]" />
            )}
            {activeTab === "tickets"
              ? "درخواست‌های پشتیبانی"
              : "مدیریت حساب کاربران"}
          </span>
        }
        subtitle={
          activeTab === "tickets"
            ? "رسیدگی به سوالات و گزارش‌های کاربران در سامانه"
            : "بررسی وضعیت حساب‌ها و اعمال تعلیق یا رفع تعلیق با ثبت ممیزی"
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {activeTab === "tickets" &&
              !loading &&
              !error &&
              filteredTickets.length > 0 && (
                <a className="atlas-cta" href="#ticket-queue">
                  صف پاسخ‌گویی
                </a>
              )}

          </div>
        }
      />

      {!loading && !error && activeTab === "tickets" && !ticketId && (
        <MetricStrip
          className="workspace-metrics"
          label="وضعیت صف پشتیبانی"
          items={[
            {
              label: "منتظر پاسخ",
              value: tickets.filter(({ status }) => status === "OPEN").length,
              detail: "نیازمند پاسخ اولیه",
            },
            {
              label: "در حال رسیدگی",
              value: tickets.filter(({ status }) => status === "IN_PROGRESS")
                .length,
              detail: "در صف پیگیری",
            },
            {
              label: "تعیین‌تکلیف‌شده",
              value: tickets.filter(
                ({ status }) => status === "RESOLVED" || status === "CLOSED",
              ).length,
              detail: "حل‌شده یا بسته‌شده",
            },
          ]}
        />
      )}

      {!loading && !error && activeTab === "users" && !userId && (
        <MetricStrip
          className="workspace-metrics"
          label="وضعیت حساب‌های تحت پشتیبانی"
          items={[
            {
              label: "کل کاربران",
              value: users.length,
              detail: "در فهرست مجاز",
            },
            {
              label: "حساب‌های فعال",
              value: users.filter((user) => user.isActive).length,
              tone: "success",
            },
            {
              label: "حساب‌های تعلیق‌شده",
              value: users.filter((user) => !user.isActive).length,
              tone: users.some((user) => !user.isActive)
                ? "warning"
                : "success",
            },
          ]}
        />
      )}

      <Card variant="default" padding="sm" className="space-y-3">
        {activeTab === "users" && (
          <section aria-label="نمایش و دسته‌بندی کاربران" className="space-y-3">
            <SegmentedSwitch label="نمای کاربران" value={userDirectory}
              options={[{ id: "list", label: "فهرست کاربران" }, { id: "province", label: "به تفکیک استان" }]}
              onChange={setUserDirectory} />
            {userDirectory === "province" && (
              <select aria-label="استان" value={userProvince} onChange={(event) => setUserProvince(event.target.value)}
                className="motion-pop min-h-11 rounded-xl border border-[var(--line)] bg-white px-3 text-sm">
                <option value="">همهٔ استان‌ها</option>
                {visibleProvinces.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            )}
            <SegmentedSwitch label="گروه کاربران" value={userGroup}
              options={[{ id: "all", label: "همهٔ حساب‌ها" }, { id: "active", label: "فعال" }, { id: "suspended", label: "تعلیق‌شده" }]}
              onChange={setUserGroup} />
          </section>
        )}
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-44 flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
            <input
              type="search"
              aria-label="جست‌وجو"
              value={activeTab === "users" ? userSearch : query.get("q") ?? ""}
              onChange={(event) => activeTab === "users" ? setUserSearch(event.target.value) : setListFilter("q", event.target.value)}
              placeholder={
                activeTab === "tickets"
                  ? "جست‌وجوی موضوع یا نام فرستنده..."
                  : "جست‌وجوی نام، شماره همراه یا نقش..."
              }
              className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2 pr-9 pl-3 text-sm text-[#162F48] placeholder:text-[#536E84] focus:border-[#087674] focus:outline-none"
            />
          </div>
          {activeTab === "tickets" && (
            <>
              <select
                aria-label="وضعیت تیکت"
                value={statusFilter}
                onChange={(event) =>
                  setListFilter("status", event.target.value)
                }
                className="rounded-xl border px-3 py-2 text-sm"
              >
                <option value="">همهٔ وضعیت‌ها</option>
                {Object.entries(ticketStatuses).map(([key, status]) => (
                  <option key={key} value={key}>
                    {status.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="ترتیب تیکت‌ها"
                value={newestFirst ? "recent" : ""}
                onChange={(event) => setListFilter("sort", event.target.value)}
                className="rounded-xl border px-3 py-2 text-sm"
              >
                <option value="">اولویت رسیدگی</option>
                <option value="recent">آخرین تغییر</option>
              </select>
            </>
          )}
        </div>
      </Card>

      {loading ? (
        <LoadingState
          message={
            activeTab === "tickets"
              ? "در حال دریافت تیکت‌ها..."
              : "در حال دریافت کاربران..."
          }
        />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() =>
            void (activeTab === "tickets" ? loadTickets() : loadUsers())
          }
        />
      ) : activeTab === "tickets" ? (
        filteredTickets.length === 0 ? (
          <EmptyState
            title="تیکت پشتیبانی یافت نشد"
            description="تیکتی ثبت نشده یا با جست‌وجو مطابقت ندارد."
            icon={<CheckCircle2 className="h-6 w-6" />}
          />
        ) : (
          <TicketQueue tickets={filteredTickets} />
        )
      ) : filteredUsers.length === 0 ? (
        <EmptyState
          title="کاربری یافت نشد"
          description="فهرست کاربران با فیلتر فعلی خالی است."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredUsers.map((u) => (
            <Card
              key={u.id}
              variant="default"
              className={u.isActive ? "" : "border-[#B43A31]/40 bg-[#B43A31]/5"}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/support/users/${encodeURIComponent(u.id)}`}
                      className="text-sm font-bold text-[#162F48] hover:underline"
                    >
                      {u.fullName}
                    </Link>
                    <Badge
                      variant={u.isActive ? "success" : "danger"}
                      size="sm"
                    >
                      {u.isActive ? "فعال" : "معلق"}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-[#496479]">
                    {getRoleLabel(u.role)} ·{" "}
                    {u.stage === "INTERN" ? "کارورز" : "کارآموز"}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Button
                    variant={u.isActive ? "danger" : "primary"}
                    size="sm"
                    onClick={() => {
                      setStatusModalUser(u);
                      setStatusReason("");
                    }}
                  >
                    {u.isActive ? "تعلیق حساب" : "رفع تعلیق"}
                  </Button>
                  <Link
                    to={`/support/users/${encodeURIComponent(u.id)}`}
                    className="text-center text-[11px] font-semibold text-[#087674] hover:underline"
                  >
                    صفحه جزئیات
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {statusModalUser && (
        <Modal
          isOpen
          onClose={() => setStatusModalUser(null)}
          title={
            statusModalUser.isActive
              ? `تعلیق حساب ${statusModalUser.fullName}`
              : `فعال‌سازی حساب ${statusModalUser.fullName}`
          }
          maxWidth="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleToggleSuspension(statusModalUser, statusReason);
            }}
            className="space-y-4 text-right"
          >
            <label className="block space-y-1.5 text-xs font-medium text-[#162F48]">
              دلیل اقدام (حداقل ۵ کاراکتر · D-04 / FR-035)
              <textarea
                required
                minLength={5}
                rows={3}
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <div className="flex justify-end gap-2 border-t border-[#087674]/10 pt-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStatusModalUser(null)}
              >
                انصراف
              </Button>
              <Button
                type="submit"
                variant={statusModalUser.isActive ? "danger" : "primary"}
                loading={isSubmitting}
              >
                تأیید و ثبت
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
