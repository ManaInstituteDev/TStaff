import { RecordedAt } from "../../shared/ui/RecordedAt.js";
import { ScenarioStructuredContentSchema } from "@tstaff/contracts";
import { stageLabelFa } from "../../shared/labels-fa.js";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { CheckCircle2, FileCheck2, FolderGit2, RotateCcw, Search } from "../../shared/icons/index.js";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Modal } from "../../shared/ui/Modal.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { EmptyState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;

interface PendingReview {
  id: string;
  kind: "SUBMISSION" | "SOURCE_STAGE";
  submissionId?: string;
  caseId: string;
  caseCode: string;
  caseTitle: string;
  researcherId: string;
  internName: string;
  stageId: string;
  stageType: string;
  stageName: string;
  caseVersion: number;
  version?: number;
  submittedAt: string;
  summary: string;
  storedObjectId?: string | null;
}

interface ScenarioReview {
  updatedAt?: string;
  createdAt?: string;
  id: string;
  version: number;
  caseVersion: number;
  title: string;
  summary: string;
  content: string;
  caseId: string;
  caseCode: string;
  caseTitle: string;
  internName: string;
}

function scenarioMetadata(content?: string) {
  try {
    const parsed = ScenarioStructuredContentSchema.safeParse(JSON.parse(content ?? ""));
    return parsed.success ? parsed.data : undefined;
  } catch { return undefined; }
}

