import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import { useActivePersonId } from "@/contexts/ImpersonationContext";

/** Given any date, return the Monday of that week (ISO week). */
function toMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0=Sun, 1=Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function dateStr(d: Date): string {
  return d.toISOString().split("T")[0];
}

export default function TimesheetNewPage() {
  const navigate = useNavigate();
  const { personId, loading } = useActivePersonId();
  const [weekDate, setWeekDate] = useState(() => {
    const mon = toMonday(new Date());
    return dateStr(mon);
  });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  async function handleCreate() {
    if (!personId) return;
    setCreating(true);
    setError("");

    // Snap to Monday
    const mon = toMonday(new Date(weekDate + "T00:00:00"));
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);

    const startStr = dateStr(mon);
    const endStr = dateStr(sun);

    // Auto-find matching period (week start falls within period dates)
    const { data: matchedPeriod } = await supabase
      .from("period")
      .select("period_id, status")
      .lte("start_date", startStr)
      .gte("end_date", startStr)
      .limit(1)
      .single();

    if (matchedPeriod && matchedPeriod.status !== "Open" && matchedPeriod.status !== "Reopened") {
      setError(`Period is ${matchedPeriod.status}. Cannot create timesheet for a closed or forecast period.`);
      setCreating(false);
      return;
    }

    // Check for existing timesheet
    const { data: existing } = await supabase
      .from("timesheet")
      .select("timesheet_id")
      .eq("person_id", personId)
      .eq("week_start_date", startStr)
      .limit(1)
      .single();

    if (existing) {
      navigate(`/timesheets/${existing.timesheet_id}`);
      return;
    }

    // Create new
    const { data, error: err } = await supabase
      .from("timesheet")
      .insert({
        person_id: personId,
        period_id: matchedPeriod?.period_id ?? null,
        week_start_date: startStr,
        week_end_date: endStr,
        status: "Draft",
        total_hours: 0,
        billable_hours: 0,
      })
      .select("timesheet_id")
      .single();

    if (err) {
      setError(err.message);
      setCreating(false);
      return;
    }

    navigate(`/timesheets/${data.timesheet_id}`);
  }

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
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Link to="/timesheets" className="hover:text-gray-300">
            Timesheets
          </Link>
          <span>/</span>
          <span className="text-gray-300">New</span>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
          No employee record found. Ask an administrator to create your person
          record.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/timesheets" className="hover:text-gray-300">
          Timesheets
        </Link>
        <span>/</span>
        <span className="text-gray-300">New Timesheet</span>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="max-w-md rounded-lg border border-gray-800 bg-gray-900 p-6">
        <h2 className="mb-4 text-lg font-semibold text-white">
          Start a New Timesheet
        </h2>
        <p className="mb-4 text-sm text-gray-400">
          Select any date within the week. It will automatically snap to the
          Monday of that week.
        </p>

        <div className="mb-4">
          <label className="mb-1 block text-sm font-medium text-gray-400">
            Week of
          </label>
          <input
            type="date"
            className="input-field"
            value={weekDate}
            onChange={(e) => setWeekDate(e.target.value)}
          />
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleCreate}
            disabled={creating}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {creating ? "Creating..." : "Open Timesheet"}
          </button>
          <Link
            to="/timesheets"
            className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
          >
            Cancel
          </Link>
        </div>
      </div>
    </div>
  );
}
