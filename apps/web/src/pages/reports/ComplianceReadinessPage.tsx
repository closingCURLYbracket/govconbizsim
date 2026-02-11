import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { pct, downloadCSV } from "@/lib/reportUtils";

interface MetricRow { category: string; metric: string; score: number; status: "green" | "amber" | "red"; detail: string; }

const stColor = (s: string) => s === "green" ? "bg-emerald-900/50 text-emerald-300" : s === "amber" ? "bg-amber-900/50 text-amber-300" : "bg-red-900/50 text-red-300";
const stText = (s: string) => s === "green" ? "text-emerald-400" : s === "amber" ? "text-amber-400" : "text-red-400";
const toStatus = (score: number): "green" | "amber" | "red" => score >= 80 ? "green" : score >= 60 ? "amber" : "red";
const stBg = (s: string) => s === "green" ? "bg-emerald-600" : s === "amber" ? "bg-amber-600" : "bg-red-600";

export default function ComplianceReadinessPage() {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<MetricRow[]>([]);

  useEffect(() => { loadAll(); }, []);

  async function loadAll() {
    setLoading(true);
    try {
      const results = await Promise.all([loadTimesheets(), loadRates(), loadFloorChecks(), loadExpenses()]);
      setMetrics(results.flat());
    } catch (err) { console.error("Error loading compliance:", err); }
    finally { setLoading(false); }
  }

  async function loadTimesheets(): Promise<MetricRow[]> {
    const { data, error } = await supabase.from("timesheet").select("timesheet_id, status");
    if (error) throw error;
    const rows = data ?? [], total = rows.length;
    const approved = rows.filter((t) => ["Approved", "Certified", "Locked"].includes(t.status)).length;
    const score = total > 0 ? (approved / total) * 100 : 0;
    return [{ category: "Timekeeping", metric: "Timesheets Approved / Certified", score, status: toStatus(score), detail: `${approved} of ${total} timesheets approved` }];
  }

  async function loadRates(): Promise<MetricRow[]> {
    const { data, error } = await supabase.from("indirect_rates").select("rate_id, final_rate, provisional_rate");
    if (error) throw error;
    const rows = data ?? [], total = rows.length;
    const wFinal = rows.filter((r) => r.final_rate != null).length;
    const wProv = rows.filter((r) => r.provisional_rate != null).length;
    const fs = total > 0 ? (wFinal / total) * 100 : 0, ps = total > 0 ? (wProv / total) * 100 : 0;
    return [
      { category: "Indirect Rates", metric: "Final Rate Established", score: fs, status: toStatus(fs), detail: `${wFinal} of ${total} rates finalized` },
      { category: "Indirect Rates", metric: "Provisional Rate Set", score: ps, status: toStatus(ps), detail: `${wProv} of ${total} rates have provisional` },
    ];
  }

  async function loadFloorChecks(): Promise<MetricRow[]> {
    const { data, error } = await supabase.from("floor_check").select("check_id, present, charge_code_verified").order("check_date", { ascending: false }).limit(200);
    if (error && error.code !== "PGRST116") throw error;
    const rows = data ?? [], total = rows.length;
    const present = rows.filter((r) => r.present).length, verified = rows.filter((r) => r.charge_code_verified).length;
    const ps = total > 0 ? (present / total) * 100 : 0, vs = total > 0 ? (verified / total) * 100 : 0;
    return [
      { category: "Floor Checks", metric: "Presence Confirmed", score: ps, status: toStatus(ps), detail: `${present} of ${total} checks confirmed` },
      { category: "Floor Checks", metric: "Charge Code Verified", score: vs, status: toStatus(vs), detail: `${verified} of ${total} checks verified` },
    ];
  }

  async function loadExpenses(): Promise<MetricRow[]> {
    const { data, error } = await supabase.from("expense_line").select("line_id, receipt_attached, allowable_flag");
    if (error) throw error;
    const rows = data ?? [], total = rows.length;
    const wr = rows.filter((r) => r.receipt_attached).length, wa = rows.filter((r) => r.allowable_flag).length;
    const rs = total > 0 ? (wr / total) * 100 : 0, as2 = total > 0 ? (wa / total) * 100 : 0;
    return [
      { category: "Expenses", metric: "Receipt Attached", score: rs, status: toStatus(rs), detail: `${wr} of ${total} lines have receipts` },
      { category: "Expenses", metric: "Marked Allowable", score: as2, status: toStatus(as2), detail: `${wa} of ${total} lines flagged allowable` },
    ];
  }

  const overall = metrics.length > 0 ? metrics.reduce((s, m) => s + m.score, 0) / metrics.length : 0;
  const overallSt = toStatus(overall);
  const critical = metrics.filter((m) => m.status === "red").length;
  const warnings = metrics.filter((m) => m.status === "amber").length;
  const exportCSV = () => downloadCSV("compliance_readiness.csv", ["Category", "Metric", "Score %", "Status", "Detail"], metrics.map((m) => [m.category, m.metric, m.score.toFixed(1), m.status, m.detail]));

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6 text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">Reports</Link>
          <span className="mx-2">/</span><span className="text-gray-100">R028 Compliance Readiness</span>
        </div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold">Compliance Readiness Report</h1>
          <button onClick={exportCSV} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded transition-colors">Export CSV</button>
        </div>

        {loading && <div className="text-center py-12 text-gray-400">Assessing compliance...</div>}

        {!loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
                <div className="text-sm text-gray-400">Overall Readiness Score</div>
                <div className={`text-3xl font-bold mt-2 ${stText(overallSt)}`}>{pct(overall)}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
                <div className="text-sm text-gray-400">Critical Items</div>
                <div className={`text-3xl font-bold mt-2 ${critical > 0 ? "text-red-400" : "text-emerald-400"}`}>{critical}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
                <div className="text-sm text-gray-400">Warnings</div>
                <div className={`text-3xl font-bold mt-2 ${warnings > 0 ? "text-amber-400" : "text-emerald-400"}`}>{warnings}</div>
              </div>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800"><h2 className="text-lg font-semibold">Compliance Scorecard</h2></div>
              <table className="w-full">
                <thead className="bg-gray-800/50 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Category</th>
                    <th className="text-left px-4 py-3">Metric</th>
                    <th className="text-right px-4 py-3">Score</th>
                    <th className="text-center px-4 py-3">Status</th>
                    <th className="text-left px-4 py-3">Detail</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-gray-800">
                  {metrics.map((m, i) => (
                    <tr key={i} className="hover:bg-gray-800/50">
                      <td className="px-4 py-3 font-medium text-white">{m.category}</td>
                      <td className="px-4 py-3 text-gray-300">{m.metric}</td>
                      <td className="px-4 py-3 text-right font-semibold">{pct(m.score)}</td>
                      <td className="px-4 py-3 text-center"><span className={`px-2 py-1 rounded text-xs font-medium ${stColor(m.status)}`}>{m.status.toUpperCase()}</span></td>
                      <td className="px-4 py-3 text-gray-400">{m.detail}</td>
                    </tr>
                  ))}
                  {metrics.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No compliance data available.</td></tr>}
                </tbody>
              </table>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Readiness by Category</h3>
              <div className="space-y-4">
                {Array.from(new Set(metrics.map((m) => m.category))).map((cat) => {
                  const cm = metrics.filter((m) => m.category === cat);
                  const avg = cm.reduce((s, m) => s + m.score, 0) / cm.length;
                  const st = toStatus(avg);
                  return (
                    <div key={cat}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-gray-300">{cat}</span>
                        <span className={`font-semibold ${stText(st)}`}>{pct(avg)}</span>
                      </div>
                      <div className="h-2 bg-gray-800 rounded overflow-hidden">
                        <div className={`h-full rounded ${stBg(st)}`} style={{ width: `${Math.min(avg, 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
