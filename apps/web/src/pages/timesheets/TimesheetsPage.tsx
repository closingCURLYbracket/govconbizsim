import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { useActivePersonId } from "@/contexts/ImpersonationContext";
import type { Timesheet, TimesheetStatus } from "@/types/database";

const STATUS_STYLES: Record<TimesheetStatus, string> = {
  Draft: "bg-gray-700/50 text-gray-300",
  Submitted: "bg-blue-900/50 text-blue-300",
  Certified: "bg-teal-900/50 text-teal-300",
  Approved: "bg-emerald-900/50 text-emerald-300",
  Rejected: "bg-red-900/50 text-red-300",
  Locked: "bg-purple-900/50 text-purple-300",
};

function formatWeek(start: string): string {
  const d = new Date(start + "T00:00:00");
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function TimesheetsPage() {
  const { personId, personName, loading: personLoading } = useActivePersonId();
  const [timesheets, setTimesheets] = useState<Timesheet[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<TimesheetStatus | "All">(
    "All"
  );

  useEffect(() => {
    async function load() {
      if (personLoading) return;
      if (!personId) {
        setLoading(false);
        return;
      }

      const { data } = await supabase
        .from("timesheet")
        .select("*")
        .eq("person_id", personId)
        .order("week_start_date", { ascending: false });

      if (data) setTimesheets(data as Timesheet[]);
      setLoading(false);
    }
    load();
  }, [personId, personLoading]);

  const filtered = timesheets.filter(
    (t) => statusFilter === "All" || t.status === statusFilter
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  if (!personId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-white">Timesheets</h1>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
          No employee record found. Ask an administrator to create your person
          record.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Timesheets</h1>
          <p className="mt-1 text-sm text-gray-400">
            {personName ? `${personName} — ` : ""}
            {timesheets.length} timesheet{timesheets.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Link
          to="/timesheets/new"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
        >
          New Timesheet
        </Link>
      </div>

      {/* Filter */}
      <div>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as TimesheetStatus | "All")
          }
          className="input-field w-auto"
        >
          <option value="All">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Submitted">Submitted</option>
          <option value="Certified">Certified</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="Locked">Locked</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">
                Week Starting
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Week Ending
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Total Hrs
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Billable Hrs
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">Status</th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Certified
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((ts) => (
              <tr
                key={ts.timesheet_id}
                className="bg-gray-900 transition-colors hover:bg-gray-800/60"
              >
                <td className="px-4 py-3">
                  <Link
                    to={`/timesheets/${ts.timesheet_id}`}
                    className="font-medium text-white hover:text-teal-400"
                  >
                    {formatWeek(ts.week_start_date)}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {formatWeek(ts.week_end_date)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {ts.total_hours}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {ts.billable_hours}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[ts.status]}`}
                  >
                    {ts.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-500 text-xs">
                  {ts.employee_certified_at
                    ? new Date(ts.employee_certified_at).toLocaleString()
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-gray-500">
            {timesheets.length === 0 ? (
              <>
                No timesheets yet.{" "}
                <Link
                  to="/timesheets/new"
                  className="text-teal-400 hover:text-teal-300"
                >
                  Create one
                </Link>
              </>
            ) : (
              "No results match your filter."
            )}
          </div>
        )}
      </div>
    </div>
  );
}
