import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type {
  ScenarioBankForActivistItem,
  ScenarioExecutionDto,
} from "@tstaff/contracts";
import { ClipboardCheck, Search } from "../../shared/icons/index.js";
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
import { ScenarioExecutionStepper } from "./ScenarioExecutionStepper.js";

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

export const ActivistScenariosPage: React.FC<{ onNotify: Notice }> = ({ onNotify }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedExecutionId = searchParams.get("executionId");
  const [tab, setTab] = useState<"bank" | "my">("bank");
  const [search, setSearch] = useState("");
  const [bankItems, setBankItems] = useState<ScenarioBankForActivistItem[]>([]);
  const [myExecutions, setMyExecutions] = useState<ScenarioExecutionDto[]>([]);
  const [selectedExecution, setSelectedExecution] = useState<ScenarioExecutionDto | null>(null);
  const [requestTarget, setRequestTarget] = useState<ScenarioBankForActivistItem | null>(null);
  const [requestNote, setRequestNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
      const [bank, mine] = await Promise.all([
        apiClient.get<ScenarioBankForActivistItem[]>(`/scenario-executions/bank${qs}`),
        apiClient.get<ScenarioExecutionDto[]>("/scenario-executions/my"),
      ]);
      setBankItems(bank);
      setMyExecutions(mine);
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت اطلاعات بانک سناریوها ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!requestedExecutionId || myExecutions.length === 0) return;
    const found = myExecutions.find((e) => e.id === requestedExecutionId);
    if (found) {
      setSelectedExecution(found);
      setTab("my");
    }
  }, [requestedExecutionId, myExecutions]);

  const submitRequest = async () => {
    if (!requestTarget || busy) return;
    setBusy(true);
    try {
      await apiClient.post("/scenario-executions/request", {
        scenarioId: requestTarget.id,
        ...(requestNote.trim() ? { note: requestNote.trim() } : {}),
      });
      onNotify(
        "success",
        "درخواست اجرای سناریو ثبت شد",
        "پس از تأیید مدیر پیگیری، مراحل سه‌گانه برای شما فعال خواهد شد.",
      );
      setRequestTarget(null);
      setRequestNote("");
      await loadData();
      setTab("my");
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

  if (selectedExecution) {
    return (
      <ScenarioExecutionStepper
        execution={selectedExecution}
        onBack={() => {
          setSelectedExecution(null);
          if (requestedExecutionId) {
            const next = new URLSearchParams(searchParams);
            next.delete("executionId");
            setSearchParams(next, { replace: true });
          }
        }}
        onUpdated={(next) => {
          setSelectedExecution(next);
          setMyExecutions((prev) => prev.map((item) => (item.id === next.id ? next : item)));
        }}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="بانک سناریوها و اجراهای من"
        subtitle="سناریوی موردنظر خود را از بانک داخلی انتخاب کنید تا پس از تأیید مدیر پیگیری، سه مرحلهٔ اجرا باز شود."
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === "bank" ? "primary" : "secondary"}
          onClick={() => setTab("bank")}
        >
          بانک داخلی سناریوها ({bankItems.length.toLocaleString("fa-IR")})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "my" ? "primary" : "secondary"}
          onClick={() => setTab("my")}
        >
          اجراهای من ({myExecutions.length.toLocaleString("fa-IR")})
        </Button>
      </div>

      {tab === "bank" && (
        <Card variant="default" padding="sm">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526e70]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جست‌وجو در عنوان یا خلاصه سناریو..."
              className="w-full rounded-xl border border-[var(--line)] bg-white py-2 pr-9 pl-3 text-sm"
            />
          </div>
        </Card>
      )}

      {loading ? (
        <LoadingState message="در حال دریافت سناریوها..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : tab === "bank" ? (
        bankItems.length === 0 ? (
          <EmptyState
            title="سناریویی در بانک داخلی یافت نشد"
            description="پس از انتشار سناریوها توسط مدیر اجرایی در بانک داخلی، اینجا نمایش داده می‌شوند."
            icon={<ClipboardCheck className="h-8 w-8 text-[#355657]" />}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {bankItems.map((item) => {
              const existingMeta = item.myExecutionStatus
                ? STATUS_BADGE[item.myExecutionStatus]
                : null;
              const lockedByExisting =
                item.myExecutionStatus === "PENDING_APPROVAL" ||
                item.myExecutionStatus === "ACTIVE";

              return (
                <Card key={item.id} variant="default" className="flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[#294749]">{item.title}</h3>
                      {existingMeta && (
                        <Badge variant={existingMeta.variant} size="sm">
                          {existingMeta.label}
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm leading-6 text-[#526e70]">{item.summary}</p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--line)] pt-3">
                    {lockedByExisting && item.myExecutionId ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const found = myExecutions.find((e) => e.id === item.myExecutionId);
                          if (found) setSelectedExecution(found);
                          else setTab("my");
                        }}
                      >
                        مشاهده وضعیت اجرا
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setRequestTarget(item);
                          setRequestNote("");
                        }}
                      >
                        انتخاب برای اجرا
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : myExecutions.length === 0 ? (
        <EmptyState
          title="هنوز سناریویی برای اجرا ندارید"
          description="می‌توانید از تب «بانک داخلی سناریوها» یک سناریو انتخاب کنید یا منتظر تخصیص مدیر بمانید."
          icon={<ClipboardCheck className="h-8 w-8 text-[#355657]" />}
        />
      ) : (
        <div className="space-y-3">
          {myExecutions.map((ex) => {
            const meta = STATUS_BADGE[ex.status];
            const approvedCount = ex.stages.filter((s) => s.status === "APPROVED").length;
            return (
              <Card key={ex.id} variant="elevated">
                <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#294749]">
                        {ex.scenarioTitle}
                      </span>
                      <Badge variant={meta.variant} size="sm">
                        {meta.label}
                      </Badge>
                      <Badge variant="neutral" size="sm">
                        {ex.origin === "MANAGER_ASSIGNED" ? "تخصیص مدیر" : "انتخاب کنشگر"}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#526e70]">
                      کد: <span className="font-mono">{ex.code}</span> · پیشرفت:{" "}
                      {approvedCount.toLocaleString("fa-IR")} از ۳ مرحله تأیید شده
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => setSelectedExecution(ex)}
                  >
                    {ex.status === "ACTIVE" ? "ورود به مراحل اجرا" : "مشاهده جزئیات"}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(requestTarget)}
        onClose={() => {
          if (!busy) setRequestTarget(null);
        }}
        title="درخواست اجرای سناریو"
        maxWidth="md"
      >
        {requestTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--line)] bg-[#edf6f6]/60 p-3 text-sm">
              <strong className="text-[#294749]">{requestTarget.title}</strong>
              <p className="mt-1 text-xs leading-6 text-[#526e70]">{requestTarget.summary}</p>
            </div>
            <label className="block text-xs font-bold text-[#294749]">
              توضیح برای مدیر پیگیری (اختیاری)
              <textarea
                rows={3}
                value={requestNote}
                onChange={(e) => setRequestNote(e.target.value)}
                maxLength={2000}
                className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white p-2.5 text-sm font-normal"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => setRequestTarget(null)}
              >
                انصراف
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={busy}
                onClick={() => void submitRequest()}
              >
                ثبت درخواست برای تأیید مدیر پیگیری
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
