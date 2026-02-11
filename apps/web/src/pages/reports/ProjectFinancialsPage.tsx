import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, pct, downloadCSV } from "@/lib/reportUtils";
import type { Contract, Project, LaborDistribution } from "@/types/database";

type TabType = "revenue" | "pnl" | "evm" | "cost";

interface BillingSummary {
  contract_id: string;
  total_billed: number;
}

interface ProjectWithContract extends Project {
  contract: { name: string } | null;
}

interface CostPoolSummary {
  cost_pool: string;
  hours: number;
  labor_dollars: number;
  loaded_dollars: number;
}

export default function ProjectFinancialsPage() {
  const [activeTab, setActiveTab] = useState<TabType>("revenue");
  const [loading, setLoading] = useState(true);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [billingSummaries, setBillingSummaries] = useState<BillingSummary[]>([]);
  const [projects, setProjects] = useState<ProjectWithContract[]>([]);
  const [evmProjects, setEvmProjects] = useState<Project[]>([]);
  const [costPools, setCostPools] = useState<CostPoolSummary[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    const [contractRes, billingRes, projectRes, evmRes, laborRes] = await Promise.all([
      supabase
        .from("contract")
        .select("*")
        .eq("is_deleted", false)
        .in("status", ["Active", "Awarded"]),
      supabase.from("billing_event").select("contract_id, amount"),
      supabase
        .from("project")
        .select("*, contract:contract!contract_id(name)")
        .not("contract_id", "is", null),
      supabase
        .from("project")
        .select("*")
        .not("bac", "is", null)
        .not("bcws", "is", null)
        .not("bcwp", "is", null)
        .not("acwp", "is", null),
      supabase.from("labor_distribution").select("cost_pool, hours, labor_dollars, loaded_dollars"),
    ]);

    if (contractRes.data) setContracts(contractRes.data);

    if (billingRes.data) {
      const map = new Map<string, number>();
      for (const row of billingRes.data) {
        map.set(row.contract_id, (map.get(row.contract_id) || 0) + (row.amount || 0));
      }
      setBillingSummaries(
        Array.from(map.entries()).map(([contract_id, total_billed]) => ({
          contract_id,
          total_billed,
        }))
      );
    }

    if (projectRes.data) setProjects(projectRes.data as ProjectWithContract[]);
    if (evmRes.data) setEvmProjects(evmRes.data);

    if (laborRes.data) {
      const map = new Map<string, CostPoolSummary>();
      for (const row of laborRes.data as LaborDistribution[]) {
        const key = row.cost_pool;
        const existing = map.get(key) || { cost_pool: key, hours: 0, labor_dollars: 0, loaded_dollars: 0 };
        existing.hours += row.hours || 0;
        existing.labor_dollars += row.labor_dollars || 0;
        existing.loaded_dollars += (row.loaded_dollars ?? 0);
        map.set(key, existing);
      }
      setCostPools(Array.from(map.values()));
    }

    setLoading(false);
  }

  /* ── Revenue & Funding helpers ── */
  function billedForContract(contractId: string): number {
    return billingSummaries.find((b) => b.contract_id === contractId)?.total_billed ?? 0;
  }

  const totalValue = contracts.reduce((s, c) => s + (c.total_value ?? 0), 0);
  const totalFunded = contracts.reduce((s, c) => s + (c.funded_value ?? 0), 0);
  const totalBilled = contracts.reduce((s, c) => s + billedForContract(c.contract_id), 0);
  const totalRemaining = totalFunded - totalBilled;

  /* ── EVM helpers ── */
  function sv(p: Project) { return (p.bcwp ?? 0) - (p.bcws ?? 0); }
  function cv(p: Project) { return (p.bcwp ?? 0) - (p.acwp ?? 0); }
  function spi(p: Project) { const bcws = p.bcws ?? 0; return bcws !== 0 ? (p.bcwp ?? 0) / bcws : 0; }
  function cpi(p: Project) { const acwp = p.acwp ?? 0; return acwp !== 0 ? (p.bcwp ?? 0) / acwp : 0; }
  function eac(p: Project) { const c = cpi(p); return c !== 0 ? (p.bac ?? 0) / c : 0; }
  function vac(p: Project) { return (p.bac ?? 0) - eac(p); }
  function tcpi(p: Project) { const denom = (p.bac ?? 0) - (p.acwp ?? 0); return denom !== 0 ? ((p.bac ?? 0) - (p.bcwp ?? 0)) / denom : 0; }

  function indexColor(value: number): string {
    return value >= 1 ? "text-emerald-400" : "text-red-400";
  }

  /* ── Cost Summary helpers ── */
  const directPools = costPools.filter((c) => c.cost_pool === "Direct_Labor");
  const indirectPools = costPools.filter((c) => c.cost_pool !== "Direct_Labor");
  const totalDirectHrs = directPools.reduce((s, c) => s + c.hours, 0);
  const totalDirectLabor = directPools.reduce((s, c) => s + c.labor_dollars, 0);
  const totalDirectLoaded = directPools.reduce((s, c) => s + c.loaded_dollars, 0);
  const totalIndirectHrs = indirectPools.reduce((s, c) => s + c.hours, 0);
  const totalIndirectLabor = indirectPools.reduce((s, c) => s + c.labor_dollars, 0);
  const totalIndirectLoaded = indirectPools.reduce((s, c) => s + c.loaded_dollars, 0);

  /* ── CSV exports ── */
  function exportPnlCSV() {
    const headers = ["Project", "Contract", "Budget", "Actual Cost", "Variance", "% Complete", "Margin"];
    const rows = projects.map((p) => {
      const variance = (p.budget ?? 0) - p.actual_cost;
      const margin = (p.budget ?? 0) !== 0 ? (variance / (p.budget ?? 1)) * 100 : 0;
      return [
        p.name,
        p.contract?.name ?? "—",
        p.budget ?? 0,
        p.actual_cost,
        variance,
        p.percent_complete ?? 0,
        margin.toFixed(1) + "%",
      ];
    });
    downloadCSV("project-pnl.csv", headers, rows);
  }

  function exportEvmCSV() {
    const headers = ["Project", "BAC", "BCWS (PV)", "BCWP (EV)", "ACWP (AC)", "SV", "CV", "SPI", "CPI", "EAC", "VAC", "TCPI"];
    const rows = evmProjects.map((p) => [
      p.name, p.bac, p.bcws, p.bcwp, p.acwp,
      sv(p), cv(p),
      spi(p).toFixed(2), cpi(p).toFixed(2), eac(p),
      vac(p), tcpi(p).toFixed(2),
    ]);
    downloadCSV("project-evm.csv", headers, rows);
  }

  function exportCostCSV() {
    const headers = ["Cost Pool", "Hours", "Labor $", "Loaded $"];
    const rows = costPools.map((c) => [c.cost_pool, c.hours, c.labor_dollars, c.loaded_dollars]);
    downloadCSV("cost-summary.csv", headers, rows);
  }

  const tabs: { key: TabType; label: string }[] = [
    { key: "revenue", label: "Revenue & Funding" },
    { key: "pnl", label: "Project P&L" },
    { key: "evm", label: "EVM" },
    { key: "cost", label: "Cost Summary" },
  ];

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Breadcrumb */}
        <div className="text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">Reports</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-200">Project Financials</span>
        </div>

        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-white">Project Financials</h1>
          <p className="text-gray-400 mt-1">
            Revenue tracking, project P&amp;L, earned value metrics, and cost pool summary
          </p>
        </div>

        {/* Tab Bar */}
        <div className="flex gap-2 border-b border-gray-800">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`px-4 py-2 font-medium transition-colors ${
                activeTab === t.key
                  ? "text-teal-400 border-b-2 border-teal-400"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading project financial data...</div>
        ) : (
          <>
            {/* ─── R014 Revenue & Funding ─── */}
            {activeTab === "revenue" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {[
                    { label: "Total Value", value: usd(totalValue) },
                    { label: "Total Funded", value: usd(totalFunded) },
                    { label: "Total Billed", value: usd(totalBilled) },
                    { label: "Remaining Funded", value: usd(totalRemaining) },
                  ].map((card) => (
                    <div key={card.label} className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                      <div className="text-sm text-gray-400">{card.label}</div>
                      <div className="text-2xl font-bold text-white mt-2">{card.value}</div>
                    </div>
                  ))}
                </div>

                <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                  <div className="p-4 border-b border-gray-800">
                    <h2 className="text-lg font-semibold text-white">Active / Awarded Contracts</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-800/50">
                        <tr>
                          {["Contract", "Total Value", "Funded", "Unfunded", "Billed", "Remaining Funded", "% Funded Burned"].map((h) => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {contracts.map((c) => {
                          const billed = billedForContract(c.contract_id);
                          const funded = c.funded_value ?? 0;
                          const remaining = funded - billed;
                          const burnPct = funded !== 0 ? (billed / funded) * 100 : 0;
                          return (
                            <tr key={c.contract_id} className="hover:bg-gray-800/30">
                              <td className="px-4 py-3 text-sm text-white">{c.name}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(c.total_value)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(c.funded_value)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(c.unfunded_value)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(billed)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(remaining)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{pct(burnPct)}</td>
                            </tr>
                          );
                        })}
                        {contracts.length === 0 && (
                          <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-500">No active or awarded contracts found.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ─── R015 Project P&L ─── */}
            {activeTab === "pnl" && (
              <div className="space-y-6">
                <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                  <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-white">Project Profit &amp; Loss</h2>
                    <button
                      onClick={exportPnlCSV}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors"
                    >
                      Export CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-800/50">
                        <tr>
                          {["Project", "Contract", "Budget", "Actual Cost", "Variance", "% Complete", "Margin"].map((h) => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {projects.map((p) => {
                          const budget = p.budget ?? 0;
                          const variance = budget - p.actual_cost;
                          const margin = budget !== 0 ? (variance / budget) * 100 : 0;
                          const varColor = variance >= 0 ? "text-emerald-400" : "text-red-400";
                          return (
                            <tr key={p.project_id} className="hover:bg-gray-800/30">
                              <td className="px-4 py-3 text-sm text-white">{p.name}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{p.contract?.name ?? "—"}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(budget)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(p.actual_cost)}</td>
                              <td className={`px-4 py-3 text-sm font-semibold ${varColor}`}>{usd(variance)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{pct(p.percent_complete)}</td>
                              <td className={`px-4 py-3 text-sm font-semibold ${varColor}`}>{pct(margin)}</td>
                            </tr>
                          );
                        })}
                        {projects.length === 0 && (
                          <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-500">No projects with contracts found.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ─── R016 Earned Value Management ─── */}
            {activeTab === "evm" && (
              <div className="space-y-6">
                <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                  <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-white">Earned Value Management</h2>
                    <button
                      onClick={exportEvmCSV}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors"
                    >
                      Export CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-800/50">
                        <tr>
                          {["Project", "BAC", "BCWS (PV)", "BCWP (EV)", "ACWP (AC)", "SV", "CV", "SPI", "CPI", "EAC", "VAC", "TCPI"].map((h) => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {evmProjects.map((p) => {
                          const svVal = sv(p);
                          const cvVal = cv(p);
                          const spiVal = spi(p);
                          const cpiVal = cpi(p);
                          const eacVal = eac(p);
                          const vacVal = vac(p);
                          const tcpiVal = tcpi(p);
                          return (
                            <tr key={p.project_id} className="hover:bg-gray-800/30">
                              <td className="px-4 py-3 text-sm text-white">{p.name}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(p.bac)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(p.bcws)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(p.bcwp)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(p.acwp)}</td>
                              <td className={`px-4 py-3 text-sm font-semibold ${svVal >= 0 ? "text-emerald-400" : "text-red-400"}`}>{usd(svVal)}</td>
                              <td className={`px-4 py-3 text-sm font-semibold ${cvVal >= 0 ? "text-emerald-400" : "text-red-400"}`}>{usd(cvVal)}</td>
                              <td className={`px-4 py-3 text-sm font-semibold ${indexColor(spiVal)}`}>{spiVal.toFixed(2)}</td>
                              <td className={`px-4 py-3 text-sm font-semibold ${indexColor(cpiVal)}`}>{cpiVal.toFixed(2)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(eacVal)}</td>
                              <td className={`px-4 py-3 text-sm font-semibold ${vacVal >= 0 ? "text-emerald-400" : "text-red-400"}`}>{usd(vacVal)}</td>
                              <td className={`px-4 py-3 text-sm font-semibold ${indexColor(tcpiVal)}`}>{tcpiVal.toFixed(2)}</td>
                            </tr>
                          );
                        })}
                        {evmProjects.length === 0 && (
                          <tr><td colSpan={12} className="px-4 py-8 text-center text-gray-500">No projects with EVM data found.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ─── R022 Cost Summary ─── */}
            {activeTab === "cost" && (
              <div className="space-y-6">
                <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                  <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-white">Cost Pool Summary</h2>
                    <button
                      onClick={exportCostCSV}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors"
                    >
                      Export CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-800/50">
                        <tr>
                          {["Cost Pool", "Hours", "Labor $", "Loaded $"].map((h) => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {/* Direct pools */}
                        {directPools.map((c) => (
                          <tr key={c.cost_pool} className="hover:bg-gray-800/30">
                            <td className="px-4 py-3 text-sm text-white">{c.cost_pool.replace(/_/g, " ")}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{c.hours.toLocaleString()}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{usd(c.labor_dollars)}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{usd(c.loaded_dollars)}</td>
                          </tr>
                        ))}
                        <tr className="bg-gray-800/40">
                          <td className="px-4 py-3 text-sm font-semibold text-teal-400">Total Direct</td>
                          <td className="px-4 py-3 text-sm font-semibold text-teal-400">{totalDirectHrs.toLocaleString()}</td>
                          <td className="px-4 py-3 text-sm font-semibold text-teal-400">{usd(totalDirectLabor)}</td>
                          <td className="px-4 py-3 text-sm font-semibold text-teal-400">{usd(totalDirectLoaded)}</td>
                        </tr>

                        {/* Indirect pools */}
                        {indirectPools.map((c) => (
                          <tr key={c.cost_pool} className="hover:bg-gray-800/30">
                            <td className="px-4 py-3 text-sm text-white">{c.cost_pool.replace(/_/g, " ")}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{c.hours.toLocaleString()}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{usd(c.labor_dollars)}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{usd(c.loaded_dollars)}</td>
                          </tr>
                        ))}
                        <tr className="bg-gray-800/40">
                          <td className="px-4 py-3 text-sm font-semibold text-teal-400">Total Indirect</td>
                          <td className="px-4 py-3 text-sm font-semibold text-teal-400">{totalIndirectHrs.toLocaleString()}</td>
                          <td className="px-4 py-3 text-sm font-semibold text-teal-400">{usd(totalIndirectLabor)}</td>
                          <td className="px-4 py-3 text-sm font-semibold text-teal-400">{usd(totalIndirectLoaded)}</td>
                        </tr>

                        {/* Grand Total */}
                        <tr className="border-t-2 border-gray-600">
                          <td className="px-4 py-3 text-sm font-bold text-white">Grand Total</td>
                          <td className="px-4 py-3 text-sm font-bold text-white">{(totalDirectHrs + totalIndirectHrs).toLocaleString()}</td>
                          <td className="px-4 py-3 text-sm font-bold text-white">{usd(totalDirectLabor + totalIndirectLabor)}</td>
                          <td className="px-4 py-3 text-sm font-bold text-white">{usd(totalDirectLoaded + totalIndirectLoaded)}</td>
                        </tr>

                        {costPools.length === 0 && (
                          <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">No labor distribution data found.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
