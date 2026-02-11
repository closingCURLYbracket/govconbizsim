import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, pct, downloadCSV } from "@/lib/reportUtils";
import type { IcsPool, IndirectRate, SubmissionStatus } from "@/types/database";

type Tab = "ice" | "variance" | "allowability";
interface BuOption { unit_id: string; name: string }
interface PeriodOption { period_id: string; label: string }
interface CoaRow { account_id: string; account_number: string; name: string; type: string; is_allowable: boolean; is_active: boolean }

const STATUS_STYLE: Record<SubmissionStatus, string> = {
  Draft: "bg-gray-800 text-gray-400",
  Provisional: "bg-amber-900/30 text-amber-400",
  Final: "bg-emerald-900/30 text-emerald-400",
  Audited: "bg-blue-900/30 text-blue-400",
};

function badge(label: string, ok: boolean, yes = "bg-emerald-900/30 text-emerald-400", no = "bg-red-900/30 text-red-400") {
  return <span className={`px-2 py-1 rounded text-xs ${ok ? yes : no}`}>{label}</span>;
}

function statusBadge(s: SubmissionStatus) {
  return <span className={`px-2 py-1 rounded text-xs ${STATUS_STYLE[s] ?? STATUS_STYLE.Draft}`}>{s}</span>;
}

function BuSelect({ bus, value, onChange }: { bus: BuOption[]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-300 mb-1">Business Unit</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="input-field">
        {bus.map((b) => <option key={b.unit_id} value={b.unit_id}>{b.name}</option>)}
      </select>
    </div>
  );
}

