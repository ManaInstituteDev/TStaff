import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { hasEffectiveRole, type SystemRole } from "@tstaff/contracts";
import { AlertTriangle, Info, X } from "../icons/index.js";

const MANAGER_ROLES: readonly SystemRole[] = [
  "SCIENTIFIC_SUPERVISOR",
  "PROVINCIAL_DIRECTOR",
  "TRACKING_DIRECTOR",
  "EXECUTIVE_DIRECTOR",
  "SUPPORT_DIRECTOR",
  "SYSTEM_ADMIN",
];

export function isManagerRole(role?: SystemRole | string | null): boolean {
  if (!role) return false;
  return MANAGER_ROLES.some((managerRole) =>
    hasEffectiveRole([role as SystemRole], managerRole),
  );
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
}

export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn>(async () => false);

export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext);
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
  onResolve: (confirmed: boolean) => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = "تایید",
  cancelLabel = "لغو",
  variant = "default",
  onResolve,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const resolveRef = useRef(onResolve);
  resolveRef.current = onResolve;
  const resolvedForOpenRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      resolvedForOpenRef.current = false;
      dialog.returnValue = "";
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.returnValue = "";
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      const value = dialog.returnValue;
      dialog.returnValue = "";
      if (resolvedForOpenRef.current) return;
      resolvedForOpenRef.current = true;
      resolveRef.current(value === "confirm");
    };

    dialog.addEventListener("close", handleClose);

    // Fallback light-dismiss for browsers without <dialog closedby="any">
    let removePointerListeners: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const isOutside = (event: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      let pressedOutside = false;
      const onPointerDown = (event: PointerEvent) => {
        pressedOutside = isOutside(event);
      };
      const onPointerUp = (event: PointerEvent) => {
        if (pressedOutside && isOutside(event) && dialog.open) {
          dialog.close("cancel");
        }
        pressedOutside = false;
      };
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
      removePointerListeners = () => {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      removePointerListeners?.();
    };
  }, []);

  const isDanger = variant === "danger";

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="confirm-dialog w-[calc(100%-1.5rem)] max-w-md rounded-2xl border border-[#087674]/20 bg-[#FFFFFF] p-0 text-right text-[#162F48] shadow-2xl"
    >
      <form method="dialog" className="p-5 sm:p-6">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                isDanger
                  ? "bg-[#B43A31]/12 text-[#B43A31]"
                  : "bg-[#087674]/12 text-[#087674]"
              }`}
              aria-hidden="true"
            >
              {isDanger ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <Info className="h-5 w-5" />
              )}
            </span>
            <h1
              id={titleId}
              className="min-w-0 break-words text-base font-bold text-[#162F48] sm:text-lg"
            >
              {title}
            </h1>
          </div>
          <button
            type="submit"
            value="cancel"
            aria-label="بستن"
            className="grid min-h-9 min-w-9 shrink-0 place-items-center rounded-full p-1 text-[#3D576C] motion-control hover:bg-[#087674]/10 hover:text-[#162F48] active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p
          id={descId}
          className="mb-6 whitespace-pre-line text-sm leading-7 text-[#3D576C]"
        >
          {message}
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#087674]/10 pt-4">
          <button
            type="submit"
            value="confirm"
            autoFocus={!isDanger}
            className={`apple-btn min-h-10 min-w-24 rounded-xl border px-4 py-2 text-sm font-semibold motion-control focus:outline-none focus:ring-2 active:scale-[0.98] ${
              isDanger
                ? "border-[#B53727] bg-[#B43A31] text-white hover:bg-[#9A3029] focus:ring-[#B43A31]/35"
                : "border-[#112A43] bg-[#087674] text-white hover:bg-[#112A43] focus:ring-[#087674]/35"
            }`}
          >
            {confirmLabel}
          </button>
          <button
            type="submit"
            value="cancel"
            autoFocus={isDanger}
            className="apple-btn min-h-10 min-w-24 rounded-xl border border-[#087674]/15 bg-[#E1EEF7] px-4 py-2 text-sm font-medium text-[#162F48] motion-control hover:border-[#087674]/30 hover:bg-[#D4E6F2] focus:outline-none focus:ring-2 focus:ring-[#087674]/35 active:scale-[0.98]"
          >
            {cancelLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
};

interface PendingRequest {
  options: ConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [current, setCurrent] = useState<PendingRequest | null>(null);
  const queueRef = useRef<PendingRequest[]>([]);
  const activeRef = useRef<PendingRequest | null>(null);

  const showNext = useCallback(() => {
    const next = queueRef.current.shift() ?? null;
    activeRef.current = next;
    setCurrent(next);
  }, []);

  const confirm = useCallback<ConfirmFn>(
    (options) =>
      new Promise<boolean>((resolve) => {
        const request: PendingRequest = { options, resolve };
        if (!activeRef.current) {
          activeRef.current = request;
          setCurrent(request);
        } else {
          queueRef.current.push(request);
        }
      }),
    [],
  );

  const handleResolve = useCallback(
    (confirmed: boolean) => {
      const finished = activeRef.current;
      activeRef.current = null;
      finished?.resolve(confirmed);
      showNext();
    },
    [showNext],
  );

  useEffect(() => {
    return () => {
      if (activeRef.current) {
        activeRef.current.resolve(false);
        activeRef.current = null;
      }
      while (queueRef.current.length > 0) {
        queueRef.current.shift()?.resolve(false);
      }
    };
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog
        open={current !== null}
        title={current?.options.title ?? "تایید انجام عملیات"}
        message={current?.options.message ?? ""}
        confirmLabel={current?.options.confirmLabel ?? "تایید"}
        cancelLabel={current?.options.cancelLabel ?? "لغو"}
        variant={current?.options.variant ?? "default"}
        onResolve={handleResolve}
      />
    </ConfirmContext.Provider>
  );
};
