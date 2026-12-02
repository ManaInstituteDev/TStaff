import { useAuth } from "../auth/AuthContext.js";
import { isDemoMode } from "../demo/demo-mode.js";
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
import { Input } from "../../shared/ui/Input.js";
import { LoadingState } from "../../shared/ui/StateFeedback.js";
import { UnsavedChangesDialog } from "../../shared/ui/UnsavedChangesDialog.js";

type Notice = (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;

interface ScenarioItem {
  id: string;
  version: number;
  title: string;
  summary: string;
  content: string;
  status: string;
  createdById?: string | null;
  versions?: ScenarioVersionDto[];
  decisions?: ScenarioDecisionDto[];
}

interface ScenarioFields {
  audience: ScenarioAudience;
  province: string;
  category: string;
  keywords: string;
  implementationSteps: string;
  fileId?: string;
  fileName?: string;
}

const empty: ScenarioFields = {
  audience: "OTHER",
  province: "",
  category: "",
  keywords: "",
  implementationSteps: "",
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
      keywords?: string[];
      implementationSteps?: string[];
      fileId?: string;
      fileName?: string;
    };
    return {
      audience: value.audience ?? "OTHER",
      province: value.province ?? "",
      category: value.category ?? "",
      keywords: value.keywords?.join(", ") ?? "",
      implementationSteps: value.implementationSteps?.join("\n") ?? "",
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
    keywords: fields.keywords.split(/[,،]/).map((item) => item.trim()).filter(Boolean),
    implementationSteps: fields.implementationSteps.split("\n").map((item) => item.trim()).filter(Boolean),
  });

