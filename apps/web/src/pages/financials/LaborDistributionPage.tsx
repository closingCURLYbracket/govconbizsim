import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  LaborDistribution,
  CostPool,
  IcsPool,
  TimeEntryCostType,
} from "@/types/database";

/* ── Constants ── */

const COST_POOLS: CostPool[] = [
  "Direct_Labor",
  "Fringe",
  "OH",
  "G_and_A",
  "B_and_P",
  "IR_and_D",
  "Unallowable",
];

const POOL_STYLES: Record<CostPool, string> = {
  Direct_Labor: "bg-blue-900/50 text-blue-300",
  Fringe: "bg-teal-900/50 text-teal-300",
  OH: "bg-purple-900/50 text-purple-300",
  G_and_A: "bg-amber-900/50 text-amber-300",
  B_and_P: "bg-orange-900/50 text-orange-300",
  IR_and_D: "bg-cyan-900/50 text-cyan-300",
  Unallowable: "bg-red-900/50 text-red-300",
};

const STANDARD_HOURS = 2080;

interface DistRow extends LaborDistribution {
  person?: { first_name: string; last_name: string } | null;
  contract?: { name: string } | null;
}

interface TimesheetEntry {
  entry_id: string;
  hours: number;
  cost_type: TimeEntryCostType;
  contract_id: string | null;
  project_id: string | null;
  timesheet: {
    person_id: string;
    week_start_date: string;
    person: {
      person_id: string;
      first_name: string;
      last_name: string;
      salary: number | null;
      role: { department: { unit_id: string } } | null;
    };
  };
}

interface ProcessPreviewLine {
  person_id: string;
  person_name: string;
  contract_id: string | null;
  cost_pool: CostPool;
  hours: number;
  labor_dollars: number;
  loaded_dollars: number;
}

