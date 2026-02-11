import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, pct, downloadCSV } from "@/lib/reportUtils";

type Tab = "utilization" | "headcount" | "compensation";

interface UtilRow {
  person_id: string;
  name: string;
  total_hours: number;
  billable_hours: number;
  utilization: number;
}

interface HeadcountGroup {
  label: string;
  count: number;
}

interface CompRow {
  band: string;
  department: string;
  count: number;
  min_salary: number;
  max_salary: number;
  avg_salary: number;
}

export default function CommercialPeopleReportsPage() {
  const [tab, setTab] = useState<Tab>("utilization");
  const [loading, setLoading] = useState(false);
  const [utilData, setUtilData] = useState<UtilRow[]>([]);
  const [deptGroups, setDeptGroups] = useState<HeadcountGroup[]>([]);
  const [statusGroups, setStatusGroups] = useState<HeadcountGroup[]>([]);
  const [typeGroups, setTypeGroups] = useState<HeadcountGroup[]>([]);
  const [compData, setCompData] = useState<CompRow[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "headcount" || t === "compensation") setTab(t);
  }, []);

  useEffect(() => {
    if (tab === "utilization") loadUtilization();
    else if (tab === "headcount") loadHeadcount();
    else loadCompensation();
  }, [tab]);

  async function loadUtilization() {
    setLoading(true);
    const { data, error } = await supabase
      .from("timesheet")
      .select("person_id, total_hours, billable_hours, person:person!person_id(first_name, last_name)");
    if (error) { console.error(error); setLoading(false); return; }
    const map = new Map<string, { name: string; total: number; billable: number }>();
    (data as any[])?.forEach((t) => {
      const pid = t.person_id;
      if (!map.has(pid)) map.set(pid, { name: `${t.person?.first_name || ""} ${t.person?.last_name || ""}`.trim(), total: 0, billable: 0 });
      const entry = map.get(pid)!;
      entry.total += t.total_hours || 0;
      entry.billable += t.billable_hours || 0;
    });
    setUtilData(
      Array.from(map.entries())
        .map(([person_id, v]) => ({
          person_id,
          name: v.name,
          total_hours: v.total,
          billable_hours: v.billable,
          utilization: v.total > 0 ? (v.billable / v.total) * 100 : 0,
        }))
        .sort((a, b) => b.utilization - a.utilization)
    );
    setLoading(false);
  }

  async function loadHeadcount() {
    setLoading(true);
    const { data, error } = await supabase
      .from("person")
      .select("person_id, status, employment_type, department");
    if (error) { console.error(error); setLoading(false); return; }
    const dMap = new Map<string, number>();
    const sMap = new Map<string, number>();
    const tMap = new Map<string, number>();
    (data as any[])?.forEach((p) => {
      const dept = p.department || "Unknown";
      const st = p.status || "Unknown";
      const et = p.employment_type || "Unknown";
      dMap.set(dept, (dMap.get(dept) || 0) + 1);
      sMap.set(st, (sMap.get(st) || 0) + 1);
      tMap.set(et, (tMap.get(et) || 0) + 1);
    });
    const toGroups = (m: Map<string, number>) =>
      Array.from(m.entries()).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
    setDeptGroups(toGroups(dMap));
    setStatusGroups(toGroups(sMap));
    setTypeGroups(toGroups(tMap));
    setLoading(false);
  }

  async function loadCompensation() {
    setLoading(true);
    const { data, error } = await supabase
      .from("person")
      .select("salary, department, role:role!role_id(level)");
    if (error) { console.error(error); setLoading(false); return; }
    const map = new Map<string, { dept: string; salaries: number[] }>();
    (data as any[])?.forEach((p) => {
      const level = p.role?.level || "Other";
      const dept = p.department || "Unknown";
      const key = `${level}|${dept}`;
      if (!map.has(key)) map.set(key, { dept, salaries: [] });
      if (p.salary) map.get(key)!.salaries.push(p.salary);
    });
    setCompData(
      Array.from(map.entries())
        .filter(([, v]) => v.salaries.length > 0)
        .map(([key, v]) => {
          const sorted = v.salaries.sort((a, b) => a - b);
          return {
            band: key.split("|")[0],
            department: v.dept,
            count: sorted.length,
            min_salary: sorted[0],
            max_salary: sorted[sorted.length - 1],
            avg_salary: sorted.reduce((s, x) => s + x, 0) / sorted.length,
          };
        })
        .sort((a, b) => b.avg_salary - a.avg_salary)
    );
    setLoading(false);
  }

  const avgUtil = utilData.length > 0 ? utilData.reduce((s, r) => s + r.utilization, 0) / utilData.length : 0;
  const totalHeadcount = deptGroups.reduce((s, r) => s + r.count, 0);
  const totalPayroll = compData.reduce((s, r) => s + r.avg_salary * r.count, 0);

  const tabs: { key: Tab; label: string }[] = [
    { key: "utilization", label: "Utilization (R113)" },
    { key: "headcount", label: "Headcount (R114)" },
    { key: "compensation", label: "Compensation (R115)" },
  ];

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="text-sm text-gray-400">
          <Link to="/reports/commercial" className="hover:text-teal-400">Commercial Reports</Link>
          <span className="mx-2">/</span><span className="text-gray-200">People &amp; Utilization</span>
        </div>
        <div>
          <h1 className="text-3xl font-bold text-white">People &amp; Utilization Reports</h1>
          <p className="text-gray-400 mt-1">Utilization rates, headcount breakdowns, and compensation analysis</p>
        </div>
        <div className="flex gap-2 border-b border-gray-800">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`px-4 py-2 font-medium transition-colors ${tab === t.key ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>{t.label}</button>
          ))}
        </div>
        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}

        {tab === "utilization" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Avg Utilization</div><div className={`text-3xl font-bold mt-2 ${avgUtil >= 80 ? "text-emerald-400" : avgUtil >= 60 ? "text-amber-400" : "text-red-400"}`}>{pct(avgUtil)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Billable Hours</div><div className="text-3xl font-bold text-white mt-2">{utilData.reduce((s, r) => s + r.billable_hours, 0).toFixed(0)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">People Tracked</div><div className="text-3xl font-bold text-white mt-2">{utilData.length}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Utilization by Person</h2>
                <button onClick={() => downloadCSV("utilization.csv", ["Person", "Total Hours", "Billable Hours", "Utilization %"], utilData.map((r) => [r.name, r.total_hours.toFixed(1), r.billable_hours.toFixed(1), r.utilization.toFixed(1)]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Person</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Total Hours</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Billable Hours</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Utilization %</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {utilData.map((r) => (
                      <tr key={r.person_id} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.total_hours.toFixed(1)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.billable_hours.toFixed(1)}</td>
                        <td className={`px-4 py-3 text-sm text-right font-semibold ${r.utilization >= 80 ? "text-emerald-400" : r.utilization >= 60 ? "text-amber-400" : "text-red-400"}`}>{pct(r.utilization)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "headcount" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Headcount</div><div className="text-3xl font-bold text-white mt-2">{totalHeadcount}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Departments</div><div className="text-3xl font-bold text-white mt-2">{deptGroups.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Employment Types</div><div className="text-3xl font-bold text-white mt-2">{typeGroups.length}</div></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[{ title: "By Department", groups: deptGroups }, { title: "By Status", groups: statusGroups }, { title: "By Type", groups: typeGroups }].map((section) => (
                <div key={section.title} className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">{section.title}</h3>
                  <div className="space-y-3">
                    {section.groups.map((g) => (
                      <div key={g.label} className="flex justify-between items-center">
                        <span className="text-sm text-gray-300">{g.label}</span>
                        <span className="text-sm font-semibold text-white">{g.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button onClick={() => downloadCSV("headcount.csv", ["Category", "Label", "Count"], [...deptGroups.map((g) => ["Department", g.label, g.count] as [string, string, number]), ...statusGroups.map((g) => ["Status", g.label, g.count] as [string, string, number]), ...typeGroups.map((g) => ["Type", g.label, g.count] as [string, string, number])])} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
            </div>
          </div>
        )}

        {tab === "compensation" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Salary Bands</div><div className="text-3xl font-bold text-white mt-2">{compData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Est. Total Payroll</div><div className="text-3xl font-bold text-white mt-2">{usd(totalPayroll)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Avg Salary</div><div className="text-3xl font-bold text-white mt-2">{usd(compData.length > 0 ? totalPayroll / compData.reduce((s, r) => s + r.count, 0) : 0)}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Compensation by Role Level &amp; Department</h2>
                <button onClick={() => downloadCSV("compensation.csv", ["Level", "Department", "Count", "Min Salary", "Max Salary", "Avg Salary"], compData.map((r) => [r.band, r.department, r.count, r.min_salary, r.max_salary, r.avg_salary.toFixed(0)]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Level</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Department</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Count</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Min</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Max</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Avg</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {compData.map((r, i) => (
                      <tr key={i} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.band}</td>
                        <td className="px-4 py-3 text-sm text-gray-300">{r.department}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.count}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.min_salary)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.max_salary)}</td>
                        <td className="px-4 py-3 text-sm text-white text-right font-semibold">{usd(r.avg_salary)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
