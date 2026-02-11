import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { usd } from "@/lib/reportUtils";
import type { Notification, Milestone } from "@/types/database";

interface Stats {
  divisions: number;
  units: number;
  activeContracts: number;
  totalBacklog: number;
  cashPosition: number;
  pendingTimesheets: number;
  pendingExpenses: number;
  upcomingMilestones: Milestone[];
  recentNotifications: Notification[];
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<Stats>({
    divisions: 0,
    units: 0,
    activeContracts: 0,
    totalBacklog: 0,
    cashPosition: 0,
    pendingTimesheets: 0,
    pendingExpenses: 0,
    upcomingMilestones: [],
    recentNotifications: [],
  });
  const [loading, setLoading] = useState(true);
  const [holdingName, setHoldingName] = useState("");

  useEffect(() => {
    async function load() {
      const [
        holdingRes,
        divRes,
        unitRes,
        contractRes,
        cashRes,
        tsRes,
        expRes,
        mileRes,
        notifRes,
      ] = await Promise.all([
        supabase.from("holding_company").select("name").limit(1).single(),
        supabase.from("division").select("division_id", { count: "exact" }).eq("is_active", true),
        supabase.from("business_unit").select("unit_id", { count: "exact" }).eq("is_deleted", false),
        supabase.from("contract").select("contract_id, backlog_value").eq("is_deleted", false).in("status", ["Active", "Awarded"]),
        supabase.from("cash_flow_forecast").select("ending_cash").order("period_id", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("timesheet").select("timesheet_id", { count: "exact" }).in("status", ["Submitted", "Certified"]),
        supabase.from("expense_report").select("report_id", { count: "exact" }).eq("status", "Pending"),
        supabase.from("milestone").select("*").neq("status", "Completed").order("target_date").limit(5),
        user ? supabase.from("notification").select("*").eq("user_id", user.id).eq("is_read", false).order("created_at", { ascending: false }).limit(5) : null,
      ]);

      setHoldingName(holdingRes.data?.name ?? "Organization");

      const contracts = contractRes.data ?? [];
      const backlog = contracts.reduce((s, c) => s + (c.backlog_value ?? 0), 0);

      setStats({
        divisions: divRes.count ?? 0,
        units: unitRes.count ?? 0,
        activeContracts: contracts.length,
        totalBacklog: backlog,
        cashPosition: cashRes.data?.ending_cash ?? 0,
        pendingTimesheets: tsRes.count ?? 0,
        pendingExpenses: expRes.count ?? 0,
        upcomingMilestones: (mileRes.data ?? []) as Milestone[],
        recentNotifications: (notifRes?.data ?? []) as Notification[],
      });
      setLoading(false);
    }
    load();
  }, [user]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  const summaryCards = [
    { label: "Active Contracts", value: String(stats.activeContracts), color: "text-teal-400" },
    { label: "Total Backlog", value: usd(stats.totalBacklog), color: "text-emerald-400" },
    { label: "Cash Position", value: usd(stats.cashPosition), color: "text-blue-400" },
    { label: "Pending Approvals", value: String(stats.pendingTimesheets + stats.pendingExpenses), color: "text-amber-400" },
  ];

  const quickActions = [
    { label: "New Time Entry", to: "/timesheets/new", icon: "clock" },
    { label: "New Expense", to: "/expenses", icon: "receipt" },
    { label: "New Contact", to: "/crm/contacts/new", icon: "user" },
    { label: "New Contract", to: "/contracts/new", icon: "doc" },
  ];

  const MILESTONE_STATUS: Record<string, string> = {
    Not_Started: "bg-gray-700/50 text-gray-300",
    In_Progress: "bg-blue-900/50 text-blue-300",
    At_Risk: "bg-amber-900/50 text-amber-300",
    Missed: "bg-red-900/50 text-red-300",
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Command Center</h1>
        <p className="mt-1 text-sm text-gray-400">{holdingName} overview</p>
      </div>

      {stats.divisions === 0 && (
        <div className="flex items-center justify-between rounded-lg border border-teal-800 bg-teal-900/20 px-5 py-4">
          <div>
            <p className="font-medium text-teal-300">New here? Set up your organization</p>
            <p className="mt-0.5 text-sm text-gray-400">Create your company, divisions, and first team member with our guided wizard.</p>
          </div>
          <Link to="/setup" className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">
            Start Setup
          </Link>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => (
          <div key={card.label} className="rounded-lg border border-gray-800 bg-gray-900 p-5">
            <p className="text-sm font-medium text-gray-400">{card.label}</p>
            <p className={`mt-2 text-3xl font-semibold ${card.color}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {quickActions.map((a) => (
          <Link
            key={a.label}
            to={a.to}
            className="flex items-center gap-3 rounded-lg border border-gray-800 bg-gray-900 px-4 py-3 text-sm font-medium text-gray-300 transition-colors hover:border-teal-600 hover:text-teal-400"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-gray-800 text-teal-500">
              {a.icon === "clock" && (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                </svg>
              )}
              {a.icon === "receipt" && (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                </svg>
              )}
              {a.icon === "user" && (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0ZM3 19.235v-.11a6.375 6.375 0 0 1 12.75 0v.109A12.318 12.318 0 0 1 9.374 21c-2.331 0-4.512-.645-6.374-1.766Z" />
                </svg>
              )}
              {a.icon === "doc" && (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m3.75 9v6m3-3H9m1.5-12H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                </svg>
              )}
            </span>
            {a.label}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Pending Approvals */}
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
          <h2 className="mb-4 text-lg font-semibold text-white">Pending Approvals</h2>
          <div className="space-y-3">
            {stats.pendingTimesheets > 0 && (
              <Link to="/timesheets" className="flex items-center justify-between rounded-md border border-gray-800 px-4 py-3 hover:bg-gray-800/60">
                <span className="text-sm text-gray-300">Timesheets awaiting review</span>
                <span className="rounded-full bg-amber-900/50 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                  {stats.pendingTimesheets}
                </span>
              </Link>
            )}
            {stats.pendingExpenses > 0 && (
              <Link to="/expenses" className="flex items-center justify-between rounded-md border border-gray-800 px-4 py-3 hover:bg-gray-800/60">
                <span className="text-sm text-gray-300">Expense reports pending</span>
                <span className="rounded-full bg-amber-900/50 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                  {stats.pendingExpenses}
                </span>
              </Link>
            )}
            {stats.pendingTimesheets === 0 && stats.pendingExpenses === 0 && (
              <div className="py-4 text-center text-sm text-gray-500">No pending approvals</div>
            )}
          </div>
        </div>

        {/* Notifications */}
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-white">Recent Notifications</h2>
            <Link to="/notifications" className="text-xs text-teal-400 hover:text-teal-300">View all</Link>
          </div>
          {stats.recentNotifications.length === 0 ? (
            <div className="py-4 text-center text-sm text-gray-500">No new notifications</div>
          ) : (
            <div className="space-y-2">
              {stats.recentNotifications.map((n) => (
                <div key={n.notification_id} className="flex items-start gap-2 rounded-md border border-gray-800 px-3 py-2">
                  <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-teal-500" />
                  <div className="min-w-0">
                    <p className="truncate text-sm text-white">{n.title}</p>
                    {n.message && <p className="truncate text-xs text-gray-500">{n.message}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Upcoming Milestones */}
      {stats.upcomingMilestones.length > 0 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-white">Upcoming Milestones</h2>
            <Link to="/planning/milestones" className="text-xs text-teal-400 hover:text-teal-300">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-800">
                <tr>
                  <th className="px-4 py-2 font-medium text-gray-400">Milestone</th>
                  <th className="px-4 py-2 font-medium text-gray-400">Target Date</th>
                  <th className="px-4 py-2 font-medium text-gray-400">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {stats.upcomingMilestones.map((m) => (
                  <tr key={m.milestone_id} className="hover:bg-gray-800/60">
                    <td className="px-4 py-2 text-white">{m.name}</td>
                    <td className="px-4 py-2 text-gray-400">
                      {new Date(m.target_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </td>
                    <td className="px-4 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${MILESTONE_STATUS[m.status] ?? "bg-gray-700/50 text-gray-300"}`}>
                        {m.status.replace(/_/g, " ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Org Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
          <p className="text-sm font-medium text-gray-400">Divisions</p>
          <p className="mt-2 text-3xl font-semibold text-white">{stats.divisions}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
          <p className="text-sm font-medium text-gray-400">Business Units</p>
          <p className="mt-2 text-3xl font-semibold text-white">{stats.units}</p>
        </div>
        <Link to="/org" className="rounded-lg border border-gray-800 bg-gray-900 p-5 transition-colors hover:border-gray-700">
          <p className="text-sm font-medium text-gray-400">View Organization</p>
          <p className="mt-2 text-sm text-teal-400">See all divisions &rarr;</p>
        </Link>
      </div>
    </div>
  );
}
