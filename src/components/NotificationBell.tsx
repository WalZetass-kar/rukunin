import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, FileText, MessageSquareWarning, Package, UserCheck, Vote } from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { formatDateTimeId } from '../lib/format.ts';

interface NotificationItem {
  id: string;
  category: string;
  title: string;
  body: string;
  actionPath: string | null;
  isRead: boolean;
  createdAt: string;
}

function iconForCategory(category: string) {
  switch (category) {
    case 'letter':
      return FileText;
    case 'report':
      return MessageSquareWarning;
    case 'guest':
      return UserCheck;
    case 'poll':
      return Vote;
    case 'inventory':
      return Package;
    default:
      return Bell;
  }
}

export const NotificationBell: React.FC<{ onNavigate?: (path: string) => void }> = ({ onNavigate }) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported',
  );
  const lastTopIdRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async (allowBrowserToast = false) => {
    try {
      const res = await apiJson<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/api/v1/notifications',
      );
      const nextList = res.notifications ?? [];
      setItems(nextList);
      setUnread(res.unreadCount ?? 0);

      const newest = nextList[0];
      if (
        allowBrowserToast &&
        newest &&
        !newest.isRead &&
        lastTopIdRef.current &&
        newest.id !== lastTopIdRef.current &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        try {
          new window.Notification(newest.title, {
            body: newest.body,
            icon: '/logo-ruangrt.png',
          });
        } catch {
          // ignore browser notification errors
        }
      }
      if (newest) lastTopIdRef.current = newest.id;
    } catch {
      // silent background poll failure
    }
  }, []);

  useEffect(() => {
    void loadNotifications(false);
    const timer = window.setInterval(() => {
      void loadNotifications(true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const handleMarkAllRead = async () => {
    try {
      await apiJson('/api/v1/notifications/read-all', { method: 'PATCH' });
      setUnread(0);
      setItems((prev) => prev.map((i) => ({ ...i, isRead: true })));
    } catch {
      // ignore
    }
  };

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserPerm(perm);
    } catch {
      // ignore
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications(false);
        }}
        aria-label="Notifikasi RuangRT"
        className="relative min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-[#DCE6E1] bg-white hover:bg-[#F2FAF6] text-[#0E3B2E] transition-colors"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[310px] sm:w-[360px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[#CFEBD9] bg-white shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5EEE9] flex items-center justify-between gap-2 bg-[#F2FAF6]">
            <span className="text-xs font-bold text-[#0E3B2E]">Notifikasi Lingkungan</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E7D5B] hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Tandai dibaca</span>
              </button>
            )}
          </div>

          {browserPerm === 'default' && (
            <div className="px-4 py-2.5 bg-[#D6F7E8]/60 border-b border-[#CFEBD9] flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#0E3B2E]">Aktifkan notifikasi browser?</span>
              <button
                type="button"
                onClick={() => void handleRequestBrowserPermission()}
                className="px-2.5 py-1 rounded-lg bg-[#0E3B2E] text-white text-[11px] font-bold shrink-0"
              >
                Aktifkan
              </button>
            </div>
          )}

          <div className="max-h-[340px] overflow-y-auto divide-y divide-[#EDF4F0]">
            {items.length === 0 ? (
              <p className="py-8 px-4 text-center text-xs text-[#52605A]">
                Belum ada notifikasi baru di lingkungan RT Anda.
              </p>
            ) : (
              items.map((item) => {
                const Icon = iconForCategory(item.category);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      if (item.actionPath && onNavigate) onNavigate(item.actionPath);
                    }}
                    className={`w-full text-left px-4 py-3 flex items-start gap-2.5 hover:bg-[#F2FAF6] transition-colors ${
                      !item.isRead ? 'bg-[#EBF9F2]/60' : ''
                    }`}
                  >
                    <span className="w-7 h-7 rounded-lg bg-[#D6F7E8] text-[#0E3B2E] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#0E3B2E] leading-snug">{item.title}</p>
                      <p className="text-[11px] text-[#52605A] leading-snug mt-0.5 line-clamp-2">{item.body}</p>
                      <p className="text-[10px] text-[#64748B] mt-1">{formatDateTimeId(item.createdAt)}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
