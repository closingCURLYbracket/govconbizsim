import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, pct, downloadCSV } from "@/lib/reportUtils";

type Tab = "By Account" | "By Contract" | "By Cost Pool";
interface BU { unit_id: string; name: string; }
interface Period { period_id: string; name: string; start_date: string; end_date: string; }
interface AccountRow { account_id: string; account_number: string; name: string; budget: number; actual: number; variance: number; variance_pct: number; }
interface ContractRow { project_id: string; project_name: string; contract_name: string; budget: number; actual_cost: number; variance: number; variance_pct: number; }
interface CostPoolRow { cost_pool: string; hours: number; labor_dollars: number; loaded_dollars: number; }

const vc = (v: number) => v >= 0 ? "text-emerald-400" : v >= -10 ? "text-amber-400" : "text-red-400";
const Card = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
    <div className="text-sm text-gray-400">{label}</div>
    <div className="text-2xl font-bold mt-1">{children}</div>
  </div>
);
const TH = ({ children, right }: { children: React.ReactNode; right?: boolean }) => (
  <th className={`${right ? "text-right" : "text-left"} px-4 py-3`}>{children}</th>
);

export default function BudgetVariancePage() {
  const [tab, setTab] = useState<Tab>("By Account");
  const [loading, setLoading] = useState(false);
  const [units, setUnits] = useState<BU[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [unit, setUnit] = useState("");
  const [period, setPeriod] = useState("");
  const [acctRows, setAcctRows] = useState<AccountRow[]>([]);
  const [ctRows, setCtRows] = useState<ContractRow[]>([]);
  const [poolRows, setPoolRows] = useState<CostPoolRow[]>([]);

  useEffect(() => {
    Promise.all([
      supabase.from("business_unit").select("unit_id, name").eq("is_deleted", false).order("name"),
      supabase.from("period").select("period_id, name, start_date, end_date").order("start_date", { ascending: false }),
    ]).then(([u, p]) => {
      if (u.data) { setUnits(u.data); if (u.data.length) setUnit(u.data[0].unit_id); }
      if (p.data) { setPeriods(p.data as Period[]); if (p.data.length) setPeriod(p.data[0].period_id); }
    });
  }, []);

  useEffect(() => {
    if (!unit) return;
    if (tab === "By Account") loadAccounts();
    else if (tab === "By Contract") loadContracts();
    else loadPools();
  }, [tab, unit, period]);

  async function loadAccounts() {
    setLoading(true);
    try {
      let q = supabase.from("financials").select("financial_id, budget_amount, actual_amount, account:chart_of_accounts!account_id(account_id, account_number, name)").eq("unit_id", unit);
      if (period) q = q.eq("period_id", period);
      const { data, error } = await q;
      if (error) throw error;
      const map = new Map<string, AccountRow>();
      (data ?? []).forEach((f: any) => {
        if (!f.account) return;
        const k = f.account.account_id;
        if (!map.has(k)) map.set(k, { account_id: k, account_number: f.account.account_number, name: f.account.name, budget: 0, actual: 0, variance: 0, variance_pct: 0 });
        const r = map.get(k)!; r.budget += f.budget_amount || 0; r.actual += f.actual_amount || 0;
      });
      setAcctRows(Array.from(map.values()).map((r) => ({ ...r, variance: r.budget - r.actual, variance_pct: r.budget ? ((r.budget - r.actual) / Math.abs(r.budget)) * 100 : 0 })).sort((a, b) => a.account_number.localeCompare(b.account_number)));
    } catch (e) { console.error(e); } finally { setLoading(false); }
  }

  async function loadContracts() {
    setLoading(true);
    try {
      const { data, error } = await supabase.from("project").select("project_id, name, budget, actual_cost, contract:contract!contract_id(name)").eq("unit_id", unit);
      if (error) throw error;
      setCtRows((data ?? []).map((p: any) => {
        const b = p.budget || 0, a = p.actual_cost || 0, v = b - a;
        return { project_id: p.project_id, project_name: p.name, contract_name: p.contract?.name ?? "Internal", budget: b, actual_cost: a, variance: v, variance_pct: b ? (v / Math.abs(b)) * 100 : 0 };
      }).sort((a: ContractRow, b: ContractRow) => a.variance - b.variance));
    } catch (e) { console.error(e); } finally { setLoading(false); }
  }

  async function loadPools() {
    setLoading(true);
    try {
      let q = supabase.from("labor_distribution").select("cost_pool, hours, labor_dollars, loaded_dollars, person:person!person_id(role:role!role_id(department:department!department_id(unit_id)))");
      if (period) q = q.eq("period_id", period);
      const { data, error } = await q;
      if (error) throw error;
      const map = new Map<string, CostPoolRow>();
      (data ?? []).forEach((d: any) => {
        if (unit && d.person?.role?.department?.unit_id !== unit) return;
        const p = d.cost_pool || "Unknown";
        if (!map.has(p)) map.set(p, { cost_pool: p, hours: 0, labor_dollars: 0, loaded_dollars: 0 });
        const r = map.get(p)!; r.hours += d.hours || 0; r.labor_dollars += d.labor_dollars || 0; r.loaded_dollars += d.loaded_dollars || 0;
      });
      setPoolRows(Array.from(map.values()).sort((a, b) => b.loaded_dollars - a.loaded_dollars));
    } catch (e) { console.error(e); } finally { setLoading(false); }
  }

  const aTotB = acctRows.reduce((s, r) => s + r.budget, 0), aTotA = acctRows.reduce((s, r) => s + r.actual, 0), aTotV = aTotB - aTotA;
  const cTotB = ctRows.reduce((s, r) => s + r.budget, 0), cTotA = ctRows.reduce((s, r) => s + r.actual_cost, 0), cTotV = cTotB - cTotA;
  const pTotH = poolRows.reduce((s, r) => s + r.hours, 0), pTotL = poolRows.reduce((s, r) => s + r.loaded_dollars, 0);

  const expAcct = () => downloadCSV("budget_variance_account.csv", ["Account #", "Name", "Budget", "Actual", "Variance", "Var %"], acctRows.map((r) => [r.account_number, r.name, r.budget, r.actual, r.variance, r.variance_pct.toFixed(1)]));
  const expCt = () => downloadCSV("budget_variance_contract.csv", ["Project", "Contract", "Budget", "Actual", "Variance", "Var %"], ctRows.map((r) => [r.project_name, r.contract_name, r.budget, r.actual_cost, r.variance, r.variance_pct.toFixed(1)]));
  const expPool = () => downloadCSV("budget_variance_pool.csv", ["Cost Pool", "Hours", "Labor $", "Loaded $"], poolRows.map((r) => [r.cost_pool.replace(/_/g, " "), r.hours, r.labor_dollars, r.loaded_dollars]));

  const tabs: Tab[] = ["By Account", "By Contract", "By Cost Pool"];

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6 text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">Reports</Link>
          <span className="mx-2">/</span><span className="text-gray-100">R026 Budget vs Actual</span>
        </div>
        <h1 className="text-3xl font-bold mb-6">Budget vs Actual Report</h1>

        {/* Filters */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Business Unit</label>
              <select value={unit} onChange={(e) => setUnit(e.target.value)} className="input-field w-full">
                {units.map((u) => <option key={u.unit_id} value={u.unit_id}>{u.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Period</label>
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="input-field w-full">
                <option value="">All Periods</option>
                {periods.map((p) => <option key={p.period_id} value={p.period_id}>{p.name} ({p.start_date} - {p.end_date})</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="flex gap-2 mb-6 border-b border-gray-800">
          {tabs.map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 font-medium transition-colors ${tab === t ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>{t}</button>
          ))}
        </div>

        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}

        {/* By Account */}
        {tab === "By Account" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card label="Total Budget">{usd(aTotB)}</Card>
              <Card label="Total Actual">{usd(aTotA)}</Card>
              <Card label="Total Variance"><span className={vc(aTotV)}>{usd(aTotV)}</span></Card>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold">Variance by Account</h2>
                <button onClick={expAcct} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50 text-sm"><tr><TH>Account #</TH><TH>Name</TH><TH right>Budget</TH><TH right>Actual</TH><TH right>Variance</TH><TH right>Var %</TH></tr></thead>
                  <tbody className="text-sm divide-y divide-gray-800">
                    {acctRows.map((r) => (
                      <tr key={r.account_id} className="hover:bg-gray-800/50">
                        <td className="px-4 py-3 text-gray-300 font-mono">{r.account_number}</td>
                        <td className="px-4 py-3 text-white">{r.name}</td>
                        <td className="px-4 py-3 text-right">{usd(r.budget)}</td>
                        <td className="px-4 py-3 text-right">{usd(r.actual)}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${vc(r.variance)}`}>{usd(r.variance)}</td>
                        <td className={`px-4 py-3 text-right ${vc(r.variance_pct)}`}>{pct(r.variance_pct)}</td>
                      </tr>))}
                    {acctRows.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">No financial data found.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* By Contract */}
        {tab === "By Contract" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card label="Total Project Budget">{usd(cTotB)}</Card>
              <Card label="Total Actual Cost">{usd(cTotA)}</Card>
              <Card label="Total Variance"><span className={vc(cTotV)}>{usd(cTotV)}</span></Card>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold">Variance by Project / Contract</h2>
                <button onClick={expCt} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50 text-sm"><tr><TH>Project</TH><TH>Contract</TH><TH right>Budget</TH><TH right>Actual</TH><TH right>Variance</TH><TH right>Var %</TH></tr></thead>
                  <tbody className="text-sm divide-y divide-gray-800">
                    {ctRows.map((r) => (
                      <tr key={r.project_id} className="hover:bg-gray-800/50">
                        <td className="px-4 py-3 text-white">{r.project_name}</td>
                        <td className="px-4 py-3 text-gray-400">{r.contract_name}</td>
                        <td className="px-4 py-3 text-right">{usd(r.budget)}</td>
                        <td className="px-4 py-3 text-right">{usd(r.actual_cost)}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${vc(r.variance)}`}>{usd(r.variance)}</td>
                        <td className={`px-4 py-3 text-right ${vc(r.variance_pct)}`}>{pct(r.variance_pct)}</td>
                      </tr>))}
                    {ctRows.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">No project data found.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* By Cost Pool */}
        {tab === "By Cost Pool" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card label="Total Hours">{pTotH.toFixed(0)}</Card>
              <Card label="Total Loaded Cost">{usd(pTotL)}</Card>
              <Card label="Cost Pools">{poolRows.length}</Card>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Cost Pool Distribution</h3>
              <div className="space-y-3">
                {poolRows.map((r) => {
                  const w = pTotL > 0 ? (r.loaded_dollars / pTotL) * 100 : 0;
                  return (
                    <div key={r.cost_pool}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-gray-300">{r.cost_pool.replace(/_/g, " ")}</span>
                        <span className="text-gray-400">{usd(r.loaded_dollars)} ({pct(w)})</span>
                      </div>
                      <div className="h-2 bg-gray-800 rounded overflow-hidden">
                        <div className="h-full bg-teal-600 rounded" style={{ width: `${w}%` }} />
                      </div>
                    </div>);
                })}
              </div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold">Cost Pool Detail</h2>
                <button onClick={expPool} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50 text-sm"><tr><TH>Cost Pool</TH><TH right>Hours</TH><TH right>Labor $</TH><TH right>Loaded $</TH><TH right>% of Total</TH></tr></thead>
                  <tbody className="text-sm divide-y divide-gray-800">
                    {poolRows.map((r) => (
                      <tr key={r.cost_pool} className="hover:bg-gray-800/50">
                        <td className="px-4 py-3 text-white">{r.cost_pool.replace(/_/g, " ")}</td>
                        <td className="px-4 py-3 text-right text-gray-300">{r.hours.toFixed(1)}</td>
                        <td className="px-4 py-3 text-right">{usd(r.labor_dollars)}</td>
                        <td className="px-4 py-3 text-right">{usd(r.loaded_dollars)}</td>
                        <td className="px-4 py-3 text-right text-gray-400">{pct(pTotL > 0 ? (r.loaded_dollars / pTotL) * 100 : 0)}</td>
                      </tr>))}
                    {poolRows.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No labor distribution data found.</td></tr>}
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