export const ScenarioWorkspace: React.FC<{
  caseId: string;
  canEdit: boolean;
  canSubmit: boolean;
  onWorkflowChanged: () => Promise<void>;
  onNotify: Notice;
}> = ({ caseId, canEdit, canSubmit, onWorkflowChanged, onNotify }) => {
  const { currentUser } = useAuth();
  const [list, setList] = useState<ScenarioItem[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState(false);
  const [scenario, setScenario] = useState<ScenarioItem | null>(null);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [fields, setFields] = useState<ScenarioFields>(empty);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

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
    setTitle(item?.title ?? "");
    setSummary(item?.summary ?? "");
    setFields(parseContent(item?.content));
    setFile(null);
    setEditing(edit);
  };

  const load = useCallback(async (selectedId?: string) => {
    setLoading(true);
    try {
      const items = await apiClient.get<ScenarioItem[]>(`/research-cases/${caseId}/scenarios`);
      setList(items);
      select(items.find((item) => item.id === selectedId) ?? items[0] ?? null);
    } catch (error) {
      onNotify("error", "سناریوها بارگذاری نشدند", error instanceof Error ? error.message : undefined);
    } finally { setLoading(false); }
  }, [caseId, onNotify]);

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
                onClick={() => select(item)}>
                <span className="break-words font-bold">{item.title}</span><span>{statusLabelFa(item.status)}</span>
              </button>
            </li>
          ))}
        </ul>
        {!list.length && !loading && <p className="text-sm">هنوز سناریویی ثبت نشده است.</p>}
      </Card>

      {loading ? (
        <LoadingState message="در حال دریافت سناریو..." />
      ) : scenario && !editing ? (
        <Card variant="default" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-base font-bold text-[#162F48]">{scenario.title}</h4>
            <Badge variant={scenario.status === "APPROVED_INTERNAL" ? "success" : "warning"} size="sm">
              {statusLabelFa(scenario.status)} · نسخه {scenario.version}
            </Badge>
          </div>
          {canEdit && ["DRAFT", "APPROVED_INTERNAL"].includes(scenario.status) && (
            <Button size="sm" variant="secondary" onClick={() => select(scenario, true)}>ویرایش سناریو</Button>
          )}
          {parsedCurrent.fileId && <Button size="sm" variant="secondary" onClick={() => download(scenario)}>دریافت فایل سناریو</Button>}
          <p className="text-sm leading-6 text-[#162F48]">{scenario.summary}</p>
          <dl className="grid gap-3 rounded-xl bg-[#EAF3FA]/60 p-4 text-xs sm:grid-cols-2">
            <div><dt className="text-[#496479]">مخاطب</dt><dd className="mt-1 font-semibold text-[#162F48]">{audienceLabel[parsedCurrent.audience]}</dd></div>
            <div><dt className="text-[#496479]">استان</dt><dd className="mt-1 font-semibold text-[#162F48]">{parsedCurrent.province || "-"}</dd></div>
            <div><dt className="text-[#496479]">دسته‌بندی</dt><dd className="mt-1 font-semibold text-[#162F48]">{parsedCurrent.category || "-"}</dd></div>
            <div><dt className="text-[#496479]">کلیدواژه‌ها</dt><dd className="mt-1 font-semibold text-[#162F48]">{parsedCurrent.keywords || "-"}</dd></div>
            <div className="sm:col-span-2">
              <dt className="text-[#496479]">مراحل اجرا</dt>
              <dd className="mt-1 whitespace-pre-wrap leading-6 text-[#162F48]">{parsedCurrent.implementationSteps || "-"}</dd>
            </div>
          </dl>
        </Card>
      ) : null}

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
              شرح کامل سناریو
              <textarea
                required
                minLength={10}
                maxLength={2000}
                rows={4}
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

              <Input
                label="دسته‌بندی"
                list="scenario-categories"
                required
                value={fields.category}
                onChange={(event) => setFields((current) => ({ ...current, category: event.target.value }))}
              />
              <datalist id="scenario-categories">
                <option value="درسی" /><option value="تربیتی" /><option value="انتخاب رشته" />
              </datalist>
              <Input
                label="کلیدواژه‌ها (با ویرگول جدا کنید)"
                required
                value={fields.keywords}
                onChange={(event) => setFields((current) => ({ ...current, keywords: event.target.value }))}
              />
            </div>
            <label className="block text-xs font-medium text-[#162F48]">
              مراحل پیشنهادی اجرا (هر مرحله در یک خط)
              <textarea
                required
                rows={5}
                value={fields.implementationSteps}
                onChange={(event) => setFields((current) => ({ ...current, implementationSteps: event.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
              />
            </label>
            <label className="block text-xs font-medium">
              فایل سناریو (پی‌دی‌اف یا ورد)
              <input type="file" accept=".pdf,.docx" className="mt-2 block"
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

      {scenario?.versions && scenario.versions.length > 0 && (
        <Card variant="default" className="space-y-2">
          <h4 className="text-xs font-bold text-[#162F48]">تاریخچه نسخه‌های سناریو ({scenario.versions.length})</h4>
          <ul className="divide-y divide-[#087674]/10 text-xs">
            {scenario.versions.map((v) => (
              <li key={v.version} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-semibold text-[#162F48]">نسخه {v.version}: {v.title}</span>
                {parseContent(v.content).fileId && <Button size="sm" variant="secondary" onClick={() => download(scenario, v)}>دریافت فایل نسخه</Button>}
                <span className="text-[#496479]">{statusLabelFa(v.status)} · {new Date(v.createdAt).toLocaleString("fa-IR")}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {scenario?.decisions && scenario.decisions.length > 0 && (
        <Card variant="default" className="space-y-2">
          <h4 className="text-xs font-bold text-[#162F48]">سوابق بررسی علمی سناریو ({scenario.decisions.length})</h4>
          <ul className="divide-y divide-[#087674]/10 text-xs">
            {scenario.decisions.map((d) => (
              <li key={d.id} className="space-y-1 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={d.decision === "APPROVED" ? "success" : "warning"} size="sm">
                    {d.decision === "APPROVED" ? "تأییدشده" : "نیازمند اصلاح"} · نسخه {d.actualVersion}
                  </Badge>
                  <span className="text-[#496479]">
                    {d.reviewerName || "مدیر علمی"} · {new Date(d.decidedAt).toLocaleString("fa-IR")}
                  </span>
                </div>
                <p className="text-[#162F48]">{d.reason}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
};
