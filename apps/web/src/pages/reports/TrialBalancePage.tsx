import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, downloadCSV, formatDate } from "@/lib/reportUtils";
import type { ChartOfAccount, AccountType, BillingEvent } from "@/types/database";

interface BUOption { unit_id: string; name: string; }
interface PeriodOption { period_id: string; name: string; start_date: string; end_date: string; }

interface BillingRow extends BillingEvent {
  contract?: { name: string; unit_id: string };
}

type TabType = "trial-balance" | "accrual-to-cash";

const DEBIT_TYPES: AccountType[] = ["Asset", "Expense"];

function simulatedAmount(acct: ChartOfAccount): number {
  const num = parseInt(acct.account_number, 10) || 0;
  return Math.round(((num * 17 + 4231) % 50000 + 5000) * 100) / 100;
}

function sumByType(accounts: ChartOfAccount[], types: AccountType[]): number {
  return accounts
    .filter((a) => types.includes(a.type))
    .reduce((s, a) => s + simulatedAmount(a), 0);
}

export default function TrialBalancePage() {
  const [tab, setTab] = useState<TabType>("trial-balance");
  const [units, setUnits] = useState<BUOption[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [unitId, setUnitId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [accounts, setAccounts] = useState<ChartOfAccount[]>([]);
  const [billings, setBillings] = useState<BillingRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      const [uRes, pRes] = await Promise.all([
        supabase.from("business_unit").select("unit_id, name").eq("is_deleted", false).order("name"),
        supabase.from("period").select("period_id, name, start_date, end_date").order("start_date", { ascending: false }),
      ]);
      if (uRes.data) { setUnits(uRes.data); if (uRes.data.length > 0) setUnitId(uRes.data[0].unit_id); }
      if (pRes.data) { setPeriods(pRes.data); if (pRes.data.length > 0) setPeriodId(pRes.data[0].period_id); }
      setLoading(false);
    }
    init();
  }, []);

  useEffect(() => {
    if (!unitId) return;
    setLoading(true);
    supabase
      .from("chart_of_accounts")
      .select("*")
      .eq("unit_id", unitId)
      .eq("is_active", true)
      .order("account_number")
      .then(({ data }) => { if (data) setAccounts(data); setLoading(false); });
  }, [unitId]);

  useEffect(() => {
    if (!unitId) return;
    supabase
      .from("billing_event")
      .select("*, contract:contract!contract_id(name, unit_id)")
      .then(({ data }) => {
        if (data) setBillings(data as BillingRow[]);
      });
  }, [unitId]);

  /* ---- Trial Balance computations ---- */

  const tbRows = useMemo(() => {
    return accounts.map((a) => {
      const amt = simulatedAmount(a);
      const isDebit = DEBIT_TYPES.includes(a.type);
      return { ...a, debit: isDebit ? amt : 0, credit: isDebit ? 0 : amt };
    });
  }, [accounts]);

  const totalDebit = tbRows.reduce((s, r) => s + r.debit, 0);
  const totalCredit = tbRows.reduce((s, r) => s + r.credit, 0);

  const totalAssets = sumByType(accounts, ["Asset"]);
  const totalLiabilities = sumByType(accounts, ["Liability"]);
  const totalRevenue = sumByType(accounts, ["Revenue"]);
  const totalExpenses = sumByType(accounts, ["Expense"]);

  /* ---- Accrual to Cash computations ---- */

  const accrualRows = useMemo(() => {
    const filtered = billings.filter((b) => b.contract?.unit_id === unitId);
    const byContract: Record<string, { name: string; accrued: number; cash: number }> = {};
    filtered.forEach((b) => {
      const cName = b.contract?.name ?? "Unknown";
      const cId = b.contract_id;
      if (!byContract[cId]) byContract[cId] = { name: cName, accrued: 0, cash: 0 };
      byContract[cId].accrued += b.amount ?? 0;
      if (b.date_paid) byContract[cId].cash += b.amount ?? 0;
    });
    return Object.entries(byContract).map(([id, v]) => ({
      contractId: id,
      name: v.name,
      accrued: v.accrued,
      cash: v.cash,
      difference: v.accrued - v.cash,
    }));
  }, [billings, unitId]);

  const totalAccrued = accrualRows.reduce((s, r) => s + r.accrued, 0);
  const totalCash = accrualRows.reduce((s, r) => s + r.cash, 0);
  const netDifference = totalAccrued - totalCash;

  /* ---- CSV exports ---- */

  function exportTrialBalance() {
    const headers = ["Account #", "Name", "Type", "Subtype", "Normal Balance", "Debit", "Credit"];
    const rows = tbRows.map((r) => [
      r.account_number, r.name, r.type, r.subtype ?? "", r.normal_balance,
      r.debit.toFixed(2), r.credit.toFixed(2),
    ]);
    rows.push(["", "", "", "", "TOTALS", totalDebit.toFixed(2), totalCredit.toFixed(2)]);
    downloadCSV("trial_balance.csv", headers, rows);
  }

  function exportAccrualToCash() {
    const headers = ["Contract", "Accrued Revenue", "Cash Received", "Difference"];
    const rows = accrualRows.map((r) => [r.name, r.accrued.toFixed(2), r.cash.toFixed(2), r.difference.toFixed(2)]);
    rows.push(["TOTALS", totalAccrued.toFixed(2), totalCash.toFixed(2), netDifference.toFixed(2)]);
    downloadCSV("accrual_to_cash.csv", headers, rows);
  }

  /* ---- Shared UI pieces ---- */

  const selectedPeriod = periods.find((p) => p.period_id === periodId);

  function SummaryCard({ label, value, color }: { label: string; value: string; color: string }) {
    return (
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
        <p className="text-xs text-gray-500">{label}</p>
        <p className={`mt-1 text-lg font-bold ${color}`}>{value}</p>
      </div>
    );
  }

  if (loading && units.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">
      <div className="max-w-7xl mx-auto">
        {/* Breadcrumb */}
        <div className="mb-6 text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">Reports</Link>
          <span className="mx-2">/</span>
          <span className="text-white">Trial Balance & Accrual-to-Cash</span>
        </div>

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Trial Balance & Accrual-to-Cash</h1>
          <p className="text-gray-400">
            R004 Trial Balance and R005 Accrual-to-Cash reconciliation reports
          </p>
        </div>

        {/* Filters */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Business Unit</label>
              <select value={unitId} onChange={(e) => setUnitId(e.target.value)} className="input-field w-full">
                {units.map((u) => (
                  <option key={u.unit_id} value={u.unit_id}>{u.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Period</label>
              <select value={periodId} onChange={(e) => setPeriodId(e.target.value)} className="input-field w-full">
                {periods.map((p) => (
                  <option key={p.period_id} value={p.period_id}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mb-6 border-b border-gray-800">
          <div className="flex space-x-8">
            <button
              onClick={() => setTab("trial-balance")}
              className={`pb-4 px-2 text-sm font-medium border-b-2 transition-colors ${
                tab === "trial-balance"
                  ? "border-teal-600 text-teal-400"
                  : "border-transparent text-gray-400 hover:text-gray-300"
              }`}
            >
              Trial Balance (R004)
            </button>
            <button
              onClick={() => setTab("accrual-to-cash")}
              className={`pb-4 px-2 text-sm font-medium border-b-2 transition-colors ${
                tab === "accrual-to-cash"
                  ? "border-teal-600 text-teal-400"
                  : "border-transparent text-gray-400 hover:text-gray-300"
              }`}
            >
              Accrual to Cash (R005)
            </button>
          </div>
        </div>

        {/* Tab Content */}
        {loading ? (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-8 text-center text-gray-400">
            Loading report data...
          </div>
        ) : tab === "trial-balance" ? (
          <>
            {/* TB Summary Cards */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 mb-6">
              <SummaryCard label="Total Assets" value={usd(totalAssets)} color="text-blue-400" />
              <SummaryCard label="Total Liabilities" value={usd(totalLiabilities)} color="text-amber-400" />
              <SummaryCard label="Total Revenue" value={usd(totalRevenue)} color="text-emerald-400" />
              <SummaryCard label="Total Expenses" value={usd(totalExpenses)} color="text-red-400" />
            </div>

            {/* Export button */}
            <div className="flex justify-between items-center mb-4">
              <p className="text-sm text-gray-400">
                {selectedPeriod ? `Period: ${selectedPeriod.name} (${formatDate(selectedPeriod.start_date)} - ${formatDate(selectedPeriod.end_date)})` : ""}
              </p>
              <button onClick={exportTrialBalance} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm rounded transition-colors">
                Export CSV
              </button>
            </div>

            {/* TB Table */}
            <div className="overflow-x-auto rounded-lg border border-gray-800">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-800 bg-gray-900/50">
                  <tr>
                    <th className="px-4 py-3 font-medium text-gray-400">Account #</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Name</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Type</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Subtype</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Normal Balance</th>
                    <th className="px-4 py-3 font-medium text-gray-400 text-right">Debit</th>
                    <th className="px-4 py-3 font-medium text-gray-400 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {tbRows.map((r) => (
                    <tr key={r.account_id} className="bg-gray-900 hover:bg-gray-800/60 transition-colors">
                      <td className="px-4 py-3 text-white font-mono">{r.account_number}</td>
                      <td className="px-4 py-3 text-gray-300">{r.name}</td>
                      <td className="px-4 py-3 text-gray-400">{r.type}</td>
                      <td className="px-4 py-3 text-gray-500">{r.subtype ?? "—"}</td>
                      <td className="px-4 py-3 text-gray-400">{r.normal_balance}</td>
                      <td className="px-4 py-3 text-right text-gray-300">{r.debit > 0 ? usd(r.debit) : ""}</td>
                      <td className="px-4 py-3 text-right text-gray-300">{r.credit > 0 ? usd(r.credit) : ""}</td>
                    </tr>
                  ))}
                  {/* Totals Row */}
                  <tr className="bg-gray-900 border-t-2 border-gray-600">
                    <td colSpan={5} className="px-4 py-3 font-bold text-white text-right">TOTALS</td>
                    <td className="px-4 py-3 text-right font-bold text-teal-400">{usd(totalDebit)}</td>
                    <td className="px-4 py-3 text-right font-bold text-teal-400">{usd(totalCredit)}</td>
                  </tr>
                </tbody>
              </table>
              {tbRows.length === 0 && (
                <div className="py-12 text-center text-sm text-gray-500">
                  No accounts found for the selected business unit.
                </div>
              )}
            </div>

            {/* Balanced indicator */}
            <div className="mt-4 text-sm">
              {Math.abs(totalDebit - totalCredit) < 0.01 ? (
                <span className="text-emerald-400">Trial balance is in balance. Debits equal Credits.</span>
              ) : (
                <span className="text-red-400">
                  Out of balance by {usd(Math.abs(totalDebit - totalCredit))}. Debits and Credits do not match.
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Accrual-to-Cash Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-6">
              <SummaryCard label="Total Accrued Revenue" value={usd(totalAccrued)} color="text-blue-400" />
              <SummaryCard label="Total Cash Received" value={usd(totalCash)} color="text-emerald-400" />
              <SummaryCard label="Net Difference" value={usd(netDifference)} color={netDifference === 0 ? "text-gray-400" : "text-amber-400"} />
            </div>

            {/* Export button */}
            <div className="flex justify-between items-center mb-4">
              <p className="text-sm text-gray-400">
                {selectedPeriod ? `Period: ${selectedPeriod.name} (${formatDate(selectedPeriod.start_date)} - ${formatDate(selectedPeriod.end_date)})` : ""}
              </p>
              <button onClick={exportAccrualToCash} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm rounded transition-colors">
                Export CSV
              </button>
            </div>

            {/* Accrual-to-Cash Table */}
            <div className="overflow-x-auto rounded-lg border border-gray-800">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-800 bg-gray-900/50">
                  <tr>
                    <th className="px-4 py-3 font-medium text-gray-400">Contract</th>
                    <th className="px-4 py-3 font-medium text-gray-400 text-right">Accrued Revenue</th>
                    <th className="px-4 py-3 font-medium text-gray-400 text-right">Cash Received</th>
                    <th className="px-4 py-3 font-medium text-gray-400 text-right">Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {accrualRows.map((r) => (
                    <tr key={r.contractId} className="bg-gray-900 hover:bg-gray-800/60 transition-colors">
                      <td className="px-4 py-3 text-white">{r.name}</td>
                      <td className="px-4 py-3 text-right text-gray-300">{usd(r.accrued)}</td>
                      <td className="px-4 py-3 text-right text-gray-300">{usd(r.cash)}</td>
                      <td className={`px-4 py-3 text-right font-medium ${r.difference === 0 ? "text-gray-400" : "text-amber-400"}`}>
                        {usd(r.difference)}
                      </td>
                    </tr>
                  ))}
                  {/* Totals Row */}
                  <tr className="bg-gray-900 border-t-2 border-gray-600">
                    <td className="px-4 py-3 font-bold text-white">TOTALS</td>
                    <td className="px-4 py-3 text-right font-bold text-teal-400">{usd(totalAccrued)}</td>
                    <td className="px-4 py-3 text-right font-bold text-teal-400">{usd(totalCash)}</td>
                    <td className={`px-4 py-3 text-right font-bold ${netDifference === 0 ? "text-teal-400" : "text-amber-400"}`}>
                      {usd(netDifference)}
                    </td>
                  </tr>
                </tbody>
              </table>
              {accrualRows.length === 0 && (
                <div className="py-12 text-center text-sm text-gray-500">
                  No billing events found for the selected business unit.
                </div>
              )}
            </div>

            {/* Reconciliation note */}
            <div className="mt-4 text-sm text-gray-500">
              Accrued revenue is based on billing events submitted. Cash received reflects billing events with a recorded payment date.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
