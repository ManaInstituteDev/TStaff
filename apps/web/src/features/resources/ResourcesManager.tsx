import { RecordedAt } from "../../shared/ui/RecordedAt.js";
import { ResourceSummaryRow } from "./ResourceSummaryRow.js";
import { ResourcePersonDetails, ResourceReadOnlyStep } from "./ResourceReadOnlyStep.js";
import { isDemoMode } from "../demo/demo-mode.js";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Building2, Mic, Plus, RotateCcw, UserRound } from "../../shared/icons/index.js";
import { IRAN_PROVINCES, RESOURCE_PERSON_POSITIONS, provinceIdFromName, provinceNameFromId, type StageStatus } from "@tstaff/contracts";
import { useUnsavedChanges } from "../../shared/useUnsavedChanges.js";
import { UnsavedChangesDialog } from "../../shared/ui/UnsavedChangesDialog.js";
import { apiClient } from "../../shared/api-client.js";
import type { ResourceItem } from "../../shared/types.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Input } from "../../shared/ui/Input.js";
import { EmptyState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { useConfirm, isManagerRole } from "../../shared/ui/ConfirmDialog.js";
import { useAuth } from "../auth/AuthContext.js";

type Notice = (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;
type WizardStep = 1 | 2 | 3 | 4;

interface UploadedFile {
  id: string;
  originalName: string;
  size: number;
  scanStatus: "AVAILABLE" | "QUARANTINED" | "REJECTED";
}

interface SourceHistoryEntry {
  id: string;
  action: string;
  occurredAt: string;
  decision?: string;
  notes?: string;
}

const historyLabels: Record<string, string> = {
  SOURCES_SUBMITTED: "ارسال برای تأیید",
  STAGE_ROLLED_BACK: "بازگشت به مرحله منابع",
  APPROVED: "تأیید مدیر علمی",
  REVISION_REQUESTED: "درخواست اصلاح مدیر علمی",
  REJECTED: "رد مدیر علمی",
};

export interface ResourcesManagerProps {
  caseId: string;
  canAddApproved?: boolean;
  onNotify: Notice;
  canEdit?: boolean;
  canReview?: boolean;
  caseVersion: number;
  stageStatus: StageStatus;
  onWorkflowChanged: () => Promise<void>;
}

const steps = ["اطلاعات فردی", "مجموعه وابسته", "اطلاعات مصاحبه", "گزارش مکتوب"] as const;

export const ResourcesManager: React.FC<ResourcesManagerProps> = ({
  caseId,
  canAddApproved = false,
  onNotify,
  canEdit: canEditStage = true,
  canReview = false,
  caseVersion,
  stageStatus,
  onWorkflowChanged,
}) => {
  const [history, setHistory] = useState<SourceHistoryEntry[]>([]);
  const [historyError, setHistoryError] = useState(false);
  useEffect(() => {
    let current = true;
    setHistory([]);
    setHistoryError(false);
    void apiClient.get<SourceHistoryEntry[]>(`/research-cases/${caseId}/sources-history`).then(
      (entries) => { if (current) setHistory(entries); },
      () => { if (current) setHistoryError(true); },
    );
    return () => { current = false; };
  }, [caseId, caseVersion]);

  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { resourceId } = useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useSearchParams();
  const wizardOpen = !!resourceId;
  const canEdit = canEditStage || (canAddApproved && resourceId === "new");
  const wizardStep = Math.min(4, Math.max(1, Number(query.get("step")) || 1)) as WizardStep;
  const setWizardStep = (step: WizardStep) => {
    const next = new URLSearchParams(query);
    next.set("step", String(step));
    setQuery(next);
  };
  const resourcePath = (id: string, step = 1) =>
    `/projects/${caseId}/resources/${id}?${new URLSearchParams({
      ...(query.get("researcherId") ? { researcherId: query.get("researcherId")! } : {}),
      step: String(step),
    })}`;
  const sourcePath = `/projects/${caseId}/stages/SOURCES${query.get("researcherId") ? `?researcherId=${query.get("researcherId")}` : ""}`;

  const loadedResource = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const blocker = useUnsavedChanges(() => dirtyRef.current);

  const [selectedResource, setSelectedResource] = useState<ResourceItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewNotes, setReviewNotes] = useState("");
  const [personName, setPersonName] = useState("");
  const [personAge, setPersonAge] = useState("");
  const [position, setPosition] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [provinceId, setProvinceId] = useState("");
  const [county, setCounty] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [personDescription, setPersonDescription] = useState("");
  const [qualitativeNotes, setQualitativeNotes] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [organizationEducation, setOrganizationEducation] = useState("");
  const [organizationType, setOrganizationType] = useState("");
  const [organizationDescription, setOrganizationDescription] = useState("");
  const [interviewMode, setInterviewMode] = useState("حضوری");
  const [interviewLocation, setInterviewLocation] = useState("");
  const [interviewDate, setInterviewDate] = useState(new Date().toISOString().slice(0, 16));
  const [interviewDuration, setInterviewDuration] = useState("60");
  const [interviewNotes, setInterviewNotes] = useState("");
  const [reportTitle, setReportTitle] = useState("");
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [uploadedFile, setUploadedFile] = useState<UploadedFile | null>(null);

  const submitSources = async () => {
    if (isManagerRole(currentUser?.role)) {
      const confirmed = await confirm({
        title: "اتمام و ارسال منابع",
        message: "آیا از تکمیل و ارسال مرحله منابع برای بررسی مطمئن هستید؟",
      });
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      await apiClient.post(`/research-cases/${caseId}/resources/complete`, { expectedVersion: caseVersion });
      await onWorkflowChanged();
      onNotify("success", "منابع برای بررسی ارسال شد", "مرحله بعد پس از تأیید مدیر علمی باز می‌شود.");
    } catch (error) {
      onNotify("error", "اتمام منابع انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const reviewSources = async (decision: "APPROVED" | "REVISION_REQUESTED") => {
    if (busy) return;
    if (decision === "REVISION_REQUESTED" && reviewNotes.trim().length < 5) {
      onNotify("warning", "دلیل اصلاح را بنویسید", "برای درخواست اصلاح، دست‌کم ۵ نویسه لازم است.");
      return;
    }
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید مرحله منابع" : "درخواست اصلاح منابع",
      message:
        decision === "APPROVED"
          ? "آیا از تأیید مرحله منابع و مصاحبه‌های این پژوهش مطمئن هستید؟"
          : "آیا از ثبت درخواست اصلاح برای مرحله منابع مطمئن هستید؟",
      variant: decision === "REVISION_REQUESTED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.post(`/research-cases/${caseId}/stages/SOURCES/review`, {
        decision,
        notes: reviewNotes.trim(),
        expectedVersion: caseVersion,
      });
      setReviewNotes("");
      await onWorkflowChanged();
      onNotify("success", decision === "APPROVED" ? "منابع تأیید شد" : "درخواست اصلاح ثبت شد");
    } catch (error) {
      onNotify("error", "ثبت بازخورد انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const loadResources = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.get<ResourceItem[]>(`/research-cases/${caseId}/resources`);
      setResources(data);
    } catch (error) {
      setResources([]);
      onNotify("error", "بارگذاری منابع انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [caseId, onNotify]);

  useEffect(() => {
    void loadResources();
  }, [loadResources]);

  const resetPersonForm = () => {
    setSelectedResource(null);
    setPersonName("");
    setPersonAge("");
    setPosition("");
    setSpecialty("");
    setProvinceId("");
    setCounty("");
    setContactInfo("");
    setPersonDescription("");
    setQualitativeNotes("");
    setOrganizationName("");
    setOrganizationEducation("");
    setOrganizationType("");
    setOrganizationDescription("");
    setInterviewMode("حضوری");
    setInterviewLocation("");
    setInterviewDate(new Date().toISOString().slice(0, 16));
    setInterviewDuration("60");
    setInterviewNotes("");
    setReportTitle("");
    setReportFile(null);
    setUploadedFile(null);
  };

  const startNew = () => navigate(resourcePath("new"));

  const populate = (resource: ResourceItem) => {
    resetPersonForm();
    setSelectedResource(resource);
    setPersonName(resource.title);
    setPersonAge(String(resource.personAge ?? ""));
    setPosition(resource.position ?? "");
    setSpecialty(resource.specialty ?? "");
    setProvinceId(resource.provinceId || provinceIdFromName(resource.province) || "");
    setCounty(resource.county ?? "");
    setContactInfo(resource.contactInfo ?? "");
    setPersonDescription(resource.description ?? "");
    setQualitativeNotes(resource.qualitativeNotes ?? "");
    setOrganizationName(resource.organization?.name ?? "");
    setOrganizationEducation(resource.organization?.educationLevel ?? "");
    setOrganizationType(resource.organization?.organizationType ?? "");
    setOrganizationDescription(resource.organization?.description ?? "");
    setInterviewMode(resource.interview?.mode ?? "حضوری");
    setInterviewLocation(resource.interview?.location ?? "");
    setInterviewNotes(resource.interview?.notes ?? "");
    setInterviewDate(
      resource.interview?.conductedAt
        ? new Date(resource.interview.conductedAt).toISOString().slice(0, 16)
        : new Date().toISOString().slice(0, 16),
    );
    setInterviewDuration(String(resource.interview?.durationMinutes ?? 60));
  };

  const resume = (resource: ResourceItem) =>
    navigate(resourcePath(resource.id, !resource.organization ? 1 : !resource.interview ? 3 : 4));

  useEffect(() => {
    if (!resourceId) {
      loadedResource.current = null;
      return;
    }
    if (loading || loadedResource.current === resourceId) return;
    if (resourceId === "new") {
      resetPersonForm();
      loadedResource.current = resourceId;
      dirtyRef.current = false;
    } else {
      const resource = resources.find((item) => item.id === resourceId);
      if (resource) {
        populate(resource);
        loadedResource.current = resourceId;
        dirtyRef.current = false;
      }
    }
  }, [resourceId, loading, resources]);

  const savePerson = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!personAge || !Number.isInteger(Number(personAge)) || Number(personAge) < 1) {
      onNotify("error", "سن نامعتبر است", "سن باید عدد صحیح مثبت باشد.");
      return;
    }
    if (isManagerRole(currentUser?.role)) {
      const confirmed = await confirm({
        title: selectedResource ? "ذخیره ویرایش منبع" : "ثبت منبع جدید",
        message: selectedResource
          ? `آیا از ذخیره تغییرات منبع «${personName.trim()}» مطمئن هستید؟`
          : `آیا از افزودن منبع «${personName.trim()}» به پژوهش مطمئن هستید؟`,
      });
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      const resolvedProvinceName = provinceNameFromId(provinceId) ?? undefined;
      const data = {
        type: "INDIVIDUAL",
        title: personName.trim(),
        personAge: Number(personAge),
        position: position.trim(),
        specialty: specialty.trim(),
        ...(provinceId ? { provinceId, province: resolvedProvinceName } : {}),
        county: county.trim() || undefined,
        contactInfo: contactInfo.trim() || undefined,
        description: personDescription.trim() || undefined,
        qualitativeNotes: qualitativeNotes.trim() || undefined,
      };
      const resource = selectedResource
        ? await apiClient.patch<ResourceItem>(`/resources/${selectedResource.id}`, data)
        : await apiClient.post<ResourceItem>(`/research-cases/${caseId}/resources`, data);
      setSelectedResource((current) => (current ? { ...current, ...resource } : resource));
      dirtyRef.current = false;
      navigate(resourcePath(resource.id, 2), { replace: resourceId === "new" });
      await loadResources();
      await onWorkflowChanged();
      onNotify("success", "اطلاعات فرد ذخیره شد", "منبع به فهرست منابع پژوهش و بانک منابع افزوده شد.");
    } catch (error) {
      onNotify("error", "ذخیره اطلاعات فرد انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const saveOrganization = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedResource) return;
    if (isManagerRole(currentUser?.role) && organizationName.trim()) {
      const confirmed = await confirm({
        title: "ذخیره مجموعه وابسته",
        message: `آیا از ثبت اطلاعات مجموعه «${organizationName.trim()}» مطمئن هستید؟`,
      });
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      if (organizationName.trim()) {
        await apiClient.patch(`/resources/${selectedResource.id}/organization`, {
          name: organizationName.trim(),
          educationLevel: organizationEducation.trim(),
          organizationType: organizationType.trim(),
          description: organizationDescription.trim(),
        });
      }
      dirtyRef.current = false;
      setWizardStep(3);
      await loadResources();
      await onWorkflowChanged();
      onNotify("success", organizationName.trim() ? "مجموعه ذخیره شد" : "از ثبت مجموعه عبور شد");
    } catch (error) {
      onNotify("error", "ذخیره مجموعه انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const saveInterview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedResource) return;
    if (isManagerRole(currentUser?.role)) {
      const confirmed = await confirm({
        title: selectedResource.interview?.id ? "ذخیره ویرایش مصاحبه" : "ثبت مصاحبه منبع",
        message: `آیا از ثبت اطلاعات مصاحبه برای «${personName.trim()}» مطمئن هستید؟`,
      });
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      const interviewData = {
        intervieweeName: personName.trim(),
        intervieweeAge: Number(personAge),
        conductedAt: new Date(interviewDate).toISOString(),
        durationMinutes: Number(interviewDuration),
        mode: interviewMode,
        location: interviewLocation.trim(),
        notes: interviewNotes.trim(),
      };
      const interview = selectedResource.interview?.id
        ? await apiClient.patch<NonNullable<ResourceItem["interview"]>>(`/interviews/${selectedResource.interview.id}`, interviewData)
        : await apiClient.post<NonNullable<ResourceItem["interview"]>>(`/resources/${selectedResource.id}/interview`, interviewData);
      setSelectedResource((current) =>
        current
          ? {
              ...current,
              interview: {
                ...interview,
                hasReport: current.interview?.hasReport ?? false,
                reportsCount: current.interview?.reportsCount ?? 0,
                latestReport: current.interview?.latestReport ?? null,
              },
            }
          : current,
      );
      dirtyRef.current = false;
      setWizardStep(4);
      await loadResources();
      await onWorkflowChanged();
      onNotify("success", "اطلاعات مصاحبه ذخیره شد", "برای هر منبع حداکثر یک مصاحبه ثبت می‌شود.");
    } catch (error) {
      onNotify("error", "ثبت مصاحبه انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const uploadReport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedResource?.interview?.id || !reportFile) return;
    if (isManagerRole(currentUser?.role)) {
      const confirmed = await confirm({
        title: "ثبت گزارش مکتوب مصاحبه",
        message: `آیا از بارگذاری گزارش «${reportTitle.trim() || reportFile.name}» مطمئن هستید؟`,
      });
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      const demoFileId = isDemoMode() ? crypto.randomUUID() : null;
      if (demoFileId) {
        const cache = await caches.open("tstaff-demo-source-reports");
        await cache.put(`/demo-source-files/${demoFileId}`, new Response(reportFile));
      }
      const uploaded = demoFileId ? { id: demoFileId, scanStatus: "AVAILABLE" as const, size: reportFile.size, originalName: reportFile.name } :
        uploadedFile?.scanStatus === "QUARANTINED"
          ? await apiClient.post<UploadedFile>(`/files/${uploadedFile.id}/rescan`)
          : await apiClient.upload<UploadedFile>("/files", reportFile);
      setUploadedFile(uploaded);
      if (uploaded.scanStatus !== "AVAILABLE") {
        onNotify("warning", "فایل در قرنطینه است", "تا پایان اسکن امنیتی، گزارش برای بررسی یا دانلود قابل استفاده نیست.");
        return;
      }
      await apiClient.post(`/interviews/${selectedResource.interview.id}/reports`, {
        title: reportTitle.trim() || reportFile.name,
        fileId: uploaded.id,
      });
      await loadResources();
      await onWorkflowChanged();
      dirtyRef.current = false;
      navigate(sourcePath);
      onNotify("success", "گزارش مکتوب ثبت شد", "گزارش نسخه‌دار و به‌صورت خصوصی به مصاحبه پیوست شد.");
    } catch (error) {
      onNotify("error", "بارگذاری گزارش انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const currentReport = selectedResource?.interview?.hasReport ? selectedResource.interview.latestReport : null;
  const orderedHistory = [...history].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const withdrawReport = async () => {
    if (!selectedResource?.interview || !currentReport || busy) return;
    if (isManagerRole(currentUser?.role)) {
      const confirmed = await confirm({
        title: "برداشتن فایل گزارش",
        message: "آیا از برداشتن فایل از گزارش جاری این مصاحبه مطمئن هستید؟",
        variant: "danger",
      });
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      await apiClient.post(`/interviews/${encodeURIComponent(selectedResource.interview.id)}/reports/withdraw`, {
        expectedVersion: currentReport.version,
      });
      await loadResources();
      onNotify("success", "فایل از گزارش جاری برداشته شد");
    } catch (error) {
      onNotify("error", "برداشتن فایل انجام نشد", error instanceof Error ? error.message : undefined);
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3">
      {!wizardOpen && canReview && stageStatus === "SUBMITTED" && (
        <section className="space-y-3 rounded-xl border border-[#087674]/20 bg-white p-3 text-sm">
          <label className="block text-xs font-semibold text-[#162F48]">
            بازخورد مدیر علمی
            <textarea
              rows={4}
              value={reviewNotes}
              onChange={(event) => setReviewNotes(event.target.value)}
              disabled={busy}
              className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-white p-3 text-sm font-normal text-[#162F48]"
              placeholder="بازخورد یا موارد نیازمند اصلاح را بنویسید..."
            />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" loading={busy} icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => void reviewSources("REVISION_REQUESTED")}>
              درخواست اصلاح
            </Button>
            <Button variant="primary" size="sm" loading={busy} onClick={() => void reviewSources("APPROVED")}>
              تأیید منابع
            </Button>
          </div>
        </section>
      )}

      {!wizardOpen && !canReview && <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" disabled={!canEditStage || loading || resources.length === 0 || resources.some((resource) => !resource.interview?.hasReport) || busy} onClick={() => void submitSources()}>
            اتمام منابع و ارسال برای تأیید
          </Button>
          <Button variant="primary" size="sm" icon={<Plus className="h-4 w-4" />} disabled={!canEditStage && !canAddApproved} onClick={startNew}>
            افزودن منبع
          </Button>
        </div>}

      {!canEdit && !canReview && stageStatus !== "APPROVED" && stageStatus !== "SUBMITTED" && (
        <div className="rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-xs text-[#496479]">
          این مرحله فعلاً فقط برای مشاهده در دسترس است.
        </div>
      )}

      {!wizardOpen && (
        <section className="rounded-xl border border-[#087674]/20 bg-white p-3 text-sm text-[#496479]">
          <h4 className="font-bold text-[#162F48]">تاریخچه ارسال و بررسی</h4>
          {historyError ? <p>دریافت تاریخچه ناموفق بود.</p> : history.length === 0 ? (
            <p>هنوز سابقه‌ای ثبت نشده است.</p>
          ) : (
            <>
              <ol className="mt-2">
                {orderedHistory.slice(0, 1).map((entry) => (
                  <li key={entry.id} className="border-t border-[#087674]/10 pt-2">
                    <strong>{historyLabels[entry.decision ?? entry.action] ?? "بررسی مدیر علمی"}</strong>
                    {" · "}
                    <time dateTime={entry.occurredAt}>{new Date(entry.occurredAt).toLocaleString("fa-IR")}</time>
                    {entry.notes && <p className="whitespace-pre-wrap">{entry.notes}</p>}
                  </li>
                ))}
              </ol>
              {orderedHistory.length > 1 && (
                <details className="mt-2 border-t border-[#087674]/10 pt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-[#087674]">نمایش بیشتر</summary>
                  <ol className="mt-2 space-y-2">
                    {orderedHistory.slice(1).map((entry) => (
                      <li key={entry.id} className="border-t border-[#087674]/10 pt-2">
                        <strong>{historyLabels[entry.decision ?? entry.action] ?? "بررسی مدیر علمی"}</strong>
                        {" · "}
                        <time dateTime={entry.occurredAt}>{new Date(entry.occurredAt).toLocaleString("fa-IR")}</time>
                        {entry.notes && <p className="whitespace-pre-wrap">{entry.notes}</p>}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </>
          )}
        </section>
      )}

      {!wizardOpen && (
        loading ? (
          <LoadingState message="در حال بارگذاری منابع..." />
        ) : resources.length === 0 ? (
          <EmptyState title="هنوز منبعی ثبت نشده است" description="برای شروع، روی دکمه «افزودن منبع» کلیک کنید." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {resources.map((resource) => {
              const report = resource.interview?.latestReport;
              if (resource.interview?.hasReport && report?.storedObjectId) {
                return (
                  <ResourceSummaryRow key={resource.id} name={resource.title}
                    report={{ endpoint: `/files/${report.storedObjectId}/download`, filename: report.title }}
                    onDownloadError={() => onNotify("error", "دریافت گزارش انجام نشد")}>
                    <ResourcePersonDetails resource={resource} />
                    <Button type="button" size="sm" variant="secondary" onClick={() => resume(resource)}>
                      {canEdit ? "ویرایش / نسخه جدید" : "مشاهدهٔ مصاحبه و گزارش"}
                    </Button>
                  </ResourceSummaryRow>
                );
              }
              return (
                <Card key={resource.id} variant="default" className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <UserRound className="mt-0.5 h-4 w-4 text-[#087674]" />
                      <div>
                        <h4 className="font-bold text-[#162F48]">{resource.title}</h4>
                        <p className="mt-1 text-xs text-[#496479]">
                          {resource.position || "سمت ثبت نشده"}
                          {resource.personAge ? ` · ${resource.personAge} سال` : ""}
                          {resource.province ? ` · ${resource.province}` : ""}
                        </p>
                      </div>
                    </div>
                    <Badge variant={resource.interview?.hasReport ? "success" : resource.interview ? "warning" : "neutral"} size="sm">
                      {resource.interview?.hasReport ? "تکمیل" : resource.interview ? "گزارش ناقص" : "در حال تکمیل"}
                    </Badge>
                  </div>

                  {resource.organization && (
                    <div className="flex items-center gap-2 text-xs text-[#496479]">
                      <Building2 className="h-3.5 w-3.5 text-[#087674]" />
                      <span>
                        {resource.organization.name} · {resource.organization.educationLevel || resource.organization.organizationType || ""}
                      </span>
                    </div>
                  )}

                  {resource.qualitativeNotes && (
                    <p className="text-sm leading-6 text-[#496479]">
                      <strong className="text-[#162F48]">ملاحظات کیفی: </strong>
                      {resource.qualitativeNotes}
                    </p>
                  )}

                  {resource.interview && (
                    <div className="flex items-center gap-2 text-xs text-[#496479]">
                      <Mic className="h-3.5 w-3.5 text-[#087674]" />
                      <span>
                        مصاحبه {resource.interview.hasReport ? "و گزارش ثبت شده" : "ثبت شده؛ گزارش در انتظار"}
                        {resource.interview.latestReport?.createdAt && <> · <RecordedAt value={resource.interview.latestReport.createdAt} /></>}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 border-t border-[#087674]/10 pt-2">
                    <Button variant="secondary" size="sm" onClick={() => resume(resource)}>
                      {!canEdit ? "مشاهده منبع" : resource.interview?.hasReport ? "ویرایش / نسخه جدید" : "ادامه فرم"}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      )}

      <UnsavedChangesDialog blocker={blocker} />

      {wizardOpen && (
        <Card variant="elevated" className="space-y-4" onChange={() => { dirtyRef.current = true; }}>
          <div>
            <h4 className="text-lg font-bold text-[#162F48]">{selectedResource?.title ?? "ثبت منبع پژوهشی"}</h4>
            <p className="mt-1 text-xs text-[#496479]">
              {steps[wizardStep - 1]} · گام {wizardStep} از ۴
            </p>
          </div>

          {!loading && resourceId !== "new" && !selectedResource && (
            <p role="alert" className="text-xs font-semibold text-[#B83B2B]">
              منبع پیدا نشد یا دسترسی به آن مجاز نیست.
            </p>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {steps.map((step, index) => {
              const target = (index + 1) as WizardStep;
              const available = canEdit ? (target === 1 || !!selectedResource) && (target < 4 || !!selectedResource?.interview?.id) : !!selectedResource;
              return (
                <button
                  type="button"
                  key={step}
                  disabled={!available}
                  aria-current={target === wizardStep ? "step" : undefined}
                  onClick={() => setWizardStep(target)}
                  className={`rounded-xl px-2 py-2 text-center text-xs font-medium disabled:opacity-40 ${
                    target === wizardStep
                      ? "bg-[#087674] text-[#FFFFFF]"
                      : target < wizardStep
                        ? "bg-[#087674]/15 text-[#087674]"
                        : "border border-[#087674]/15 bg-[#EAF3FA]/50 text-[#496479]"
                  }`}
                >
                  {index + 1}. {step}
                </button>
              );
            })}
          </div>

          {!canEdit && selectedResource && (
            <>
              <ResourceReadOnlyStep resource={selectedResource} step={wizardStep}
                onDownloadError={() => onNotify("error", "دریافت گزارش انجام نشد")} />
              <Button type="button" size="sm" variant="ghost" onClick={() => navigate(sourcePath)}>
                بازگشت به مصاحبه
              </Button>
            </>
          )}

          {wizardStep === 1 && canEdit && (
            <form onSubmit={savePerson} className="grid gap-3 text-right md:grid-cols-2">
              <Input label="نام و نام خانوادگی" required value={personName} onChange={(event) => setPersonName(event.target.value)} />
              <Input label="سن (عدد صحیح مثبت)" required type="number" min="1" step="1" value={personAge} onChange={(event) => setPersonAge(event.target.value)} />
              <label className="block text-xs font-medium text-[#162F48]">
                سمت
                <select required value={position} onChange={(event) => setPosition(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-white px-3 py-2.5 text-sm">
                  <option value="">انتخاب سمت</option>
                  {selectedResource?.position && !RESOURCE_PERSON_POSITIONS.some((item) => item === selectedResource.position) && (
                    <option value={selectedResource.position}>{selectedResource.position}</option>
                  )}
                  {RESOURCE_PERSON_POSITIONS.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <Input label="تخصص" value={specialty} maxLength={255} onChange={(event) => setSpecialty(event.target.value)} placeholder="مثلاً معلم ریاضی" />
              <label className="block text-xs font-medium text-[#162F48]">
                استان
                <select
                  value={provinceId}
                  onChange={(event) => setProvinceId(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#162F48]"
                >
                  <option value="">انتخاب استان...</option>
                  {IRAN_PROVINCES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <Input label="شهرستان" value={county} onChange={(event) => setCounty(event.target.value)} />
              <Input label="شماره تلفن" type="tel" value={contactInfo} onChange={(event) => setContactInfo(event.target.value)} />
              <label className="block text-xs font-medium text-[#162F48] md:col-span-2">
                توضیحات فرد
                <textarea
                  rows={3}
                  value={personDescription}
                  onChange={(event) => setPersonDescription(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
                />
              </label>
              <label className="block text-xs font-medium text-[#162F48] md:col-span-2">
                ملاحظات کیفی
                <span className="mt-1 block font-normal text-[#496479]">مختصری از سوابق، تجربه‌ها و نکات مرتبط با منبع</span>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={qualitativeNotes}
                  onChange={(event) => setQualitativeNotes(event.target.value)}
                  placeholder="مثلاً سوابق آموزشی، تجربه‌های مرتبط یا نکات کیفی مصاحبه..."
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
                />
              </label>
              <div className="flex items-center justify-between gap-2 md:col-span-2">
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => navigate(sourcePath)}>بازگشت</Button>
                <Button type="submit" variant="primary" loading={busy}>ذخیره فرد و ادامه</Button>
              </div>
            </form>
          )}

          {wizardStep === 2 && canEdit && (
            <form onSubmit={saveOrganization} className="space-y-3 text-right">
              <p className="text-xs text-[#496479]">اطلاعات مجموعه اختیاری است. اگر فرد در مجموعه‌ای کار می‌کند، مشخصات آن را ثبت کنید.</p>
              <Input label="نام مجموعه" value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} placeholder="مثلاً دبیرستان علامه" />
              <div className="grid gap-3 md:grid-cols-2">
                <Input label="مقطع / دوره" value={organizationEducation} onChange={(event) => setOrganizationEducation(event.target.value)} placeholder="دوره اول متوسطه" />
                <Input label="نوع مجموعه" value={organizationType} onChange={(event) => setOrganizationType(event.target.value)} placeholder="مدرسه هیئت امنایی" />
              </div>
              <label className="block text-xs font-medium text-[#162F48]">
                توضیحات مجموعه
                <textarea
                  rows={3}
                  value={organizationDescription}
                  onChange={(event) => setOrganizationDescription(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
                />
              </label>
              <div className="flex items-center justify-between gap-1">
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => navigate(sourcePath)}>بازگشت</Button>
                <div className="flex items-center gap-1">
                  <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setWizardStep(3)}>رد کردن</Button>
                  <Button type="submit" size="sm" variant="primary" loading={busy}>ذخیره و ادامه</Button>
                </div>
              </div>
            </form>
          )}

          {wizardStep === 3 && canEdit && (
            <form onSubmit={saveInterview} className="space-y-3 text-right">
              <p className="text-xs text-[#496479]">برای هر منبع یک مصاحبه ثبت می‌شود؛ ویرایش اطلاعات همان مصاحبه را به‌روزرسانی می‌کند.</p>
              <div className="grid gap-3 md:grid-cols-2">
                <Input label="نام مصاحبه‌شونده" required value={personName} onChange={(event) => setPersonName(event.target.value)} />
                <Input label="سن" required type="number" min="1" step="1" value={personAge} onChange={(event) => setPersonAge(event.target.value)} />
                <Input label="شیوه مصاحبه" required value={interviewMode} onChange={(event) => setInterviewMode(event.target.value)} />
                <Input label="مدت (دقیقه)" required type="number" min="1" step="1" value={interviewDuration} onChange={(event) => setInterviewDuration(event.target.value)} />
                <Input label="تاریخ و ساعت" required type="datetime-local" value={interviewDate} onChange={(event) => setInterviewDate(event.target.value)} />
                <Input label="مکان / پیوند" value={interviewLocation} onChange={(event) => setInterviewLocation(event.target.value)} />
              </div>
              <label className="block text-xs font-medium text-[#162F48]">
                یادداشت مصاحبه
                <textarea
                  rows={3}
                  value={interviewNotes}
                  onChange={(event) => setInterviewNotes(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-3 text-sm text-[#162F48]"
                />
              </label>
              <div className="flex justify-between">
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => navigate(sourcePath)}>بازگشت</Button>
                <Button type="submit" variant="primary" loading={busy}>ثبت مصاحبه و ادامه</Button>
              </div>
            </form>
          )}

          {wizardStep === 4 && canEdit && (
            <form onSubmit={uploadReport} className="space-y-3 text-right">
              {currentReport && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                  <span>{currentReport.title}{currentReport.createdAt && <> · <RecordedAt value={currentReport.createdAt} /></>}</span>
                  {currentReport.storedObjectId && <Button type="button" size="sm" variant="secondary" onClick={() => {
                    void apiClient.download(`/files/${currentReport.storedObjectId}/download`, currentReport.title)
                      .catch(() => onNotify("error", "دریافت فایل انجام نشد"));
                  }}>دریافت فایل</Button>}
                  <Button type="button" variant="danger" size="sm" loading={busy} onClick={() => void withdrawReport()}>برداشتن فایل از گزارش جاری</Button>
                </div>
              )}
              <p className="text-xs text-[#496479]">
                گزارش مکتوب با محدودیت ۲۵ مگابایت و صرفاً در قالب پی‌دی‌اف یا ورد پذیرفته می‌شود. فایل تا تأیید اسکن در دسترس دانلود نیست.
              </p>
              <Input label="عنوان گزارش" value={reportTitle} onChange={(event) => setReportTitle(event.target.value)} placeholder="گزارش مصاحبه با ..." />
              <label className="block text-xs font-medium text-[#162F48]">
                فایل گزارش (پی‌دی‌اف یا ورد)
                <input
                  required
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(event) => setReportFile(event.target.files?.[0] ?? null)}
                  className="mt-2 block w-full text-xs text-[#162F48] file:ml-3 file:rounded-xl file:border-0 file:bg-[#087674] file:px-3 file:py-2 file:text-[#FFFFFF]"
                />
              </label>
              {uploadedFile?.scanStatus === "QUARANTINED" && (
                <p className="text-xs font-medium text-[#B83B2B]">
                  فایل در انتظار اسکن امنیتی است؛ پس از پایان اسکن دوباره ادامه دهید.
                </p>
              )}
              <div className="flex justify-between">
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => navigate(sourcePath)}>بازگشت</Button>
                <Button type="submit" variant="primary" loading={busy} disabled={!reportFile}>بارگذاری و ثبت گزارش</Button>
              </div>
            </form>
          )}
        </Card>
      )}
    </div>
  );
};
