import { Bell, X } from "../shared/icons/index.js";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { NotificationDto } from "@tstaff/contracts";
import { apiClient } from "../shared/api-client.js";
import { useAutoRefresh } from "../shared/useAutoRefresh.js";
import { RecordedAt } from "../shared/ui/RecordedAt.js";

const pageSize = 20;
const title = "اعلان‌ها";

export function NotificationBell() {
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [unread, setUnread] = useState(0);
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const [items, setItems] = useState<NotificationDto[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [marking, setMarking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const countRequest = useRef(0);

  const refreshCount = useCallback(async () => {
    const sequence = ++countRequest.current;
    const result = await apiClient.get<{ unreadCount: number }>("/notifications/unread-count");
    if (sequence === countRequest.current) setUnread(result.unreadCount);
  }, []);

  const loadFirst = useCallback(async () => {
    const rows = await apiClient.get<NotificationDto[]>(`/notifications?limit=${pageSize}`);
    setItems((current) => {
      if (!current || current.length <= pageSize) return rows;
      const knownIds = new Set(rows.map(({ id }) => id));
      return [...rows, ...current.filter(({ id }) => !knownIds.has(id))];
    });
    if (rows.length < pageSize) setHasMore(false);
  }, []);

  useEffect(() => { void refreshCount().catch(() => {}); }, [refreshCount]);
  useAutoRefresh(async () => {
    await Promise.all([refreshCount(), ...(position && !marking && !loadingMore ? [loadFirst()] : [])]);
  }, true, 5_000);

  const placePanel = useCallback(() => {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(360, window.innerWidth - 24);
    setPosition({ top: rect.bottom + 8, left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)), width });
  }, []);

  const open = position !== null;
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setPosition(null);
      button.current?.focus();
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !button.current?.contains(event.target)) {
        setPosition(null);
      }
    }
    window.addEventListener("resize", placePanel);
    document.addEventListener("scroll", placePanel, true);
    document.addEventListener("keydown", keydown);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("resize", placePanel);
      document.removeEventListener("scroll", placePanel, true);
      document.removeEventListener("keydown", keydown);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open, placePanel]);

  async function loadPage(cursor?: string) {
    setError("");
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({ limit: String(pageSize) });
      if (cursor) params.set("cursor", cursor);
      const rows = await apiClient.get<NotificationDto[]>(`/notifications?${params}`);
      setItems((current) => {
        if (!cursor || !current) return rows;
        const knownIds = new Set(current.map(({ id }) => id));
        return [...current, ...rows.filter(({ id }) => !knownIds.has(id))];
      });
      setHasMore(rows.length === pageSize);
    } catch {
      setError("دریافت اعلان‌ها انجام نشد.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function markAsRead(id: string) {
    setMarking(id);
    setError("");
    try {
      await apiClient.patch(`/notifications/${encodeURIComponent(id)}/read`);
      setItems((current) => current?.map((row) => row.id === id ? { ...row, isRead: true } : row) ?? null);
      await refreshCount();
    } catch {
      setError("به‌روزرسانی اعلان انجام نشد.");
    } finally {
      setMarking(null);
    }
  }

  return (
    <>
      <button ref={button} className="workspace-sidebar__icon-button notification-bell" type="button"
        aria-label={unread ? `${title}، ${unread.toLocaleString("fa-IR")} خوانده‌نشده` : title}
        aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => {
          if (open) setPosition(null);
          else {
            placePanel();
            void loadPage();
          }
        }}>
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span className="notification-bell__dot" aria-hidden="true" />}
      </button>
      {position && createPortal(
        <section ref={panel} id={panelId} role="region" aria-label={title} tabIndex={-1}
          dir="rtl" className="notification-inbox" style={position}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">{title}</h2>
            <button type="button" className="p-2" aria-label="بستن اعلان‌ها" onClick={() => {
              setPosition(null);
              button.current?.focus();
            }}><X size={18} aria-hidden="true" /></button>
          </div>
          {error && <p role="alert" className="text-sm">{error}</p>}
          {loadingMore && !items && <p role="status" className="text-sm">در حال دریافت اعلان‌ها…</p>}
          {items?.length === 0 && <p className="text-sm">هنوز اعلانی ندارید.</p>}
          {items && items.length > 0 && (
            <ul className="divide-y divide-slate-200">
              {items.map((item) => (
                <li key={item.id} className="space-y-1 py-3">
                  <div className="flex items-start gap-2">
                    {!item.isRead && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-red-600" aria-label="خوانده‌نشده" />}
                    <strong className="break-words text-sm">{item.title}</strong>
                  </div>
                  <p className="break-words text-sm">{item.body}</p>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    <RecordedAt value={typeof item.createdAt === "string" ? item.createdAt : item.createdAt.toISOString()} />
                    {!item.isRead && <button type="button" disabled={marking !== null}
                      className="p-1 underline" onClick={() => void markAsRead(item.id)}>خواندم</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {(hasMore || error && !items) && <button type="button" disabled={loadingMore}
            className="py-2 text-sm underline" onClick={() => void loadPage(items?.at(-1)?.id)}>
            {error && !items ? "تلاش دوباره" : "اعلان‌های بیشتر"}
          </button>}
        </section>,
        document.body,
      )}
    </>
  );
}
