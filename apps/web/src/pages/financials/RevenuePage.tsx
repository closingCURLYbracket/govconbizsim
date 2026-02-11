import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { Contract, RevenueMethod, Period, BillingEvent } from "@/types/database";

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function pct(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${v.toFixed(1)}%`;
}

interface ContractRow extends Contract {
  business_unit?: { name: string };
}

export default function RevenuePage() {
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [billings, setBillings] = useState<BillingEvent[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState("");
  const [recognizing, setRecognizing] = useState(false);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [cRes, bRes, pRes] = await Promise.all([
      supabase.from("contract").select("*, business_unit:business_unit!unit_id(name)").eq("is_deleted", false).in("status", ["Active", "Awarded", "Closeout"]).order("name"),
      supabase.from("billing_event").select("*"),
      supabase.from("period").select("*").eq("period_type", "Month").in("status", ["Open", "Reopened"]).order("fiscal_year", { ascending: false }).order("fiscal_period", { ascending: false }),
    ]);
    if (cRes.data) setContracts(cRes.data as unknown as ContractRow[]);
    if (bRes.data) setBillings(bRes.data as BillingEvent[]);
    if (pRes.data) setPeriods(pRes.data as Period[]);
    setLoading(false);
  }

  // Calculate revenue by method for each contract
  const revenueData = useMemo(() => {
    return contracts.map((c) => {
      const contractBillings = billings.filter((b) => b.contract_id === c.contract_id);
      const totalBilled = contractBillings.reduce((s, b) => s + b.amount, 0);
      const paidBillings = contractBillings.filter((b) => b.status === "Paid" || b.status === "Partial");
      const totalPaid = paidBillings.reduce((s, b) => s + b.amount, 0);

      let revenueRecognized = 0;
      const totalValue = c.total_value ?? 0;
      const costToDate = c.backlog_value != null && c.funded_value != null ? c.funded_value - c.backlog_value : 0;
      // Estimate EAC as total_value (simplified)
      const eac = totalValue;
      const percentComplete = c.percent_complete ?? (eac > 0 ? (costToDate / eac) * 100 : 0);

      switch (c.revenue_method) {
        case "Time_and_Materials":
          revenueRecognized = totalBilled;
          break;
        case "POC":
          revenueRecognized = totalValue * (percentComplete / 100);
          break;
        case "Milestone":
          revenueRecognized = totalPaid;
          break;
        case "Completed_Contract":
          revenueRecognized = percentComplete >= 100 ? totalValue : 0;
          break;
        default:
          revenueRecognized = totalBilled;
      }

      const unbilledReceivables = Math.max(0, revenueRecognized - totalBilled);
      const deferredRevenue = Math.max(0, totalBilled - revenueRecognized);

      return {
        contract: c,
        totalValue,
        eac,
        costToDate,
        percentComplete,
        revenueRecognized,
        totalBilled,
        unbilledReceivables,
        deferredRevenue,
      };
    });
  }, [contracts, billings]);

  const totalRecognized = revenueData.reduce((s, r) => s + r.revenueRecognized, 0);
  const totalBilled = revenueData.reduce((s, r) => s + r.totalBilled, 0);
  const totalUnbilled = revenueData.reduce((s, r) => s + r.unbilledReceivables, 0);
  const totalDeferred = revenueData.reduce((s, r) => s + r.deferredRevenue, 0);

  async function recognizeRevenue() {
    if (!selectedPeriod) return;
    setRecognizing(true);
    setError("");

    // In a real system, this would create GL entries:
    // DR 1150 Unbilled AR / CR 4100 Revenue
    // or DR 4100 Revenue / CR 2150 Deferred Revenue
    // For the sim, we log it as complete
    await new Promise((r) => setTimeout(r, 1000));

    setRecognizing(false);
    alert(`Revenue recognized for ${revenueData.length} contracts in the selected period. GL entries would be posted to accounts 1150 (Unbilled), 2150 (Deferred), and 4100 (Revenue).`);
  }

  function methodLabel(m: RevenueMethod | null): string {
    if (!m) return "—";
    return m.replace(/_/g, " ");
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/financials" className="text-gray-500 hover:text-gray-300 text-sm">Financials</Link>
        <span className="text-gray-600">/</span>
        <h1 className="text-2xl font-bold text-white">ASC 606 Revenue Recognition</h1>
      </div>

      {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}

      {/* Summary */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Revenue Recognized</p>
          <p className="mt-1 text-lg font-bold text-teal-400">{usd(totalRecognized)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Total Billed</p>
          <p className="mt-1 text-lg font-bold text-white">{usd(totalBilled)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Unbilled Receivables</p>
          <p className="mt-1 text-lg font-bold text-amber-400">{usd(totalUnbilled)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Deferred Revenue</p>
          <p className="mt-1 text-lg font-bold text-purple-400">{usd(totalDeferred)}</p>
        </div>
      </div>

      {/* Recognize Revenue */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
        <div className="flex items-end gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-400">Period</label>
            <select className="input-field w-auto" value={selectedPeriod} onChange={(e) => setSelectedPeriod(e.target.value)}>
              <option value="">Select period...</option>
              {periods.map((p) => <option key={p.period_id} value={p.period_id}>FY{p.fiscal_year} P{p.fiscal_period}</option>)}
            </select>
          </div>
          <button onClick={recognizeRevenue} disabled={!selectedPeriod || recognizing} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
            {recognizing ? "Recognizing..." : "Recognize Revenue"}
          </button>
        </div>
        <p className="mt-2 text-xs text-gray-500">Posts: DR 1150 Unbilled AR / CR 4100 Revenue, or DR Revenue / CR 2150 Deferred Revenue</p>
      </div>

      {/* Contracts Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Contract</th>
              <th className="px-4 py-3 font-medium text-gray-400">Method</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Total Value</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">EAC</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Cost to Date</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">% Complete</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Recognized</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Billed</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Unbilled</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Deferred</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {revenueData.map((r) => (
              <tr key={r.contract.contract_id} className="bg-gray-900 transition-colors hover:bg-gray-800/60">
                <td className="px-4 py-3">
                  <Link to={`/contracts/${r.contract.contract_id}`} className="text-white hover:text-teal-400">{r.contract.name}</Link>
                  <p className="text-xs text-gray-500">{r.contract.business_unit?.name}</p>
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-medium text-gray-300">{methodLabel(r.contract.revenue_method)}</span>
                </td>
                <td className="px-4 py-3 text-right text-gray-300">{usd(r.totalValue)}</td>
                <td className="px-4 py-3 text-right text-gray-400">{usd(r.eac)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{usd(r.costToDate)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{pct(r.percentComplete)}</td>
                <td className="px-4 py-3 text-right text-teal-400 font-medium">{usd(r.revenueRecognized)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{usd(r.totalBilled)}</td>
                <td className="px-4 py-3 text-right text-amber-400">{r.unbilledReceivables > 0 ? usd(r.unbilledReceivables) : "—"}</td>
                <td className="px-4 py-3 text-right text-purple-400">{r.deferredRevenue > 0 ? usd(r.deferredRevenue) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {revenueData.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No active contracts for revenue recognition.</div>}
      </div>

      {/* Revenue Schedule */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-3">
        <h3 className="text-sm font-semibold text-white">Revenue by Method</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {(["Time_and_Materials", "POC", "Milestone", "Completed_Contract"] as RevenueMethod[]).map((method) => {
            const total = revenueData.filter((r) => r.contract.revenue_method === method).reduce((s, r) => s + r.revenueRecognized, 0);
            const count = revenueData.filter((r) => r.contract.revenue_method === method).length;
            return (
              <div key={method} className="rounded-lg border border-gray-800 bg-gray-950 p-4">
                <p className="text-xs text-gray-500">{methodLabel(method)}</p>
                <p className="mt-1 text-lg font-bold text-white">{usd(total)}</p>
                <p className="text-xs text-gray-600">{count} contracts</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
