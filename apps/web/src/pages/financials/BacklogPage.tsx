import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { Contract, ContractStatus } from "@/types/database";

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

const ACTIVE_STATUSES: ContractStatus[] = ["Active", "Awarded"];
const PIPELINE_STATUSES: ContractStatus[] = ["Pursuit", "Proposal", "Submitted"];

interface ContractRow extends Contract {
  business_unit: { name: string };
}

export default function BacklogPage() {
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("contract")
        .select("*, business_unit:business_unit!unit_id(name)")
        .eq("is_deleted", false)
        .order("name");
      if (data) setContracts(data as unknown as ContractRow[]);
      setLoading(false);
    }
    load();
  }, []);

  const activeContracts = useMemo(
    () => contracts.filter((c) => ACTIVE_STATUSES.includes(c.status)),
    [contracts]
  );

  const pipelineContracts = useMemo(
    () => contracts.filter((c) => PIPELINE_STATUSES.includes(c.status)),
    [contracts]
  );

  const totalFunded = activeContracts.reduce((s, c) => s + (c.funded_value ?? 0), 0);
  const totalUnfunded = activeContracts.reduce((s, c) => s + (c.unfunded_value ?? 0), 0);
  const totalBacklog = activeContracts.reduce((s, c) => s + (c.backlog_value ?? 0), 0);
  const totalPipeline = pipelineContracts.reduce((s, c) => s + (c.total_value ?? 0) * ((c.win_probability ?? 0) / 100), 0);

  // Expiring within 90 days
  const now = new Date();
  const in90 = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
  const expiring = activeContracts.filter((c) => {
    if (!c.end_date) return false;
    const end = new Date(c.end_date);
    return end <= in90 && end >= now;
  });

  // Burn rate calc per contract
  function burnRate(c: Contract): number | null {
    if (!c.start_date) return null;
    const start = new Date(c.start_date);
    const months = Math.max(1, (now.getTime() - start.getTime()) / (30.44 * 24 * 60 * 60 * 1000));
    const spent = c.backlog_value != null && c.funded_value != null ? c.funded_value - c.backlog_value : null;
    if (spent == null || spent <= 0) return null;
    return spent / months;
  }

  function runway(c: Contract): number | null {
    const br = burnRate(c);
    if (br == null || br <= 0) return null;
    return (c.funded_value ?? 0) / br;
  }

  // By contract type breakdown
  const byType = useMemo(() => {
    const map: Record<string, number> = {};
    activeContracts.forEach((c) => {
      const t = c.contract_type.replace(/_/g, " ");
      map[t] = (map[t] ?? 0) + (c.funded_value ?? 0);
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [activeContracts]);

  // By customer breakdown
  const byCustomer = useMemo(() => {
    const map: Record<string, number> = {};
    activeContracts.forEach((c) => {
      const cust = c.customer_name ?? "Unknown";
      map[cust] = (map[cust] ?? 0) + (c.funded_value ?? 0);
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [activeContracts]);

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/financials" className="text-gray-500 hover:text-gray-300 text-sm">Financials</Link>
        <span className="text-gray-600">/</span>
        <h1 className="text-2xl font-bold text-white">Backlog Dashboard</h1>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <MetricCard label="Funded Backlog" value={usd(totalFunded)} />
        <MetricCard label="Unfunded Backlog" value={usd(totalUnfunded)} />
        <MetricCard label="Total Backlog" value={usd(totalBacklog)} color="text-teal-400" />
        <MetricCard label="Weighted Pipeline" value={usd(totalPipeline)} color="text-amber-400" />
      </div>

      {/* Expiring Contracts */}
      {expiring.length > 0 && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/20 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-red-300">Expiring Within 90 Days ({expiring.length})</h3>
          <div className="space-y-1">
            {expiring.map((c) => (
              <div key={c.contract_id} className="flex items-center justify-between text-sm">
                <Link to={`/contracts/${c.contract_id}`} className="text-red-300 hover:text-red-200">{c.name}</Link>
                <span className="text-red-400/70">{c.end_date}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Contracts Backlog */}
      <div className="rounded-lg border border-gray-800">
        <div className="border-b border-gray-800 bg-gray-900/50 px-4 py-3">
          <h3 className="text-sm font-semibold text-white">Active Contracts ({activeContracts.length})</h3>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/30">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Contract</th>
              <th className="px-4 py-3 font-medium text-gray-400">Customer</th>
              <th className="px-4 py-3 font-medium text-gray-400">Type</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Funded</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Unfunded</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Backlog</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Burn/Mo</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Runway (mo)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {activeContracts.map((c) => (
              <tr key={c.contract_id} className="bg-gray-900 transition-colors hover:bg-gray-800/60">
                <td className="px-4 py-3">
                  <Link to={`/contracts/${c.contract_id}`} className="text-white hover:text-teal-400">{c.name}</Link>
                </td>
                <td className="px-4 py-3 text-gray-300">{c.customer_name ?? "—"}</td>
                <td className="px-4 py-3 text-gray-400">{c.contract_type.replace(/_/g, " ")}</td>
                <td className="px-4 py-3 text-right text-gray-300">{usd(c.funded_value)}</td>
                <td className="px-4 py-3 text-right text-gray-400">{usd(c.unfunded_value)}</td>
                <td className="px-4 py-3 text-right text-teal-400">{usd(c.backlog_value)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{burnRate(c) != null ? usd(burnRate(c)) : "—"}</td>
                <td className="px-4 py-3 text-right text-gray-300">{runway(c) != null ? `${runway(c)!.toFixed(1)}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {activeContracts.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No active contracts.</div>}
      </div>

      {/* Pipeline */}
      {pipelineContracts.length > 0 && (
        <div className="rounded-lg border border-gray-800">
          <div className="border-b border-gray-800 bg-gray-900/50 px-4 py-3">
            <h3 className="text-sm font-semibold text-white">Pipeline ({pipelineContracts.length})</h3>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-800 bg-gray-900/30">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-400">Opportunity</th>
                <th className="px-4 py-3 font-medium text-gray-400">Customer</th>
                <th className="px-4 py-3 font-medium text-gray-400">Status</th>
                <th className="px-4 py-3 font-medium text-gray-400 text-right">Value</th>
                <th className="px-4 py-3 font-medium text-gray-400 text-right">Win %</th>
                <th className="px-4 py-3 font-medium text-gray-400 text-right">Weighted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {pipelineContracts.map((c) => (
                <tr key={c.contract_id} className="bg-gray-900 transition-colors hover:bg-gray-800/60">
                  <td className="px-4 py-3">
                    <Link to={`/contracts/${c.contract_id}`} className="text-white hover:text-teal-400">{c.name}</Link>
                  </td>
                  <td className="px-4 py-3 text-gray-300">{c.customer_name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-amber-900/50 px-2 py-0.5 text-xs font-medium text-amber-300">{c.status}</span>
                  </td>
                  <td className="px-4 py-3 text-right text-gray-300">{usd(c.total_value)}</td>
                  <td className="px-4 py-3 text-right text-gray-300">{c.win_probability != null ? `${c.win_probability}%` : "—"}</td>
                  <td className="px-4 py-3 text-right text-amber-400">{usd((c.total_value ?? 0) * ((c.win_probability ?? 0) / 100))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Breakdown Charts */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">By Contract Type</h3>
          {byType.map(([type, val]) => (
            <div key={type} className="flex items-center justify-between text-sm">
              <span className="text-gray-300">{type}</span>
              <span className="text-teal-400">{usd(val)}</span>
            </div>
          ))}
          {byType.length === 0 && <p className="text-sm text-gray-500">No data</p>}
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">By Customer</h3>
          {byCustomer.map(([cust, val]) => (
            <div key={cust} className="flex items-center justify-between text-sm">
              <span className="text-gray-300">{cust}</span>
              <span className="text-teal-400">{usd(val)}</span>
            </div>
          ))}
          {byCustomer.length === 0 && <p className="text-sm text-gray-500">No data</p>}
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${color ?? "text-white"}`}>{value}</p>
    </div>
  );
}