export default function IndirectRateReportsPage() {
  const [activeTab, setActiveTab] = useState<Tab>("ice");
  const [loading, setLoading] = useState(false);
  const [bus, setBus] = useState<BuOption[]>([]);
  const [selectedBu, setSelectedBu] = useState("");
  const [fiscalYear, setFiscalYear] = useState(new Date().getFullYear());
  const [icePools, setIcePools] = useState<IcsPool[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState("");
  const [rates, setRates] = useState<IndirectRate[]>([]);
  const [accounts, setAccounts] = useState<CoaRow[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("business_unit").select("unit_id, name").eq("is_deleted", false).order("name");
      if (data && data.length > 0) { setBus(data); setSelectedBu(data[0].unit_id); }
    })();
  }, []);

  useEffect(() => {
    if (activeTab !== "variance") return;
    (async () => {
      const { data } = await supabase.from("period").select("period_id, fiscal_year, fiscal_period, period_type")
        .order("fiscal_year", { ascending: false }).order("fiscal_period", { ascending: false });
      if (data && data.length > 0) {
        const opts = data.map((p: any) => ({ period_id: p.period_id, label: `FY${p.fiscal_year} P${p.fiscal_period} (${p.period_type})` }));
        setPeriods(opts);
        if (!selectedPeriod) setSelectedPeriod(opts[0].period_id);
      }
    })();
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "ice" || !selectedBu) return;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase.from("ics_pool").select("*").eq("unit_id", selectedBu).eq("fiscal_year", fiscalYear).order("pool_type");
      if (!error && data) setIcePools(data as IcsPool[]);
      setLoading(false);
    })();
  }, [activeTab, selectedBu, fiscalYear]);

  useEffect(() => {
    if (activeTab !== "variance" || !selectedBu || !selectedPeriod) return;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase.from("indirect_rate").select("*").eq("unit_id", selectedBu).eq("period_id", selectedPeriod).order("rate_type");
      if (!error && data) setRates(data as IndirectRate[]);
      setLoading(false);
    })();
  }, [activeTab, selectedBu, selectedPeriod]);

  useEffect(() => {
    if (activeTab !== "allowability" || !selectedBu) return;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase.from("chart_of_account").select("account_id, account_number, name, type, is_allowable, is_active").eq("unit_id", selectedBu).order("account_number");
      if (!error && data) setAccounts(data as CoaRow[]);
      setLoading(false);
    })();
  }, [activeTab, selectedBu]);

  const totalBase = icePools.reduce((s, p) => s + p.base_amount, 0);
  const totalPool = icePools.reduce((s, p) => s + p.pool_amount, 0);
  const weightedAvgRate = totalBase > 0 ? (totalPool / totalBase) * 100 : 0;
  const allowableCount = accounts.filter((a) => a.is_allowable).length;
  const unallowableCount = accounts.filter((a) => !a.is_allowable).length;

  const exportVarianceCSV = () => {
    const headers = ["Rate Type", "Base Type", "Provisional", "Target", "Actual", "Final", "Variance", "Status"];
    const rows = rates.map((r) => [
      r.rate_type, r.base_type, r.provisional_rate ?? "", r.target_rate ?? "",
      r.actual_rate ?? "", r.final_rate ?? "",
      r.actual_rate != null && r.provisional_rate != null ? r.actual_rate - r.provisional_rate : "",
      r.submission_status,
    ]);
    downloadCSV("rate_variance_R008.csv", headers, rows);
  };

  const exportAllowabilityCSV = () => {
    const headers = ["Account #", "Name", "Type", "Allowable", "Active"];
    const rows = accounts.map((a) => [a.account_number, a.name, a.type, a.is_allowable ? "Yes" : "No", a.is_active ? "Yes" : "No"]);
    downloadCSV("allowability_R009.csv", headers, rows);
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "ice", label: "ICE Schedules (R007)" },
    { key: "variance", label: "Rate Variance (R008)" },
    { key: "allowability", label: "Allowability (R009)" },
  ];

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6 text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">Reports</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-100">Indirect Rates</span>
        </div>
        <h1 className="text-3xl font-bold mb-6">Indirect Rate Reports</h1>

        <div className="flex gap-2 mb-6 border-b border-gray-800">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setActiveTab(t.key)}
              className={`px-4 py-2 font-medium transition-colors ${activeTab === t.key ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>
              {t.label}
            </button>
          ))}
        </div>

        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}

        {/* ICE Schedules (R007) */}
        {activeTab === "ice" && !loading && (
          <div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
              <div className="flex gap-4 items-end flex-wrap">
                <BuSelect bus={bus} value={selectedBu} onChange={setSelectedBu} />
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Fiscal Year</label>
                  <input type="number" value={fiscalYear} onChange={(e) => setFiscalYear(Number(e.target.value))} className="input-field w-28" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Total Base</div>
                <div className="text-2xl font-bold mt-1">{usd(totalBase)}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Total Pool</div>
                <div className="text-2xl font-bold mt-1">{usd(totalPool)}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Weighted Avg Rate</div>
                <div className="text-2xl font-bold mt-1">{pct(weightedAvgRate)}</div>
              </div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-800 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Pool Type</th>
                    <th className="text-left px-4 py-3">Base Description</th>
                    <th className="text-right px-4 py-3">Base Amount</th>
                    <th className="text-right px-4 py-3">Pool Amount</th>
                    <th className="text-right px-4 py-3">Provisional</th>
                    <th className="text-right px-4 py-3">Claimed</th>
                    <th className="text-right px-4 py-3">Final</th>
                    <th className="text-left px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {icePools.length === 0 && (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-500">No ICE pool data for this BU / year.</td></tr>
                  )}
                  {icePools.map((p) => (
                    <tr key={p.pool_id} className="border-t border-gray-800 hover:bg-gray-800/50">
                      <td className="px-4 py-3">{p.pool_type.replace(/_/g, " ")}</td>
                      <td className="px-4 py-3 text-gray-400">{p.base_description || "\u2014"}</td>
                      <td className="px-4 py-3 text-right">{usd(p.base_amount)}</td>
                      <td className="px-4 py-3 text-right">{usd(p.pool_amount)}</td>
                      <td className="px-4 py-3 text-right">{pct(p.provisional_rate)}</td>
                      <td className="px-4 py-3 text-right">{pct(p.claimed_rate)}</td>
                      <td className="px-4 py-3 text-right">{pct(p.final_rate)}</td>
                      <td className="px-4 py-3">{statusBadge(p.submission_status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Rate Variance (R008) */}
        {activeTab === "variance" && !loading && (
          <div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
              <div className="flex gap-4 items-end flex-wrap">
                <BuSelect bus={bus} value={selectedBu} onChange={setSelectedBu} />
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Period</label>
                  <select value={selectedPeriod} onChange={(e) => setSelectedPeriod(e.target.value)} className="input-field">
                    {periods.map((p) => <option key={p.period_id} value={p.period_id}>{p.label}</option>)}
                  </select>
                </div>
                <button onClick={exportVarianceCSV} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded transition-colors">
                  Export CSV
                </button>
              </div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-800 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Rate Type</th>
                    <th className="text-left px-4 py-3">Base Type</th>
                    <th className="text-right px-4 py-3">Provisional</th>
                    <th className="text-right px-4 py-3">Target</th>
                    <th className="text-right px-4 py-3">Actual</th>
                    <th className="text-right px-4 py-3">Final</th>
                    <th className="text-right px-4 py-3">Variance</th>
                    <th className="text-left px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {rates.length === 0 && (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-500">No rate data for this BU / period.</td></tr>
                  )}
                  {rates.map((r) => {
                    const v = r.actual_rate != null && r.provisional_rate != null ? r.actual_rate - r.provisional_rate : null;
                    const over = v != null && r.target_rate != null && r.actual_rate != null ? r.actual_rate > r.target_rate : false;
                    const vc = v == null ? "text-gray-400" : over ? "text-red-400" : "text-green-400";
                    return (
                      <tr key={r.rate_id} className="border-t border-gray-800 hover:bg-gray-800/50">
                        <td className="px-4 py-3">{r.rate_type.replace(/_/g, " ")}</td>
                        <td className="px-4 py-3 text-gray-400">{r.base_type.replace(/_/g, " ")}</td>
                        <td className="px-4 py-3 text-right">{pct(r.provisional_rate)}</td>
                        <td className="px-4 py-3 text-right">{pct(r.target_rate)}</td>
                        <td className="px-4 py-3 text-right">{pct(r.actual_rate)}</td>
                        <td className="px-4 py-3 text-right">{pct(r.final_rate)}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${vc}`}>
                          {v != null ? `${v >= 0 ? "+" : ""}${v.toFixed(1)}%` : "\u2014"}
                        </td>
                        <td className="px-4 py-3">{statusBadge(r.submission_status)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Allowability (R009) */}
        {activeTab === "allowability" && !loading && (
          <div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
              <div className="flex gap-4 items-end flex-wrap">
                <BuSelect bus={bus} value={selectedBu} onChange={setSelectedBu} />
                <button onClick={exportAllowabilityCSV} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded transition-colors">
                  Export CSV
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Allowable Accounts</div>
                <div className="text-2xl font-bold mt-1 text-green-400">{allowableCount}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <div className="text-sm text-gray-400">Unallowable Accounts</div>
                <div className="text-2xl font-bold mt-1 text-red-400">{unallowableCount}</div>
              </div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-800 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Account #</th>
                    <th className="text-left px-4 py-3">Name</th>
                    <th className="text-left px-4 py-3">Type</th>
                    <th className="text-left px-4 py-3">Allowable</th>
                    <th className="text-left px-4 py-3">Active</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {accounts.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No chart of account data for this BU.</td></tr>
                  )}
                  {accounts.map((a) => (
                    <tr key={a.account_id} className="border-t border-gray-800 hover:bg-gray-800/50">
                      <td className="px-4 py-3 font-mono">{a.account_number}</td>
                      <td className="px-4 py-3">{a.name}</td>
                      <td className="px-4 py-3 text-gray-400">{a.type}</td>
                      <td className="px-4 py-3">{badge(a.is_allowable ? "Yes" : "No", a.is_allowable)}</td>
                      <td className="px-4 py-3">{badge(a.is_active ? "Active" : "Inactive", a.is_active, "bg-emerald-900/30 text-emerald-400", "bg-gray-800 text-gray-500")}</td>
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
