import { RecordedAt } from "../../shared/ui/RecordedAt.js";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Eye } from "lucide-react";
import { BookOpen, Download, FileText } from "../../shared/icons/index.js";
import { useParams } from "react-router-dom";
import { getMissingAccountProfileFields, isAccountProfileComplete, type AccountProfile, type PublishedLibraryDocumentDto, type StudyEvaluationStatus } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Modal } from "../../shared/ui/Modal.js";
import { Card } from "../../shared/ui/Card.js";
import { ResponsiveDisclosure } from "../../shared/ui/ResponsiveDisclosure.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { EmptyState, ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { getStudyProgress } from "./study-progress.js";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { isDemoMode } from "../demo/demo-mode.js";
import { LibraryFilePreviewModal, type LibraryPreviewTarget } from "./LibraryFilePreviewModal.js";
import { TakeStudyExamModal } from "./TakeStudyExamModal.js";

interface LibraryDocumentsViewProps {
  isApprentice: boolean;
  showHeader?: boolean;
  onNotify: (
    type: "success" | "error" | "info" | "warning",
    title: string,
    message?: string,
  ) => void;
}

export const LibraryDocumentsView: React.FC<LibraryDocumentsViewProps> = ({ isApprentice, onNotify, showHeader = true }) => {
  const { documentId } = useParams();
  const [documents, setDocuments] = useState<PublishedLibraryDocumentDto[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<PublishedLibraryDocumentDto | null>(null);
  const [evaluation, setEvaluation] = useState<StudyEvaluationStatus | null>(null);
  const [profileComplete, setProfileComplete] = useState(false);
  const [missingProfileFields, setMissingProfileFields] = useState<string[]>([]);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [studyDialog, setStudyDialog] = useState(false);
  const [examDialog, setExamDialog] = useState(false);
  const [notes, setNotes] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyVersionId, setBusyVersionId] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<LibraryPreviewTarget | null>(null);
  const demoMode = isDemoMode();

  const progress = useMemo(() => getStudyProgress(documents), [documents]);

  const loadData = useCallback(async (background = false) => {
    if (!background) setIsLoading(true);
    if (!background) setLoadError(null);
    try {
      const list = await apiClient.get<PublishedLibraryDocumentDto[]>(isApprentice ? "/users/study-documents" : "/documents");
      setDocuments(list);
      if (documentId) {
        const fromList = list.find((item) => item.id === documentId);
        if (fromList) {
          setSelectedDoc(fromList);
        } else {
          setSelectedDoc(await apiClient.get<PublishedLibraryDocumentDto>(`/documents/${encodeURIComponent(documentId)}`));
        }
      } else {
        setSelectedDoc(null);
      }
      setLoadError(null);
    } catch (error) {
      if (background) return;
      const message = error instanceof Error ? error.message : "دریافت منابع آموزشی ناموفق بود.";
      setLoadError(message);
      setDocuments([]);
      setSelectedDoc(null);
      onNotify("error", "کتابخانه منابع بارگذاری نشد", message);
    } finally {
      if (!background) setIsLoading(false);
    }
  }, [documentId, isApprentice, onNotify]);

  const loadEvaluation = useCallback(async (background = false) => {
    if (!isApprentice) return;
    if (!background) setCheckingProfile(true);
    try {
      const [status, profile] = await Promise.all([
        apiClient.get<StudyEvaluationStatus | null>("/users/study-evaluations/my-status"),
        apiClient.get<AccountProfile>("/auth/profile"),
      ]);
      setEvaluation(status);
      setProfileComplete(isAccountProfileComplete(profile));
      setMissingProfileFields(getMissingAccountProfileFields(profile));
    } catch {
      if (!background) setEvaluation(null);
    } finally {
      if (!background) setCheckingProfile(false);
    }
  }, [isApprentice]);

  useEffect(() => {
    if (!isApprentice) return;
    const onProfileUpdated = (event: Event) => {
      const updated = (event as CustomEvent<AccountProfile | undefined>).detail;
      if (updated) {
        setProfileComplete(isAccountProfileComplete(updated));
        setMissingProfileFields(getMissingAccountProfileFields(updated));
      } else {
        void loadEvaluation(true);
      }
    };
    window.addEventListener("tstaff:profile-updated", onProfileUpdated);
    return () => window.removeEventListener("tstaff:profile-updated", onProfileUpdated);
  }, [isApprentice, loadEvaluation]);

  useAutoRefresh(() => Promise.all([loadData(true), loadEvaluation(true)]),
    !documentId && !isLoading && !isSubmitting && !studyDialog);

  useEffect(() => {
    void loadData();
    void loadEvaluation();
  }, [loadData, loadEvaluation]);

  const markRead = async (document: PublishedLibraryDocumentDto) => {
    const { id: targetId, currentVersion } = document;
    setBusyVersionId(currentVersion.id);
    try {
      await apiClient.post(`/documents/${targetId}/versions/${currentVersion.id}/read`);
      await loadData();
      onNotify("success", "مطالعه ثبت شد", `مطالعهٔ «${currentVersion.title}» ثبت شد.`);
    } catch (error) {
      onNotify("error", "ثبت مطالعه انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusyVersionId(null);
    }
  };

  const download = async (document: PublishedLibraryDocumentDto) => {
    try {
      await apiClient.download(`/documents/${document.id}/download`, document.currentVersion.fileName);
    } catch (error) {
      onNotify("error", "دریافت فایل انجام نشد", error instanceof Error ? error.message : undefined);
    }
  };

  const openPreview = (document: PublishedLibraryDocumentDto) => {
    setPreviewTarget({
      title: document.currentVersion.title,
      fileName: document.currentVersion.fileName,
      endpoint: `/documents/${encodeURIComponent(document.id)}/download`,
    });
  };

  const submitEvaluation = async () => {
    if (!profileComplete || !progress.canRequestEvaluation || evaluation?.status === "PENDING" || evaluation?.status === "APPROVED") return;
    setIsSubmitting(true);
    try {
      const result = await apiClient.post<StudyEvaluationStatus>("/users/study-evaluations/request", {
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      setEvaluation(result);
      setStudyDialog(false);
      setNotes("");
      onNotify("success", "درخواست ارزیابی ثبت شد", "مدیران علمی منتسب نسخه‌های مطالعه‌شده را در کارتابل می‌بینند.");
    } catch (error) {
      onNotify("error", "ارسال درخواست ارزیابی انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (documentId) {
    if (isLoading) return <LoadingState message="در حال دریافت جزئیات سند..." />;
    if (loadError || !selectedDoc) {
      return (
        <div className="space-y-4">
          <PageHeader
            title="جزئیات سند آموزشی"
            breadcrumbs={[{ label: "منابع آموزشی", to: "/library" }, { label: "جزئیات سند" }]}
            backTo={{ to: "/library", label: "بازگشت به فهرست منابع" }}
          />
          <ErrorState message={loadError ?? "سند مورد نظر یافت نشد یا منتشر نشده است."} onRetry={() => void loadData()} />
        </div>
      );
    }
    const version = selectedDoc.currentVersion;
    return (
      <section className="space-y-5" aria-labelledby="doc-detail-title">
        <PageHeader
          title={version.title}
          subtitle={<>{version.category}{version.publishedAt && <> · <RecordedAt value={version.publishedAt} /></>}</>}
          breadcrumbs={[
            { label: "منابع آموزشی", to: "/library" },
            { label: version.title },
          ]}
          backTo={{ to: "/library", label: "بازگشت به منابع آموزشی" }}
        />

        <Card variant="default" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info" size="sm">{version.category}</Badge>
              <Badge variant={version.isRead ? "success" : version.isRequired ? "warning" : "neutral"} size="sm">
                {version.isRead ? "مطالعه‌شده" : version.isRequired ? "الزامی برای ارزیابی" : "سند مرجع"}
              </Badge>
            </div>
            <span className="text-xs text-[#496479]">
              {version.publishedAt ? `انتشار: ${new Date(version.publishedAt).toLocaleDateString("fa-IR")}` : ""}
            </span>
          </div>

          <p className="text-sm leading-7 text-[#162F48]">
            {version.description || "توضیحی برای این سند ثبت نشده است."}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#087674]/15 pt-4">
            <div className="text-xs text-[#496479]">
              نام فایل: <span dir="ltr" className="font-mono text-[#162F48]">{version.fileName}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!demoMode && (
                <Button variant="secondary" size="md" icon={<Eye className="h-4 w-4" />} onClick={() => openPreview(selectedDoc)}>
                  مشاهده فایل
                </Button>
              )}
              <Button variant="secondary" size="md" icon={<Download className="h-4 w-4" />} onClick={() => void download(selectedDoc)}>
                دریافت فایل سند
              </Button>
              {isApprentice && !version.isRead && (
                <Button variant="primary" size="md" loading={busyVersionId === version.id} onClick={() => void markRead(selectedDoc)}>
                  مطالعه کردم
                </Button>
              )}
            </div>
          </div>
        </Card>
        {evaluation?.examPayload && (
        <TakeStudyExamModal
          open={examDialog}
          evaluationId={evaluation.id}
          exam={evaluation.examPayload}
          onClose={() => setExamDialog(false)}
          onSubmitted={async () => {
            await loadEvaluation();
          }}
          onNotify={onNotify}
        />
      )}
      <LibraryFilePreviewModal
          target={previewTarget}
          onClose={() => setPreviewTarget(null)}
          onDownload={(endpoint, fileName) =>
            void apiClient.download(endpoint, fileName).catch((error: unknown) =>
              onNotify("error", "دریافت فایل انجام نشد", error instanceof Error ? error.message : undefined),
            )
          }
        />
      </section>
    );
  }

  const pending = evaluation?.status === "PENDING";
  function documentActions(document: PublishedLibraryDocumentDto) {
    return (
      <div className="flex flex-wrap justify-end gap-2">
        {isApprentice && (
          <Button variant="ghost" size="sm" disabled={document.currentVersion.isRead || busyVersionId !== null} loading={busyVersionId === document.currentVersion.id} onClick={() => void markRead(document)}>
            مطالعه شد
          </Button>
        )}
        {!demoMode && (
          <Button variant="secondary" size="sm" aria-label={`مشاهده ${document.currentVersion.title}`} icon={<Eye size={15} aria-hidden="true" />} onClick={() => openPreview(document)}>
            مشاهده
          </Button>
        )}
        <Button variant="secondary" size="sm" aria-label={`دریافت ${document.currentVersion.title}`} icon={<Download size={15} aria-hidden="true" />} onClick={() => void download(document)}>
          دریافت فایل
        </Button>
      </div>
    );
  }
  const approved = evaluation?.status === "APPROVED";

  return (
    <section className="space-y-5" aria-labelledby={showHeader ? "library-title" : undefined}>
      {showHeader && <PageHeader title={<span id="library-title" className="flex items-center gap-2"><BookOpen size={20} aria-hidden="true" />{isApprentice ? "منابع آموزشی" : "کتابخانه"}</span>} />}
      {isApprentice && !isLoading && !loadError && (
        <Card variant="default" title="پیشرفت مطالعه">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#162F48]">
            <p>{progress.readRequiredCount} از {progress.requiredCount} منبع الزامی مطالعه شده</p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={approved ? "success" : pending ? "warning" : progress.canRequestEvaluation ? "info" : "neutral"}>
                {approved ? "ارزیابی تأیید شد" : pending ? "در انتظار ارزیابی" : evaluation?.status === "REVISION_REQUIRED" ? "نیازمند بازبینی" : progress.canRequestEvaluation ? "آمادهٔ درخواست ارزیابی" : "در حال مطالعه"}
              </Badge>
              {progress.canRequestEvaluation && !pending && !approved && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setStudyDialog(true);
                    void loadEvaluation();
                  }}
                >
                  آزمون
                </Button>
              )}
              {pending && evaluation?.examPayload && !evaluation.examSubmission && (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => setExamDialog(true)}
                >
                  شرکت در آزمون
                </Button>
              )}
            </div>
          </div>
          {pending && evaluation?.examPayload && !evaluation.examSubmission && (
            <p className="mt-3 rounded-xl border border-[#087674]/20 bg-[#EAF3FA]/65 px-3 py-2 text-xs text-[#162F48]">
              مدیر علمی آزمون «<strong>{evaluation.examPayload.title}</strong>» را برای شما ارسال کرده است. برای شرکت در آزمون روی دکمهٔ «شرکت در آزمون» کلیک کنید.
            </p>
          )}
          {pending && evaluation?.examSubmission && (
            <p
              className={`mt-3 rounded-xl border px-3 py-2 text-xs ${
                evaluation.examSubmission.passed === false
                  ? "border-[#B43A31]/30 bg-red-50 text-[#B43A31]"
                  : "border-[#087674]/20 bg-[#EBF7F2] text-[#0B5D4B]"
              }`}
            >
              {evaluation.examSubmission.passed === true
                ? "شما در آزمون ارزیابی قبول شدید؛ درخواست ارتقا به کارورز برای تصمیم نهایی مدیر علمی ارسال شد."
                : evaluation.examSubmission.passed === false
                  ? "حد نصاب قبولی در این آزمون کسب نشد؛ منتظر ارسال آزمون مجدد یا راهنمایی مدیر علمی باشید."
                  : "پاسخ آزمون شما ثبت شد و در انتظار تصحیح مدیر علمی است."}
              {evaluation.examSubmission.autoScore !== null && (
                <> (نمره: <strong>{evaluation.examSubmission.autoScore} از ۱۰۰</strong>)</>
              )}
            </p>
          )}
        </Card>
      )}
      {isLoading ? (
        <LoadingState message="در حال دریافت منابع..." />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void loadData()} />
      ) : documents.length === 0 ? (
        <EmptyState title="هنوز سندی منتشر نشده است" icon={<FileText size={24} />} />
      ) : (
        <Card variant="default" title={isApprentice ? "منابع مطالعاتی" : "اسناد منتشرشده"}>
          <ul className="grid gap-2 min-[900px]:hidden">
            {documents.map((document) => (
              <li key={document.id}>
                <ResponsiveDisclosure
                  title={document.currentVersion.title}
                  subtitle={<RecordedAt value={document.currentVersion.publishedAt} />}
                  status={isApprentice && document.currentVersion.isRead ? <span className="text-xs text-[var(--muted)]">مطالعه شده</span> : undefined}
                >
                  {documentActions(document)}
                </ResponsiveDisclosure>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto min-[900px]:block" role="region" aria-label="جدول منابع آموزشی" tabIndex={0}>
          <table className="w-full text-start text-sm">
            <thead><tr><th scope="col" className="p-3 text-start">عنوان</th><th scope="col" className="p-3 text-end">فایل</th></tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {documents.map((document) => (
                <tr key={document.id}>
                  <th scope="row" className="p-3 text-start">
                    {document.currentVersion.title}
                    <span className="block text-xs font-normal text-[var(--muted)]"><RecordedAt value={document.currentVersion.publishedAt} /></span>
                  </th>
                  <td className="p-3 text-end">
                    {documentActions(document)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {isApprentice && evaluation?.status === "REVISION_REQUIRED" && evaluation.feedback && (
            <p className="mt-4 text-sm text-[var(--muted)]">{evaluation.feedback}</p>
          )}
        </Card>
      )}
      <Modal isOpen={studyDialog} onClose={() => { if (!isSubmitting) setStudyDialog(false); }} title="درخواست بررسی" maxWidth="sm">
        {checkingProfile && !profileComplete ? (
          <LoadingState message="در حال بررسی تکمیل اطلاعات حساب..." />
        ) : profileComplete ? (
          <div className="space-y-4">
            <label className="block text-sm">
              یادداشت برای مدیر علمی (اختیاری)
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} rows={3} className="mt-2 w-full rounded-xl border p-3" />
            </label>
            <Button variant="primary" loading={isSubmitting} onClick={() => void submitEvaluation()}>
              ارسال درخواست
            </Button>
          </div>
        ) : (
          <div className="space-y-2 text-sm leading-6 text-[#162F48]">
            <p>برای ارسال درخواست ارزیابی، ابتدا اطلاعاتت را در «حساب من» تکمیل و ذخیره کن.</p>
            {missingProfileFields.length > 0 && (
              <p className="rounded-xl border border-[#D49B2A]/35 bg-[#FFF8E8] px-3 py-2 text-xs text-[#7A4B07]">
                موارد باقی‌مانده: <strong>{missingProfileFields.join("، ")}</strong>
              </p>
            )}
          </div>
        )}
      </Modal>
      {evaluation?.examPayload && (
        <TakeStudyExamModal
          open={examDialog}
          evaluationId={evaluation.id}
          exam={evaluation.examPayload}
          onClose={() => setExamDialog(false)}
          onSubmitted={async () => {
            await loadEvaluation();
          }}
          onNotify={onNotify}
        />
      )}
      <LibraryFilePreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
        onDownload={(endpoint, fileName) =>
          void apiClient.download(endpoint, fileName).catch((error: unknown) =>
            onNotify("error", "دریافت فایل انجام نشد", error instanceof Error ? error.message : undefined),
          )
        }
      />
    </section>
  );
};
