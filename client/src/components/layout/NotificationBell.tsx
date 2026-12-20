import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTimeId } from "@/lib/format";
import type { NotificationsResponse, UserNotificationItem } from "@/types";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<UserNotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const res = await api.get<NotificationsResponse>("/notifications");
      setUnreadCount(res.data.unreadCount);
      setItems(res.data.items);
    } catch {
      // Ignore silent polling errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchNotifications();
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void fetchNotifications();
    }
  };

  const handleMarkRead = async (id: number) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post("/notifications/read-all");
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifikasi"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F8FAFC] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#2563EB] px-1 text-[10px] font-semibold text-[#FFFFFF] tabular-nums">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 mt-2 w-[320px] max-w-[90vw] rounded-[10px] border border-[#E5E7EB] bg-[#FFFFFF] shadow-sm z-50">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-3.5 py-2.5">
            <span className="text-sm font-semibold text-[#0A0A0A]">Notifikasi</span>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tandai semua dibaca</span>
              </button>
            ) : null}
          </div>

          <div className="max-h-[320px] overflow-y-auto divide-y divide-[#E5E7EB]">
            {loading && items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#525252]">Memuat...</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#525252]">
                Belum ada notifikasi
              </p>
            ) : (
              items.slice(0, 12).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.isRead) void handleMarkRead(item.id);
                  }}
                  className={`block w-full px-3.5 py-2.5 text-left transition-colors hover:bg-[#F8FAFC] ${
                    item.isRead ? "bg-[#FFFFFF]" : "bg-[#EFF6FF]/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0A0A0A]">
                      {item.title}
                    </span>
                    {!item.isRead ? (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#2563EB]" />
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-[#525252] line-clamp-2">
                    {item.message}
                  </p>
                  <p className="mt-1 text-[11px] text-[#737373] tabular-nums">
                    {formatDateTimeId(item.createdAt)}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
