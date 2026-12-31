import { useAuth } from "../auth/AuthContext.js";
import { isDemoMode } from "../demo/demo-mode.js";
import { uploadDemoStageFeedback } from "../demo/demo-store.js";
import { statusLabelFa } from "../../shared/labels-fa.js";
import React, { useCallback, useEffect, useState } from "react";
import {
  IRAN_PROVINCES,
  type ScenarioAudience,
  type ScenarioDecisionDto,
  type ScenarioVersionDto,
} from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { useUnsavedChanges } from "../../shared/useUnsavedChanges.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { RecordedAt } from "../../shared/ui/RecordedAt.js";
import { Input } from "../../shared/ui/Input.js";
import { LoadingState } from "../../shared/ui/StateFeedback.js";
import { UnsavedChangesDialog } from "../../shared/ui/UnsavedChangesDialog.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;

interface ScenarioItem {
  id: string;
  version: number;
  title: string;
  summary: string;
  content: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
  createdById?: string | null;
  versions?: ScenarioVersionDto[];
  decisions?: ScenarioDecisionDto[];
}

interface ScenarioFields {
  audience: ScenarioAudience;
  province: string;
  category: string;
  fileId?: string;
  fileName?: string;
}

const categories = ["درسی", "تربیتی", "انتخاب رشته"] as const;

const empty: ScenarioFields = {
  audience: "OTHER",
  province: "",
  category: "",
};

const audienceLabel: Record<ScenarioAudience, string> = {
  TEACHER: "معلم",
  STUDENT: "دانش‌آموز",
  MENTOR: "مربی",
  COUNSELOR: "مشاور",
  OTHER: "سایر",
};

const parseContent = (content?: string): ScenarioFields => {
  try {
    const value = JSON.parse(content || "{}") as {
      audience?: ScenarioAudience;
      province?: string;
      category?: string;
      fileId?: string;
      fileName?: string;
    };
    return {
      audience: value.audience ?? "OTHER",
      province: value.province ?? "",
      category: value.category ?? "",
      fileId: value.fileId, fileName: value.fileName,
    };
  } catch {
    return empty;
  }
};

const toContent = (fields: ScenarioFields) =>
  JSON.stringify({
    audience: fields.audience,
    fileId: fields.fileId, fileName: fields.fileName,
    province: fields.province.trim(),
    category: fields.category.trim(),
  });

