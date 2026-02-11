import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  AccrualFrequency,
  AccrualPlan,
  LeaveBalance,
  LeaveType,
  Person,
} from "@/types/database";

interface BusinessUnitOption {
  unit_id: string;
  name: string;
}

interface PreviewRow {
  person: Person;
  plan: AccrualPlan;
  tenureMonths: number;
  hoursToAccrue: number;
  capped: boolean;
  cappedHours: number;
  newBalance: number;
  existingBalance: LeaveBalance | null;
}

interface RunSummary {
  peopleProcessed: number;
  totalHoursAccrued: number;
  totalCapped: number;
}

const ACCRUAL_FREQUENCIES: AccrualFrequency[] = [
  "Per_Pay_Period",
  "Monthly",
  "Annual",
];

function formatFrequency(f: AccrualFrequency): string {
  return f.replace(/_/g, " ");
}

function formatLeaveType(lt: LeaveType): string {
  return lt.replace(/_/g, " ");
}

function monthsBetween(dateA: Date, dateB: Date): number {
  const years = dateB.getFullYear() - dateA.getFullYear();
  const months = dateB.getMonth() - dateA.getMonth();
  return years * 12 + months;
}

export default function RunAccrualsPage() {
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitOption[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [payPeriodDate, setPayPeriodDate] = useState("");
  const [frequencyFilter, setFrequencyFilter] = useState<AccrualFrequency>("Per_Pay_Period");

  const [loading, setLoading] = useState(true);
  const [previewing, setPreviewing] = useState(false);
  const [running, setRunning] = useState(false);

  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  // Load business units on mount
  useEffect(() => {
    async function load() {
      const { data, error: err } = await supabase
        .from("business_unit")
        .select("unit_id, name")
        .eq("status", "Active")
        .eq("is_deleted", false)
        .order("name");
      if (err) {
        setError(err.message);
      } else if (data) {
        setBusinessUnits(data);
        if (data.length > 0) setSelectedUnitId(data[0].unit_id);
      }
      setLoading(false);
    }
    load();
  }, []);

  // Determine fiscal year from pay period date
  function getFiscalYear(): number {
    if (!payPeriodDate) return new Date().getFullYear();
    const d = new Date(payPeriodDate);
    return d.getFullYear();
  }

  async function handlePreview() {
    if (!selectedUnitId || !payPeriodDate) {
      setError("Please select a business unit and pay period date.");
      return;
    }

    setPreviewing(true);
    setError("");
    setSuccess("");
    setRunSummary(null);
    setPreviewRows([]);
    setShowPreview(false);

    try {
      // 1. Get all active persons in the selected BU via role -> department -> unit
      const { data: persons, error: persErr } = await supabase
        .from("person")
        .select(
          "*, role!inner(role_id, department_id, department!inner(department_id, unit_id))"
        )
        .eq("status", "Active")
        .eq("is_deleted", false)
        .eq("role.department.unit_id", selectedUnitId);

      if (persErr) throw new Error(`Failed to load persons: ${persErr.message}`);
      if (!persons || persons.length === 0) {
        setError("No active persons found in the selected business unit.");
        setPreviewing(false);
        return;
      }

      // 2. Get all active accrual plans for the BU filtered by frequency
      const { data: plans, error: planErr } = await supabase
        .from("accrual_plan")
        .select("*")
        .eq("unit_id", selectedUnitId)
        .eq("is_active", true)
        .eq("accrual_frequency", frequencyFilter);

      if (planErr) throw new Error(`Failed to load accrual plans: ${planErr.message}`);
      if (!plans || plans.length === 0) {
        setError(
          `No active accrual plans found for this business unit with frequency "${formatFrequency(frequencyFilter)}".`
        );
        setPreviewing(false);
        return;
      }

      const typedPlans = plans as AccrualPlan[];
      const typedPersons = persons as Person[];
      const fiscalYear = getFiscalYear();
      const now = new Date();

      // 3. Get existing leave balances for all persons in this fiscal year
      const personIds = typedPersons.map((p) => p.person_id);
      const { data: balances, error: balErr } = await supabase
        .from("leave_balance")
        .select("*")
        .in("person_id", personIds)
        .eq("fiscal_year", fiscalYear);

      if (balErr) throw new Error(`Failed to load leave balances: ${balErr.message}`);

      const typedBalances = (balances ?? []) as LeaveBalance[];

      // Index balances by person_id + leave_type
      const balanceMap = new Map<string, LeaveBalance>();
      for (const b of typedBalances) {
        balanceMap.set(`${b.person_id}::${b.leave_type}`, b);
      }

      // 4. For each person, match applicable plans and compute accruals
      const rows: PreviewRow[] = [];

      for (const person of typedPersons) {
        const hireDate = new Date(person.hire_date);
        const tenure = monthsBetween(hireDate, now);

        for (const plan of typedPlans) {
          // Check tenure range
          const aboveMin = tenure >= plan.tenure_start_months;
          const belowMax =
            plan.tenure_end_months === null || tenure < plan.tenure_end_months;
          if (!aboveMin || !belowMax) continue;

          const existingBalance = balanceMap.get(
            `${person.person_id}::${plan.leave_type}`
          ) ?? null;

          let hoursToAccrue = plan.accrual_rate_hours;
          let capped = false;
          let cappedHours = hoursToAccrue;
          let newBalance = hoursToAccrue;

          if (existingBalance) {
            const projectedAccrued = existingBalance.accrued_ytd + hoursToAccrue;
            const projectedBalance =
              existingBalance.beginning_balance +
              projectedAccrued -
              existingBalance.used_ytd +
              existingBalance.adjusted_hours;

            if (
              plan.max_balance_hours !== null &&
              projectedBalance > plan.max_balance_hours
            ) {
              capped = true;
              // Cap: reduce hours so balance exactly hits max
              const allowable =
                plan.max_balance_hours -
                (existingBalance.beginning_balance +
                  existingBalance.accrued_ytd -
                  existingBalance.used_ytd +
                  existingBalance.adjusted_hours);
              cappedHours = Math.max(0, allowable);
              newBalance =
                existingBalance.beginning_balance +
                existingBalance.accrued_ytd +
                cappedHours -
                existingBalance.used_ytd +
                existingBalance.adjusted_hours;
            } else {
              cappedHours = hoursToAccrue;
              newBalance = projectedBalance;
            }
          } else {
            // No existing balance: new record
            if (
              plan.max_balance_hours !== null &&
              hoursToAccrue > plan.max_balance_hours
            ) {
              capped = true;
              cappedHours = plan.max_balance_hours;
              newBalance = plan.max_balance_hours;
            } else {
              cappedHours = hoursToAccrue;
              newBalance = hoursToAccrue;
            }
          }

          rows.push({
            person,
            plan,
            tenureMonths: tenure,
            hoursToAccrue,
            capped,
            cappedHours,
            newBalance,
            existingBalance,
          });
        }
      }

      if (rows.length === 0) {
        setError("No person/plan matches found based on current tenure ranges.");
        setPreviewing(false);
        return;
      }

      setPreviewRows(rows);
      setShowPreview(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "An unknown error occurred.");
    } finally {
      setPreviewing(false);
    }
  }

  async function handleRunAccruals() {
    if (previewRows.length === 0) return;

    setRunning(true);
    setError("");
    setSuccess("");
    setRunSummary(null);

    const fiscalYear = getFiscalYear();
    let peopleProcessed = new Set<string>();
    let totalHoursAccrued = 0;
    let totalCapped = 0;
    const errors: string[] = [];

    for (const row of previewRows) {
      const hours = row.cappedHours;
      if (hours <= 0 && row.capped) {
        totalCapped++;
        peopleProcessed.add(row.person.person_id);
        continue;
      }

      if (row.capped) totalCapped++;

      try {
        let balanceId: string;

        if (row.existingBalance) {
          // Update existing leave_balance
          const newAccruedYtd = row.existingBalance.accrued_ytd + hours;
          const newCurrentBalance =
            row.existingBalance.beginning_balance +
            newAccruedYtd -
            row.existingBalance.used_ytd +
            row.existingBalance.adjusted_hours;

          const { error: updErr } = await supabase
            .from("leave_balance")
            .update({
              accrued_ytd: newAccruedYtd,
              current_balance: newCurrentBalance,
              last_accrual_date: payPeriodDate,
            })
            .eq("balance_id", row.existingBalance.balance_id);

          if (updErr) {
            errors.push(
              `Failed to update balance for ${row.person.first_name} ${row.person.last_name} (${row.plan.leave_type}): ${updErr.message}`
            );
            continue;
          }

          balanceId = row.existingBalance.balance_id;
        } else {
          // Create new leave_balance
          const { data: newBal, error: insErr } = await supabase
            .from("leave_balance")
            .insert({
              person_id: row.person.person_id,
              leave_type: row.plan.leave_type,
              fiscal_year: fiscalYear,
              beginning_balance: 0,
              accrued_ytd: hours,
              used_ytd: 0,
              adjusted_hours: 0,
              current_balance: hours,
              last_accrual_date: payPeriodDate,
            })
            .select("balance_id")
            .single();

          if (insErr || !newBal) {
            errors.push(
              `Failed to create balance for ${row.person.first_name} ${row.person.last_name} (${row.plan.leave_type}): ${insErr?.message ?? "Unknown error"}`
            );
            continue;
          }

          balanceId = newBal.balance_id;
        }

        // Create leave_adjustment as audit trail
        const { error: adjErr } = await supabase
          .from("leave_adjustment")
          .insert({
            balance_id: balanceId,
            person_id: row.person.person_id,
            leave_type: row.plan.leave_type,
            fiscal_year: fiscalYear,
            adjustment_hours: hours,
            reason: `Accrual run - ${payPeriodDate}`,
          });

        if (adjErr) {
          errors.push(
            `Balance updated but audit trail failed for ${row.person.first_name} ${row.person.last_name} (${row.plan.leave_type}): ${adjErr.message}`
          );
        }

        totalHoursAccrued += hours;
        peopleProcessed.add(row.person.person_id);
      } catch (e: unknown) {
        errors.push(
          `Unexpected error for ${row.person.first_name} ${row.person.last_name}: ${e instanceof Error ? e.message : "Unknown"}`
        );
      }
    }

    const summary: RunSummary = {
      peopleProcessed: peopleProcessed.size,
      totalHoursAccrued,
      totalCapped,
    };

    setRunSummary(summary);

    if (errors.length > 0) {
      setError(
        `Completed with ${errors.length} error(s):\n${errors.join("\n")}`
      );
    } else {
      setSuccess(
        `Accrual run completed successfully. ${summary.peopleProcessed} people processed, ${summary.totalHoursAccrued.toFixed(2)} total hours accrued, ${summary.totalCapped} capped.`
      );
    }

    setRunning(false);
    setShowPreview(false);
    setPreviewRows([]);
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
      <div className="flex items-center gap-3">
        <Link
          to="/admin"
          className="text-gray-500 hover:text-gray-300 text-sm"
        >
          Admin
        </Link>
        <span className="text-gray-600">/</span>
        <h1 className="text-2xl font-bold text-white">Run Accruals</h1>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300 whitespace-pre-wrap">
          {error}
        </div>
      )}

      {/* Success Banner */}
      {success && (
        <div className="rounded-md border border-emerald-700 bg-emerald-900/50 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      )}

      {/* Summary Panel */}
      {runSummary && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
          <h3 className="text-sm font-semibold text-white mb-4">
            Accrual Run Summary
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-md border border-gray-700 bg-gray-800/50 p-4 text-center">
              <div className="text-2xl font-bold text-teal-400">
                {runSummary.peopleProcessed}
              </div>
              <div className="text-xs text-gray-400 mt-1">People Processed</div>
            </div>
            <div className="rounded-md border border-gray-700 bg-gray-800/50 p-4 text-center">
              <div className="text-2xl font-bold text-teal-400">
                {runSummary.totalHoursAccrued.toFixed(2)}
              </div>
              <div className="text-xs text-gray-400 mt-1">
                Total Hours Accrued
              </div>
            </div>
            <div className="rounded-md border border-gray-700 bg-gray-800/50 p-4 text-center">
              <div className="text-2xl font-bold text-amber-400">
                {runSummary.totalCapped}
              </div>
              <div className="text-xs text-gray-400 mt-1">Capped</div>
            </div>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-4">
        <h3 className="text-sm font-semibold text-white">Accrual Parameters</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Business Unit Selector */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-400">
              Business Unit
            </label>
            <select
              className="input-field w-full"
              value={selectedUnitId}
              onChange={(e) => {
                setSelectedUnitId(e.target.value);
                setShowPreview(false);
                setPreviewRows([]);
                setRunSummary(null);
                setSuccess("");
              }}
            >
              <option value="">Select business unit...</option>
              {businessUnits.map((bu) => (
                <option key={bu.unit_id} value={bu.unit_id}>
                  {bu.name}
                </option>
              ))}
            </select>
          </div>

          {/* Pay Period Date */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-400">
              Pay Period Date
            </label>
            <input
              type="date"
              className="input-field w-full"
              value={payPeriodDate}
              onChange={(e) => {
                setPayPeriodDate(e.target.value);
                setShowPreview(false);
                setPreviewRows([]);
                setRunSummary(null);
                setSuccess("");
              }}
            />
          </div>

          {/* Accrual Frequency Filter */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-400">
              Accrual Frequency
            </label>
            <select
              className="input-field w-full"
              value={frequencyFilter}
              onChange={(e) => {
                setFrequencyFilter(e.target.value as AccrualFrequency);
                setShowPreview(false);
                setPreviewRows([]);
                setRunSummary(null);
                setSuccess("");
              }}
            >
              {ACCRUAL_FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {formatFrequency(f)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-2 pt-2">
          <button
            onClick={handlePreview}
            disabled={previewing || !selectedUnitId || !payPeriodDate}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {previewing ? "Calculating..." : "Preview"}
          </button>
          {showPreview && previewRows.length > 0 && (
            <button
              onClick={handleRunAccruals}
              disabled={running}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {running ? "Running..." : "Run Accruals"}
            </button>
          )}
        </div>
      </div>

      {/* Preview Table */}
      {showPreview && previewRows.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              Accrual Preview — {previewRows.length} line(s)
            </h3>
            <span className="text-xs text-gray-500">
              Fiscal Year: {getFiscalYear()} | Frequency:{" "}
              {formatFrequency(frequencyFilter)}
            </span>
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-800">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-800 bg-gray-900/50">
                <tr>
                  <th className="px-4 py-3 font-medium text-gray-400">
                    Person Name
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400">
                    Leave Type
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400">Plan</th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-right">
                    Tenure (months)
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-right">
                    Hours to Accrue
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-center">
                    Capped?
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-right">
                    New Balance
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {previewRows.map((row, idx) => (
                  <tr
                    key={`${row.person.person_id}-${row.plan.plan_id}-${idx}`}
                    className="bg-gray-900 transition-colors hover:bg-gray-800/60"
                  >
                    <td className="px-4 py-3 text-white">
                      {row.person.first_name} {row.person.last_name}
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      {formatLeaveType(row.plan.leave_type)}
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      {row.plan.plan_name}
                    </td>
                    <td className="px-4 py-3 text-gray-300 text-right">
                      {row.tenureMonths}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={
                          row.capped ? "text-amber-400" : "text-gray-300"
                        }
                      >
                        {row.cappedHours.toFixed(2)}
                        {row.capped && row.cappedHours < row.hoursToAccrue && (
                          <span className="ml-1 text-xs text-gray-500">
                            (of {row.hoursToAccrue.toFixed(2)})
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {row.capped ? (
                        <span className="rounded-full bg-amber-900/50 px-2 py-0.5 text-xs font-medium text-amber-300">
                          Yes
                        </span>
                      ) : (
                        <span className="text-xs text-gray-600">No</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-300 text-right">
                      {row.newBalance.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-gray-700 bg-gray-900/80">
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-3 text-sm font-medium text-gray-400"
                  >
                    Totals
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-semibold text-white">
                    {previewRows
                      .reduce((sum, r) => sum + r.cappedHours, 0)
                      .toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-center text-sm font-medium text-amber-400">
                    {previewRows.filter((r) => r.capped).length}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-semibold text-white">
                    {previewRows
                      .reduce((sum, r) => sum + r.newBalance, 0)
                      .toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Empty state when no preview */}
      {!showPreview && !runSummary && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 py-12 text-center">
          <p className="text-sm text-gray-500">
            Select a business unit, pay period date, and frequency, then click
            Preview to calculate accruals.
          </p>
        </div>
      )}
    </div>
  );
}