function usd(value: number | null | undefined): string {
  if (value == null) return "—";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function costTypeToPool(ct: TimeEntryCostType): CostPool {
  switch (ct) {
    case "Direct":
      return "Direct_Labor";
    case "Indirect":
      return "OH";
    case "B_and_P":
      return "B_and_P";
    case "IR_and_D":
      return "IR_and_D";
  }
}

/* ══════════════════════════════════════════════
   Main Page
   ══════════════════════════════════════════════ */

export default function LaborDistributionPage() {
  const [distributions, setDistributions] = useState<DistRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [poolFilter, setPoolFilter] = useState<CostPool | "All">("All");
  const [statusFilter, setStatusFilter] = useState<
    "All" | "Unreconciled" | "Reconciled" | "Posted"
  >("All");

  // Process timesheets
  const [showProcess, setShowProcess] = useState(false);
  const [processWeek, setProcessWeek] = useState("");
  const [preview, setPreview] = useState<ProcessPreviewLine[] | null>(null);
  const [processing, setProcessing] = useState(false);

  // Reconcile
  const [showReconcile, setShowReconcile] = useState(false);
  const [reconcileBatchId, setReconcileBatchId] = useState("");
  const [reconciling, setReconciling] = useState(false);

  // Post to GL
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    const { data } = await supabase
      .from("labor_distribution")
      .select(
        "*, person:person!person_id(first_name, last_name), contract:contract!contract_id(name)"
      )
      .order("period_id", { ascending: false });
    if (data) setDistributions(data as unknown as DistRow[]);
    setLoading(false);
  }

  const filtered = distributions.filter((d) => {
    if (poolFilter !== "All" && d.cost_pool !== poolFilter) return false;
    if (statusFilter === "Unreconciled" && d.reconciled_to_payroll)
      return false;
    if (statusFilter === "Reconciled" && (!d.reconciled_to_payroll || d.posted_to_gl))
      return false;
    if (statusFilter === "Posted" && !d.posted_to_gl) return false;
    return true;
  });

  // Totals
  const totalHours = filtered.reduce((s, d) => s + d.hours, 0);
  const totalLabor = filtered.reduce((s, d) => s + d.labor_dollars, 0);
  const totalLoaded = filtered.reduce(
    (s, d) => s + (d.loaded_dollars ?? 0),
    0
  );

  // Summary by cost pool
  const poolSummary = COST_POOLS.map((pool) => {
    const items = filtered.filter((d) => d.cost_pool === pool);
    return {
      pool,
      hours: items.reduce((s, d) => s + d.hours, 0),
      labor: items.reduce((s, d) => s + d.labor_dollars, 0),
      loaded: items.reduce((s, d) => s + (d.loaded_dollars ?? 0), 0),
      count: items.length,
    };
  }).filter((s) => s.count > 0);

  const unpostedCount = distributions.filter((d) => !d.posted_to_gl).length;
  const unreconciledCount = distributions.filter(
    (d) => !d.reconciled_to_payroll
  ).length;

  /* ── Process Timesheets ── */

  async function generatePreview() {
    setError("");
    if (!processWeek) {
      setError("Select a week ending date.");
      return;
    }
    setProcessing(true);

    // Find approved timesheets for this week
    const { data: entries, error: err } = await supabase
      .from("time_entry")
      .select(
        "entry_id, hours, cost_type, contract_id, project_id, timesheet:timesheet!timesheet_id(person_id, week_start_date, person:person!person_id(person_id, first_name, last_name, salary, role:role!role_id(department:department!department_id(unit_id))))"
      )
      .eq("timesheet.status", "Approved")
      .eq("timesheet.week_start_date", processWeek)
      .gt("hours", 0);

    if (err) {
      setError(err.message);
      setProcessing(false);
      return;
    }

    if (!entries || entries.length === 0) {
      setError(
        `No approved timesheet entries found for week starting ${processWeek}.`
      );
      setProcessing(false);
      return;
    }

    // Get current year pools for wrap rates
    const year = new Date(processWeek + "T00:00:00").getFullYear();
    const { data: pools } = await supabase
      .from("ics_pool")
      .select("*")
      .eq("fiscal_year", year);

    const poolMap = new Map<string, IcsPool[]>();
    if (pools) {
      for (const p of pools as IcsPool[]) {
        const key = p.unit_id;
        if (!poolMap.has(key)) poolMap.set(key, []);
        poolMap.get(key)!.push(p);
      }
    }

    function getRate(
      unitId: string,
      poolType: string
    ): number {
      const unitPools = poolMap.get(unitId);
      if (!unitPools) return 0;
      const pool = unitPools.find((p) => p.pool_type === poolType);
      return pool?.provisional_rate ?? 0;
    }

    // Build preview lines — aggregate by person + contract + cost_pool
    const lineMap = new Map<string, ProcessPreviewLine>();

    for (const entry of entries as unknown as TimesheetEntry[]) {
      const ts = entry.timesheet;
      if (!ts?.person) continue;

      const person = ts.person;
      const salary = person.salary ?? 0;
      const hourlyRate = salary / STANDARD_HOURS;
      const unitId = person.role?.department?.unit_id ?? "";

      const costPool = costTypeToPool(entry.cost_type);
      const laborDollars = entry.hours * hourlyRate;

      const fringeRate = getRate(unitId, "Fringe");
      const ohRate = getRate(unitId, "Overhead");
      const gaRate = getRate(unitId, "G_and_A");
      const loadedDollars =
        laborDollars * (1 + fringeRate) * (1 + ohRate) * (1 + gaRate);

      const key = `${person.person_id}|${entry.contract_id ?? "none"}|${costPool}`;

      if (lineMap.has(key)) {
        const existing = lineMap.get(key)!;
        existing.hours += entry.hours;
        existing.labor_dollars += laborDollars;
        existing.loaded_dollars += loadedDollars;
      } else {
        lineMap.set(key, {
          person_id: person.person_id,
          person_name: `${person.first_name} ${person.last_name}`,
          contract_id: entry.contract_id,
          cost_pool: costPool,
          hours: entry.hours,
          labor_dollars: laborDollars,
          loaded_dollars: loadedDollars,
        });
      }
    }

    setPreview(Array.from(lineMap.values()));
    setProcessing(false);
  }

  async function confirmProcess() {
    if (!preview || preview.length === 0) return;
    setProcessing(true);
    setError("");

    // Find period_id for this week
    const weekDate = new Date(processWeek + "T00:00:00");
    const { data: period } = await supabase
      .from("period")
      .select("period_id")
      .eq("period_type", "Month")
      .lte("start_date", processWeek)
      .gte("end_date", processWeek)
      .limit(1)
      .single();

    // If no exact period match, just use the processWeek year + month
    let periodId = period?.period_id ?? null;

    // Fallback: get any period for this fiscal year
    if (!periodId) {
      const fy = weekDate.getFullYear();
      const month = weekDate.getMonth() + 1;
      const { data: fallback } = await supabase
        .from("period")
        .select("period_id")
        .eq("fiscal_year", fy)
        .eq("fiscal_period", month)
        .eq("period_type", "Month")
        .limit(1)
        .single();
      periodId = fallback?.period_id ?? null;
    }

    if (!periodId) {
      setError(
        "No accounting period found for this date. Create a period first."
      );
      setProcessing(false);
      return;
    }

    const rows = preview.map((line) => ({
      period_id: periodId!,
      person_id: line.person_id,
      contract_id: line.contract_id,
      cost_pool: line.cost_pool,
      hours: Number(line.hours.toFixed(2)),
      labor_dollars: Number(line.labor_dollars.toFixed(2)),
      loaded_dollars: Number(line.loaded_dollars.toFixed(2)),
    }));

    const { error: err } = await supabase
      .from("labor_distribution")
      .insert(rows);

    if (err) {
      setError(err.message);
      setProcessing(false);
      return;
    }

    setShowProcess(false);
    setPreview(null);
    setProcessWeek("");
    setProcessing(false);
    await loadData();
  }

  /* ── Reconcile to Payroll ── */

  async function reconcile() {
    if (!reconcileBatchId.trim()) {
      setError("Enter a payroll batch ID.");
      return;
    }
    setReconciling(true);
    setError("");

    const unreconciledIds = distributions
      .filter((d) => !d.reconciled_to_payroll)
      .map((d) => d.distribution_id);

    if (unreconciledIds.length === 0) {
      setError("No unreconciled distributions to reconcile.");
      setReconciling(false);
      return;
    }

    const { error: err } = await supabase
      .from("labor_distribution")
      .update({
        reconciled_to_payroll: true,
        payroll_batch_id: reconcileBatchId.trim(),
      })
      .in("distribution_id", unreconciledIds);

    if (err) {
      setError(err.message);
      setReconciling(false);
      return;
    }

    setShowReconcile(false);
    setReconcileBatchId("");
    setReconciling(false);
    await loadData();
  }

  /* ── Post to GL ── */

  async function postToGL() {
    const unposted = distributions.filter(
      (d) => !d.posted_to_gl && d.reconciled_to_payroll
    );

    if (unposted.length === 0) {
      setError(
        "No reconciled, unposted distributions to post. Reconcile first."
      );
      return;
    }

    if (
      !window.confirm(
        `Post ${unposted.length} distribution(s) to the General Ledger?`
      )
    )
      return;

    setPosting(true);
    setError("");

    // Mark as posted
    const ids = unposted.map((d) => d.distribution_id);
    const { error: err } = await supabase
      .from("labor_distribution")
      .update({ posted_to_gl: true })
      .in("distribution_id", ids);

    if (err) {
      setError(err.message);
      setPosting(false);
      return;
    }

    setPosting(false);
    await loadData();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/financials" className="hover:text-gray-300">
          Financials
        </Link>
        <span>/</span>
        <span className="text-gray-300">Labor Distribution</span>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Labor Distribution
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            {distributions.length} distribution
            {distributions.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setShowProcess(true);
              setPreview(null);
              setError("");
            }}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
          >
            Process Timesheets
          </button>
          <button
            onClick={() => {
              setShowReconcile(true);
              setError("");
            }}
            disabled={unreconciledCount === 0}
            className="rounded-md border border-gray-700 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800 disabled:opacity-40"
          >
            Reconcile ({unreconciledCount})
          </button>
          <button
            onClick={postToGL}
            disabled={
              posting ||
              distributions.filter(
                (d) => !d.posted_to_gl && d.reconciled_to_payroll
              ).length === 0
            }
            className="rounded-md border border-gray-700 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800 disabled:opacity-40"
          >
            {posting ? "Posting..." : `Post to GL (${unpostedCount})`}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* ── Summary Dashboard ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard label="Total Hours" value={totalHours.toFixed(1)} />
        <SummaryCard label="Labor Dollars" value={usd(totalLabor)} />
        <SummaryCard
          label="Loaded Dollars"
          value={usd(totalLoaded)}
          color="text-teal-400"
        />
        <SummaryCard
          label="Wrap Multiplier"
          value={
            totalLabor > 0
              ? `${(totalLoaded / totalLabor).toFixed(3)}x`
              : "—"
          }
        />
      </div>

      {/* Pool breakdown */}
      {poolSummary.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {poolSummary.map((s) => (
            <div
              key={s.pool}
              className="rounded-lg border border-gray-800 bg-gray-900 p-3"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${POOL_STYLES[s.pool]}`}
                >
                  {s.pool.replace(/_/g, " ")}
                </span>
                <span className="text-xs text-gray-500">
                  {s.hours.toFixed(1)} hrs
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold text-white">
                {usd(s.labor)}
              </p>
              <p className="text-xs text-gray-500">
                Loaded: {usd(s.loaded)}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* ── Process Timesheets Panel ── */}
      {showProcess && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">
            Process Approved Timesheets
          </h3>
          <p className="text-xs text-gray-400">
            Converts approved timesheet entries into costed labor distribution
            records. Calculates labor dollars (hours x hourly rate) and loaded
            dollars (with wrap rates applied).
          </p>
          <div className="flex items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Week Starting (Monday)
              </label>
              <input
                type="date"
                className="input-field"
                value={processWeek}
                onChange={(e) => {
                  setProcessWeek(e.target.value);
                  setPreview(null);
                }}
              />
            </div>
            <button
              onClick={generatePreview}
              disabled={processing}
              className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
            >
              {processing ? "Loading..." : "Preview"}
            </button>
            <button
              onClick={() => {
                setShowProcess(false);
                setPreview(null);
                setError("");
              }}
              className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
            >
              Cancel
            </button>
          </div>

          {preview && preview.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-lg border border-gray-700">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-700 bg-gray-800/50">
                    <tr>
                      <th className="px-3 py-2 font-medium text-gray-400">
                        Person
                      </th>
                      <th className="px-3 py-2 font-medium text-gray-400">
                        Cost Pool
                      </th>
                      <th className="px-3 py-2 font-medium text-gray-400 text-right">
                        Hours
                      </th>
                      <th className="px-3 py-2 font-medium text-gray-400 text-right">
                        Labor $
                      </th>
                      <th className="px-3 py-2 font-medium text-gray-400 text-right">
                        Loaded $
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                    {preview.map((line, i) => (
                      <tr key={i} className="bg-gray-900/50">
                        <td className="px-3 py-2 text-white">
                          {line.person_name}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${POOL_STYLES[line.cost_pool]}`}
                          >
                            {line.cost_pool.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-gray-300">
                          {line.hours.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right text-gray-300">
                          {usd(line.labor_dollars)}
                        </td>
                        <td className="px-3 py-2 text-right text-teal-400">
                          {usd(line.loaded_dollars)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-gray-700 bg-gray-800/30">
                    <tr>
                      <td className="px-3 py-2 font-medium text-gray-300">
                        Total
                      </td>
                      <td />
                      <td className="px-3 py-2 text-right font-medium text-white">
                        {preview
                          .reduce((s, l) => s + l.hours, 0)
                          .toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-white">
                        {usd(
                          preview.reduce((s, l) => s + l.labor_dollars, 0)
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-teal-400">
                        {usd(
                          preview.reduce((s, l) => s + l.loaded_dollars, 0)
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <button
                onClick={confirmProcess}
                disabled={processing}
                className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {processing
                  ? "Creating..."
                  : `Confirm & Create ${preview.length} Distribution(s)`}
              </button>
            </div>
          )}

          {preview && preview.length === 0 && (
            <div className="text-sm text-gray-500">
              No entries to process for this period.
            </div>
          )}
        </div>
      )}

      {/* ── Reconcile Panel ── */}
      {showReconcile && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">
            Reconcile to Payroll
          </h3>
          <p className="text-xs text-gray-400">
            Marks {unreconciledCount} unreconciled distribution(s) as
            reconciled and links them to a payroll batch.
          </p>
          <div className="flex items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Payroll Batch ID
              </label>
              <input
                className="input-field"
                value={reconcileBatchId}
                onChange={(e) => setReconcileBatchId(e.target.value)}
                placeholder="e.g. PAY-2026-03"
              />
            </div>
            <button
              onClick={reconcile}
              disabled={reconciling}
              className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
            >
              {reconciling ? "Reconciling..." : "Reconcile"}
            </button>
            <button
              onClick={() => {
                setShowReconcile(false);
                setError("");
              }}
              className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ── Filters ── */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="input-field w-auto"
          value={poolFilter}
          onChange={(e) => setPoolFilter(e.target.value as CostPool | "All")}
        >
          <option value="All">All Cost Pools</option>
          {COST_POOLS.map((p) => (
            <option key={p} value={p}>
              {p.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <select
          className="input-field w-auto"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as "All" | "Unreconciled" | "Reconciled" | "Posted"
            )
          }
        >
          <option value="All">All Statuses</option>
          <option value="Unreconciled">Unreconciled</option>
          <option value="Reconciled">Reconciled (not posted)</option>
          <option value="Posted">Posted to GL</option>
        </select>
      </div>

      {/* ── Distribution Table ── */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Person</th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Contract
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Cost Pool
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Hours
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Labor $
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Loaded $
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Reconciled
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Posted
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((d) => (
              <tr
                key={d.distribution_id}
                className="bg-gray-900 transition-colors hover:bg-gray-800/60"
              >
                <td className="px-4 py-3 text-white">
                  {d.person
                    ? `${d.person.first_name} ${d.person.last_name}`
                    : "—"}
                </td>
                <td className="px-4 py-3 text-gray-300">
                  {d.contract?.name ?? "—"}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${POOL_STYLES[d.cost_pool]}`}
                  >
                    {d.cost_pool.replace(/_/g, " ")}
                  </span>
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {d.hours.toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {usd(d.labor_dollars)}
                </td>
                <td className="px-4 py-3 text-right text-teal-400">
                  {usd(d.loaded_dollars)}
                </td>
                <td className="px-4 py-3">
                  {d.reconciled_to_payroll ? (
                    <span className="rounded-full bg-emerald-900/50 px-2 py-0.5 text-xs font-medium text-emerald-300">
                      Yes
                    </span>
                  ) : (
                    <span className="rounded-full bg-gray-700/50 px-2 py-0.5 text-xs font-medium text-gray-400">
                      No
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {d.posted_to_gl ? (
                    <span className="rounded-full bg-blue-900/50 px-2 py-0.5 text-xs font-medium text-blue-300">
                      Posted
                    </span>
                  ) : (
                    <span className="rounded-full bg-gray-700/50 px-2 py-0.5 text-xs font-medium text-gray-400">
                      No
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          {filtered.length > 0 && (
            <tfoot className="border-t border-gray-700 bg-gray-800/30">
              <tr>
                <td className="px-4 py-3 font-medium text-gray-300">
                  Totals ({filtered.length})
                </td>
                <td />
                <td />
                <td className="px-4 py-3 text-right font-medium text-white">
                  {totalHours.toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right font-medium text-white">
                  {usd(totalLabor)}
                </td>
                <td className="px-4 py-3 text-right font-medium text-teal-400">
                  {usd(totalLoaded)}
                </td>
                <td />
                <td />
              </tr>
            </tfoot>
          )}
        </table>
        {filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-gray-500">
            No distributions found. Process timesheets to create them.
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Small components ── */

function SummaryCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${color ?? "text-white"}`}>
        {value}
      </p>
    </div>
  );
}
