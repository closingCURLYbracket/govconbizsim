import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/lib/supabase";

function pct(v: number): string { return `${v.toFixed(1)}%`; }

interface PersonRow {
  person_id: string;
  first_name: string;
  last_name: string;
  role: { title: string; is_billable: boolean; target_utilization: number | null; standard_hours_per_year: number; department: { name: string; unit_id: string } } | null;
}

interface TimesheetRow {
  person_id: string;
  total_hours: number;
  billable_hours: number;
}

interface BUOption { unit_id: string; name: string; }

export default function UtilizationPage() {
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [timesheets, setTimesheets] = useState<TimesheetRow[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [unitFilter, setUnitFilter] = useState("All");
  const [targetUtil, setTargetUtil] = useState(85);

  useEffect(() => {
    async function load() {
      const [pRes, tRes, uRes] = await Promise.all([
        supabase.from("person").select("person_id, first_name, last_name, role:role!role_id(title, is_billable, target_utilization, standard_hours_per_year, department:department!department_id(name, unit_id))").eq("is_deleted", false).eq("status", "Active").order("last_name"),
        supabase.from("timesheet").select("person_id, total_hours, billable_hours").in("status", ["Approved", "Certified", "Locked"]),
        supabase.from("business_unit").select("unit_id, name").eq("is_deleted", false).order("name"),
      ]);
      if (pRes.data) setPeople(pRes.data as unknown as PersonRow[]);
      if (tRes.data) setTimesheets(tRes.data as TimesheetRow[]);
      if (uRes.data) setUnits(uRes.data);
      setLoading(false);
    }
    load();
  }, []);

  const utilData = useMemo(() => {
    return people.map((p) => {
      const ts = timesheets.filter((t) => t.person_id === p.person_id);
      const totalHours = ts.reduce((s, t) => s + t.total_hours, 0);
      const billableHours = ts.reduce((s, t) => s + t.billable_hours, 0);
      const availableHours = p.role?.standard_hours_per_year ?? 2080;
      const utilization = availableHours > 0 ? (billableHours / availableHours) * 100 : 0;
      const target = p.role?.target_utilization ?? targetUtil;
      return { ...p, totalHours, billableHours, availableHours, utilization, target, unitId: p.role?.department?.unit_id ?? null };
    });
  }, [people, timesheets, targetUtil]);

  const filtered = utilData.filter((d) => unitFilter === "All" || d.unitId === unitFilter);

  const avgUtil = filtered.length > 0 ? filtered.reduce((s, d) => s + d.utilization, 0) / filtered.length : 0;
  const bench = filtered.filter((d) => d.utilization < 50);
  const atTarget = filtered.filter((d) => d.utilization >= targetUtil);

  // By department
  const byDept = useMemo(() => {
    const map: Record<string, { total: number; billable: number; count: number }> = {};
    filtered.forEach((d) => {
      const dept = d.role?.department?.name ?? "Unknown";
      if (!map[dept]) map[dept] = { total: 0, billable: 0, count: 0 };
      map[dept].total += d.availableHours;
      map[dept].billable += d.billableHours;
      map[dept].count += 1;
    });
    return Object.entries(map).map(([name, v]) => ({
      name,
      count: v.count,
      utilization: v.total > 0 ? (v.billable / v.total) * 100 : 0,
    })).sort((a, b) => b.utilization - a.utilization);
  }, [filtered]);

  function utilColor(util: number): string {
    if (util >= targetUtil) return "text-emerald-400";
    if (util >= 70) return "text-amber-400";
    return "text-red-400";
  }

  function utilBg(util: number): string {
    if (util >= targetUtil) return "bg-emerald-600";
    if (util >= 70) return "bg-amber-600";
    return "bg-red-600";
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Utilization Tracking</h1>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Avg Utilization</p>
          <p className={`mt-1 text-lg font-bold ${utilColor(avgUtil)}`}>{pct(avgUtil)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">At Target ({targetUtil}%+)</p>
          <p className="mt-1 text-lg font-bold text-emerald-400">{atTarget.length} / {filtered.length}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Bench (&lt;50%)</p>
          <p className={`mt-1 text-lg font-bold ${bench.length > 0 ? "text-red-400" : "text-white"}`}>{bench.length}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Total Headcount</p>
          <p className="mt-1 text-lg font-bold text-white">{filtered.length}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select className="input-field w-auto" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)}>
          <option value="All">All Business Units</option>
          {units.map((u) => <option key={u.unit_id} value={u.unit_id}>{u.name}</option>)}
        </select>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-400">Target:</label>
          <input type="number" min="0" max="100" className="input-field w-20" value={targetUtil} onChange={(e) => setTargetUtil(Number(e.target.value))} />
          <span className="text-xs text-gray-500">%</span>
        </div>
      </div>

      {/* By Department */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {byDept.map((d) => (
          <div key={d.name} className="rounded-lg border border-gray-800 bg-gray-900 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white">{d.name}</span>
              <span className={`text-sm font-bold ${utilColor(d.utilization)}`}>{pct(d.utilization)}</span>
            </div>
            <div className="h-2 rounded-full bg-gray-800 overflow-hidden">
              <div className={`h-full rounded-full ${utilBg(d.utilization)}`} style={{ width: `${Math.min(d.utilization, 100)}%` }} />
            </div>
            <p className="text-xs text-gray-500">{d.count} people</p>
          </div>
        ))}
      </div>

      {/* Employee Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Name</th>
              <th className="px-4 py-3 font-medium text-gray-400">Role</th>
              <th className="px-4 py-3 font-medium text-gray-400">Department</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Billable Hrs</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Available Hrs</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Utilization</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Target</th>
              <th className="px-4 py-3 w-24">Bar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.sort((a, b) => a.utilization - b.utilization).map((d) => (
              <tr key={d.person_id} className={`transition-colors hover:bg-gray-800/60 ${d.utilization < 50 ? "bg-red-950/10" : "bg-gray-900"}`}>
                <td className="px-4 py-3 text-white">{d.first_name} {d.last_name}</td>
                <td className="px-4 py-3 text-gray-300">{d.role?.title ?? "—"}</td>
                <td className="px-4 py-3 text-gray-400">{d.role?.department?.name ?? "—"}</td>
                <td className="px-4 py-3 text-right text-gray-300">{d.billableHours.toFixed(0)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{d.availableHours.toFixed(0)}</td>
                <td className={`px-4 py-3 text-right font-medium ${utilColor(d.utilization)}`}>{pct(d.utilization)}</td>
                <td className="px-4 py-3 text-right text-gray-500">{pct(d.target)}</td>
                <td className="px-4 py-3">
                  <div className="h-2 rounded-full bg-gray-800 overflow-hidden">
                    <div className={`h-full rounded-full ${utilBg(d.utilization)}`} style={{ width: `${Math.min(d.utilization, 100)}%` }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No employees found.</div>}
      </div>

      {/* Bench Report */}
      {bench.length > 0 && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/20 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-red-300">Bench Report — Under 50% Utilization ({bench.length})</h3>
          <div className="space-y-1">
            {bench.map((d) => (
              <div key={d.person_id} className="flex items-center justify-between text-sm">
                <span className="text-gray-300">{d.first_name} {d.last_name} — {d.role?.title ?? "No role"}</span>
                <span className="text-red-400">{pct(d.utilization)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