export const ScientificReviewsView: React.FC<{ onNotify: Notice }> = ({ onNotify }) => {
  const confirm = useConfirm();
  const [items, setItems] = useState<PendingReview[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "SCENARIOS" ? "SCENARIOS" : "WORKLIST";
  const q = searchParams.get("q") ?? "";

  const [feedbackFile, setFeedbackFile] = useState<File | null>(null);
  const [activeReview, setActiveReview] = useState<PendingReview | null>(null);
  const [activeScenario, setActiveScenario] = useState<ScenarioReview | null>(null);
  const scenarioDetails = scenarioMetadata(activeScenario?.content);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    try {
      const list = await apiClient.get<PendingReview[]>("/scientific-supervisors/me/reviews");
      setItems(list);
    } catch (error) {
      if (background) return;
      setItems([]);
      onNotify("error", "کارتابل بررسی بارگذاری نشد", error instanceof Error ? error.message : undefined);
    }
    try {
      setScenarios(await apiClient.get<ScenarioReview[]>("/scientific-supervisors/me/scenarios"));
    } catch {
      setScenarios([]);
    } finally {
      if (!background) setLoading(false);
    }
  }, [onNotify]);

  useAutoRefresh(() => load(true), !loading && !busy);

  useEffect(() => {
    void load();
  }, [load]);

  const setTabAndQuery = (tab: "WORKLIST" | "SCENARIOS", nextQ: string) => {
    const next = new URLSearchParams(searchParams);
    if (tab === "SCENARIOS") next.set("tab", "SCENARIOS");
    else next.delete("tab");
    if (nextQ.trim()) next.set("q", nextQ);
    else next.delete("q");
    setSearchParams(next, { replace: true });
  };

  const handleReviewError = async (error: unknown, fallbackTitle: string) => {
    if (error instanceof ApiError && (error.problem.status === 409 || error.problem.code === "STALE_REVISION")) {
      onNotify(
        "warning",
        "تضاد نسخه در بررسی هم‌زمان",
        error.problem.detail || "مدیر علمی دیگر پیش‌تر درباره این نسخه تصمیم ثبت کرده است. کارتابل به‌روزرسانی شد.",
      );
      setActiveReview(null);
      setFeedbackFile(null);
      setActiveScenario(null);
      await load();
      return;
    }
    onNotify("error", fallbackTitle, error instanceof Error ? error.message : undefined);
  };

  const decide = async (decision: "APPROVED" | "REVISION_REQUIRED") => {
    if (!activeReview) return;
    if (decision === "REVISION_REQUIRED" && notes.trim().length < 5) {
      onNotify("warning", "دلیل اصلاح را بنویسید", "برای درخواست اصلاح، دست‌کم ۵ نویسه لازم است.");
      return;
    }
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید مرحله پژوهش" : "درخواست اصلاح مرحله",
      message:
        decision === "APPROVED"
          ? `آیا از تأیید مرحله «${activeReview.stageName}» برای پرونده «${activeReview.caseTitle}» مطمئن هستید؟`
          : `آیا از ثبت درخواست اصلاح برای مرحله «${activeReview.stageName}» در پرونده «${activeReview.caseTitle}» مطمئن هستید؟`,
      variant: decision === "REVISION_REQUIRED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      if (activeReview.kind === "SOURCE_STAGE") {
        await apiClient.post(`/research-cases/${activeReview.caseId}/stages/SOURCES/review`, {
          decision: decision === "APPROVED" ? "APPROVED" : "REVISION_REQUESTED",
          notes: notes.trim(),
          expectedVersion: activeReview.caseVersion,
        });
      } else {
        const attachment = feedbackFile
          ? await apiClient.upload<{ id: string; scanStatus: string }>("/files", feedbackFile)
          : undefined;
        if (attachment && attachment.scanStatus !== "AVAILABLE") {
          onNotify("warning", "فایل اصلاحی آماده نیست", "پس از تأیید اسکن، فایل را دوباره پیوست کنید.");
          return;
        }
        await apiClient.post(`/submissions/${activeReview.submissionId}/review`, {
          decision: decision === "APPROVED" ? "APPROVED" : "CHANGES_REQUESTED",
          reason: notes.trim() || "محتوا تأیید شد",
          ...(attachment ? { feedbackFileId: attachment.id } : {}),
          expectedVersion: activeReview.version,
          caseVersion: activeReview.caseVersion,
          idempotencyKey: crypto.randomUUID(),
        });
      }
      onNotify(
        decision === "APPROVED" ? "success" : "warning",
        decision === "APPROVED" ? "مرحله تأیید شد" : "اصلاح برای کارورز ثبت شد",
        "تغییر وضعیت در پرونده و کارتابل ثبت شد.",
      );
      setActiveReview(null);
      setNotes("");
      await load();
    } catch (error) {
      await handleReviewError(error, "ثبت بررسی انجام نشد");
    } finally {
      setBusy(false);
    }
  };

  const decideScenario = async (decision: "APPROVED" | "CHANGES_REQUESTED") => {
    if (!activeScenario || notes.trim().length < 5) {
      onNotify("warning", "دلیل بررسی را بنویسید", "حداقل ۵ نویسه لازم است.");
      return;
    }
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید علمی سناریو" : "درخواست اصلاح سناریو",
      message:
        decision === "APPROVED"
          ? `آیا از تأیید علمی سناریوی «${activeScenario.title}» و ارسال آن به کارتابل اجرایی مطمئن هستید؟`
          : `آیا از ثبت درخواست اصلاح برای سناریوی «${activeScenario.title}» مطمئن هستید؟`,
      variant: decision === "CHANGES_REQUESTED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(`/scenarios/${activeScenario.id}/review`, {
        decision,
        reason: notes.trim(),
        expectedVersion: activeScenario.version,
        caseVersion: activeScenario.caseVersion,
        idempotencyKey: crypto.randomUUID(),
      });
      onNotify(
        decision === "APPROVED" ? "success" : "warning",
        decision === "APPROVED" ? "سناریو تأیید شد" : "اصلاح سناریو درخواست شد",
        decision === "APPROVED" ? "نسخهٔ تأییدشده برای تصمیم اجرایی ارسال شد." : undefined,
      );
      setActiveScenario(null);
      setNotes("");
      await load();
    } catch (error) {
      await handleReviewError(error, "بررسی سناریو انجام نشد");
    } finally {
      setBusy(false);
    }
  };

  const filteredItems = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((i) => `${i.caseTitle} ${i.caseCode} ${i.internName} ${i.stageName}`.toLowerCase().includes(needle));
  }, [items, q]);

  const filteredScenarios = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return scenarios;
    return scenarios.filter((s) => `${s.title} ${s.caseTitle} ${s.caseCode} ${s.internName}`.toLowerCase().includes(needle));
  }, [scenarios, q]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="کارتابل بررسی علمی"
        subtitle="بررسی مراحل ارسالی پژوهشگران منتسب و ثبت تصمیم هم‌سطح مدیران علمی"
      />

      <Card variant="default" padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
            <input
              type="search"
              aria-label="جست‌وجوی کارتابل بررسی"
              placeholder="جست‌وجو بر اساس کد پرونده، عنوان یا نام پژوهشگر..."
              value={q}
              onChange={(e) => setTabAndQuery(activeTab, e.target.value)}
              className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2 pr-9 pl-3 text-sm text-[#162F48] placeholder:text-[#536E84] focus:border-[#087674] focus:outline-none"
            />
          </div>
          <div className="flex rounded-xl border border-[#087674]/15 bg-[#EAF3FA]/60 p-1">
            <button
              type="button"
              onClick={() => setTabAndQuery("WORKLIST", q)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "WORKLIST" ? "bg-[#087674] text-[#FFFFFF]" : "text-[#496479] hover:text-[#162F48]"
              }`}
            >
              مراحل پژوهش ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setTabAndQuery("SCENARIOS", q)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "SCENARIOS" ? "bg-[#087674] text-[#FFFFFF]" : "text-[#496479] hover:text-[#162F48]"
              }`}
            >
              سناریوها ({scenarios.length})
            </button>
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingState message="در حال دریافت صف بررسی..." />
      ) : activeTab === "WORKLIST" ? (
        filteredItems.length === 0 ? (
          <EmptyState
            title="موردی در انتظار بررسی نیست"
            description="تمام مراحل ارسالی بررسی شده‌اند یا فیلتر جست‌وجو نتیجه‌ای نداشت."
            icon={<CheckCircle2 className="h-8 w-8 text-[#087674]" />}
          />
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => (
              <Card key={item.id} variant="default" className="space-y-3 border-[#B43A31]/35">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="info" size="sm">{item.caseCode}</Badge>
                      <Badge variant={item.kind === "SOURCE_STAGE" ? "danger" : "warning"} size="sm">
                        {stageLabelFa(item.stageType)}
                      </Badge>
                    </div>
                    <h2 className="mt-2 text-base font-bold text-[#162F48]">{item.caseTitle}</h2>
                    <p className="mt-1 text-xs text-[#496479]">
                      پژوهشگر: {item.internName} · <RecordedAt value={item.submittedAt} />

                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/projects/${encodeURIComponent(item.caseId)}/stages/${item.stageType}?researcherId=${encodeURIComponent(item.researcherId)}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#087674]/20 px-3 py-1.5 text-xs font-medium text-[#087674] hover:bg-[#087674]/10"
                    >
                      <FolderGit2 className="h-3.5 w-3.5" />
                      مشاهده در پرونده
                    </Link>
                    <Button variant="primary" size="sm" icon={<FileCheck2 className="h-3.5 w-3.5" />} onClick={() => { setActiveReview(item); setFeedbackFile(null); setNotes(""); }}>
                      بررسی و تصمیم
                    </Button>
                  </div>
                </div>
                <p className="rounded-xl border border-[#087674]/10 bg-[#EAF3FA]/55 p-3 text-xs leading-6 text-[#162F48]">
                  {item.summary}
                </p>
                {item.storedObjectId && (
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void apiClient.download(`/files/${item.storedObjectId}/download`, stageLabelFa(item.stageType))}
                    >
                      دریافت فایل پیوست
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )
      ) : filteredScenarios.length === 0 ? (
        <EmptyState
          title="سناریویی در انتظار بررسی نیست"
          description="پس از ارسال سناریو توسط پژوهشگران منتسب، برای بررسی در اینجا قرار می‌گیرد."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredScenarios.map((scenario) => (
            <Card key={scenario.id} variant="default" className="space-y-3 border-[#B43A31]/35">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="warning" size="sm">{scenario.caseCode}</Badge>
                  <span className="text-xs text-[var(--muted)]"><RecordedAt value={scenario.updatedAt ?? scenario.createdAt} /></span>
                </div>
                <h2 className="mt-2 text-base font-bold text-[#162F48]">{scenario.title}</h2>
                <p className="mt-1 text-xs text-[#496479]">
                  {scenario.caseTitle} · {scenario.internName}
                </p>
              </div>
              <p className="text-xs leading-6 text-[#162F48]">{scenario.summary}</p>
              <div className="flex justify-end">
                <Button variant="primary" size="sm" onClick={() => { setActiveScenario(scenario); setNotes(""); }}>
                  بررسی سناریو
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={!!activeReview}
        onClose={() => { setActiveReview(null); setFeedbackFile(null); }}
        title="بررسی مرحله پژوهش"
        subtitle="بررسی روی آخرین نسخهٔ ارسال‌شده ثبت می‌شود."
      >
        {activeReview && (
          <div className="space-y-4 text-right">
            <div className="rounded-xl bg-[#EAF3FA]/60 p-3 text-xs font-medium text-[#162F48]">
              {activeReview.caseTitle} · {stageLabelFa(activeReview.stageType)}
            </div>
            <label className="block text-xs font-medium text-[#162F48]">
              نظر بررسی
              <textarea
                rows={4}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
                placeholder="نکته‌های علمی یا دلیل نیاز به اصلاح..."
              />
            </label>
            {activeReview.kind === "SUBMISSION" && (
              <label className="block text-xs font-medium">
                فایل اصلاحی برای کارورز (اختیاری، پی‌دی‌اف یا ورد)
                <input type="file" accept=".pdf,.docx" disabled={busy} className="mt-2 block"
                  onChange={(event) => setFeedbackFile(event.target.files?.[0] ?? null)} />
              </label>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => { setActiveReview(null); setFeedbackFile(null); }}>انصراف</Button>
              <Button variant="secondary" loading={busy} icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => void decide("REVISION_REQUIRED")}>
                درخواست اصلاح
              </Button>
              <Button variant="primary" loading={busy} onClick={() => void decide("APPROVED")}>
                تأیید مرحله
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={!!activeScenario}
        onClose={() => setActiveScenario(null)}
        title="بررسی سناریو"
        subtitle="نسخهٔ تأییدشدهٔ علمی برای تصمیم اجرایی فرستاده می‌شود."
      >
        {activeScenario && (
          <div className="space-y-4 text-right">
            <div>
              <h3 className="font-semibold text-[#162F48]">{activeScenario.title}</h3>
              <p className="mt-2 text-xs text-[#496479]">{activeScenario.summary}</p>
              {scenarioDetails ? (
                <div className="mt-3 space-y-2 text-sm">
                  <p>{scenarioDetails.province} · {scenarioDetails.category}</p>
                  {scenarioDetails.fileId && <Button variant="secondary" size="sm" onClick={() => {
                    void apiClient.download(`/scenarios/${activeScenario.id}/file`, scenarioDetails.fileName ?? "فایل سناریو")
                      .catch(() => onNotify("error", "دریافت فایل انجام نشد"));
                  }}>دریافت فایل سناریو</Button>}
                </div>
              ) : <p className="mt-3 whitespace-pre-wrap text-sm">{activeScenario.content}</p>}
            </div>
            <label className="block text-xs font-medium text-[#162F48]">
              نظر بررسی
              <textarea
                rows={3}
                required
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setActiveScenario(null)}>انصراف</Button>
              <Button variant="secondary" loading={busy} onClick={() => void decideScenario("CHANGES_REQUESTED")}>
                درخواست اصلاح
              </Button>
              <Button variant="primary" loading={busy} onClick={() => void decideScenario("APPROVED")}>
                تأیید سناریو
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
