import { useEffect, useState, useMemo, useCallback } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { BillingEvent, BillingStatus, Contract } from "@/types/database";

/* ── Helpers ── */

function usd(v: number | null | undefined): string {
  if (v == null) return "\u2014";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function pct(v: number): string {
  return `${(v * 100).toFixed(2)}%`;
}

/* ── Constants ── */

const STATUSES: BillingStatus[] = ["Draft", "Approved", "Submitted", "Paid", "Partial", "Rejected"];

const STATUS_STYLES: Record<BillingStatus, string> = {
  Draft: "bg-gray-700/50 text-gray-300",
  Approved: "bg-emerald-900/50 text-emerald-300",
  Submitted: "bg-blue-900/50 text-blue-300",
  Paid: "bg-teal-900/50 text-teal-300",
  Partial: "bg-amber-900/50 text-amber-300",
  Rejected: "bg-red-900/50 text-red-300",
};

/* ── Types ── */

interface BillingRow extends BillingEvent {
  contract?: { name: string; contract_type: string; total_value: number | null; funded_value: number | null; margin_target: number | null };
}

type ActiveTab = "invoices" | "tm" | "cpff";

interface TmLaborLine {
  lcat_id: string;
  title: string;
  hours: number;
  rate: number;
  amount: number;
}

interface TmExpenseLine {
  category: string;
  description: string;
  amount: number;
}

interface CpffPersonLine {
  person_id: string;
  name: string;
  hours: number;
  hourlyRate: number;
  directCost: number;
}

interface CpffResult {
  directLabor: number;
  fringeRate: number;
  fringeAmount: number;
  ohRate: number;
  ohAmount: number;
  gaRate: number;
  gaAmount: number;
  totalCost: number;
  fixedFee: number;
  invoiceTotal: number;
  persons: CpffPersonLine[];
}

/** For CPFF contracts, calculate cost + fixed fee breakdown */
function cpffBreakdown(amount: number, feeRate: number) {
  const fee = Math.round(amount * feeRate * 100) / 100;
  const cost = Math.round((amount - fee) * 100) / 100;
  return { cost, fee };
}

/* ================================================================
   MAIN COMPONENT
   ================================================================ */

export default function BillingPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("invoices");

  /* ── Shared state ── */
  const [billings, setBillings] = useState<BillingRow[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  /* ── Invoice tab state ── */
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState("All");
  const [form, setForm] = useState({
    contract_id: "",
    invoice_number: "",
    amount: "",
    status: "Draft" as BillingStatus,
    date_submitted: "",
    date_paid: "",
  });

  /* ── T&M Calculator state ── */
  const [tmContractId, setTmContractId] = useState("");
  const [tmStartDate, setTmStartDate] = useState("");
  const [tmEndDate, setTmEndDate] = useState("");
  const [tmCalculating, setTmCalculating] = useState(false);
  const [tmLabor, setTmLabor] = useState<TmLaborLine[]>([]);
  const [tmExpenses, setTmExpenses] = useState<TmExpenseLine[]>([]);
  const [tmCalculated, setTmCalculated] = useState(false);
  const [tmGenerating, setTmGenerating] = useState(false);

  /* ── CPFF Calculator state ── */
  const [cpffContractId, setCpffContractId] = useState("");
  const [cpffStartDate, setCpffStartDate] = useState("");
  const [cpffEndDate, setCpffEndDate] = useState("");
  const [cpffCalculating, setCpffCalculating] = useState(false);
  const [cpffResult, setCpffResult] = useState<CpffResult | null>(null);
  const [cpffCalculated, setCpffCalculated] = useState(false);
  const [cpffGenerating, setCpffGenerating] = useState(false);

  /* ── Contract subsets ── */
  const tmContracts = useMemo(() => contracts.filter((c) => c.contract_type === "T_and_M"), [contracts]);
  const cpffContracts = useMemo(() => contracts.filter((c) => c.contract_type === "CPFF" || c.contract_type === "Cost_Plus"), [contracts]);

  /* ── Load data ── */
  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [bRes, cRes] = await Promise.all([
      supabase.from("billing_event").select("*, contract:contract!contract_id(name, contract_type, total_value, funded_value, margin_target)").order("date_submitted", { ascending: false }),
      supabase.from("contract").select("*").eq("is_deleted", false).in("status", ["Active", "Awarded", "Closeout"]).order("name"),
    ]);
    if (bRes.data) setBillings(bRes.data as unknown as BillingRow[]);
    if (cRes.data) setContracts(cRes.data as Contract[]);
    setLoading(false);
  }

  const filtered = billings.filter((b) => statusFilter === "All" || b.status === statusFilter);

  /* ── AR Aging ── */
  const arAging = useMemo(() => {
    const buckets = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
    const now = new Date();
    billings.filter((b) => b.status === "Submitted" || b.status === "Partial").forEach((b) => {
      const submitted = b.date_submitted ? new Date(b.date_submitted) : now;
      const days = Math.floor((now.getTime() - submitted.getTime()) / (24 * 60 * 60 * 1000));
      if (days <= 30) buckets["0-30"] += b.amount;
      else if (days <= 60) buckets["31-60"] += b.amount;
      else if (days <= 90) buckets["61-90"] += b.amount;
      else buckets["90+"] += b.amount;
    });
    return buckets;
  }, [billings]);

  const totalAR = Object.values(arAging).reduce((s, v) => s + v, 0);

  /* ── Invoice CRUD ── */
  function openCreate() {
    setEditId(null);
    setForm({ contract_id: contracts[0]?.contract_id ?? "", invoice_number: "", amount: "", status: "Draft", date_submitted: "", date_paid: "" });
    setShowForm(true);
    setError("");
  }

  function openEdit(b: BillingRow) {
    setEditId(b.billing_id);
    setForm({
      contract_id: b.contract_id,
      invoice_number: b.invoice_number ?? "",
      amount: String(b.amount),
      status: b.status,
      date_submitted: b.date_submitted ?? "",
      date_paid: b.date_paid ?? "",
    });
    setShowForm(true);
    setError("");
  }

  async function saveBilling() {
    setSaving(true);
    setError("");
    const payload = {
      contract_id: form.contract_id,
      invoice_number: form.invoice_number || null,
      amount: Number(form.amount) || 0,
      status: form.status,
      date_submitted: form.date_submitted || null,
      date_paid: form.date_paid || null,
    };
    if (editId) {
      const { error: err } = await supabase.from("billing_event").update(payload).eq("billing_id", editId);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const { error: err } = await supabase.from("billing_event").insert(payload);
      if (err) { setError(err.message); setSaving(false); return; }
    }
    setShowForm(false);
    setEditId(null);
    setSaving(false);
    await loadData();
  }

  async function updateStatus(billingId: string, newStatus: BillingStatus) {
    const update: Record<string, unknown> = { status: newStatus };
    if (newStatus === "Submitted") update.date_submitted = new Date().toISOString().split("T")[0];
    if (newStatus === "Paid") update.date_paid = new Date().toISOString().split("T")[0];
    const { error: err } = await supabase.from("billing_event").update(update).eq("billing_id", billingId);
    if (err) { setError(err.message); return; }
    await loadData();
  }

  /* ================================================================
     T&M CALCULATOR
     ================================================================ */

  const calculateTm = useCallback(async () => {
    if (!tmContractId || !tmStartDate || !tmEndDate) {
      setError("Please select a contract and date range for T&M calculation.");
      return;
    }
    setTmCalculating(true);
    setError("");
    setTmLabor([]);
    setTmExpenses([]);
    setTmCalculated(false);

    try {
      // Query approved time entries for the selected contract within date range
      // time_entry -> timesheet (for approved status), time_entry has contract_id and lcat_id
      const { data: entries, error: teErr } = await supabase
        .from("time_entry")
        .select(
          "entry_id, hours, lcat_id, contract_id, date, timesheet:timesheet!timesheet_id(status)"
        )
        .eq("contract_id", tmContractId)
        .gte("date", tmStartDate)
        .lte("date", tmEndDate)
        .gt("hours", 0);

      if (teErr) { setError(teErr.message); setTmCalculating(false); return; }

      // Filter to only approved timesheets (Supabase embedded filter may return nulls)
      const approvedEntries = (entries ?? []).filter((e: Record<string, unknown>) => {
        const ts = e.timesheet as { status: string } | null;
        return ts && ts.status === "Approved";
      });

      // Get all unique lcat_ids
      const lcatIds = [...new Set(approvedEntries.map((e: Record<string, unknown>) => e.lcat_id as string).filter(Boolean))];

      // Fetch labor categories for bill rates
      let lcatMap: Record<string, { title: string; bill_rate_high: number }> = {};
      if (lcatIds.length > 0) {
        const { data: lcats, error: lcErr } = await supabase
          .from("labor_category")
          .select("lcat_id, title, bill_rate_high")
          .in("lcat_id", lcatIds);
        if (lcErr) { setError(lcErr.message); setTmCalculating(false); return; }
        for (const lc of lcats ?? []) {
          lcatMap[lc.lcat_id] = { title: lc.title, bill_rate_high: Number(lc.bill_rate_high) || 0 };
        }
      }

      // Group entries by lcat_id
      const laborByLcat: Record<string, number> = {};
      for (const entry of approvedEntries) {
        const lcatId = (entry as Record<string, unknown>).lcat_id as string;
        const hours = Number((entry as Record<string, unknown>).hours) || 0;
        if (lcatId) {
          laborByLcat[lcatId] = (laborByLcat[lcatId] || 0) + hours;
        }
      }

      const laborLines: TmLaborLine[] = Object.entries(laborByLcat).map(([lcatId, hours]) => {
        const lcat = lcatMap[lcatId];
        const rate = lcat?.bill_rate_high ?? 0;
        return {
          lcat_id: lcatId,
          title: lcat?.title ?? "Unknown LCAT",
          hours,
          rate,
          amount: Math.round(hours * rate * 100) / 100,
        };
      });

      // Query reimbursable expenses: expense_line -> expense_report -> project -> contract
      // expense_report has project_id; project has contract_id
      const { data: expLines, error: elErr } = await supabase
        .from("expense_line")
        .select(
          "line_id, category, description, amount, reimbursable_flag, expense_date, expense_report:expense_report!report_id(status, project:project!project_id(contract_id))"
        )
        .eq("reimbursable_flag", true)
        .gte("expense_date", tmStartDate)
        .lte("expense_date", tmEndDate);

      if (elErr) { setError(elErr.message); setTmCalculating(false); return; }

      // Filter to the selected contract
      const contractExpenses = (expLines ?? []).filter((el: Record<string, unknown>) => {
        const report = el.expense_report as { status: string; project: { contract_id: string } | null } | null;
        return report?.project?.contract_id === tmContractId && report?.status === "Approved";
      });

      const expenseLines: TmExpenseLine[] = contractExpenses.map((el: Record<string, unknown>) => ({
        category: (el.category as string) ?? "",
        description: (el.description as string) ?? "",
        amount: Number(el.amount) || 0,
      }));

      setTmLabor(laborLines);
      setTmExpenses(expenseLines);
      setTmCalculated(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "T&M calculation failed.");
    } finally {
      setTmCalculating(false);
    }
  }, [tmContractId, tmStartDate, tmEndDate]);

  const tmLaborTotal = useMemo(() => tmLabor.reduce((s, l) => s + l.amount, 0), [tmLabor]);
  const tmExpenseTotal = useMemo(() => tmExpenses.reduce((s, e) => s + e.amount, 0), [tmExpenses]);
  const tmInvoiceTotal = tmLaborTotal + tmExpenseTotal;

  const generateTmInvoice = useCallback(async () => {
    if (!tmContractId || tmInvoiceTotal <= 0) return;
    setTmGenerating(true);
    setError("");
    const { error: err } = await supabase.from("billing_event").insert({
      contract_id: tmContractId,
      amount: Math.round(tmInvoiceTotal * 100) / 100,
      status: "Draft" as BillingStatus,
      invoice_number: `TM-${Date.now()}`,
    });
    if (err) { setError(err.message); setTmGenerating(false); return; }
    setTmGenerating(false);
    setTmCalculated(false);
    setTmLabor([]);
    setTmExpenses([]);
    await loadData();
    setActiveTab("invoices");
  }, [tmContractId, tmInvoiceTotal]);

  /* ================================================================
     CPFF CALCULATOR
     ================================================================ */

  const calculateCpff = useCallback(async () => {
    if (!cpffContractId || !cpffStartDate || !cpffEndDate) {
      setError("Please select a contract and date range for CPFF calculation.");
      return;
    }
    setCpffCalculating(true);
    setError("");
    setCpffResult(null);
    setCpffCalculated(false);

    try {
      // Get the contract details (for fixed_fee, percent_complete, unit_id)
      const { data: contractData, error: cErr } = await supabase
        .from("contract")
        .select("contract_id, unit_id, fixed_fee, percent_complete")
        .eq("contract_id", cpffContractId)
        .single();
      if (cErr || !contractData) { setError(cErr?.message ?? "Contract not found."); setCpffCalculating(false); return; }

      const unitId = contractData.unit_id as string;
      const fixedFeeTotal = Number(contractData.fixed_fee) || 0;
      const percentComplete = Number(contractData.percent_complete) || 0;

      // Query approved time entries for this contract and date range
      // Join through timesheet to get person_id, then person for salary
      const { data: entries, error: teErr } = await supabase
        .from("time_entry")
        .select(
          "entry_id, hours, date, contract_id, timesheet:timesheet!timesheet_id(status, person_id, person:person!person_id(person_id, first_name, last_name, salary))"
        )
        .eq("contract_id", cpffContractId)
        .gte("date", cpffStartDate)
        .lte("date", cpffEndDate)
        .gt("hours", 0);

      if (teErr) { setError(teErr.message); setCpffCalculating(false); return; }

      // Filter to approved timesheets
      const approvedEntries = (entries ?? []).filter((e: Record<string, unknown>) => {
        const ts = e.timesheet as { status: string } | null;
        return ts && ts.status === "Approved";
      });

      // Calculate per-person direct labor cost = hours * (salary / 2080)
      const personAccum: Record<string, { name: string; hours: number; salary: number }> = {};
      for (const entry of approvedEntries) {
        const ts = (entry as Record<string, unknown>).timesheet as {
          person_id: string;
          person: { person_id: string; first_name: string; last_name: string; salary: number | null } | null;
        } | null;
        if (!ts?.person) continue;
        const pid = ts.person.person_id;
        const hours = Number((entry as Record<string, unknown>).hours) || 0;
        const salary = Number(ts.person.salary) || 0;
        if (!personAccum[pid]) {
          personAccum[pid] = {
            name: `${ts.person.first_name} ${ts.person.last_name}`,
            hours: 0,
            salary,
          };
        }
        personAccum[pid].hours += hours;
      }

      const persons: CpffPersonLine[] = Object.entries(personAccum).map(([pid, data]) => {
        const hourlyRate = data.salary / 2080;
        return {
          person_id: pid,
          name: data.name,
          hours: data.hours,
          hourlyRate: Math.round(hourlyRate * 100) / 100,
          directCost: Math.round(data.hours * hourlyRate * 100) / 100,
        };
      });

      const directLabor = persons.reduce((s, p) => s + p.directCost, 0);

      // Fetch indirect rates for this BU
      // We look for the period that covers the start date, or the most recent rates
      const { data: rates, error: rErr } = await supabase
        .from("indirect_rates")
        .select("rate_type, provisional_rate, actual_rate, final_rate, period:period!period_id(start_date, end_date)")
        .eq("unit_id", unitId)
        .in("rate_type", ["Fringe", "Overhead", "G_and_A"]);

      if (rErr) { setError(rErr.message); setCpffCalculating(false); return; }

      // Find the best rate for each type -- prefer rates whose period overlaps with our date range
      // Fall back to any available rate if none overlap
      function findRate(rateType: string): number {
        const matching = (rates ?? []).filter((r: Record<string, unknown>) => r.rate_type === rateType);
        if (matching.length === 0) return 0;

        // Try to find one whose period overlaps with our date range
        const overlapping = matching.filter((r: Record<string, unknown>) => {
          const period = r.period as { start_date: string; end_date: string } | null;
          if (!period) return false;
          return period.start_date <= cpffEndDate && period.end_date >= cpffStartDate;
        });

        const chosen = overlapping.length > 0 ? overlapping[0] : matching[0];
        const c = chosen as Record<string, unknown>;
        // Prefer actual, then provisional, then final
        return Number(c.actual_rate) || Number(c.provisional_rate) || Number(c.final_rate) || 0;
      }

      const fringeRate = findRate("Fringe");
      const ohRate = findRate("Overhead");
      const gaRate = findRate("G_and_A");

      const fringeAmount = Math.round(directLabor * fringeRate * 100) / 100;
      const afterFringe = directLabor + fringeAmount;
      const ohAmount = Math.round(afterFringe * ohRate * 100) / 100;
      const afterOh = afterFringe + ohAmount;
      const gaAmount = Math.round(afterOh * gaRate * 100) / 100;
      const totalCost = afterOh + gaAmount;

      // Calculate fee: fixed_fee * (percent_complete / 100) - fee_previously_billed
      // fee_previously_billed = sum of fee from previous billing_events on this contract
      // We compute fee portion as: previous_amount * (margin_target/100) or use the fixed fee ratio
      const { data: prevBillings, error: pbErr } = await supabase
        .from("billing_event")
        .select("amount")
        .eq("contract_id", cpffContractId)
        .in("status", ["Draft", "Approved", "Submitted", "Paid", "Partial"]);

      if (pbErr) { setError(pbErr.message); setCpffCalculating(false); return; }

      // Total fee previously billed: for CPFF, assume the fee portion is embedded.
      // We calculate: fee_earned = fixed_fee * (percent_complete / 100)
      // fee_previously_billed = sum of all previous billing amounts minus their cost portion
      // Simpler approach: fee_previously_billed = sum of (amount * feeRatio) from prev billings
      // where feeRatio = fixed_fee / total_value
      // OR more practically: fee_earned_to_date - fee_in_previous_invoices
      // For clarity, use: fee = fixed_fee * percentComplete/100 - (sum of prev billing fees)
      // We approximate previous fee = (totalPreviouslyBilled / (1 + feeRatio)) * feeRatio -- but this is circular.
      // Best approach: track fee separately. Since billing_event doesn't have a fee field,
      // we simply calculate: fee_allowed = fixedFee * (percentComplete / 100)
      // fee_previously_billed = we estimate from total of previous billings using: prev_total * (fixedFee / (totalCost_est + fixedFee))
      // Actually, the simplest correct approach: fee_previously_billed = count_of_previous_bills * (fixedFee * percentComplete / 100) / (count + 1)
      // The spec says: "fee_previously_billed = sum of fee amounts from previous billing_events on this contract"
      // Since we don't have a separate fee column, we'll calculate the total previously billed amount
      // and subtract it from the total fee earned to date to get the fee for this invoice.
      const prevBilledTotal = (prevBillings ?? []).reduce((s: number, b: Record<string, unknown>) => s + (Number(b.amount) || 0), 0);

      // Fee earned to date = fixedFee * (percentComplete / 100)
      const feeEarnedToDate = Math.round(fixedFeeTotal * (percentComplete / 100) * 100) / 100;
      // Estimate fee previously billed: for each previous invoice, if the total cost-to-fee ratio is known
      // We'll use a simpler model: fee this period = feeEarnedToDate - fee in previous invoices
      // Since previous invoices include cost + fee, we estimate prev fee = prevBilled - prevCost
      // Without tracking cost separately, we approximate prev fee using the ratio: fee / (cost + fee)
      // A safe approach: if no previous billings, fee = feeEarnedToDate. Otherwise, estimate.
      let feePreviouslyBilled = 0;
      if (prevBilledTotal > 0 && fixedFeeTotal > 0) {
        // Approximate: total contract spend so far includes cost + fee
        // Fee portion of previous billings = prevBilledTotal * (fixedFee / (totalContractValue))
        const selectedContract = contracts.find((c) => c.contract_id === cpffContractId);
        const totalContractValue = Number(selectedContract?.total_value) || (prevBilledTotal + totalCost + fixedFeeTotal);
        feePreviouslyBilled = Math.round(prevBilledTotal * (fixedFeeTotal / totalContractValue) * 100) / 100;
      }

      const fixedFee = Math.max(0, Math.round((feeEarnedToDate - feePreviouslyBilled) * 100) / 100);
      const invoiceTotal = Math.round((totalCost + fixedFee) * 100) / 100;

      setCpffResult({
        directLabor: Math.round(directLabor * 100) / 100,
        fringeRate,
        fringeAmount,
        ohRate,
        ohAmount,
        gaRate,
        gaAmount,
        totalCost: Math.round(totalCost * 100) / 100,
        fixedFee,
        invoiceTotal,
        persons,
      });
      setCpffCalculated(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "CPFF calculation failed.");
    } finally {
      setCpffCalculating(false);
    }
  }, [cpffContractId, cpffStartDate, cpffEndDate, contracts]);

  const generateCpffInvoice = useCallback(async () => {
    if (!cpffContractId || !cpffResult || cpffResult.invoiceTotal <= 0) return;
    setCpffGenerating(true);
    setError("");
    const { error: err } = await supabase.from("billing_event").insert({
      contract_id: cpffContractId,
      amount: cpffResult.invoiceTotal,
      status: "Draft" as BillingStatus,
      invoice_number: `CPFF-${Date.now()}`,
    });
    if (err) { setError(err.message); setCpffGenerating(false); return; }
    setCpffGenerating(false);
    setCpffCalculated(false);
    setCpffResult(null);
    await loadData();
    setActiveTab("invoices");
  }, [cpffContractId, cpffResult]);

  /* ── Loading state ── */

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  /* ================================================================
     RENDER
     ================================================================ */

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-3">
        <Link to="/financials" className="text-gray-500 hover:text-gray-300 text-sm">Financials</Link>
        <span className="text-gray-600">/</span>
        <h1 className="text-2xl font-bold text-white">Billing & Invoicing</h1>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 border-b border-gray-800">
        {([
          { key: "invoices" as ActiveTab, label: "Invoices" },
          { key: "tm" as ActiveTab, label: "T&M Calculator" },
          { key: "cpff" as ActiveTab, label: "CPFF Calculator" },
        ]).map((tab) => (
          <button
            key={tab.key}
            onClick={() => { setActiveTab(tab.key); setError(""); }}
            className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
              activeTab === tab.key
                ? "border-teal-500 text-teal-400"
                : "border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-600"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}

      {/* ──────────────── INVOICES TAB ──────────────── */}
      {activeTab === "invoices" && (
        <>
          {/* AR Aging */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
              <p className="text-xs text-gray-500">Total AR</p>
              <p className="mt-1 text-lg font-bold text-white">{usd(totalAR)}</p>
            </div>
            {Object.entries(arAging).map(([bucket, val]) => (
              <div key={bucket} className={`rounded-lg border p-4 ${bucket === "90+" && val > 0 ? "border-red-800/60 bg-red-950/20" : "border-gray-800 bg-gray-950"}`}>
                <p className="text-xs text-gray-500">{bucket} days</p>
                <p className={`mt-1 text-lg font-bold ${bucket === "90+" && val > 0 ? "text-red-400" : "text-white"}`}>{usd(val)}</p>
              </div>
            ))}
          </div>

          {/* Filters + Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <select className="input-field w-auto" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="All">All Statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <button onClick={openCreate} className="ml-auto rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">
              New Invoice
            </button>
          </div>

          {/* Form */}
          {showForm && (
            <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-white">{editId ? "Edit Invoice" : "New Invoice"}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">Contract</label>
                  <select className="input-field" value={form.contract_id} onChange={(e) => setForm((f) => ({ ...f, contract_id: e.target.value }))}>
                    <option value="">Select...</option>
                    {contracts.map((c) => <option key={c.contract_id} value={c.contract_id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">Invoice #</label>
                  <input className="input-field" value={form.invoice_number} onChange={(e) => setForm((f) => ({ ...f, invoice_number: e.target.value }))} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">Amount</label>
                  <input type="number" step="0.01" className="input-field" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">Status</label>
                  <select className="input-field" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as BillingStatus }))}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">Date Submitted</label>
                  <input type="date" className="input-field" value={form.date_submitted} onChange={(e) => setForm((f) => ({ ...f, date_submitted: e.target.value }))} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">Date Paid</label>
                  <input type="date" className="input-field" value={form.date_paid} onChange={(e) => setForm((f) => ({ ...f, date_paid: e.target.value }))} />
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={saveBilling} disabled={saving} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
                  {saving ? "Saving..." : editId ? "Save" : "Create"}
                </button>
                <button onClick={() => { setShowForm(false); setError(""); }} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Cancel</button>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="overflow-x-auto rounded-lg border border-gray-800">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-800 bg-gray-900/50">
                <tr>
                  <th className="px-4 py-3 font-medium text-gray-400">Invoice #</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Contract</th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-right">Amount</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Status</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Type</th>
                  <th className="px-4 py-3 font-medium text-gray-400">CPFF Breakdown</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Submitted</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Paid</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {filtered.map((b) => (
                  <tr key={b.billing_id} className="bg-gray-900 transition-colors hover:bg-gray-800/60">
                    <td className="px-4 py-3 text-white">{b.invoice_number ?? "\u2014"}</td>
                    <td className="px-4 py-3 text-gray-300">{b.contract?.name ?? "\u2014"}</td>
                    <td className="px-4 py-3 text-right text-teal-400">{usd(b.amount)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[b.status]}`}>{b.status}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">{b.contract?.contract_type?.replace(/_/g, " ") ?? "\u2014"}</td>
                    <td className="px-4 py-3 text-xs">
                      {(b.contract?.contract_type === "CPFF" || b.contract?.contract_type === "Cost_Plus") ? (() => {
                        const feeRate = b.contract?.margin_target ? b.contract.margin_target / 100 : 0.08;
                        const { cost, fee } = cpffBreakdown(b.amount, feeRate);
                        return <span className="text-gray-400">Cost: {usd(cost)} + Fee: <span className="text-amber-400">{usd(fee)}</span></span>;
                      })() : <span className="text-gray-600">{"\u2014"}</span>}
                    </td>
                    <td className="px-4 py-3 text-gray-400">{b.date_submitted ?? "\u2014"}</td>
                    <td className="px-4 py-3 text-gray-400">{b.date_paid ?? "\u2014"}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <button onClick={() => openEdit(b)} className="text-gray-500 hover:text-teal-400 text-xs">Edit</button>
                        {b.status === "Draft" && (
                          <button onClick={() => updateStatus(b.billing_id, "Approved")} className="text-emerald-500 hover:text-emerald-400 text-xs">Approve</button>
                        )}
                        {b.status === "Approved" && (
                          <button onClick={() => updateStatus(b.billing_id, "Submitted")} className="text-blue-500 hover:text-blue-400 text-xs">Submit</button>
                        )}
                        {b.status === "Submitted" && (
                          <button onClick={() => updateStatus(b.billing_id, "Paid")} className="text-teal-500 hover:text-teal-400 text-xs">Mark Paid</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No billing events found.</div>}
          </div>
        </>
      )}

      {/* ──────────────── T&M CALCULATOR TAB ──────────────── */}
      {activeTab === "tm" && (
        <div className="space-y-6">
          {/* Controls */}
          <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">T&M Invoice Calculator</h3>
            <p className="text-xs text-gray-500">Select a T&M contract and date range to calculate billable labor and reimbursable expenses from approved timesheets.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">T&M Contract</label>
                <select
                  className="input-field"
                  value={tmContractId}
                  onChange={(e) => { setTmContractId(e.target.value); setTmCalculated(false); }}
                >
                  <option value="">Select contract...</option>
                  {tmContracts.map((c) => (
                    <option key={c.contract_id} value={c.contract_id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Start Date</label>
                <input
                  type="date"
                  className="input-field"
                  value={tmStartDate}
                  onChange={(e) => { setTmStartDate(e.target.value); setTmCalculated(false); }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">End Date</label>
                <input
                  type="date"
                  className="input-field"
                  value={tmEndDate}
                  onChange={(e) => { setTmEndDate(e.target.value); setTmCalculated(false); }}
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={calculateTm}
                  disabled={tmCalculating || !tmContractId || !tmStartDate || !tmEndDate}
                  className="w-full rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
                >
                  {tmCalculating ? "Calculating..." : "Calculate"}
                </button>
              </div>
            </div>
            {tmContracts.length === 0 && (
              <p className="text-xs text-amber-400">No active T&M contracts found. Create a contract with type "T&M" first.</p>
            )}
          </div>

          {/* Results */}
          {tmCalculated && (
            <div className="space-y-4">
              {/* Labor Section */}
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-3">
                <h4 className="text-sm font-semibold text-white">Labor</h4>
                {tmLabor.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-gray-800">
                        <tr>
                          <th className="px-4 py-2 font-medium text-gray-400">LCAT Title</th>
                          <th className="px-4 py-2 font-medium text-gray-400 text-right">Hours</th>
                          <th className="px-4 py-2 font-medium text-gray-400 text-right">Rate</th>
                          <th className="px-4 py-2 font-medium text-gray-400 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {tmLabor.map((line) => (
                          <tr key={line.lcat_id} className="hover:bg-gray-800/40">
                            <td className="px-4 py-2 text-gray-300">{line.title}</td>
                            <td className="px-4 py-2 text-right text-white">{line.hours.toFixed(2)}</td>
                            <td className="px-4 py-2 text-right text-gray-400">{usd(line.rate)}</td>
                            <td className="px-4 py-2 text-right text-teal-400">{usd(line.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-gray-700">
                        <tr>
                          <td colSpan={3} className="px-4 py-2 text-sm font-medium text-gray-300">Total Labor</td>
                          <td className="px-4 py-2 text-right text-sm font-bold text-teal-400">{usd(tmLaborTotal)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">No approved labor entries found for the selected contract and date range.</p>
                )}
              </div>

              {/* ODC / Expense Section */}
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-3">
                <h4 className="text-sm font-semibold text-white">ODCs / Reimbursable Expenses</h4>
                {tmExpenses.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-gray-800">
                        <tr>
                          <th className="px-4 py-2 font-medium text-gray-400">Category</th>
                          <th className="px-4 py-2 font-medium text-gray-400">Description</th>
                          <th className="px-4 py-2 font-medium text-gray-400 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {tmExpenses.map((line, idx) => (
                          <tr key={idx} className="hover:bg-gray-800/40">
                            <td className="px-4 py-2 text-gray-300">{line.category.replace(/_/g, " ")}</td>
                            <td className="px-4 py-2 text-gray-400">{line.description || "\u2014"}</td>
                            <td className="px-4 py-2 text-right text-teal-400">{usd(line.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-gray-700">
                        <tr>
                          <td colSpan={2} className="px-4 py-2 text-sm font-medium text-gray-300">Total ODCs</td>
                          <td className="px-4 py-2 text-right text-sm font-bold text-teal-400">{usd(tmExpenseTotal)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">No reimbursable expenses found for the selected contract and date range.</p>
                )}
              </div>

              {/* Summary */}
              <div className="rounded-lg border border-teal-800/50 bg-gray-950 p-5">
                <h4 className="text-sm font-semibold text-white mb-3">Invoice Summary</h4>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-400">Total Labor</span>
                    <span className="text-white">{usd(tmLaborTotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-400">Total ODCs</span>
                    <span className="text-white">{usd(tmExpenseTotal)}</span>
                  </div>
                  <div className="border-t border-gray-800 pt-2 flex items-center justify-between text-sm">
                    <span className="font-semibold text-white">Invoice Total</span>
                    <span className="text-lg font-bold text-teal-400">{usd(tmInvoiceTotal)}</span>
                  </div>
                </div>
                <button
                  onClick={generateTmInvoice}
                  disabled={tmGenerating || tmInvoiceTotal <= 0}
                  className="mt-4 w-full rounded-md bg-teal-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
                >
                  {tmGenerating ? "Generating..." : "Generate Invoice"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ──────────────── CPFF CALCULATOR TAB ──────────────── */}
      {activeTab === "cpff" && (
        <div className="space-y-6">
          {/* Controls */}
          <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">CPFF Invoice Calculator</h3>
            <p className="text-xs text-gray-500">Select a CPFF/Cost-Plus contract and billing period. Calculates loaded cost using indirect rates plus earned fixed fee.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">CPFF / Cost-Plus Contract</label>
                <select
                  className="input-field"
                  value={cpffContractId}
                  onChange={(e) => { setCpffContractId(e.target.value); setCpffCalculated(false); }}
                >
                  <option value="">Select contract...</option>
                  {cpffContracts.map((c) => (
                    <option key={c.contract_id} value={c.contract_id}>
                      {c.name} ({c.contract_type.replace(/_/g, " ")})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Period Start</label>
                <input
                  type="date"
                  className="input-field"
                  value={cpffStartDate}
                  onChange={(e) => { setCpffStartDate(e.target.value); setCpffCalculated(false); }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Period End</label>
                <input
                  type="date"
                  className="input-field"
                  value={cpffEndDate}
                  onChange={(e) => { setCpffEndDate(e.target.value); setCpffCalculated(false); }}
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={calculateCpff}
                  disabled={cpffCalculating || !cpffContractId || !cpffStartDate || !cpffEndDate}
                  className="w-full rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
                >
                  {cpffCalculating ? "Calculating..." : "Calculate"}
                </button>
              </div>
            </div>
            {cpffContracts.length === 0 && (
              <p className="text-xs text-amber-400">No active CPFF or Cost-Plus contracts found. Create a contract with type "CPFF" or "Cost Plus" first.</p>
            )}
          </div>

          {/* Results */}
          {cpffCalculated && cpffResult && (
            <div className="space-y-4">
              {/* Cost Breakdown */}
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-3">
                <h4 className="text-sm font-semibold text-white">Cost Breakdown</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-gray-800">
                      <tr>
                        <th className="px-4 py-2 font-medium text-gray-400">Element</th>
                        <th className="px-4 py-2 font-medium text-gray-400 text-right">Rate</th>
                        <th className="px-4 py-2 font-medium text-gray-400 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                      <tr className="hover:bg-gray-800/40">
                        <td className="px-4 py-2 text-gray-300">Direct Labor</td>
                        <td className="px-4 py-2 text-right text-gray-500">{"\u2014"}</td>
                        <td className="px-4 py-2 text-right text-white">{usd(cpffResult.directLabor)}</td>
                      </tr>
                      <tr className="hover:bg-gray-800/40">
                        <td className="px-4 py-2 text-gray-300">Fringe</td>
                        <td className="px-4 py-2 text-right text-gray-400">{pct(cpffResult.fringeRate)}</td>
                        <td className="px-4 py-2 text-right text-white">{usd(cpffResult.fringeAmount)}</td>
                      </tr>
                      <tr className="hover:bg-gray-800/40">
                        <td className="px-4 py-2 text-gray-300">Overhead (OH)</td>
                        <td className="px-4 py-2 text-right text-gray-400">{pct(cpffResult.ohRate)}</td>
                        <td className="px-4 py-2 text-right text-white">{usd(cpffResult.ohAmount)}</td>
                      </tr>
                      <tr className="hover:bg-gray-800/40">
                        <td className="px-4 py-2 text-gray-300">G&A</td>
                        <td className="px-4 py-2 text-right text-gray-400">{pct(cpffResult.gaRate)}</td>
                        <td className="px-4 py-2 text-right text-white">{usd(cpffResult.gaAmount)}</td>
                      </tr>
                      <tr className="border-t border-gray-700 bg-gray-800/30">
                        <td className="px-4 py-2 font-medium text-gray-200">Total Cost</td>
                        <td className="px-4 py-2 text-right text-gray-500">{"\u2014"}</td>
                        <td className="px-4 py-2 text-right font-semibold text-white">{usd(cpffResult.totalCost)}</td>
                      </tr>
                      <tr className="hover:bg-gray-800/40">
                        <td className="px-4 py-2 text-amber-300">Fixed Fee</td>
                        <td className="px-4 py-2 text-right text-gray-500">{"\u2014"}</td>
                        <td className="px-4 py-2 text-right text-amber-400">{usd(cpffResult.fixedFee)}</td>
                      </tr>
                    </tbody>
                    <tfoot className="border-t-2 border-teal-800">
                      <tr>
                        <td className="px-4 py-2 font-bold text-white">Invoice Total</td>
                        <td className="px-4 py-2">{"\u2014"}</td>
                        <td className="px-4 py-2 text-right text-lg font-bold text-teal-400">{usd(cpffResult.invoiceTotal)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Per-Person Detail */}
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-3">
                <h4 className="text-sm font-semibold text-white">Per-Person Detail</h4>
                {cpffResult.persons.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-gray-800">
                        <tr>
                          <th className="px-4 py-2 font-medium text-gray-400">Name</th>
                          <th className="px-4 py-2 font-medium text-gray-400 text-right">Hours</th>
                          <th className="px-4 py-2 font-medium text-gray-400 text-right">Hourly Rate</th>
                          <th className="px-4 py-2 font-medium text-gray-400 text-right">Direct Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {cpffResult.persons.map((p) => (
                          <tr key={p.person_id} className="hover:bg-gray-800/40">
                            <td className="px-4 py-2 text-gray-300">{p.name}</td>
                            <td className="px-4 py-2 text-right text-white">{p.hours.toFixed(2)}</td>
                            <td className="px-4 py-2 text-right text-gray-400">{usd(p.hourlyRate)}</td>
                            <td className="px-4 py-2 text-right text-teal-400">{usd(p.directCost)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-gray-700">
                        <tr>
                          <td className="px-4 py-2 font-medium text-gray-300">Total</td>
                          <td className="px-4 py-2 text-right font-medium text-white">
                            {cpffResult.persons.reduce((s, p) => s + p.hours, 0).toFixed(2)}
                          </td>
                          <td className="px-4 py-2">{"\u2014"}</td>
                          <td className="px-4 py-2 text-right font-bold text-teal-400">{usd(cpffResult.directLabor)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">No approved time entries found for the selected contract and period.</p>
                )}
              </div>

              {/* Generate Invoice */}
              <div className="rounded-lg border border-teal-800/50 bg-gray-950 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-white">Ready to generate invoice</p>
                    <p className="text-xs text-gray-500 mt-1">This will create a Draft billing event for {usd(cpffResult.invoiceTotal)}</p>
                  </div>
                  <button
                    onClick={generateCpffInvoice}
                    disabled={cpffGenerating || cpffResult.invoiceTotal <= 0}
                    className="rounded-md bg-teal-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
                  >
                    {cpffGenerating ? "Generating..." : "Generate Invoice"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
