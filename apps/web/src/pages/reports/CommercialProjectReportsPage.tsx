import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, pct, downloadCSV } from "@/lib/reportUtils";

type Tab = "profitability" | "wip" | "resources";

interface ProfitRow {
  contract_id: string;
  name: string;
  budget: number;
  actual_cost: number;
  variance: number;
  margin_pct: number;
}

interface WipRow {
  contract_id: string;
  name: string;
  actual_cost: number;
  billed: number;
  unbilled: number;
}

interface ResourceRow {
  contract_id: string;
  name: string;
  person_count: number;
  total_hours: number;
}

export default function CommercialProjectReportsPage() {
  const [tab, setTab] = useState<Tab>("profitability");
  const [loading, setLoading] = useState(false);
  const [profitData, setProfitData] = useState<ProfitRow[]>([]);
  const [wipData, setWipData] = useState<WipRow[]>([]);
  const [resourceData, setResourceData] = useState<ResourceRow[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "wip" || t === "resources") setTab(t);
  }, []);

  useEffect(() => {
    if (tab === "profitability") loadProfitability();
    else if (tab === "wip") loadWip();
    else loadResources();
  }, [tab]);

  async function loadProfitability() {
    setLoading(true);
    const { data, error } = await supabase
      .from("contract")
      .select("contract_id, name, total_value, actual_cost")
      .eq("is_deleted", false)
      .eq("status", "Active");
    if (error) { console.error(error); setLoading(false); return; }
    setProfitData(
      (data as any[])?.map((c) => {
        const budget = c.total_value || 0;
        const cost = c.actual_cost || 0;
        const variance = budget - cost;
        return {
          contract_id: c.contract_id,
          name: c.name,
          budget,
          actual_cost: cost,
          variance,
          margin_pct: budget > 0 ? (variance / budget) * 100 : 0,
        };
      }).sort((a: ProfitRow, b: ProfitRow) => b.variance - a.variance) || []
    );
    setLoading(false);
  }

  async function loadWip() {
    setLoading(true);
    const { data: contracts, error: cErr } = await supabase
      .from("contract")
      .select("contract_id, name, actual_cost")
      .eq("is_deleted", false)
      .eq("status", "Active");
    if (cErr) { console.error(cErr); setLoading(false); return; }
    const { data: billing, error: bErr } = await supabase
      .from("billing_event")
      .select("contract_id, amount")
      .in("status", ["Submitted", "Paid", "Partial"]);
    if (bErr) { console.error(bErr); setLoading(false); return; }
    const billedMap = new Map<string, number>();
    (billing as any[])?.forEach((b) => {
      billedMap.set(b.contract_id, (billedMap.get(b.contract_id) || 0) + (b.amount || 0));
    });
    setWipData(
      (contracts as any[])
        ?.map((c) => {
          const cost = c.actual_cost || 0;
          const billed = billedMap.get(c.contract_id) || 0;
          return { contract_id: c.contract_id, name: c.name, actual_cost: cost, billed, unbilled: cost - billed };
        })
        .filter((r: WipRow) => r.unbilled > 0)
        .sort((a: WipRow, b: WipRow) => b.unbilled - a.unbilled) || []
    );
    setLoading(false);
  }

  async function loadResources() {
    setLoading(true);
    const { data, error } = await supabase
      .from("time_entry")
      .select("contract_id, person_id, hours, contract:contract!contract_id(name)")
      .not("contract_id", "is", null);
    if (error) { console.error(error); setLoading(false); return; }
    const map = new Map<string, { name: string; persons: Set<string>; hours: number }>();
    (data as any[])?.forEach((r) => {
      const cid = r.contract_id;
      if (!map.has(cid)) map.set(cid, { name: r.contract?.name || cid, persons: new Set(), hours: 0 });
      const entry = map.get(cid)!;
      entry.persons.add(r.person_id);
      entry.hours += r.hours || 0;
    });
    setResourceData(
      Array.from(map.entries())
        .map(([contract_id, v]) => ({
          contract_id,
          name: v.name,
          person_count: v.persons.size,
          total_hours: v.hours,
        }))
        .sort((a, b) => b.person_count - a.person_count)
    );
    setLoading(false);
  }

  const totalBudget = profitData.reduce((s, r) => s + r.budget, 0);
  const totalCost = profitData.reduce((s, r) => s + r.actual_cost, 0);
  const totalUnbilled = wipData.reduce((s, r) => s + r.unbilled, 0);
  const totalPersonnel = resourceData.reduce((s, r) => s + r.person_count, 0);

  const tabs: { key: Tab; label: string }[] = [
    { key: "profitability", label: "Profitability (R110)" },
    { key: "wip", label: "WIP & Unbilled (R111)" },
    { key: "resources", label: "Resources (R112)" },
  ];

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="text-sm text-gray-400">
          <Link to="/reports/commercial" className="hover:text-teal-400">Commercial Reports</Link>
          <span className="mx-2">/</span><span className="text-gray-200">Project Performance</span>
        </div>
        <div>
          <h1 className="text-3xl font-bold text-white">Project Performance Reports</h1>
          <p className="text-gray-400 mt-1">Profitability, work-in-progress, and resource allocation</p>
        </div>
        <div className="flex gap-2 border-b border-gray-800">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`px-4 py-2 font-medium transition-colors ${tab === t.key ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>{t.label}</button>
          ))}
        </div>
        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}

        {tab === "profitability" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Budget</div><div className="text-3xl font-bold text-white mt-2">{usd(totalBudget)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Actual Cost</div><div className="text-3xl font-bold text-white mt-2">{usd(totalCost)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Overall Margin</div><div className={`text-3xl font-bold mt-2 ${totalBudget - totalCost >= 0 ? "text-emerald-400" : "text-red-400"}`}>{pct(totalBudget > 0 ? ((totalBudget - totalCost) / totalBudget) * 100 : 0)}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Project Profitability</h2>
                <button onClick={() => downloadCSV("project-profitability.csv", ["Project", "Budget", "Actual Cost", "Variance", "Margin %"], profitData.map((r) => [r.name, r.budget, r.actual_cost, r.variance, r.margin_pct.toFixed(1)]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Project</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Budget</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Actual Cost</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Variance</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Margin %</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {profitData.map((r) => (
                      <tr key={r.contract_id} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.budget)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.actual_cost)}</td>
                        <td className={`px-4 py-3 text-sm text-right font-semibold ${r.variance >= 0 ? "text-emerald-400" : "text-red-400"}`}>{usd(r.variance)}</td>
                        <td className={`px-4 py-3 text-sm text-right font-semibold ${r.margin_pct >= 15 ? "text-emerald-400" : r.margin_pct >= 5 ? "text-amber-400" : "text-red-400"}`}>{pct(r.margin_pct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "wip" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Projects with WIP</div><div className="text-3xl font-bold text-white mt-2">{wipData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Unbilled</div><div className="text-3xl font-bold text-amber-400 mt-2">{usd(totalUnbilled)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Billed</div><div className="text-3xl font-bold text-white mt-2">{usd(wipData.reduce((s, r) => s + r.billed, 0))}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">WIP &amp; Unbilled Revenue</h2>
                <button onClick={() => downloadCSV("wip-unbilled.csv", ["Project", "Actual Cost", "Billed", "Unbilled"], wipData.map((r) => [r.name, r.actual_cost, r.billed, r.unbilled]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Project</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Actual Cost</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Billed</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Unbilled</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {wipData.map((r) => (
                      <tr key={r.contract_id} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.actual_cost)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.billed)}</td>
                        <td className="px-4 py-3 text-sm text-amber-400 text-right font-semibold">{usd(r.unbilled)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "resources" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Projects</div><div className="text-3xl font-bold text-white mt-2">{resourceData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Assignments</div><div className="text-3xl font-bold text-white mt-2">{totalPersonnel}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Hours Logged</div><div className="text-3xl font-bold text-white mt-2">{resourceData.reduce((s, r) => s + r.total_hours, 0).toFixed(0)}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Resource Allocation by Project</h2>
                <button onClick={() => downloadCSV("resource-allocation.csv", ["Project", "Person Count", "Total Hours"], resourceData.map((r) => [r.name, r.person_count, r.total_hours.toFixed(1)]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Project</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Person Count</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Total Hours</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {resourceData.map((r) => (
                      <tr key={r.contract_id} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.person_count}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.total_hours.toFixed(1)}</td>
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