export const ScenarioWorkspace: React.FC<{
  caseId: string;
  caseVersion: number;
  canReview: boolean;
  canEdit: boolean;
  canSubmit: boolean;
  onWorkflowChanged: () => Promise<void>;
  onNotify: Notice;
}> = ({ caseId, caseVersion, canReview, canEdit, canSubmit, onWorkflowChanged, onNotify }) => {
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  const [list, setList] = useState<ScenarioItem[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState(false);
  const [scenario, setScenario] = useState<ScenarioItem | null>(null);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [fields, setFields] = useState<ScenarioFields>(empty);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewReason, setReviewReason] = useState("");
  const [feedbackFile, setFeedbackFile] = useState<File | null>(null);

  const dirty =
    editing &&
    canEdit &&
    !busy &&
    !loading &&
    (!!file || title !== (scenario?.title ?? "") ||
      summary !== (scenario?.summary ?? "") ||
      JSON.stringify(fields) !== JSON.stringify(parseContent(scenario?.content)));
  const blocker = useUnsavedChanges(dirty);

  const select = (item: ScenarioItem | null, edit = false) => {
    setScenario(item);
    setReviewReason("");
    setFeedbackFile(null);
    setTitle(item?.title ?? "");
    setSummary(item?.summary ?? "");
    const previous = parseContent(item?.content);
    setFields(edit && !categories.some((category) => category === previous.category)
      ? { ...previous, category: "" } : previous);
    setFile(null);
    setEditing(edit);
  };

  const load = useCallback(async (selectedId?: string) => {
    setLoading(true);
    try {
      const items = await apiClient.get<ScenarioItem[]>(`/research-cases/${caseId}/scenarios`);
      setList(items);
      select(items.find((item) => item.id === selectedId) ?? (canReview ? items.find((item) => item.status === "UNDER_REVIEW") : null) ?? null);
    } catch (error) {
      onNotify("error", "سناریوها بارگذاری نشدند", error instanceof Error ? error.message : undefined);
    } finally { setLoading(false); }
  }, [caseId, canReview, onNotify]);

  useEffect(() => { void load(); }, [load]);

  const save = async (submit: boolean) => {
    setBusy(true);
    let saved: ScenarioItem | undefined;
    try {
      let attachment = { fileId: fields.fileId, fileName: fields.fileName };
      if (file) {
        if (!/\.(pdf|docx)$/i.test(file.name) || !file.size || file.size > 25 * 1024 * 1024) {
          throw new Error("فایل سناریو باید پی‌دی‌اف یا ورد و حداکثر ۲۵ مگابایت باشد.");
        }
        if (isDemoMode()) {
          const id = crypto.randomUUID();
          await (await caches.open("tstaff-demo-stage-reports")).put(`/demo-stage-files/${id}`, new Response(file));
          attachment = { fileId: id, fileName: file.name };
        } else {
          const uploaded = await apiClient.upload<{ id: string; originalName: string; scanStatus: string }>("/files", file);
          if (uploaded.scanStatus !== "AVAILABLE") throw new Error("فایل هنوز برای پیوست آماده نیست.");
          attachment = { fileId: uploaded.id, fileName: uploaded.originalName };
        }
      }
      if (!attachment.fileId) throw new Error("فایل سناریو را پیوست کنید.");
      const data = { title: title.trim(), summary: summary.trim(), content: toContent({ ...fields, ...attachment }) };
      saved = scenario
        ? await apiClient.patch<ScenarioItem>(`/scenarios/${scenario.id}`, { ...data, expectedVersion: scenario.version })
        : await apiClient.post<ScenarioItem>(`/research-cases/${caseId}/scenarios`, data);
      if (submit) await apiClient.post(`/scenarios/${saved.id}/submit`, { expectedVersion: saved.version });
      onNotify("success", submit ? "سناریو برای بررسی ارسال شد" : "پیش‌نویس سناریو ذخیره شد");
      await load(saved.id);
      await onWorkflowChanged();
    } catch (error) {
      if (saved) await load(saved.id);
      onNotify("error", saved ? "پیش‌نویس ذخیره شد، اما ارسال انجام نشد" : "ذخیره سناریو انجام نشد",
        error instanceof Error ? error.message : undefined);
    } finally { setBusy(false); }
  };

  const download = (item: ScenarioItem, version?: ScenarioVersionDto) => {
    const attachment = parseContent(version?.content ?? item.content);
    void apiClient.download(`/scenarios/${item.id}/file${version ? `?version=${version.version}` : ""}`,
      attachment.fileName ?? "فایل سناریو").catch(() => onNotify("error", "دریافت فایل انجام نشد"));
  };

  async function review(decision: "APPROVED" | "CHANGES_REQUESTED") {
    if (!scenario || reviewReason.trim().length < 5) return;
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید علمی سناریو" : "درخواست اصلاح سناریو",
      message:
        decision === "APPROVED"
          ? `آیا از تأیید علمی سناریوی «${scenario.title}» و ارسال به کارتابل اجرایی مطمئن هستید؟`
          : `آیا از ثبت درخواست اصلاح برای سناریوی «${scenario.title}» مطمئن هستید؟`,
      variant: decision === "CHANGES_REQUESTED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      let feedbackFileId: string | undefined;
      if (feedbackFile) {
        const uploaded = isDemoMode()
          ? await uploadDemoStageFeedback(feedbackFile)
          : await apiClient.upload<{ id: string; scanStatus: string }>("/files", feedbackFile);
        if (uploaded.scanStatus !== "AVAILABLE") {
          onNotify("warning", "فایل در قرنطینه است", "پس از پایان اسکن امنیتی، درخواست را دوباره ثبت کنید.");
          return;
        }
        feedbackFileId = uploaded.id;
      }
      await apiClient.post(`/scenarios/${encodeURIComponent(scenario.id)}/review`, {
        ...(feedbackFileId ? { feedbackFileId } : {}),
        decision, reason: reviewReason.trim(), caseVersion, expectedVersion: scenario.version,
        idempotencyKey: crypto.randomUUID(),
      });
      onNotify("success", decision === "APPROVED" ? "سناریو به کارتابل اجرایی فرستاده شد" : "درخواست اصلاح ثبت شد");
      await Promise.all([load(scenario.id), onWorkflowChanged()]);
    } catch (error) {
      onNotify("error", "ثبت تصمیم انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  const parsedCurrent = parseContent(scenario?.content);

  return (
    <div className="space-y-4">
      <UnsavedChangesDialog blocker={blocker} />

      <Card variant="default" title="سناریوهای پژوهش" action={canEdit && (
        <Button size="sm" variant="primary" disabled={busy || dirty} onClick={() => select(null, true)}>افزودن سناریو</Button>
      )}>
        <ul className="space-y-2">
          {list.map((item) => (
            <li key={item.id}>
              <button type="button" disabled={busy || dirty} aria-pressed={scenario?.id === item.id && !editing}
                className="motion-control flex w-full flex-wrap justify-between gap-2 rounded-xl border p-3 text-start hover:bg-[var(--surface-muted)]"
                onClick={() => select(scenario?.id === item.id ? null : item)}>
                <span className="break-words font-bold">{item.title}</span><span>{statusLabelFa(item.status)}</span>
              </button>
              {scenario?.id === item.id && !editing && (<Card variant="default" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-base font-bold text-[#162F48]">{scenario.title}</h4>
            <Badge variant={scenario.status === "APPROVED_INTERNAL" ? "success" : "warning"} size="sm">
              {statusLabelFa(scenario.status)}
            </Badge>
          </div>
          <div className="text-xs text-[var(--muted)]">
            <RecordedAt value={scenario.updatedAt ?? scenario.versions?.find(({ version }) => version === scenario.version)?.createdAt ?? scenario.createdAt} />
          </div>
          {canEdit && ["DRAFT", "APPROVED_INTERNAL", "PENDING_EXECUTIVE_APPROVAL"].includes(scenario.status) && (
            <Button size="sm" variant="secondary" onClick={() => select(scenario, true)}>ویرایش سناریو</Button>
          )}
          {canReview && scenario.status === "UNDER_REVIEW" && (
            <div className="space-y-2 border-t pt-3">
              <Input label="نظر بررسی" value={reviewReason} maxLength={2000}
                onChange={(event) => setReviewReason(event.target.value)} />
              <label className="block text-xs font-medium">
                پیوست راهنما (اختیاری، PDF یا Word)
                <input type="file" accept=".pdf,.docx" disabled={busy} className="mt-2 block max-w-full"
                  onChange={(event) => setFeedbackFile(event.target.files?.[0] ?? null)} />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy || reviewReason.trim().length < 5} onClick={() => void review("APPROVED")}>تأیید علمی</Button>
                <Button variant="secondary" disabled={busy || reviewReason.trim().length < 5} onClick={() => void review("CHANGES_REQUESTED")}>درخواست اصلاح</Button>
              </div>
            </div>
          )}
          {parsedCurrent.fileId && <Button size="sm" variant="secondary" onClick={() => download(scenario)}>دریافت فایل سناریو</Button>}
          <p className="text-sm leading-6 text-[#162F48]">{scenario.summary}</p>
          <dl className="grid gap-3 rounded-xl bg-[#EAF3FA]/60 p-4 text-xs sm:grid-cols-2">
            <div><dt className="text-[#496479]">مخاطب</dt><dd className="mt-1 font-semibold text-[#162F48]">{audienceLabel[parsedCurrent.audience]}</dd></div>
            <div><dt className="text-[#496479]">استان</dt><dd className="mt-1 font-semibold text-[#162F48]">{parsedCurrent.province || "-"}</dd></div>
            <div><dt className="text-[#496479]">دسته‌بندی</dt><dd className="mt-1 font-semibold text-[#162F48]">{parsedCurrent.category || "-"}</dd></div>
          </dl>
          {scenario.versions?.some(({ version }) => version !== scenario.version) && (
            <details className="border-t pt-2">
              <summary className="cursor-pointer text-sm font-semibold">نسخه‌های پیشین سناریو</summary>
              <ul className="mt-2 space-y-3">
                {[...scenario.versions].filter(({ version }) => version !== scenario.version)
                  .sort((left, right) => right.version - left.version).map((version) => (
                    <li key={version.version} className="space-y-2 border-t pt-2 text-sm">
                      <p className="font-semibold">{version.title} · نسخهٔ {version.version.toLocaleString("fa-IR")}</p>
                      <RecordedAt value={version.createdAt} />
                      <p className="whitespace-pre-wrap">{version.summary}</p>
                      {parseContent(version.content).fileId && (
                        <Button size="sm" variant="secondary" onClick={() => download(scenario, version)}>دریافت فایل نسخه</Button>
                      )}
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </Card>)}
            </li>
          ))}
        </ul>
        {!list.length && !loading && <p className="text-sm">هنوز سناریویی ثبت نشده است.</p>}
      </Card>

      {loading && <LoadingState message="در حال دریافت سناریو..." />}

      {!loading && canEdit && editing && (
        <Card variant="default">
          <form className="space-y-3 text-right" onSubmit={(event) => {
            event.preventDefault();
            const button = (event.nativeEvent as SubmitEvent).submitter;
            void save(button instanceof HTMLButtonElement && button.value === "review");
          }}>
            <p className="text-xs">ثبت‌کننده: {currentUser?.fullName}</p>
            <Input label="عنوان سناریو" minLength={3} maxLength={255} required value={title} onChange={(event) => setTitle(event.target.value)} />
            <label className="block text-xs font-medium text-[#162F48]">
              توضیح کوتاه سناریو
              <textarea
                required
                minLength={10}
                maxLength={500}
                rows={3}
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block text-xs font-medium text-[#162F48]">
                مخاطب
                <select
                  value={fields.audience}
                  onChange={(event) => setFields((current) => ({ ...current, audience: event.target.value as ScenarioAudience }))}
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-sm text-[#162F48]"
                >
                  {Object.entries(audienceLabel).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-[#162F48]">
                استان
                <select
                  required
                  value={fields.province}
                  onChange={(event) => setFields((current) => ({ ...current, province: event.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-sm text-[#162F48]"
                >
                  <option value="">انتخاب استان...</option>
                  {IRAN_PROVINCES.map((p) => (
                    <option key={p.id} value={p.name}>{p.name}</option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-[#162F48]">
                دسته‌بندی
                <select required value={fields.category}
                  onChange={(event) => setFields((current) => ({ ...current, category: event.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-white p-2.5 text-sm">
                  <option value="">انتخاب دسته‌بندی</option>
                  {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </label>
            </div>
            <label className="block text-xs font-medium">
              فایل سناریو (الزامی، پی‌دی‌اف یا ورد)
              <input type="file" required={!fields.fileId} accept=".pdf,.docx" className="mt-2 block"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            </label>
            {fields.fileName && !file && <p className="break-words text-xs">{fields.fileName}</p>}
            {!canSubmit && <p className="text-xs">پس از بررسی سناریوی فعلی، می‌توانید این پیش‌نویس را ارسال کنید.</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => select(scenario)}>انصراف</Button>
              <Button type="submit" variant="secondary" loading={busy}>ذخیره پیش‌نویس</Button>
              <Button type="submit" value="review" variant="primary" loading={busy} disabled={!canSubmit}>ثبت و ارسال برای تأیید</Button>
            </div>
          </form>
        </Card>
      )}

      {scenario?.decisions && scenario.decisions.length > 0 && (
        <Card variant="default" className="space-y-2">
          <h4 className="text-xs font-bold text-[#162F48]">سوابق تأییدهای سناریو ({scenario.decisions.length})</h4>
          <ul className="divide-y divide-[#087674]/10 text-xs">
            {scenario.decisions.map((d) => (
              <li key={d.id} className="space-y-1 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={d.decision === "APPROVED" ? "success" : "warning"} size="sm">
                    {d.decision === "APPROVED" ? "تأییدشده" : "نیازمند اصلاح"}
                  </Badge>
                  <span className="text-[#496479]">
                    {d.phase === "EXECUTIVE" ? "اجرایی" : "علمی"} · {d.reviewerName || "مدیر علمی"} · <RecordedAt value={d.decidedAt} />
                  </span>
                </div>
                <p className="text-[#162F48]">{d.reason}</p>
                {d.feedbackFileId && <Button size="sm" variant="secondary" onClick={() => {
                  void apiClient.download(`/files/${d.feedbackFileId}/download`, "پیوست راهنما")
                    .catch(() => onNotify("error", "دریافت فایل انجام نشد"));
                }}>دریافت پیوست راهنما</Button>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
};
