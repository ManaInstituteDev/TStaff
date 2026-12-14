import React, { useEffect, useState } from "react";
import { Download, ExternalLink, FileText } from "lucide-react";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { Modal } from "../../shared/ui/Modal.js";
import { ErrorState, LoadingState } from "../../shared/ui/StateFeedback.js";

export interface LibraryPreviewTarget {
  title: string;
  fileName: string;
  endpoint: string;
}

interface LibraryFilePreviewModalProps {
  target: LibraryPreviewTarget | null;
  onClose: () => void;
  onDownload: (endpoint: string, fileName: string) => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} بایت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} کیلوبایت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} مگابایت`;
}

export const LibraryFilePreviewModal: React.FC<LibraryFilePreviewModalProps> = ({
  target,
  onClose,
  onDownload,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("");
  const [fileSize, setFileSize] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) {
      setBlobUrl(null);
      setMimeType("");
      setFileSize(0);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);
    setBlobUrl(null);

    const separator = target.endpoint.includes("?") ? "&" : "?";
    void apiClient
      .fetchFile(`${target.endpoint}${separator}disposition=inline`, target.fileName)
      .then(({ blob, mimeType: resolvedMime }) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
        setMimeType(resolvedMime);
        setFileSize(blob.size);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "بارگذاری فایل برای مشاهده ناموفق بود.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [target]);

  const isPdf =
    mimeType.toLowerCase().includes("pdf") ||
    Boolean(target?.fileName.toLowerCase().endsWith(".pdf"));

  return (
    <Modal
      isOpen={Boolean(target)}
      onClose={onClose}
      title={target ? `مشاهدهٔ سند: ${target.title}` : "مشاهدهٔ سند"}
      maxWidth="xl"
    >
      {target && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#087674]/15 bg-[#EAF3FA]/50 px-3 py-2 text-xs text-[#496479]">
            <span className="break-all font-medium text-[#162F48]">{target.fileName}</span>
            <div className="flex flex-wrap items-center gap-2">
              {blobUrl && isPdf && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  icon={<ExternalLink className="h-3.5 w-3.5" />}
                  onClick={() => window.open(blobUrl, "_blank", "noopener,noreferrer")}
                >
                  باز کردن در تب جدید
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={() => onDownload(target.endpoint, target.fileName)}
              >
                دریافت فایل
              </Button>
            </div>
          </div>

          {loading ? (
            <LoadingState message="در حال بارگذاری فایل..." />
          ) : error ? (
            <ErrorState message={error} />
          ) : blobUrl && isPdf ? (
            <iframe
              src={blobUrl}
              title={target.title}
              className="h-[70vh] w-full rounded-xl border border-[#087674]/20 bg-white"
            />
          ) : blobUrl ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-[#087674]/15 bg-white px-6 py-10 text-center">
              <FileText className="h-10 w-10 text-[#087674]" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#162F48]">
                  پیش‌نمایش مستقیم فایل‌های Word در مرورگر پشتیبانی نمی‌شود.
                </p>
                <p className="text-xs text-[#496479]">
                  {target.fileName}
                  {fileSize > 0 ? ` · ${formatSize(fileSize)}` : ""}
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={<Download className="h-4 w-4" />}
                onClick={() => onDownload(target.endpoint, target.fileName)}
              >
                دریافت فایل برای مشاهده
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
};
