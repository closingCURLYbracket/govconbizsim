import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import type { Notification, NotificationType } from "@/types/database";

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

const TYPE_LABELS: Record<NotificationType, string> = {
  timesheet_due: "Timesheet",
  approval_needed: "Approval",
  contract_expiring: "Contract",
  period_closing: "Period",
  compliance_alert: "Compliance",
  billing_due: "Billing",
  system: "System",
  general: "General",
};

const TYPE_COLORS: Record<NotificationType, string> = {
  timesheet_due: "bg-blue-900/50 text-blue-300",
  approval_needed: "bg-amber-900/50 text-amber-300",
  contract_expiring: "bg-red-900/50 text-red-300",
  period_closing: "bg-purple-900/50 text-purple-300",
  compliance_alert: "bg-red-900/50 text-red-300",
  billing_due: "bg-emerald-900/50 text-emerald-300",
  system: "bg-gray-700/50 text-gray-300",
  general: "bg-gray-700/50 text-gray-300",
};

export default function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState("");
  const [filterRead, setFilterRead] = useState<"" | "unread" | "read">("");

  useEffect(() => {
    if (!user) return;
    async function load() {
      const { data } = await supabase
        .from("notification")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (data) setNotifications(data as Notification[]);
      setLoading(false);
    }
    load();
  }, [user]);

  async function markAllRead() {
    if (!user) return;
    await supabase.from("notification").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    setNotifications((n) => n.map((x) => ({ ...x, is_read: true })));
  }

  async function markRead(id: string) {
    await supabase.from("notification").update({ is_read: true }).eq("notification_id", id);
    setNotifications((n) => n.map((x) => (x.notification_id === id ? { ...x, is_read: true } : x)));
  }

  function handleClick(n: Notification) {
    if (!n.is_read) markRead(n.notification_id);
    if (n.link) navigate(n.link);
  }

  const filtered = notifications.filter((n) => {
    if (filterType && n.type !== filterType) return false;
    if (filterRead === "unread" && n.is_read) return false;
    if (filterRead === "read" && !n.is_read) return false;
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Notifications</h1>
          <p className="mt-1 text-sm text-gray-400">{unreadCount} unread</p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={markAllRead}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
          >
            Mark All Read
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          className="input-field w-auto"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="">All Types</option>
          {Object.entries(TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <select
          className="input-field w-auto"
          value={filterRead}
          onChange={(e) => setFilterRead(e.target.value as "" | "unread" | "read")}
        >
          <option value="">All</option>
          <option value="unread">Unread</option>
          <option value="read">Read</option>
        </select>
      </div>

      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-gray-500">No notifications</div>
        ) : (
          filtered.map((n) => (
            <button
              key={n.notification_id}
              onClick={() => handleClick(n)}
              className={`flex w-full items-start gap-4 rounded-lg border border-gray-800 p-4 text-left transition-colors hover:bg-gray-800/60 ${
                !n.is_read ? "bg-gray-900" : "bg-gray-900/50"
              }`}
            >
              {!n.is_read && (
                <span className="mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full bg-teal-500" />
              )}
              <div className={`flex-1 min-w-0 ${n.is_read ? "ml-6.5" : ""}`}>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_COLORS[n.type]}`}>
                    {TYPE_LABELS[n.type]}
                  </span>
                  <span className="text-xs text-gray-600">{timeAgo(n.created_at)}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-white">{n.title}</p>
                {n.message && <p className="mt-0.5 text-sm text-gray-400">{n.message}</p>}
              </div>
              {n.link && (
                <svg className="h-4 w-4 flex-shrink-0 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                </svg>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
