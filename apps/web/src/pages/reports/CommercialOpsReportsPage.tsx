import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, pct, downloadCSV } from "@/lib/reportUtils";

type Tab = "expenses" | "vendors" | "kpis";

interface ExpenseRow {
  category: string;
  total: number;
  count: number;
  months: Record<string, number>;
}

interface VendorRow {
  vendor: string;
  total: number;
  count: number;
  avg_amount: number;
}

interface KpiRow {
  kpi_id: string;
  name: string;
  target_value: number;
  actual_value: number | null;
  unit: string;
  status: string;
}

export default function CommercialOpsReportsPage() {
  const [tab, setTab] = useState<Tab>("expenses");
  const [loading, setLoading] = useState(false);
  const [expenseData, setExpenseData] = useState<ExpenseRow[]>([]);
  const [allMonths, setAllMonths] = useState<string[]>([]);
  const [vendorData, setVendorData] = useState<VendorRow[]>([]);
  const [kpiData, setKpiData] = useState<KpiRow[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "vendors" || t === "kpis") setTab(t);
  }, []);

  useEffect(() => {
    if (tab === "expenses") loadExpenses();
    else if (tab === "vendors") loadVendors();
    else loadKpis();
  }, [tab]);

  async function loadExpenses() {
    setLoading(true);
    const { data, error } = await supabase
      .from("expense_line")
      .select("category, amount, expense_report:expense_report!expense_report_id(submitted_at)");
    if (error) { console.error(error); setLoading(false); return; }
    const catMap = new Map<string, { total: number; count: number; months: Record<string, number> }>();
    const monthSet = new Set<string>();
    (data as any[])?.forEach((r) => {
      const cat = r.category || "Uncategorized";
      const dateStr = r.expense_report?.submitted_at;
      const month = dateStr ? dateStr.substring(0, 7) : "Unknown";
      monthSet.add(month);
      if (!catMap.has(cat)) catMap.set(cat, { total: 0, count: 0, months: {} });
      const entry = catMap.get(cat)!;
      entry.total += r.amount || 0;
      entry.count += 1;
      entry.months[month] = (entry.months[month] || 0) + (r.amount || 0);
    });
    const sortedMonths = Array.from(monthSet).sort();
    setAllMonths(sortedMonths);
    setExpenseData(
      Array.from(catMap.entries())
        .map(([category, v]) => ({ category, total: v.total, count: v.count, months: v.months }))
        .sort((a, b) => b.total - a.total)
    );
    setLoading(false);
  }

  async function loadVendors() {
    setLoading(true);
    const { data, error } = await supabase
      .from("expense_line")
      .select("description, amount");
    if (error) { console.error(error); setLoading(false); return; }
    const map = new Map<string, { total: number; count: number }>();
    (data as any[])?.forEach((r) => {
      const vendor = r.description?.split(" - ")[0]?.trim() || r.description || "Unknown";
      if (!map.has(vendor)) map.set(vendor, { total: 0, count: 0 });
      const entry = map.get(vendor)!;
      entry.total += r.amount || 0;
      entry.count += 1;
    });
    setVendorData(
      Array.from(map.entries())
        .map(([vendor, v]) => ({
          vendor,
          total: v.total,
          count: v.count,
          avg_amount: v.count > 0 ? v.total / v.count : 0,
        }))
        .sort((a, b) => b.total - a.total)
    );
    setLoading(false);
  }

  async function loadKpis() {
    setLoading(true);
    const { data, error } = await supabase
      .from("kpi_target")
      .select("*")
      .eq("category", "Operational");
    if (error) { console.error(error); setLoading(false); return; }
    setKpiData(
      (data as any[])?.map((r) => ({
        kpi_id: r.kpi_target_id || r.id,
        name: r.name,
        target_value: r.target_value || 0,
        actual_value: r.actual_value ?? null,
        unit: r.unit || "",
        status: r.actual_value != null
          ? r.actual_value >= (r.target_value || 0) ? "On Track" : "At Risk"
          : "No Data",
      })) || []
    );
    setLoading(false);
  }

  const totalExpenses = expenseData.reduce((s, r) => s + r.total, 0);
  const totalVendorSpend = vendorData.reduce((s, r) => s + r.total, 0);
  const kpiOnTrack = kpiData.filter((r) => r.status === "On Track").length;

  const tabs: { key: Tab; label: string }[] = [
    { key: "expenses", label: "Expenses (R119)" },
    { key: "vendors", label: "Vendors (R120)" },
    { key: "kpis", label: "KPIs (R121)" },
  ];

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="text-sm text-gray-400">
          <Link to="/reports/commercial" className="hover:text-teal-400">Commercial Reports</Link>
          <span className="mx-2">/</span><span className="text-gray-200">Operations</span>
        </div>
        <div>
          <h1 className="text-3xl font-bold text-white">Operations Reports</h1>
          <p className="text-gray-400 mt-1">Expense analysis, vendor spend, and operational KPIs</p>
        </div>
        <div className="flex gap-2 border-b border-gray-800">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`px-4 py-2 font-medium transition-colors ${tab === t.key ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>{t.label}</button>
          ))}
        </div>
        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}

        {tab === "expenses" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Expenses</div><div className="text-3xl font-bold text-white mt-2">{usd(totalExpenses)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Categories</div><div className="text-3xl font-bold text-white mt-2">{expenseData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Line Items</div><div className="text-3xl font-bold text-white mt-2">{expenseData.reduce((s, r) => s + r.count, 0)}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Expenses by Category</h2>
                <button onClick={() => downloadCSV("expenses-by-category.csv", ["Category", "Total", "Count", ...allMonths], expenseData.map((r) => [r.category, r.total, r.count, ...allMonths.map((m) => r.months[m] || 0)]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Category</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Total</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Count</th>
                    {allMonths.slice(-6).map((m) => (
                      <th key={m} className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">{m}</th>
                    ))}
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {expenseData.map((r) => (
                      <tr key={r.category} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.category}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.total)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.count}</td>
                        {allMonths.slice(-6).map((m) => (
                          <td key={m} className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.months[m] || 0)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "vendors" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Vendor Spend</div><div className="text-3xl font-bold text-white mt-2">{usd(totalVendorSpend)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Unique Vendors</div><div className="text-3xl font-bold text-white mt-2">{vendorData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Top Vendor %</div><div className="text-3xl font-bold text-white mt-2">{pct(vendorData.length > 0 && totalVendorSpend > 0 ? (vendorData[0].total / totalVendorSpend) * 100 : 0)}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Vendor Spend Analysis</h2>
                <button onClick={() => downloadCSV("vendor-spend.csv", ["Vendor", "Total", "Count", "Avg Amount"], vendorData.map((r) => [r.vendor, r.total, r.count, r.avg_amount.toFixed(2)]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Vendor</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Total Spend</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Transactions</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Avg Amount</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">% of Total</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {vendorData.map((r) => (
                      <tr key={r.vendor} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.vendor}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.total)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.count}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.avg_amount)}</td>
                        <td className="px-4 py-3"><div className="w-full h-2 bg-gray-800 rounded overflow-hidden"><div className="h-full bg-teal-600 rounded" style={{ width: `${totalVendorSpend > 0 ? Math.min((r.total / totalVendorSpend) * 100, 100) : 0}%` }} /></div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "kpis" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total KPIs</div><div className="text-3xl font-bold text-white mt-2">{kpiData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">On Track</div><div className="text-3xl font-bold text-emerald-400 mt-2">{kpiOnTrack}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">At Risk / No Data</div><div className="text-3xl font-bold text-amber-400 mt-2">{kpiData.length - kpiOnTrack}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Operational KPIs</h2>
                <button onClick={() => downloadCSV("operational-kpis.csv", ["KPI", "Target", "Actual", "Unit", "Status"], kpiData.map((r) => [r.name, r.target_value, r.actual_value ?? "", r.unit, r.status]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">KPI</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Target</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Actual</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Unit</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Status</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {kpiData.map((r) => (
                      <tr key={r.kpi_id} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.target_value}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.actual_value != null ? r.actual_value : "\u2014"}</td>
                        <td className="px-4 py-3 text-sm text-gray-400">{r.unit}</td>
                        <td className="px-4 py-3 text-sm"><span className={`px-2 py-1 rounded text-xs font-medium ${r.status === "On Track" ? "bg-emerald-900/30 text-emerald-400" : r.status === "At Risk" ? "bg-amber-900/30 text-amber-400" : "bg-gray-800 text-gray-400"}`}>{r.status}</span></td>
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
