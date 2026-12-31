import { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { Link, useSearchParams } from "react-router-dom";
import type { ApproveScenarioExecutiveDto } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Input } from "../../shared/ui/Input.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { EmptyState, ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

interface ExecutiveScenarioItem {
  id: string;
  researchCaseId: string;
  caseTitle?: string;
  title: string;
  summary: string;
  version: number;
  submittedContentVersion: number | null;
}

export function ExecutiveScenarioQueue({ onNotify, embedded = false }: {
  embedded?: boolean;
  onNotify: (kind: "success" | "error", title: string, message?: string) => void;
}) {
  const [searchParams] = useSearchParams();
  const requestedScenarioId = searchParams.get("scenarioId");
  const [view, setView] = useState<"pending" | "bank">("pending");
  const [items, setItems] = useState<ExecutiveScenarioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selection, setSelection] = useState<ExecutiveScenarioItem>();
  const [reason, setReason] = useState("");
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    setError(undefined);
    try {
      setItems(await apiClient.get<ExecutiveScenarioItem[]>(`/executive/scenarios/${view}`));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "دریافت سناریوها انجام نشد.");
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!requestedScenarioId) return;
    const requested = items.find(({ id }) => id === requestedScenarioId);
    if (requested) setSelection(requested);
  }, [items, requestedScenarioId]);
  useAutoRefresh(() => load(true), embedded && !loading && !busy && !selection);

  async function approve() {
    if (!selection || reason.trim().length < 5) return;
    const confirmed = await confirm({
      title: "تأیید اجرایی و انتشار سناریو",
      message: `آیا از تأیید اجرایی و انتشار سناریوی «${selection.title}» در بانک داخلی مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const body: ApproveScenarioExecutiveDto = {
        expectedVersion: selection.version, reason: reason.trim(), idempotencyKey: crypto.randomUUID(),
      };
      await apiClient.post(`/scenarios/${encodeURIComponent(selection.id)}/executive-approval`, body);
      onNotify("success", "سناریو در بانک داخلی منتشر شد");
    } catch (failure) {
      onNotify("error", "تأیید اجرایی انجام نشد", failure instanceof Error ? failure.message : undefined);
    } finally {
      setSelection(undefined);
      setReason("");
      setBusy(false);
      await load();
    }
  }

  return (
    <div className="space-y-4">
      {embedded ? <h2 className="text-lg font-bold">سناریوهای نیازمند تأیید اجرایی</h2> : <PageHeader title="بانک سناریو" />}
      {!embedded && <div className="flex flex-wrap gap-2" aria-label="نمای سناریو">
        <Button variant={view === "pending" ? "primary" : "secondary"} disabled={busy}
          onClick={() => { setSelection(undefined); setReason(""); setView("pending"); }}>در انتظار تأیید اجرایی</Button>
        <Button variant={view === "bank" ? "primary" : "secondary"} disabled={busy}
          onClick={() => { setSelection(undefined); setReason(""); setView("bank"); }}>بانک داخلی سناریو</Button>
      </div>}
      {loading ? <LoadingState message="در حال دریافت سناریوها…" /> : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : items.length === 0 ? (
        <EmptyState title={view === "pending" ? "سناریویی در انتظار تأیید نیست" : "بانک سناریو خالی است"} />
      ) : items.map((item) => (
        <Card key={item.id} title={item.title} className="space-y-3">
          {item.caseTitle && <p className="text-sm">{item.caseTitle}</p>}
          {item.submittedContentVersion && <p className="text-sm">نسخهٔ محتوا {item.submittedContentVersion.toLocaleString("fa-IR")}</p>}
          <p className="whitespace-pre-wrap text-sm">{item.summary}</p>
          <div className="flex flex-wrap gap-3">
            <Link className="text-sm font-semibold underline" to={`/projects/${encodeURIComponent(item.researchCaseId)}/stages/SCENARIO`}>مشاهدهٔ نسخه و سابقهٔ داوری</Link>
            {view === "pending" && selection?.id !== item.id && <Button disabled={busy} onClick={() => { setSelection(item); setReason(""); }}>تأیید اجرایی</Button>}
          </div>
          {selection?.id === item.id && (
            <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void approve(); }}>
              <Input label="توضیح تأیید اجرایی" value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={2000} required />
              <Button type="submit" variant="primary" loading={busy} disabled={reason.trim().length < 5}>ثبت تأیید و انتشار</Button>
            </form>
          )}
        </Card>
      ))}
    </div>
  );
}
