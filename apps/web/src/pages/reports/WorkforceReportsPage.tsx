import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { pct, downloadCSV } from "@/lib/reportUtils";
import type { ClearanceLevel } from "@/types/database";

interface PersonRow {
  person_id: string;
  first_name: string;
  last_name: string;
  clearance_level: ClearanceLevel;
  role: {
    target_utilization: number | null;
    standard_hours_per_year: number;
    department: { name: string; unit_id: string };
  } | null;
}

interface BUOption { unit_id: string; name: string; }

interface DeptRow {
  department: string;
  headcount: number;
  avgTargetUtil: number;
  totalCapacityHrs: number;
  billableCapacityHrs: number;
}

interface ClearanceRow { level: string; count: number; }

const STANDARD_HOURS = 2080;

const CLEARANCE_COLORS: Record<string, string> = {
  None: "bg-gray-700/50 text-gray-400",
  Confidential: "bg-blue-900/50 text-blue-300",
  Secret: "bg-amber-900/50 text-amber-300",
  TS: "bg-orange-900/50 text-orange-300",
  TS_SCI: "bg-red-900/50 text-red-300",
};

export default function WorkforceReportsPage() {
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [unitFilter, setUnitFilter] = useState("All");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [pRes, uRes] = await Promise.all([
        supabase
          .from("person")
          .select(
            "person_id, first_name, last_name, clearance_level, role:role!role_id(target_utilization, standard_hours_per_year, department:department!department_id(name, unit_id))"
          )
          .eq("is_deleted", false)
          .eq("status", "Active")
          .order("last_name"),
        supabase
          .from("business_unit")
          .select("unit_id, name")
          .eq("is_deleted", false)
          .order("name"),
      ]);
      if (pRes.data) setPeople(pRes.data as unknown as PersonRow[]);
      if (uRes.data) setUnits(uRes.data);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = useMemo(
    () => people.filter((p) => unitFilter === "All" || p.role?.department?.unit_id === unitFilter),
    [people, unitFilter],
  );

  const deptRows: DeptRow[] = useMemo(() => {
    const map: Record<string, { headcount: number; utilSum: number; utilCount: number }> = {};
    filtered.forEach((p) => {
      const dept = p.role?.department?.name ?? "Unknown";
      if (!map[dept]) map[dept] = { headcount: 0, utilSum: 0, utilCount: 0 };
      map[dept].headcount += 1;
      const tu = p.role?.target_utilization;
      if (tu != null) {
        map[dept].utilSum += tu;
        map[dept].utilCount += 1;
      }
    });
    return Object.entries(map)
      .map(([department, v]) => {
        const avgTargetUtil = v.utilCount > 0 ? v.utilSum / v.utilCount : 0;
        const totalCapacityHrs = v.headcount * STANDARD_HOURS;
        return {
          department,
          headcount: v.headcount,
          avgTargetUtil,
          totalCapacityHrs,
          billableCapacityHrs: Math.round(totalCapacityHrs * (avgTargetUtil / 100)),
        };
      })
      .sort((a, b) => b.headcount - a.headcount);
  }, [filtered]);

  const clearanceRows: ClearanceRow[] = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.forEach((p) => {
      const lvl = p.clearance_level ?? "None";
      map[lvl] = (map[lvl] || 0) + 1;
    });
    return Object.entries(map)
      .map(([level, count]) => ({ level, count }))
      .sort((a, b) => b.count - a.count);
  }, [filtered]);

  const totalHeadcount = filtered.length;
  const totalCapacity = deptRows.reduce((s, d) => s + d.totalCapacityHrs, 0);
  const avgUtilTarget =
    filtered.length > 0
      ? filtered.reduce((s, p) => s + (p.role?.target_utilization ?? 0), 0) / filtered.length
      : 0;

  function exportCSV() {
    const headers = [
      "Department",
      "Headcount",
      "Avg Target Utilization %",
      "Total Capacity Hours",
      "Billable Capacity Hours",
    ];
    const rows = deptRows.map((d) => [
      d.department,
      d.headcount,
      d.avgTargetUtil.toFixed(1),
      d.totalCapacityHrs,
      d.billableCapacityHrs,
    ]);
    downloadCSV("workforce_capacity.csv", headers, rows);
  }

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
        <Link to="/reports/utilization" className="hover:text-teal-400">Reports</Link>
        <span className="mx-2">/</span>
        <span className="text-gray-200">Workforce Capacity</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-white">Workforce Capacity</h1>
        <button
          onClick={exportCSV}
          className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded transition-colors text-sm"
        >
          Export CSV
        </button>
      </div>

      {/* BU Filter */}
      <div className="flex items-center gap-3">
        <select
          className="input-field w-auto"
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
        >
          <option value="All">All Business Units</option>
          {units.map((u) => (
            <option key={u.unit_id} value={u.unit_id}>{u.name}</option>
          ))}
        </select>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Total Headcount</p>
          <p className="mt-1 text-2xl font-bold text-white">{totalHeadcount}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Total Capacity (hrs)</p>
          <p className="mt-1 text-2xl font-bold text-white">{totalCapacity.toLocaleString()}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Avg Utilization Target</p>
          <p className="mt-1 text-2xl font-bold text-teal-400">{pct(avgUtilTarget)}</p>
        </div>
      </div>

      {/* Department Table */}
      <div className="rounded-lg border border-gray-800 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Department</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Headcount</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Avg Target Util</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Total Capacity Hrs</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Billable Capacity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {deptRows.map((d) => (
              <tr key={d.department} className="bg-gray-900 hover:bg-gray-800/60 transition-colors">
                <td className="px-4 py-3 text-white">{d.department}</td>
                <td className="px-4 py-3 text-right text-gray-300">{d.headcount}</td>
                <td className="px-4 py-3 text-right text-gray-300">{pct(d.avgTargetUtil)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{d.totalCapacityHrs.toLocaleString()}</td>
                <td className="px-4 py-3 text-right text-gray-300">{d.billableCapacityHrs.toLocaleString()}</td>
              </tr>
            ))}
            {deptRows.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-gray-500">No active employees found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Clearance Distribution */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">Clearance Distribution</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {clearanceRows.map((c) => (
            <div key={c.level} className="rounded-lg border border-gray-800 bg-gray-950 p-4 text-center">
              <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium mb-2 ${CLEARANCE_COLORS[c.level] ?? "bg-gray-700/50 text-gray-400"}`}>
                {c.level.replace(/_/g, "/")}
              </span>
              <p className="text-2xl font-bold text-white">{c.count}</p>
              <p className="text-xs text-gray-500 mt-1">
                {totalHeadcount > 0 ? pct((c.count / totalHeadcount) * 100) : "0.0%"}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
