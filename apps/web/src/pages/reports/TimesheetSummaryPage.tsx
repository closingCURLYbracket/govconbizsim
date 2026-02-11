import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { pct, formatDate, downloadCSV } from "@/lib/reportUtils";

type TimesheetStatus = "Draft" | "Submitted" | "Certified" | "Approved" | "Rejected" | "Locked";
type PersonStatus = "Active" | "On_Leave" | "Terminated";

interface TimesheetRow {
  timesheet_id: string;
  person_id: string;
  week_start_date: string;
  week_end_date: string;
  total_hours: number;
  billable_hours: number;
  status: TimesheetStatus;
  person: { first_name: string; last_name: string; status: PersonStatus };
}

const STATUS_STYLES: Record<TimesheetStatus, string> = {
  Draft: "bg-gray-700/50 text-gray-300",
  Submitted: "bg-blue-900/50 text-blue-300",
  Certified: "bg-teal-900/50 text-teal-300",
  Approved: "bg-emerald-900/50 text-emerald-300",
  Rejected: "bg-red-900/50 text-red-300",
  Locked: "bg-purple-900/50 text-purple-300",
};

function defaultStart(): string {
  const d = new Date();
  d.setDate(d.getDate() - 28);
  const day = d.getDay();
  d.setDate(d.getDate() - day); // align to Sunday
  return d.toISOString().split("T")[0];
}

export default function TimesheetSummaryPage() {
  const [rows, setRows] = useState<TimesheetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekStart, setWeekStart] = useState(defaultStart);
  const [weekEnd, setWeekEnd] = useState(() => new Date().toISOString().split("T")[0]);
  const [personStatusFilter, setPersonStatusFilter] = useState<PersonStatus | "All">("All");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("timesheet")
      .select(
        "timesheet_id, person_id, week_start_date, week_end_date, total_hours, billable_hours, status, person:person!person_id(first_name, last_name, status)"
      )
      .gte("week_start_date", weekStart)
      .lte("week_start_date", weekEnd)
      .order("week_start_date", { ascending: false });

    if (!error && data) setRows(data as unknown as TimesheetRow[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, [weekStart, weekEnd]);

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) => personStatusFilter === "All" || r.person?.status === personStatusFilter
      ),
    [rows, personStatusFilter]
  );

  const summary = useMemo(() => {
    const totalHours = filtered.reduce((s, r) => s + (r.total_hours || 0), 0);
    const totalBillable = filtered.reduce((s, r) => s + (r.billable_hours || 0), 0);
    const avgBillablePct = totalHours > 0 ? (totalBillable / totalHours) * 100 : 0;
    const submitted = filtered.filter((r) => r.status === "Submitted").length;
    const pending = filtered.filter((r) => r.status === "Draft").length;
    return { count: filtered.length, totalHours, avgBillablePct, submitted, pending };
  }, [filtered]);

  const handleExport = () => {
    const headers = ["Person", "Week Start", "Week End", "Total Hours", "Billable Hours", "Utilization %", "Status"];
    const csvRows = filtered.map((r) => {
      const util = r.total_hours > 0 ? ((r.billable_hours / r.total_hours) * 100).toFixed(1) : "0.0";
      return [
        `${r.person.first_name} ${r.person.last_name}`,
        r.week_start_date,
        r.week_end_date,
        r.total_hours,
        r.billable_hours,
        util,
        r.status,
      ];
    });
    downloadCSV("timesheet_summary.csv", headers, csvRows);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="text-sm text-gray-400">
        <Link to="/reports" className="hover:text-teal-400">Reports</Link>
        <span className="mx-2">/</span>
        <span className="text-gray-100">Timesheet Summary</span>
      </div>

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Timesheet Summary</h1>
        <button
          onClick={handleExport}
          className="rounded bg-gray-700 px-4 py-2 text-sm text-white transition-colors hover:bg-gray-600"
        >
          Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-4 rounded-lg border border-gray-800 bg-gray-900 p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">Week Start</label>
          <input type="date" className="input-field" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">Week End</label>
          <input type="date" className="input-field" value={weekEnd} onChange={(e) => setWeekEnd(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">Person Status</label>
          <select
            className="input-field"
            value={personStatusFilter}
            onChange={(e) => setPersonStatusFilter(e.target.value as PersonStatus | "All")}
          >
            <option value="All">All</option>
            <option value="Active">Active</option>
            <option value="On_Leave">On Leave</option>
            <option value="Terminated">Terminated</option>
          </select>
        </div>
        <button
          onClick={load}
          className="rounded bg-teal-600 px-4 py-2 text-sm text-white transition-colors hover:bg-teal-700"
        >
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Total Timesheets</p>
          <p className="mt-1 text-lg font-bold text-white">{summary.count}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Total Hours</p>
          <p className="mt-1 text-lg font-bold text-white">{summary.totalHours.toFixed(1)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Avg Billable %</p>
          <p className="mt-1 text-lg font-bold text-teal-400">{pct(summary.avgBillablePct)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Submitted</p>
          <p className="mt-1 text-lg font-bold text-blue-400">{summary.submitted}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Pending (Draft)</p>
          <p className="mt-1 text-lg font-bold text-amber-400">{summary.pending}</p>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Person</th>
              <th className="px-4 py-3 font-medium text-gray-400">Week</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Total Hours</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Billable Hours</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Utilization %</th>
              <th className="px-4 py-3 font-medium text-gray-400">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((r) => {
              const util = r.total_hours > 0 ? (r.billable_hours / r.total_hours) * 100 : 0;
              return (
                <tr key={r.timesheet_id} className="bg-gray-900 transition-colors hover:bg-gray-800/60">
                  <td className="px-4 py-3 text-white">{r.person.first_name} {r.person.last_name}</td>
                  <td className="px-4 py-3 text-gray-300">{formatDate(r.week_start_date)}</td>
                  <td className="px-4 py-3 text-right text-gray-300">{r.total_hours.toFixed(1)}</td>
                  <td className="px-4 py-3 text-right text-gray-300">{r.billable_hours.toFixed(1)}</td>
                  <td className={`px-4 py-3 text-right font-medium ${util >= 80 ? "text-emerald-400" : util >= 50 ? "text-amber-400" : "text-red-400"}`}>
                    {pct(util)}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[r.status]}`}>
                      {r.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-gray-500">No timesheets found for the selected filters.</div>
        )}
      </div>
    </div>
  );
}
