import { useState, type ReactNode } from "react";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Modal } from "../../shared/ui/Modal.js";

export function ResourceSummaryRow({ name, report, onDownloadError, children }: {
  name: string;
  report?: { endpoint: string; filename: string } | undefined;
  onDownloadError: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Card variant="default" className="flex items-center justify-between gap-2">
      <button type="button" aria-haspopup="dialog"
        className="min-w-0 break-words text-start font-bold text-[var(--forest)] underline underline-offset-4"
        onClick={() => setOpen(true)}>{name}</button>
      {report && (
        <Button type="button" size="sm" variant="secondary" className="shrink-0"
          onClick={() => void apiClient.download(report.endpoint, report.filename).catch(onDownloadError)}>
          دانلود فایل گزارش
        </Button>
      )}
      <Modal isOpen={open} onClose={() => setOpen(false)} title={name}>
        <div className="space-y-3">{children}</div>
      </Modal>
    </Card>
  );
}
