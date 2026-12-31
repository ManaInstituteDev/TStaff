import { RecordedAt } from "../../shared/ui/RecordedAt.js";
import React, { useCallback, useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { Archive, Download, Plus, Search, Upload } from "../../shared/icons/index.js";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { LibraryDocumentDto, ManagedLibraryDocumentVersionDto } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { Modal } from "../../shared/ui/Modal.js";
import { EmptyState, ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { isDemoMode } from "../demo/demo-mode.js";
import { LibraryFilePreviewModal, type LibraryPreviewTarget } from "./LibraryFilePreviewModal.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

interface LibraryManagementViewProps {
  onNotify: (
    type: "success" | "error" | "info" | "warning",
    title: string,
    message?: string,
  ) => void;
}

interface DocumentMetadata {
  title: string;
  description: string;
  category: string;
}

const emptyMetadata: DocumentMetadata = { title: "", description: "", category: "" };

export const LibraryManagementView: React.FC<LibraryManagementViewProps> = ({ onNotify }) => {
  const demoMode = isDemoMode();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [documents, setDocuments] = useState<LibraryDocumentDto[]>([]);
  const [metadata, setMetadata] = useState<DocumentMetadata>(emptyMetadata);
  const [file, setFile] = useState<File | null>(null);
  const [versionDraft, setVersionDraft] = useState<(DocumentMetadata & { documentId: string; file: File | null }) | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<LibraryPreviewTarget | null>(null);

  const versionDownloadEndpoint = (documentId: string, version: ManagedLibraryDocumentVersionDto) =>
    demoMode
      ? `/documents/${encodeURIComponent(documentId)}/download`
      : `/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(version.id)}/download`;

  const downloadLibraryFile = (endpoint: string, fileName: string) => {
    void apiClient
      .download(endpoint, fileName)
      .catch((error: unknown) =>
        onNotify("error", "دریافت فایل انجام نشد", error instanceof Error ? error.message : undefined),
      );
  };

  const loadDocuments = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setDocuments(await apiClient.get<LibraryDocumentDto[]>("/documents/management"));
    } catch (error) {
      const msg = error instanceof Error ? error.message : "دریافت کتابخانه ناموفق بود.";
      setDocuments([]);
      setLoadError(msg);
      onNotify("error", "مدیریت کتابخانه بارگذاری نشد", msg);
    } finally {
      setIsLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const upload = async (endpoint: string, fileToUpload: File, fields: DocumentMetadata) => {
    await apiClient.upload<LibraryDocumentDto>(endpoint, fileToUpload, {
      title: fields.title,
      description: fields.description,
      category: fields.category,
    });
    await loadDocuments();
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) return;
    const confirmed = await confirm({
      title: "افزودن سند به کتابخانه",
      message: `آیا از بارگذاری سند «${metadata.title.trim() || file.name}» در کتابخانه مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusyKey("create");
    try {
      await upload("/documents", file, metadata);
      setMetadata(emptyMetadata);
      setFile(null);
      setCreateOpen(false);
      onNotify("success", "سند بارگذاری شد", "نسخه تا زمان انتشار در پیش‌نویس می‌ماند.");
    } catch (error) {
      onNotify("error", "بارگذاری سند انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateVersion = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!versionDraft?.file) return;
    const confirmed = await confirm({
      title: "بارگذاری نسخه جدید سند",
      message: `آیا از ثبت نسخه جدید برای «${versionDraft.title.trim() || versionDraft.file.name}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusyKey(`version:${versionDraft.documentId}`);
    try {
      await upload(`/documents/${versionDraft.documentId}/versions`, versionDraft.file, {
        title: versionDraft.title,
        description: versionDraft.description,
        category: versionDraft.category,
      });
      setVersionDraft(null);
      onNotify("success", "نسخه تازه بارگذاری شد", "پس از اسکن پاک می‌توانید آن را منتشر کنید.");
    } catch (error) {
      onNotify("error", "بارگذاری نسخه انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusyKey(null);
    }
  };

  const publishVersion = async (documentId: string, versionId: string) => {
    const confirmed = await confirm({
      title: "انتشار نسخه سند",
      message: "آیا از انتشار این نسخه در کتابخانه مطمئن هستید؟ پس از انتشار، کاربران نسخه جدید را دریافت می‌کنند.",
    });
    if (!confirmed) return;
    setBusyKey(`publish:${versionId}`);
    try {
      await apiClient.post(`/documents/${documentId}/versions/${versionId}/publish`, {
        isRequired: true,
      });
      await loadDocuments();
      onNotify("success", "نسخه منتشر شد", "کاربران نسخه جاری را از کتابخانه دریافت می‌کنند.");
    } catch (error) {
      onNotify("error", "انتشار نسخه انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusyKey(null);
    }
  };

  const archiveDocument = async (documentId: string) => {
    const confirmed = await confirm({
      title: "بایگانی سند کتابخانه",
      message: "آیا از بایگانی کردن این سند مطمئن هستید؟ این سند دیگر در کتابخانه نمایش داده نمی‌شود.",
      variant: "danger",
    });
    if (!confirmed) return;
    setBusyKey(`archive:${documentId}`);
    try {
      await apiClient.post(`/documents/${documentId}/archive`);
      await loadDocuments();
      onNotify("success", "سند بایگانی شد", "نسخه‌ها حفظ شدند و دیگر در کتابخانه نمایش داده نمی‌شوند.");
    } catch (error) {
      onNotify("error", "بایگانی سند انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusyKey(null);
    }
  };

  const rescanVersion = async (fileId: string) => {
    const confirmed = await confirm({
      title: "اسکن مجدد امنیتی فایل",
      message: "آیا از اجرای دوباره اسکن امنیتی روی این فایل مطمئن هستید؟",
    });
    if (!confirmed) return;
    setBusyKey(`rescan:${fileId}`);
    try {
      const result = await apiClient.post<{ scanStatus: "AVAILABLE" | "QUARANTINED" | "REJECTED" }>(`/files/${fileId}/rescan`);
      await loadDocuments();
      if (result.scanStatus === "AVAILABLE") {
        onNotify("success", "اسکن امنیتی تأیید شد", "فایل سالم است و اکنون می‌توانید آن را منتشر کنید.");
      } else if (result.scanStatus === "REJECTED") {
        onNotify("warning", "فایل در اسکن امنیتی رد شد", "این فایل قابل انتشار نیست.");
      } else {
        onNotify("info", "فایل هنوز در انتظار اسکن است");
      }
    } catch (error) {
      onNotify("error", "اسکن دوباره انجام نشد", error instanceof Error ? error.message : undefined);
    } finally {
      setBusyKey(null);
    }
  };

  const searchTerm = (query.get("q") ?? "").trim().toLowerCase();
  const filteredDocuments = documents.filter((doc) => {
    const title = doc.currentVersion?.title ?? doc.versions[0]?.title ?? "";
    const category = doc.currentVersion?.category ?? doc.versions[0]?.category ?? "";
    return !searchTerm || `${title} ${category}`.toLowerCase().includes(searchTerm);
  });

  return (
    <section className="space-y-3" aria-label="کتابخانه منابع">
      <Modal title="افزودن سند جدید" maxWidth="xl" isOpen={createOpen} onClose={() => {
        if (busyKey !== "create") {
          setCreateOpen(false);
          setFile(null);
          setMetadata(emptyMetadata);
        }
      }}>
          {demoMode && <p className="mb-3 text-sm text-[var(--muted)]">بارگذاری فایل در نسخهٔ متصل به سرور فعال است.</p>}
          <form onSubmit={(event) => void handleCreate(event)} className="grid gap-3 md:grid-cols-2">
            <MetadataFields metadata={metadata} onChange={setMetadata} />
            <FileField file={file} onChange={setFile} />
            <div className="flex justify-end md:col-span-2">
              <Button type="submit" variant="primary" icon={<Upload className="h-4 w-4" />} loading={busyKey === "create"} disabled={!file || demoMode || busyKey !== null}>
                بارگذاری پیش‌نویس
              </Button>
            </div>
          </form>
      </Modal>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#536E84]" />
          <input
            type="search"
            aria-label="جست‌وجوی اسناد کتابخانه"
            placeholder="جست‌وجو بر اساس عنوان یا دسته‌بندی..."
            value={query.get("q") ?? ""}
            onChange={(event) => {
              const next = new URLSearchParams(query);
              event.target.value ? next.set("q", event.target.value) : next.delete("q");
              navigate({ search: next.toString() }, { replace: true });
            }}
            className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2 pr-9 pl-3 text-sm text-[#162F48] placeholder:text-[#536E84] focus:border-[#087674] focus:outline-none"
          />
        </div>
        <Button variant="primary" size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateOpen(true)}>
          افزودن سند جدید
        </Button>
      </div>

      {isLoading ? (
        <LoadingState message="در حال دریافت اسناد..." />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void loadDocuments()} />
      ) : filteredDocuments.length === 0 ? (
        <EmptyState title="سندی در کتابخانه یافت نشد" description="سند تازه‌ای بارگذاری کنید یا جست‌وجو را تغییر دهید." />
      ) : (
        <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {filteredDocuments.map((document) => {
            const primaryVersion = document.currentVersion ?? document.versions[0] ?? null;
            const canAccessPrimary = Boolean(primaryVersion && primaryVersion.scanStatus !== "REJECTED");
            return (
            <article key={document.id} className="space-y-2 px-1 py-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-[#162F48]">
                      {primaryVersion?.title ?? "سند بدون عنوان"}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-[#496479]">
                    {primaryVersion?.fileName}
                    {document.currentVersion?.publishedAt && <> · <RecordedAt value={document.currentVersion.publishedAt} /></>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canAccessPrimary && primaryVersion && (
                    <>
                      {!demoMode && (
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`مشاهده ${primaryVersion.title}`}
                          icon={<Eye className="h-3.5 w-3.5" />}
                          onClick={() =>
                            setPreviewTarget({
                              title: primaryVersion.title,
                              fileName: primaryVersion.fileName,
                              endpoint: versionDownloadEndpoint(document.id, primaryVersion),
                            })
                          }
                        >
                          مشاهده
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`دریافت ${primaryVersion.title}`}
                        icon={<Download className="h-3.5 w-3.5" />}
                        onClick={() =>
                          downloadLibraryFile(
                            versionDownloadEndpoint(document.id, primaryVersion),
                            primaryVersion.fileName,
                          )
                        }
                      >
                        دریافت فایل
                      </Button>
                    </>
                  )}
                  {!document.archivedAt && !demoMode && <>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => setVersionDraft({
                        documentId: document.id,
                        title: primaryVersion?.title ?? "",
                        description: primaryVersion?.description ?? "",
                        category: primaryVersion?.category ?? "",
                        file: null,
                      })}
                    >
                      نسخه تازه
                    </Button>
                    <Button variant="ghost" size="sm" icon={<Archive className="h-3.5 w-3.5" />} onClick={() => void archiveDocument(document.id)} loading={busyKey === `archive:${document.id}`} disabled={busyKey !== null}>
                      بایگانی
                    </Button>
                  </>}
                </div>
              </div>

              {versionDraft?.documentId === document.id && (
                <form onSubmit={(event) => void handleCreateVersion(event)} className="grid gap-3 rounded-xl border border-[#087674]/20 bg-[#EAF3FA]/60 p-4 md:grid-cols-2">
                  <MetadataFields metadata={versionDraft} onChange={(value) => setVersionDraft((current) => current ? { ...current, ...value } : current)} />
                  <FileField file={versionDraft.file} onChange={(value) => setVersionDraft((current) => current ? { ...current, file: value } : current)} />
                  <div className="flex justify-end gap-2 md:col-span-2">
                    <Button type="button" variant="ghost" onClick={() => setVersionDraft(null)}>انصراف</Button>
                    <Button type="submit" variant="primary" loading={busyKey === `version:${document.id}`} disabled={!versionDraft.file || busyKey !== null}>بارگذاری نسخه</Button>
                  </div>
                </form>
              )}

              {!demoMode && !document.archivedAt && document.versions.filter(({ status }) => status === "DRAFT").map((version) => (
                <div key={version.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] py-2">
                  <p className="break-all text-xs text-[var(--muted)]">{version.fileName}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {version.scanStatus !== "REJECTED" && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Eye className="h-3.5 w-3.5" />}
                          onClick={() =>
                            setPreviewTarget({
                              title: version.title,
                              fileName: version.fileName,
                              endpoint: versionDownloadEndpoint(document.id, version),
                            })
                          }
                        >
                          مشاهده
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Download className="h-3.5 w-3.5" />}
                          onClick={() =>
                            downloadLibraryFile(
                              versionDownloadEndpoint(document.id, version),
                              version.fileName,
                            )
                          }
                        >
                          دریافت
                        </Button>
                      </>
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={version.scanStatus === "REJECTED" || busyKey !== null}
                      loading={
                        version.scanStatus === "QUARANTINED"
                          ? busyKey === `rescan:${version.storedObjectId}`
                          : busyKey === `publish:${version.id}`
                      }
                      onClick={() => void (version.scanStatus === "QUARANTINED"
                        ? rescanVersion(version.storedObjectId)
                        : publishVersion(document.id, version.id))}
                    >
                      {version.scanStatus === "AVAILABLE" ? "انتشار" : version.scanStatus === "QUARANTINED" ? "اسکن دوباره" : "اسکن ناموفق"}
                    </Button>
                  </div>
                </div>
              ))}
            </article>
            );
          })}
        </div>
      )}

      <LibraryFilePreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
        onDownload={downloadLibraryFile}
      />
    </section>
  );
};

const MetadataFields: React.FC<{
  metadata: DocumentMetadata;
  onChange: (value: DocumentMetadata) => void;
}> = ({ metadata, onChange }) => (
  <>
    <label className="block space-y-1 text-xs font-medium text-[#162F48]">
      عنوان
      <input
        required
        maxLength={200}
        value={metadata.title}
        onChange={(event) => onChange({ ...metadata, title: event.target.value })}
        className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2 text-sm text-[#162F48]"
      />
    </label>
    <label className="block space-y-1 text-xs font-medium text-[#162F48]">
      دسته
      <input
        required
        maxLength={100}
        value={metadata.category}
        onChange={(event) => onChange({ ...metadata, category: event.target.value })}
        className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2 text-sm text-[#162F48]"
      />
    </label>
    <label className="block space-y-1 text-xs font-medium text-[#162F48] md:col-span-2">
      توضیح
      <textarea
        maxLength={2000}
        rows={2}
        value={metadata.description}
        onChange={(event) => onChange({ ...metadata, description: event.target.value })}
        className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2 text-sm text-[#162F48]"
      />
    </label>
  </>
);

const FileField: React.FC<{ file: File | null; onChange: (file: File | null) => void }> = ({ file, onChange }) => (
  <label className="block space-y-1 text-xs font-medium text-[#162F48]">
    فایل پی‌دی‌اف یا ورد (حداکثر ۲۵ مگابایت)
    <input
      required
      type="file"
      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      onChange={(event) => onChange(event.currentTarget.files?.[0] ?? null)}
      className="w-full text-xs text-[#496479] file:ml-3 file:rounded-lg file:border file:border-[#087674]/20 file:bg-[#EAF3FA] file:px-3 file:py-2 file:font-medium file:text-[#162F48]"
    />
    {file && <span className="block text-[11px] text-[#496479]">{file.name}</span>}
  </label>
);
