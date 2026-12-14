import React, { useEffect, useId, useRef } from "react";
import { X } from "../icons/index.js";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl";
  placement?: "center" | "bottom";
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "lg",
  placement = "center",
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen || !dialogRef.current) return;
    const dialog = dialogRef.current;
    const previous = document.activeElement;
    dialog.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
        ),
      ).filter((element) => element.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      const active = document.activeElement;
      if (
        !controls.includes(active as HTMLElement) ||
        active === (event.shiftKey ? first : last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    dialog.addEventListener("keydown", handleKey);
    return () => {
      dialog.removeEventListener("keydown", handleKey);
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    "2xl": "max-w-2xl",
  }[maxWidth];

  return (
    <div className={`fixed inset-0 z-50 flex justify-center ${placement === "bottom" ? "items-end p-2" : "items-center p-2 sm:p-4"}`}>
      <div
        className="fixed inset-0 bg-[#112A43]/45 backdrop-blur-sm transition-opacity motion-fade"
        onClick={onClose}
      />

      <div
        className={`relative z-10 w-full min-w-0 ${maxWidthClasses} motion-pop flex max-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-apple-2xl border border-[#087674]/20 bg-[#FFFFFF] p-3 sm:max-h-[calc(100dvh-2rem)] sm:p-6 text-[#162F48] shadow-apple-elevated`}
        ref={dialogRef}
        tabIndex={-1}
        aria-labelledby={title ? titleId : undefined}
        role="dialog"
        aria-modal="true"
      >
        <div className="mb-3 flex shrink-0 items-start justify-between gap-4 border-b border-[#087674]/12 pb-3">
          <div className="min-w-0 break-words">
            {title && (
              <h3
                id={titleId}
                className="flex items-center gap-2 text-lg font-bold text-[#162F48]"
              >
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="mt-1 text-xs text-[#3D576C]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full p-1.5 text-[#3D576C] motion-control hover:bg-[#087674]/10 hover:text-[#162F48] active:scale-95"
            aria-label="بستن"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 min-w-0 overflow-y-auto overscroll-contain pe-1">
          {children}
        </div>
      </div>
    </div>
  );
};
