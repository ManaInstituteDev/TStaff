import { useState, type FormEvent } from "react";
import { Headset, Send } from "../../shared/icons/index.js";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { Modal } from "../../shared/ui/Modal.js";

export function SupportRequest({
  onNotify,
}: {
  onNotify: (
    type: "success" | "error",
    title: string,
    message?: string,
  ) => void;
}) {
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketDescription, setTicketDescription] = useState("");
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  const handleCreateSupportTicket = async (event: FormEvent) => {
    event.preventDefault();
    if (!ticketSubject.trim() || !ticketDescription.trim()) return;
    setIsSubmittingTicket(true);
    try {
      await apiClient.post("/users/support-tickets", {
        subject: ticketSubject.trim(),
        description: ticketDescription.trim(),
      });
      setShowSupportModal(false);
      setTicketSubject("");
      setTicketDescription("");
      onNotify(
        "success",
        "تیکت پشتیبانی ارسال شد",
        "پیام شما برای بررسی به پشتیبانی سامانه رسید.",
      );
    } catch (error) {
      onNotify(
        "error",
        "ارسال تیکت انجام نشد",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="درخواست پشتیبانی"
        title="درخواست پشتیبانی"
        aria-haspopup="dialog"
        className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 z-40 grid h-11 w-11 sm:bottom-5 sm:left-5 sm:h-14 sm:w-14 place-items-center rounded-full bg-[var(--forest)] text-white shadow-lg transition-colors hover:bg-[var(--forest-deep)] focus-visible:outline focus-visible:outline-offset-4"
        onClick={() => setShowSupportModal(true)}
      >
        <Headset className="h-7 w-7 sm:h-9 sm:w-9" aria-hidden="true" />
      </button>
      {showSupportModal && (
        <Modal
          isOpen
          onClose={() => setShowSupportModal(false)}
          title="ارسال تیکت به مدیر پشتیبانی"
          maxWidth="md"
        >
          <form
            onSubmit={(event) => void handleCreateSupportTicket(event)}
            className="space-y-4 text-right"
          >
            <label className="block space-y-1.5 text-xs font-medium text-[#162F48]">
              موضوع
              <input
                required
                minLength={3}
                value={ticketSubject}
                onChange={(event) => setTicketSubject(event.target.value)}
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2 text-sm text-[#162F48]"
              />
            </label>
            <label className="block space-y-1.5 text-xs font-medium text-[#162F48]">
              شرح درخواست
              <textarea
                required
                minLength={10}
                rows={4}
                value={ticketDescription}
                onChange={(event) => setTicketDescription(event.target.value)}
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2 text-sm text-[#162F48]"
              />
            </label>
            <div className="flex justify-end gap-2 border-t border-[#087674]/10 pt-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowSupportModal(false)}
              >
                انصراف
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={isSubmittingTicket}
                icon={<Send className="h-4 w-4" />}
              >
                ارسال
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
