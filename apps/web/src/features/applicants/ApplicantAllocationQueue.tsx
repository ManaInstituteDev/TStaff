import React, { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { Clock, UserCheck } from "lucide-react";
import { provinceNameFromId } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";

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
        <div className="overflow-x-auto overscroll-x-contain" role="region" aria-label="جدول صف انتساب" tabIndex={0}>
          <table className="w-full min-w-[760px] border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-[#087674]/15 text-[#496479]">
                <th scope="col" className="px-3 py-2 font-semibold">
                  متقاضی
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  استان
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  تاریخ ثبت
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  انتظار
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  تخصیص
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#087674]/10">
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="align-middle hover:bg-[#EAF3FA]/35"
                >
                  <td className="px-3 py-3">
                    <a
                      className="font-semibold text-[#162F48] hover:underline"
                      href={`#allocate-${item.id}`}
                    >
                      {item.fullName}
                    </a>
                  </td>
                  <td data-label="استان" className="px-3 py-3 text-[#496479]">
                    {provinceNameFromId(item.provinceId ?? null) ?? "—"}
                  </td>
                  <td
                    data-label="تاریخ ثبت"
                    className="px-3 py-3 text-[#496479]"
                  >
                    {new Date(item.createdAt).toLocaleDateString("fa-IR")}
                  </td>
                  <td data-label="انتظار" className="px-3 py-3">
                    <Badge
                      variant={item.waitingDays >= 7 ? "warning" : "neutral"}
                      size="sm"
                    >
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {item.waitingDays.toLocaleString("fa-IR")} روز
                      </span>
                    </Badge>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex min-w-[300px] items-center gap-2">
                      <select
                        id={`allocate-${item.id}`}
                        aria-label={`مدیر علمی برای ${item.fullName}`}
                        value={selected[item.id] ?? ""}
                        onChange={(event) =>
                          setSelected((current) => ({
                            ...current,
                            [item.id]: event.target.value,
                          }))
                        }
                        className="min-w-0 flex-1 rounded-lg border border-[#087674]/20 bg-[#FFFFFF] px-2 py-2 text-xs text-[#162F48] focus-visible:outline"
                      >
                        <option value="">انتخاب مدیر علمی فعال...</option>
                        {supervisors.map((manager) => (
                          <option key={manager.id} value={manager.id}>
                            {manager.fullName || manager.phoneNumber}
                          </option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busyId === item.id}
                        disabled={!selected[item.id] || busyId !== null}
                        onClick={() => void allocate(item)}
                      >
                        تخصیص
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex justify-end">

          </div>
        </div>
      )}
    </Card>
  );
};
