import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";

type Tab = "utilization" | "distribution" | "cost" | "overtime";

interface UtilizationRow {
  person_id: string;
  first_name: string;
  last_name: string;
  title: string;
  total_hours: number;
  billable_hours: number;
  non_billable_hours: number;
  utilization: number;
  target_utilization: number | null;
}

interface DistributionRow {
  person_id: string;
  first_name: string;
  last_name: string;
  contract_name: string | null;
  cost_pool: string;
  hours: number;
  labor_dollars: number;
  loaded_dollars: number;
}

interface CostRow {
  person_id: string;
  first_name: string;
  last_name: string;
  salary: number;
  hourly_rate: number;
  department: string;
  employment_type: string;
}

interface OvertimeRow {
  person_id: string;
  first_name: string;
  last_name: string;
  week_ending: string;
  total_hours: number;
  ot_hours: number;
  status: string;
}

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 });
}

function downloadCSV(filename: string, headers: string[], rows: string[][]) {
  const csv = [headers.join(","), ...rows.map(r => r.map(c => `"${c}"`).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function getUtilizationColor(util: number): string {
  if (util >= 85) return "text-green-400";
  if (util >= 70) return "text-amber-400";
  return "text-red-400";
}

export default function LaborReportsPage() {
  const [activeTab, setActiveTab] = useState<Tab>("utilization");
  const [loading, setLoading] = useState(false);

  // Utilization state
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [utilizationData, setUtilizationData] = useState<UtilizationRow[]>([]);
  const [utilSummary, setUtilSummary] = useState({
    avgUtilization: 0,
    totalBillable: 0,
    totalNonBillable: 0,
    headcount: 0,
  });

  // Distribution state
  const [periods, setPeriods] = useState<any[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");
  const [distributionData, setDistributionData] = useState<DistributionRow[]>([]);
  const [distSummary, setDistSummary] = useState<Record<string, { hours: number; dollars: number }>>({});

  // Cost analysis state
  const [costData, setCostData] = useState<CostRow[]>([]);
  const [costSummary, setCostSummary] = useState({
    totalPayroll: 0,
    avgSalary: 0,
    headcountByType: {} as Record<string, number>,
  });

  // Overtime state
  const [overtimeData, setOvertimeData] = useState<OvertimeRow[]>([]);
  const [overtimeSummary, setOvertimeSummary] = useState({
    totalOT: 0,
    peopleWithOT: 0,
    avgOTPerPerson: 0,
  });

  // Load utilization data
  const loadUtilizationData = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("timesheet")
        .select(
          `
          *,
          person:person!person_id(
            person_id,
            first_name,
            last_name,
            role:role!role_id(
              title,
              target_utilization
            )
          )
        `
        )
        .gte("week_ending", startDate)
        .lte("week_ending", endDate) as unknown as {
        data: Array<{
          person_id: string;
          total_hours: number;
          billable_hours: number;
          person: {
            person_id: string;
            first_name: string;
            last_name: string;
            role: { title: string; target_utilization: number | null };
          };
        }> | null;
        error: any;
      };

      if (error) throw error;

      // Group by person
      const personMap = new Map<string, UtilizationRow>();
      data?.forEach((ts) => {
        const pid = ts.person_id;
        if (!personMap.has(pid)) {
          personMap.set(pid, {
            person_id: pid,
            first_name: ts.person.first_name,
            last_name: ts.person.last_name,
            title: ts.person.role.title,
            total_hours: 0,
            billable_hours: 0,
            non_billable_hours: 0,
            utilization: 0,
            target_utilization: ts.person.role.target_utilization,
          });
        }
        const row = personMap.get(pid)!;
        row.total_hours += ts.total_hours || 0;
        row.billable_hours += ts.billable_hours || 0;
      });

      const rows = Array.from(personMap.values()).map((r) => ({
        ...r,
        non_billable_hours: r.total_hours - r.billable_hours,
        utilization: r.total_hours > 0 ? (r.billable_hours / r.total_hours) * 100 : 0,
      }));

      setUtilizationData(rows);

      const totalBillable = rows.reduce((sum, r) => sum + r.billable_hours, 0);
      const totalNonBillable = rows.reduce((sum, r) => sum + r.non_billable_hours, 0);
      const avgUtil = rows.length > 0 ? rows.reduce((sum, r) => sum + r.utilization, 0) / rows.length : 0;

      setUtilSummary({
        avgUtilization: avgUtil,
        totalBillable,
        totalNonBillable,
        headcount: rows.length,
      });
    } catch (err) {
      console.error("Error loading utilization:", err);
    } finally {
      setLoading(false);
    }
  };

  // Load periods for distribution
  const loadPeriods = async () => {
    const { data, error } = await supabase.from("period").select("*").order("start_date", { ascending: false });
    if (!error && data) {
      setPeriods(data);
      if (data.length > 0) setSelectedPeriod(data[0].period_id);
    }
  };

  // Load distribution data
  const loadDistributionData = async () => {
    if (!selectedPeriod) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("labor_distribution")
        .select(
          `
          *,
          person:person!person_id(first_name, last_name),
          contract:contract!contract_id(contract_name)
        `
        )
        .eq("period_id", selectedPeriod) as unknown as {
        data: Array<{
          distribution_id: string;
          person_id: string;
          cost_pool: string;
          hours: number;
          labor_dollars: number;
          loaded_dollars: number;
          person: { first_name: string; last_name: string };
          contract: { contract_name: string } | null;
        }> | null;
        error: any;
      };

      if (error) throw error;

      const rows: DistributionRow[] =
        data?.map((d) => ({
          person_id: d.person_id,
          first_name: d.person.first_name,
          last_name: d.person.last_name,
          contract_name: d.contract?.contract_name || null,
          cost_pool: d.cost_pool,
          hours: d.hours || 0,
          labor_dollars: d.labor_dollars || 0,
          loaded_dollars: d.loaded_dollars || 0,
        })) || [];

      setDistributionData(rows);

      // Summarize by cost pool
      const summary: Record<string, { hours: number; dollars: number }> = {};
      rows.forEach((r) => {
        if (!summary[r.cost_pool]) summary[r.cost_pool] = { hours: 0, dollars: 0 };
        summary[r.cost_pool].hours += r.hours;
        summary[r.cost_pool].dollars += r.loaded_dollars;
      });
      setDistSummary(summary);
    } catch (err) {
      console.error("Error loading distribution:", err);
    } finally {
      setLoading(false);
    }
  };

  // Load cost analysis
  const loadCostData = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from("person").select(
        `
          person_id,
          first_name,
          last_name,
          salary,
          employment_type,
          role:role!role_id(department)
        `
      ) as unknown as {
        data: Array<{
          person_id: string;
          first_name: string;
          last_name: string;
          salary: number;
          employment_type: string;
          role: { department: string };
        }> | null;
        error: any;
      };

      if (error) throw error;

      const rows: CostRow[] =
        data?.map((p) => ({
          person_id: p.person_id,
          first_name: p.first_name,
          last_name: p.last_name,
          salary: p.salary || 0,
          hourly_rate: p.salary ? p.salary / 2080 : 0,
          department: p.role?.department || "Unknown",
          employment_type: p.employment_type || "Unknown",
        })) || [];

      setCostData(rows);

      const totalPayroll = rows.reduce((sum, r) => sum + r.salary, 0);
      const avgSalary = rows.length > 0 ? totalPayroll / rows.length : 0;
      const headcountByType: Record<string, number> = {};
      rows.forEach((r) => {
        headcountByType[r.employment_type] = (headcountByType[r.employment_type] || 0) + 1;
      });

      setCostSummary({ totalPayroll, avgSalary, headcountByType });
    } catch (err) {
      console.error("Error loading cost data:", err);
    } finally {
      setLoading(false);
    }
  };

  // Load overtime data
  const loadOvertimeData = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("timesheet")
        .select(
          `
          *,
          person:person!person_id(first_name, last_name)
        `
        )
        .gt("total_hours", 40) as unknown as {
        data: Array<{
          person_id: string;
          week_ending: string;
          total_hours: number;
          status: string;
          person: { first_name: string; last_name: string };
        }> | null;
        error: any;
      };

      if (error) throw error;

      const rows: OvertimeRow[] =
        data?.map((ts) => ({
          person_id: ts.person_id,
          first_name: ts.person.first_name,
          last_name: ts.person.last_name,
          week_ending: ts.week_ending,
          total_hours: ts.total_hours || 0,
          ot_hours: (ts.total_hours || 0) - 40,
          status: ts.status,
        })) || [];

      setOvertimeData(rows);

      const totalOT = rows.reduce((sum, r) => sum + r.ot_hours, 0);
      const uniquePeople = new Set(rows.map((r) => r.person_id)).size;
      const avgOT = uniquePeople > 0 ? totalOT / uniquePeople : 0;

      setOvertimeSummary({ totalOT, peopleWithOT: uniquePeople, avgOTPerPerson: avgOT });
    } catch (err) {
      console.error("Error loading overtime:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "utilization") {
      loadUtilizationData();
    } else if (activeTab === "distribution") {
      loadPeriods();
    } else if (activeTab === "cost") {
      loadCostData();
    } else if (activeTab === "overtime") {
      loadOvertimeData();
    }
  }, [activeTab, startDate, endDate]);

  useEffect(() => {
    if (activeTab === "distribution" && selectedPeriod) {
      loadDistributionData();
    }
  }, [selectedPeriod]);

  const exportUtilizationCSV = () => {
    const headers = ["Person", "Title", "Total Hours", "Billable Hours", "Non-Billable", "Utilization %", "Target %"];
    const rows = utilizationData.map((r) => [
      `${r.first_name} ${r.last_name}`,
      r.title,
      r.total_hours.toFixed(1),
      r.billable_hours.toFixed(1),
      r.non_billable_hours.toFixed(1),
      r.utilization.toFixed(1),
      r.target_utilization?.toString() || "—",
    ]);
    downloadCSV("utilization_report.csv", headers, rows);
  };

  const exportCostCSV = () => {
    const headers = ["Person", "Salary", "Hourly Rate", "Department", "Employment Type"];
    const rows = costData.map((r) => [
      `${r.first_name} ${r.last_name}`,
      r.salary.toString(),
      r.hourly_rate.toFixed(2),
      r.department,
      r.employment_type,
    ]);
    downloadCSV("cost_analysis.csv", headers, rows);
  };

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Breadcrumb */}
        <div className="mb-6 text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">
            Reports
          </Link>
          <span className="mx-2">/</span>
          <span className="text-gray-100">Labor</span>
        </div>

        <h1 className="text-3xl font-bold mb-6">Labor Reports</h1>

        {/* Tab Bar */}
        <div className="flex gap-2 mb-6 border-b border-gray-800">
          <button
            onClick={() => setActiveTab("utilization")}
            className={`px-4 py-2 font-medium transition-colors ${
              activeTab === "utilization"
                ? "text-teal-400 border-b-2 border-teal-400"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Utilization
          </button>
          <button
            onClick={() => setActiveTab("distribution")}
            className={`px-4 py-2 font-medium transition-colors ${
              activeTab === "distribution"
                ? "text-teal-400 border-b-2 border-teal-400"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Distribution
          </button>
          <button
            onClick={() => setActiveTab("cost")}
            className={`px-4 py-2 font-medium transition-colors ${
              activeTab === "cost" ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Cost Analysis
          </button>
          <button
            onClick={() => setActiveTab("overtime")}
            className={`px-4 py-2 font-medium transition-colors ${
              activeTab === "overtime"
                ? "text-teal-400 border-b-2 border-teal-400"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Overtime
          </button>
        </div>

        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}

        {/* Utilization Report */}
        {activeTab === "utilization" && !loading && (
          <div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
              <div className="flex gap-4 items-end">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">End Date</label>
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input-field" />
                </div>
                <button
                  onClick={loadUtilizationData}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded transition-colors"
                >
                  Refresh
                </button>
                <button
                  onClick={exportUtilizationCSV}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded transition-colors"
                >
                  Export CSV
                </button>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Avg Utilization</div>
                <div className={`text-2xl font-bold mt-1 ${getUtilizationColor(utilSummary.avgUtilization)}`}>
                  {utilSummary.avgUtilization.toFixed(1)}%
                </div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Total Billable Hours</div>
                <div className="text-2xl font-bold mt-1">{utilSummary.totalBillable.toFixed(0)}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Total Non-Billable</div>
                <div className="text-2xl font-bold mt-1">{utilSummary.totalNonBillable.toFixed(0)}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Headcount</div>
                <div className="text-2xl font-bold mt-1">{utilSummary.headcount}</div>
              </div>
            </div>

            {/* Table */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-800 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Person</th>
                    <th className="text-left px-4 py-3">Title</th>
                    <th className="text-right px-4 py-3">Total Hrs</th>
                    <th className="text-right px-4 py-3">Billable Hrs</th>
                    <th className="text-right px-4 py-3">Non-Billable</th>
                    <th className="text-right px-4 py-3">Util %</th>
                    <th className="text-right px-4 py-3">Target</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {utilizationData.map((row) => (
                    <tr key={row.person_id} className="border-t border-gray-800 hover:bg-gray-800/50">
                      <td className="px-4 py-3">
                        {row.first_name} {row.last_name}
                      </td>
                      <td className="px-4 py-3 text-gray-400">{row.title}</td>
                      <td className="px-4 py-3 text-right">{row.total_hours.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right">{row.billable_hours.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right">{row.non_billable_hours.toFixed(1)}</td>
                      <td className={`px-4 py-3 text-right font-semibold ${getUtilizationColor(row.utilization)}`}>
                        {row.utilization.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-right text-gray-400">
                        {row.target_utilization ? `${row.target_utilization}%` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Distribution Report */}
        {activeTab === "distribution" && !loading && (
          <div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
              <div className="flex gap-4 items-end">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-300 mb-1">Period</label>
                  <select
                    value={selectedPeriod}
                    onChange={(e) => setSelectedPeriod(e.target.value)}
                    className="input-field w-full"
                  >
                    {periods.map((p) => (
                      <option key={p.period_id} value={p.period_id}>
                        {p.period_name} ({p.start_date} - {p.end_date})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Summary by Cost Pool */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
              <h3 className="text-lg font-semibold mb-4">Summary by Cost Pool</h3>
              <div className="space-y-3">
                {Object.entries(distSummary).map(([pool, vals]) => (
                  <div key={pool}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-300">{pool.replace(/_/g, " ")}</span>
                      <span className="text-gray-400">
                        {vals.hours.toFixed(0)} hrs | {usd(vals.dollars)}
                      </span>
                    </div>
                    <div className="h-2 bg-gray-800 rounded overflow-hidden">
                      <div
                        className="h-full bg-teal-600"
                        style={{
                          width: `${
                            (vals.hours / Object.values(distSummary).reduce((s, v) => s + v.hours, 0)) * 100
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Table */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-800 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Person</th>
                    <th className="text-left px-4 py-3">Contract</th>
                    <th className="text-left px-4 py-3">Cost Pool</th>
                    <th className="text-right px-4 py-3">Hours</th>
                    <th className="text-right px-4 py-3">Labor $</th>
                    <th className="text-right px-4 py-3">Loaded $</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {distributionData.map((row, idx) => (
                    <tr key={idx} className="border-t border-gray-800 hover:bg-gray-800/50">
                      <td className="px-4 py-3">
                        {row.first_name} {row.last_name}
                      </td>
                      <td className="px-4 py-3 text-gray-400">{row.contract_name || "—"}</td>
                      <td className="px-4 py-3">{row.cost_pool.replace(/_/g, " ")}</td>
                      <td className="px-4 py-3 text-right">{row.hours.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right">{usd(row.labor_dollars)}</td>
                      <td className="px-4 py-3 text-right">{usd(row.loaded_dollars)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Cost Analysis */}
        {activeTab === "cost" && !loading && (
          <div>
            <div className="flex justify-end mb-6">
              <button
                onClick={exportCostCSV}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded transition-colors"
              >
                Export CSV
              </button>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Total Payroll</div>
                <div className="text-2xl font-bold mt-1">{usd(costSummary.totalPayroll)}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Avg Salary</div>
                <div className="text-2xl font-bold mt-1">{usd(costSummary.avgSalary)}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Headcount by Type</div>
                <div className="mt-1 text-sm space-y-1">
                  {Object.entries(costSummary.headcountByType).map(([type, count]) => (
                    <div key={type} className="flex justify-between">
                      <span className="text-gray-400">{type}:</span>
                      <span className="font-semibold">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-800 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Person</th>
                    <th className="text-right px-4 py-3">Salary</th>
                    <th className="text-right px-4 py-3">Hourly Rate</th>
                    <th className="text-left px-4 py-3">Department</th>
                    <th className="text-left px-4 py-3">Employment Type</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {costData.map((row) => (
                    <tr key={row.person_id} className="border-t border-gray-800 hover:bg-gray-800/50">
                      <td className="px-4 py-3">
                        {row.first_name} {row.last_name}
                      </td>
                      <td className="px-4 py-3 text-right">{usd(row.salary)}</td>
                      <td className="px-4 py-3 text-right">{usd(row.hourly_rate)}</td>
                      <td className="px-4 py-3 text-gray-400">{row.department}</td>
                      <td className="px-4 py-3 text-gray-400">{row.employment_type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Overtime Report */}
        {activeTab === "overtime" && !loading && (
          <div>
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Total OT Hours</div>
                <div className="text-2xl font-bold mt-1 text-amber-400">{overtimeSummary.totalOT.toFixed(1)}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">People with OT</div>
                <div className="text-2xl font-bold mt-1">{overtimeSummary.peopleWithOT}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Avg OT per Person</div>
                <div className="text-2xl font-bold mt-1">{overtimeSummary.avgOTPerPerson.toFixed(1)} hrs</div>
              </div>
            </div>

            {/* Table */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-800 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Person</th>
                    <th className="text-left px-4 py-3">Week Ending</th>
                    <th className="text-right px-4 py-3">Total Hours</th>
                    <th className="text-right px-4 py-3">OT Hours</th>
                    <th className="text-left px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {overtimeData.map((row, idx) => (
                    <tr key={idx} className="border-t border-gray-800 hover:bg-gray-800/50">
                      <td className="px-4 py-3">
                        {row.first_name} {row.last_name}
                      </td>
                      <td className="px-4 py-3 text-gray-400">{row.week_ending}</td>
                      <td className="px-4 py-3 text-right">{row.total_hours.toFixed(1)}</td>
                      <td className="px-4 py-3 text-right text-amber-400 font-semibold">{row.ot_hours.toFixed(1)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-1 rounded text-xs ${
                            row.status === "Approved"
                              ? "bg-green-900/30 text-green-400"
                              : row.status === "Pending"
                              ? "bg-amber-900/30 text-amber-400"
                              : "bg-gray-800 text-gray-400"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
