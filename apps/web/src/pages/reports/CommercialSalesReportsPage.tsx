import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, pct, downloadCSV } from "@/lib/reportUtils";

type Tab = "pipeline" | "win-loss" | "concentration";

interface PipelineRow {
  contract_id: string;
  name: string;
  customer_name: string;
  status: string;
  total_value: number;
  win_probability: number;
  weighted_value: number;
}

interface WinLossRow {
  status: string;
  count: number;
  total_value: number;
}

interface ConcentrationRow {
  customer_name: string;
  revenue: number;
  pct_of_total: number;
}

export default function CommercialSalesReportsPage() {
  const [tab, setTab] = useState<Tab>("pipeline");
  const [loading, setLoading] = useState(false);
  const [pipelineData, setPipelineData] = useState<PipelineRow[]>([]);
  const [winLossData, setWinLossData] = useState<WinLossRow[]>([]);
  const [concentrationData, setConcentrationData] = useState<ConcentrationRow[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "win-loss" || t === "concentration") setTab(t);
  }, []);

  useEffect(() => {
    if (tab === "pipeline") loadPipeline();
    else if (tab === "win-loss") loadWinLoss();
    else loadConcentration();
  }, [tab]);

  async function loadPipeline() {
    setLoading(true);
    const { data, error } = await supabase
      .from("contract")
      .select("contract_id, name, customer_name, status, total_value, win_probability")
      .eq("is_deleted", false)
      .in("status", ["Pursuit", "Proposal", "Submitted"]);
    if (error) { console.error(error); setLoading(false); return; }
    setPipelineData(
      (data as any[])?.map((c) => ({
        contract_id: c.contract_id,
        name: c.name,
        customer_name: c.customer_name || "Unknown",
        status: c.status,
        total_value: c.total_value || 0,
        win_probability: c.win_probability || 0,
        weighted_value: (c.total_value || 0) * ((c.win_probability || 0) / 100),
      })).sort((a: PipelineRow, b: PipelineRow) => b.weighted_value - a.weighted_value) || []
    );
    setLoading(false);
  }

  async function loadWinLoss() {
    setLoading(true);
    const { data, error } = await supabase
      .from("contract")
      .select("status, total_value")
      .eq("is_deleted", false)
      .in("status", ["Awarded", "Active", "Lost", "Completed"]);
    if (error) { console.error(error); setLoading(false); return; }
    const map = new Map<string, { count: number; value: number }>();
    (data as any[])?.forEach((c) => {
      const s = c.status;
      if (!map.has(s)) map.set(s, { count: 0, value: 0 });
      const entry = map.get(s)!;
      entry.count += 1;
      entry.value += c.total_value || 0;
    });
    setWinLossData(
      Array.from(map.entries())
        .map(([status, v]) => ({ status, count: v.count, total_value: v.value }))
        .sort((a, b) => b.total_value - a.total_value)
    );
    setLoading(false);
  }

  async function loadConcentration() {
    setLoading(true);
    const { data, error } = await supabase
      .from("billing_event")
      .select("amount, contract:contract!contract_id(customer_name)")
      .in("status", ["Submitted", "Paid", "Partial"]);
    if (error) { console.error(error); setLoading(false); return; }
    const map = new Map<string, number>();
    (data as any[])?.forEach((r) => {
      const name = r.contract?.customer_name || "Unknown";
      map.set(name, (map.get(name) || 0) + (r.amount || 0));
    });
    const total = Array.from(map.values()).reduce((s, v) => s + v, 0);
    setConcentrationData(
      Array.from(map.entries())
        .map(([customer_name, revenue]) => ({
          customer_name,
          revenue,
          pct_of_total: total > 0 ? (revenue / total) * 100 : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue)
    );
    setLoading(false);
  }

  const totalPipelineVal = pipelineData.reduce((s, r) => s + r.total_value, 0);
  const totalWeighted = pipelineData.reduce((s, r) => s + r.weighted_value, 0);
  const won = winLossData.filter((r) => r.status === "Awarded" || r.status === "Active" || r.status === "Completed");
  const lost = winLossData.filter((r) => r.status === "Lost");
  const wonCount = won.reduce((s, r) => s + r.count, 0);
  const lostCount = lost.reduce((s, r) => s + r.count, 0);
  const winRate = wonCount + lostCount > 0 ? (wonCount / (wonCount + lostCount)) * 100 : 0;
  const topClientRev = concentrationData.length > 0 ? concentrationData[0].pct_of_total : 0;

  const tabs: { key: Tab; label: string }[] = [
    { key: "pipeline", label: "Pipeline (R116)" },
    { key: "win-loss", label: "Win/Loss (R117)" },
    { key: "concentration", label: "Concentration (R118)" },
  ];

  function statusColor(s: string) {
    if (s === "Pursuit") return "bg-gray-500/10 text-gray-400 border-gray-500/20";
    if (s === "Proposal") return "bg-amber-500/10 text-amber-400 border-amber-500/20";
    if (s === "Submitted") return "bg-purple-500/10 text-purple-400 border-purple-500/20";
    return "bg-gray-500/10 text-gray-400 border-gray-500/20";
  }

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="text-sm text-gray-400">
          <Link to="/reports/commercial" className="hover:text-teal-400">Commercial Reports</Link>
          <span className="mx-2">/</span><span className="text-gray-200">Sales &amp; Pipeline</span>
        </div>
        <div>
          <h1 className="text-3xl font-bold text-white">Sales &amp; Pipeline Reports</h1>
          <p className="text-gray-400 mt-1">Pipeline opportunities, win/loss analysis, and client concentration</p>
        </div>
        <div className="flex gap-2 border-b border-gray-800">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`px-4 py-2 font-medium transition-colors ${tab === t.key ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>{t.label}</button>
          ))}
        </div>
        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}

        {tab === "pipeline" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Pipeline Count</div><div className="text-3xl font-bold text-white mt-2">{pipelineData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Pipeline Value</div><div className="text-3xl font-bold text-white mt-2">{usd(totalPipelineVal)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Weighted Value</div><div className="text-3xl font-bold text-teal-400 mt-2">{usd(totalWeighted)}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Pipeline Opportunities</h2>
                <button onClick={() => downloadCSV("pipeline.csv", ["Name", "Customer", "Status", "Value", "Win Prob %", "Weighted Value"], pipelineData.map((r) => [r.name, r.customer_name, r.status, r.total_value, r.win_probability, r.weighted_value.toFixed(0)]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Customer</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Value</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Win Prob</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Weighted</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {pipelineData.map((r) => (
                      <tr key={r.contract_id} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-300">{r.customer_name}</td>
                        <td className="px-4 py-3 text-sm"><span className={`px-2 py-1 text-xs font-medium border rounded ${statusColor(r.status)}`}>{r.status}</span></td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.total_value)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{pct(r.win_probability)}</td>
                        <td className="px-4 py-3 text-sm text-teal-400 text-right font-semibold">{usd(r.weighted_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "win-loss" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Win Rate</div><div className={`text-3xl font-bold mt-2 ${winRate >= 50 ? "text-emerald-400" : "text-amber-400"}`}>{pct(winRate)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Won</div><div className="text-3xl font-bold text-emerald-400 mt-2">{wonCount}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Lost</div><div className="text-3xl font-bold text-red-400 mt-2">{lostCount}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Win/Loss by Status</h2>
                <button onClick={() => downloadCSV("win-loss.csv", ["Status", "Count", "Total Value"], winLossData.map((r) => [r.status, r.count, r.total_value]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Count</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Total Value</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {winLossData.map((r) => (
                      <tr key={r.status} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.status}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.count}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.total_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "concentration" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Clients</div><div className="text-3xl font-bold text-white mt-2">{concentrationData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Revenue</div><div className="text-3xl font-bold text-white mt-2">{usd(concentrationData.reduce((s, r) => s + r.revenue, 0))}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Top Client %</div><div className={`text-3xl font-bold mt-2 ${topClientRev > 40 ? "text-red-400" : topClientRev > 25 ? "text-amber-400" : "text-emerald-400"}`}>{pct(topClientRev)}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Revenue Concentration by Client</h2>
                <button onClick={() => downloadCSV("concentration.csv", ["Client", "Revenue", "% of Total"], concentrationData.map((r) => [r.customer_name, r.revenue, r.pct_of_total.toFixed(1)]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Client</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Revenue</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">% of Total</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Concentration</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {concentrationData.map((r) => (
                      <tr key={r.customer_name} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.customer_name}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.revenue)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{pct(r.pct_of_total)}</td>
                        <td className="px-4 py-3"><div className="w-full h-2 bg-gray-800 rounded overflow-hidden"><div className="h-full bg-teal-600 rounded" style={{ width: `${Math.min(r.pct_of_total, 100)}%` }} /></div></td>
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
