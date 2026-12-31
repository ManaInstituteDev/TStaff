import React, { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { Clock, UserCheck } from "../../shared/icons/index.js";
import { provinceNameFromId } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { ResponsiveDisclosure } from "../../shared/ui/ResponsiveDisclosure.js";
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
interface QueueItem {
  id: string;
  fullName: string;
  provinceId?: string | null;
  createdAt: string;
  waitingDays: number;
}
interface SupervisorOption {
  id: string;
  fullName?: string | null;
  phoneNumber: string;
  roles?: string[];
  role?: string | null;
  isActive: boolean;
}

interface AllocationQueueRowsProps {
  items: QueueItem[];
  supervisors: SupervisorOption[];
  selected: Record<string, string>;
  busyId: string | null;
  onSelect: (id: string, value: string) => void;
  onAllocate: (item: QueueItem) => void;
}

export function AllocationQueueRows({
  items, supervisors, selected, busyId, onSelect, onAllocate,
}: AllocationQueueRowsProps) {
  function controls(item: QueueItem, controlId: string) {
    return (
      <div className="flex min-w-0 flex-col gap-2 min-[1100px]:flex-row">
        <select
          id={controlId}
          aria-label={`مدیر علمی برای ${item.fullName}`}
          value={selected[item.id] ?? ""}
          onChange={(event) => onSelect(item.id, event.target.value)}
          className="min-h-11 w-full min-w-0 flex-1 rounded-lg border border-[#087674]/20 bg-white px-2 py-2 text-base text-[#162F48] focus-visible:outline min-[1100px]:text-xs"
        >
          <option value="">انتخاب مدیر علمی فعال...</option>
          {supervisors.map((manager) => (
            <option key={manager.id} value={manager.id}>
              {manager.fullName || manager.phoneNumber}
            </option>
          ))}
        </select>
        <Button
          type="button"
          size="sm"
          loading={busyId === item.id}
          disabled={!selected[item.id] || busyId !== null}
          onClick={() => onAllocate(item)}
        >
          تخصیص
        </Button>
      </div>
    );
  }

  function waiting(item: QueueItem) {
    return (
      <Badge variant={item.waitingDays >= 7 ? "warning" : "neutral"} size="sm">
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden="true" className="h-3 w-3" />
          {item.waitingDays.toLocaleString("fa-IR")} روز
        </span>
      </Badge>
    );
  }

  return (
    <>
      <ul className="grid gap-2 min-[900px]:hidden">
        {items.map((item) => (
          <li key={item.id}>
            <ResponsiveDisclosure title={item.fullName} subtitle="در انتظار انتساب" status={waiting(item)}>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div><dt className="text-[var(--muted)]">استان</dt><dd>{provinceNameFromId(item.provinceId ?? null) ?? "—"}</dd></div>
                  <div><dt className="text-[var(--muted)]">تاریخ ثبت</dt><dd>{new Date(item.createdAt).toLocaleDateString("fa-IR")}</dd></div>
                </dl>
                {controls(item, `allocate-mobile-${item.id}`)}
            </ResponsiveDisclosure>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto overscroll-x-contain min-[900px]:block" role="region" aria-label="جدول صف انتساب" tabIndex={0}>
        <table className="w-full border-collapse text-start text-xs">
          <thead>
            <tr className="border-b border-[var(--line)] text-[var(--muted)]">
              {["متقاضی", "استان", "تاریخ ثبت", "انتظار", "تخصیص"].map((label) => (
                <th scope="col" key={label} className="px-3 py-2 text-start font-semibold">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {items.map((item) => (
              <tr key={item.id} className="align-middle hover:bg-[#EAF3FA]/35">
                <td className="px-3 py-3"><a className="font-semibold hover:underline" href={`#allocate-${item.id}`}>{item.fullName}</a></td>
                <td className="px-3 py-3">{provinceNameFromId(item.provinceId ?? null) ?? "—"}</td>
                <td className="px-3 py-3">{new Date(item.createdAt).toLocaleDateString("fa-IR")}</td>
                <td className="px-3 py-3">{waiting(item)}</td>
                <td className="w-2/5 px-3 py-3">{controls(item, `allocate-${item.id}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export const ApplicantAllocationQueue: React.FC<{ onNotify: Notice; onPendingChange?: (pending: boolean) => void; applicantId?: string; onAllocated?: () => Promise<void> }> = ({
  onNotify,
  onPendingChange,
  applicantId,
  onAllocated,
}) => {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [supervisors, setSupervisors] = useState<SupervisorOption[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const confirm = useConfirm();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasPending = items.length > 0;

  useEffect(() => {
    onPendingChange?.(hasPending);
  }, [hasPending, onPendingChange]);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    if (!background) setError(null);
    try {
      const [queue, managers] = await Promise.all([
        apiClient.get<QueueItem[]>("/applicants/pending-supervisor-allocation"),
        apiClient.get<SupervisorOption[]>("/users/managers"),
      ]);
      setItems(applicantId ? queue.filter(({ id }) => id === applicantId) : queue);
      setSupervisors(
        managers.filter(
          (manager) =>
            manager.isActive &&
            (manager.roles ?? (manager.role ? [manager.role] : [])).includes(
              "SCIENTIFIC_SUPERVISOR",
            ),
        ),
      );
      setError(null);
    } catch (err) {
      if (background) return;
      setError(
        err instanceof Error ? err.message : "دریافت صف تخصیص ناموفق بود.",
      );
    } finally {
      if (!background) setLoading(false);
    }
  }, [applicantId]);

  useAutoRefresh(() => load(true), !loading && !busyId);

  useEffect(() => {
    void load();
  }, [load]);

  const allocate = async (item: QueueItem) => {
    const supervisorId = selected[item.id];
    if (!supervisorId) return;
    const supervisorName = supervisors.find((s) => s.id === supervisorId)?.fullName || "مدیر علمی انتخاب‌شده";
    const confirmed = await confirm({
      title: "تخصیص مدیر علمی",
      message: `آیا از تخصیص «${supervisorName}» به «${item.fullName}» و ایجاد حساب کارآموز مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusyId(item.id);
    try {
      await apiClient.post(
        `/applicants/${encodeURIComponent(item.id)}/assign-supervisor`,
        { supervisorId },
      );
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setSelected((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      onNotify(
        "success",
        "مدیر علمی تخصیص یافت",
        `پرونده ${item.fullName} نهایی شد و حساب کارآموز ایجاد شد.`,
      );
      await onAllocated?.();
    } catch (err) {
      onNotify(
        "error",
        "تخصیص انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card
      variant="default"
      title={
        <span className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-[#087674]" />
          {applicantId ? "انتساب مدیر علمی" : "متقاضیان نیازمند تخصیص مدیر علمی"}
        </span>
      }
    >
      {loading ? (
        <LoadingState message="در حال دریافت صف تخصیص..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="صف تخصیص خالی است"
          description="متقاضی تازه‌ای در انتظار تعیین مدیر علمی نیست."
        />
      ) : (
        <AllocationQueueRows
          items={items}
          supervisors={supervisors}
          selected={selected}
          busyId={busyId}
          onSelect={(id, value) => setSelected((current) => ({ ...current, [id]: value }))}
          onAllocate={(item) => void allocate(item)}
        />
      )}
    </Card>
  );
};
