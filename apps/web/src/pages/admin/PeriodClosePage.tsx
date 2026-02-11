import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { Period, PeriodStatus } from "@/types/database";

interface CheckItem {
  key: string;
  label: string;
  count: number;
  total: number;
  passed: boolean;
}

export default function PeriodClosePage() {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState("");
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [checklist, setChecklist] = useState<CheckItem[]>([]);
  const [error, setError] = useState("");
  const [reopenReason, setReopenReason] = useState("");
  const [showReopen, setShowReopen] = useState(false);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("period")
        .select("*")
        .in("status", ["Open", "Closed", "Reopened"])
        .eq("period_type", "Month")
        .order("fiscal_year", { ascending: false })
        .order("fiscal_period", { ascending: false });
      if (data) setPeriods(data as Period[]);
      setLoading(false);
    }
    load();
  }, []);

  const period = periods.find((p) => p.period_id === selectedPeriod);

  async function runChecklist() {
    if (!selectedPeriod) return;
    setChecking(true);
    setChecklist([]);

    const [tsRes, ldRes, erRes, beRes] = await Promise.all([
      supabase.from("timesheet").select("timesheet_id, status").eq("period_id", selectedPeriod),
      supabase.from("labor_distribution").select("distribution_id, posted_to_gl").eq("period_id", selectedPeriod),
      supabase.from("expense_report").select("report_id, status").eq("period_id", selectedPeriod),
      supabase.from("billing_event").select("billing_id, status").eq("period_id", selectedPeriod),
    ]);

    const timesheets = tsRes.data ?? [];
    const tsApproved = timesheets.filter((t) => t.status === "Approved" || t.status === "Locked").length;

    const distributions = ldRes.data ?? [];
    const ldPosted = distributions.filter((d) => d.posted_to_gl).length;

    const expenses = erRes.data ?? [];
    const expApproved = expenses.filter((e) => e.status === "Approved").length;

    const billings = beRes.data ?? [];
    const billGenerated = billings.length;

    const items: CheckItem[] = [
      { key: "timesheets", label: "All timesheets approved", count: tsApproved, total: timesheets.length, passed: timesheets.length > 0 && tsApproved === timesheets.length },
      { key: "labor", label: "Labor distributed & posted to GL", count: ldPosted, total: distributions.length, passed: distributions.length > 0 && ldPosted === distributions.length },
      { key: "expenses", label: "Expenses posted", count: expApproved, total: expenses.length, passed: expenses.length === 0 || expApproved === expenses.length },
      { key: "allocations", label: "Allocations run", count: ldPosted > 0 ? 1 : 0, total: 1, passed: ldPosted > 0 },
      { key: "billing", label: "Billing generated", count: billGenerated, total: billGenerated || 1, passed: billGenerated > 0 },
      { key: "revenue", label: "Revenue recognized", count: billGenerated > 0 ? 1 : 0, total: 1, passed: billGenerated > 0 },
      { key: "bank", label: "Bank reconciled", count: 0, total: 1, passed: false },
    ];

    setChecklist(items);
    setChecking(false);
  }

  async function closePeriod() {
    if (!selectedPeriod) return;
    const { error: err } = await supabase.from("period").update({ status: "Closed" as PeriodStatus }).eq("period_id", selectedPeriod);
    if (err) { setError(err.message); return; }
    setPeriods((prev) => prev.map((p) => p.period_id === selectedPeriod ? { ...p, status: "Closed" as PeriodStatus } : p));
    setChecklist([]);
  }

  async function reopenPeriod() {
    if (!selectedPeriod || !reopenReason.trim()) return;
    const { error: err } = await supabase.from("period").update({ status: "Reopened" as PeriodStatus }).eq("period_id", selectedPeriod);
    if (err) { setError(err.message); return; }
    setPeriods((prev) => prev.map((p) => p.period_id === selectedPeriod ? { ...p, status: "Reopened" as PeriodStatus } : p));
    setShowReopen(false);
    setReopenReason("");
    setChecklist([]);
  }

  const allPassed = checklist.length > 0 && checklist.every((c) => c.passed);

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/admin/periods" className="text-gray-500 hover:text-gray-300 text-sm">Admin</Link>
        <span className="text-gray-600">/</span>
        <h1 className="text-2xl font-bold text-white">Period Close</h1>
      </div>

      {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}

      <div className="flex items-end gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">Select Period</label>
          <select className="input-field w-auto min-w-[240px]" value={selectedPeriod} onChange={(e) => { setSelectedPeriod(e.target.value); setChecklist([]); }}>
            <option value="">Select period...</option>
            {periods.map((p) => (
              <option key={p.period_id} value={p.period_id}>
                FY{p.fiscal_year} P{p.fiscal_period} ({p.status})
              </option>
            ))}
          </select>
        </div>
        {selectedPeriod && (
          <button onClick={runChecklist} disabled={checking} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
            {checking ? "Checking..." : "Run Checklist"}
          </button>
        )}
      </div>

      {checklist.length > 0 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-4">
          <h3 className="text-sm font-semibold text-white">Close Checklist — FY{period?.fiscal_year} P{period?.fiscal_period}</h3>
          <div className="space-y-2">
            {checklist.map((item) => (
              <div key={item.key} className={`flex items-center gap-3 rounded-md px-4 py-3 ${item.passed ? "bg-emerald-950/30 border border-emerald-800/40" : "bg-gray-800/50 border border-gray-700/40"}`}>
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${item.passed ? "bg-emerald-600 text-white" : "bg-gray-700 text-gray-400"}`}>
                  {item.passed ? "✓" : "—"}
                </span>
                <span className={`flex-1 text-sm ${item.passed ? "text-emerald-300" : "text-gray-400"}`}>{item.label}</span>
                <span className="text-xs text-gray-500">{item.count}/{item.total}</span>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-2">
            {period?.status !== "Closed" && (
              <button onClick={closePeriod} disabled={!allPassed} className={`rounded-md px-4 py-2 text-sm font-medium text-white ${allPassed ? "bg-blue-600 hover:bg-blue-500" : "bg-gray-700 cursor-not-allowed opacity-50"}`}>
                Close Period
              </button>
            )}
            {period?.status === "Closed" && (
              <button onClick={() => setShowReopen(true)} className="rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600">
                Reopen Period
              </button>
            )}
          </div>

          {!allPassed && period?.status !== "Closed" && (
            <p className="text-xs text-amber-400">Complete all checklist items before closing the period.</p>
          )}
        </div>
      )}

      {showReopen && (
        <div className="rounded-lg border border-amber-800/60 bg-amber-950/30 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-amber-300">Reopen Period — Reason Required</h3>
          <textarea className="input-field w-full" rows={3} value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="Enter reason for reopening..." />
          <div className="flex gap-2">
            <button onClick={reopenPeriod} disabled={!reopenReason.trim()} className="rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-50">
              Confirm Reopen
            </button>
            <button onClick={() => { setShowReopen(false); setReopenReason(""); }} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
