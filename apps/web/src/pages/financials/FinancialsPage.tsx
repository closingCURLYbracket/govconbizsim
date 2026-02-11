import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  IcsPool,
  IndirectRate,
  RateType,
  BaseType,
  SubmissionStatus,
  PayPeriodType,
} from "@/types/database";

/* ── Constants ── */

const RATE_TYPES: RateType[] = [
  "Fringe",
  "Overhead",
  "G_and_A",
  "Material_Handling",
  "B_and_P",
  "IR_and_D",
];
const BASE_TYPES: BaseType[] = [
  "Direct_Labor",
  "Total_Cost",
  "Value_Added",
  "Direct_Material",
];
const SUBMISSION_STATUSES: SubmissionStatus[] = [
  "Draft",
  "Provisional",
  "Final",
  "Audited",
];

const STATUS_STYLES: Record<SubmissionStatus, string> = {
  Draft: "bg-gray-700/50 text-gray-300",
  Provisional: "bg-amber-900/50 text-amber-300",
  Final: "bg-emerald-900/50 text-emerald-300",
  Audited: "bg-blue-900/50 text-blue-300",
};

const PAY_PERIODS: {
  type: PayPeriodType;
  label: string;
  periodsPerYear: number;
  hoursPerPeriod: number;
}[] = [
  { type: "Weekly", label: "Weekly", periodsPerYear: 52, hoursPerPeriod: 40 },
  {
    type: "Bi_Weekly",
    label: "Bi-Weekly",
    periodsPerYear: 26,
    hoursPerPeriod: 80,
  },
  {
    type: "Semi_Monthly",
    label: "Semi-Monthly",
    periodsPerYear: 24,
    hoursPerPeriod: 86.67,
  },
  {
    type: "Monthly",
    label: "Monthly",
    periodsPerYear: 12,
    hoursPerPeriod: 173.33,
  },
];

const STANDARD_HOURS = 2080;

interface BUOption {
  unit_id: string;
  name: string;
}
interface PeriodOption {
  period_id: string;
  fiscal_year: number;
  fiscal_period: number;
}
interface PersonOption {
  person_id: string;
  first_name: string;
  last_name: string;
  salary: number | null;
  role: { department: { unit_id: string } } | null;
}

const TABS = [
  { key: "pools", label: "Rate Pools" },
  { key: "rates", label: "Indirect Rates" },
  { key: "wrap-rate", label: "Wrap Rate Builder" },
  { key: "labor-cost", label: "Labor Cost Calculator" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function usd(value: number | null | undefined): string {
  if (value == null) return "—";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function pct(value: number | null | undefined): string {
  if (value == null) return "—";
  return `${(value * 100).toFixed(2)}%`;
}

function rate4(value: number | null | undefined): string {
  if (value == null) return "—";
  return value.toFixed(4);
}

/* ══════════════════════════════════════════════
   Main Page
   ══════════════════════════════════════════════ */

export default function FinancialsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("tab") as TabKey) || "pools";

  function setTab(t: TabKey) {
    setSearchParams({ tab: t });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Financials</h1>
        <div className="flex gap-2">
          <Link
            to="/financials/labor-distribution"
            className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Labor Distribution
          </Link>
          <Link
            to="/financials/accounts"
            className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Chart of Accounts
          </Link>
          <Link
            to="/financials/labor-costs"
            className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Labor Costs
          </Link>
          <Link
            to="/financials/backlog"
            className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Backlog
          </Link>
          <Link
            to="/financials/billing"
            className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Billing
          </Link>
          <Link
            to="/financials/cash-flow"
            className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Cash Flow
          </Link>
          <Link
            to="/financials/allocations"
            className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Allocations
          </Link>
          <Link
            to="/financials/revenue"
            className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Revenue
          </Link>
          <Link
            to="/financials/billing-schedule"
            className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Billing Schedule
          </Link>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 rounded-lg bg-gray-900 p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.key
                ? "bg-gray-800 text-teal-400"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "pools" && <PoolsTab />}
      {tab === "rates" && <RatesTab />}
      {tab === "wrap-rate" && <WrapRateTab />}
      {tab === "labor-cost" && <LaborCostTab />}
    </div>
  );
}

/* ══════════════════════════════════════════════
   Tab 1: Rate Pools (ics_pool)
   ══════════════════════════════════════════════ */

function PoolsTab() {
  const [pools, setPools] = useState<IcsPool[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [unitFilter, setUnitFilter] = useState("All");
  const [yearFilter, setYearFilter] = useState(String(new Date().getFullYear()));

  // Create / edit
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    unit_id: "",
    fiscal_year: String(new Date().getFullYear()),
    pool_type: "Fringe" as RateType,
    base_description: "",
    base_amount: "",
    pool_amount: "",
    submission_status: "Draft" as SubmissionStatus,
  });

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    const [poolRes, unitRes] = await Promise.all([
      supabase
        .from("ics_pool")
        .select("*")
        .order("fiscal_year", { ascending: false }),
      supabase
        .from("business_unit")
        .select("unit_id, name")
        .eq("is_deleted", false)
        .order("name"),
    ]);
    if (poolRes.data) setPools(poolRes.data as IcsPool[]);
    if (unitRes.data) setUnits(unitRes.data);
    setLoading(false);
  }

  const years = [...new Set(pools.map((p) => p.fiscal_year))].sort(
    (a, b) => b - a
  );

  const filtered = pools.filter((p) => {
    if (unitFilter !== "All" && p.unit_id !== unitFilter) return false;
    if (yearFilter !== "All" && p.fiscal_year !== Number(yearFilter))
      return false;
    return true;
  });

  function openCreate() {
    setEditId(null);
    setForm({
      unit_id: units[0]?.unit_id ?? "",
      fiscal_year: String(new Date().getFullYear()),
      pool_type: "Fringe",
      base_description: "",
      base_amount: "",
      pool_amount: "",
      submission_status: "Draft",
    });
    setShowForm(true);
    setError("");
  }

  function openEdit(pool: IcsPool) {
    setEditId(pool.pool_id);
    setForm({
      unit_id: pool.unit_id,
      fiscal_year: String(pool.fiscal_year),
      pool_type: pool.pool_type,
      base_description: pool.base_description ?? "",
      base_amount: String(pool.base_amount),
      pool_amount: String(pool.pool_amount),
      submission_status: pool.submission_status,
    });
    setShowForm(true);
    setError("");
  }

  async function savePool() {
    setSaving(true);
    setError("");

    const baseAmt = Number(form.base_amount) || 0;
    const poolAmt = Number(form.pool_amount) || 0;
    const provRate = baseAmt > 0 ? poolAmt / baseAmt : null;

    const payload = {
      unit_id: form.unit_id,
      fiscal_year: Number(form.fiscal_year),
      pool_type: form.pool_type,
      base_description: form.base_description || null,
      base_amount: baseAmt,
      pool_amount: poolAmt,
      provisional_rate: provRate ? Number(provRate.toFixed(4)) : null,
      submission_status: form.submission_status,
    };

    if (editId) {
      const { error: err } = await supabase
        .from("ics_pool")
        .update(payload)
        .eq("pool_id", editId);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
    } else {
      const { error: err } = await supabase.from("ics_pool").insert(payload);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
    }

    setShowForm(false);
    setEditId(null);
    setSaving(false);
    await loadData();
  }

  async function deletePool(poolId: string) {
    if (!window.confirm("Delete this pool?")) return;
    await supabase.from("ics_pool").delete().eq("pool_id", poolId);
    await loadData();
  }

  function unitName(unitId: string) {
    return units.find((u) => u.unit_id === unitId)?.name ?? "—";
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={error} />}

      {/* Filters + actions */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="input-field w-auto"
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
        >
          <option value="All">All Business Units</option>
          {units.map((u) => (
            <option key={u.unit_id} value={u.unit_id}>
              {u.name}
            </option>
          ))}
        </select>
        <select
          className="input-field w-auto"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
        >
          <option value="All">All Years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <button
          onClick={openCreate}
          className="ml-auto rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
        >
          New Pool
        </button>
      </div>

      {/* Inline form */}
      {showForm && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">
            {editId ? "Edit Pool" : "New Pool"}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Business Unit
              </label>
              <select
                className="input-field"
                value={form.unit_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, unit_id: e.target.value }))
                }
              >
                <option value="">Select...</option>
                {units.map((u) => (
                  <option key={u.unit_id} value={u.unit_id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Fiscal Year
              </label>
              <input
                type="number"
                className="input-field"
                value={form.fiscal_year}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fiscal_year: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Pool Type
              </label>
              <select
                className="input-field"
                value={form.pool_type}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    pool_type: e.target.value as RateType,
                  }))
                }
              >
                {RATE_TYPES.map((r) => (
                  <option key={r} value={r}>
                    {r.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Status
              </label>
              <select
                className="input-field"
                value={form.submission_status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    submission_status: e.target.value as SubmissionStatus,
                  }))
                }
              >
                {SUBMISSION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Base Description
              </label>
              <input
                className="input-field"
                value={form.base_description}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    base_description: e.target.value,
                  }))
                }
                placeholder="e.g. Direct Labor Dollars"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Base Amount ($)
              </label>
              <input
                type="number"
                className="input-field"
                value={form.base_amount}
                onChange={(e) =>
                  setForm((f) => ({ ...f, base_amount: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Pool Amount ($)
              </label>
              <input
                type="number"
                className="input-field"
                value={form.pool_amount}
                onChange={(e) =>
                  setForm((f) => ({ ...f, pool_amount: e.target.value }))
                }
              />
            </div>
          </div>
          {/* Preview auto-calculated rate */}
          {Number(form.base_amount) > 0 && (
            <p className="text-xs text-gray-400">
              Provisional Rate:{" "}
              <span className="text-teal-400">
                {(Number(form.pool_amount) / Number(form.base_amount)).toFixed(
                  4
                )}
              </span>{" "}
              ({pct(Number(form.pool_amount) / Number(form.base_amount))})
            </p>
          )}
          <div className="flex gap-2">
            <button
              onClick={savePool}
              disabled={saving}
              className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
            >
              {saving ? "Saving..." : editId ? "Save" : "Create"}
            </button>
            <button
              onClick={() => {
                setShowForm(false);
                setError("");
              }}
              className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">BU</th>
              <th className="px-4 py-3 font-medium text-gray-400">Year</th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Pool Type
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Base Desc.
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Base Amt
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Pool Amt
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Prov. Rate
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Claimed
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Final
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">Status</th>
              <th className="px-4 py-3 w-20" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((p) => (
              <tr
                key={p.pool_id}
                className="bg-gray-900 transition-colors hover:bg-gray-800/60"
              >
                <td className="px-4 py-3 text-white">{unitName(p.unit_id)}</td>
                <td className="px-4 py-3 text-gray-300">{p.fiscal_year}</td>
                <td className="px-4 py-3 text-gray-300">
                  {p.pool_type.replace(/_/g, " ")}
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {p.base_description ?? "—"}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {usd(p.base_amount)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {usd(p.pool_amount)}
                </td>
                <td className="px-4 py-3 text-right text-teal-400">
                  {rate4(p.provisional_rate)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {rate4(p.claimed_rate)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {rate4(p.final_rate)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[p.submission_status]}`}
                  >
                    {p.submission_status}
                  </span>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button
                    onClick={() => openEdit(p)}
                    className="text-gray-500 hover:text-teal-400 text-xs"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deletePool(p.pool_id)}
                    className="text-gray-600 hover:text-red-400 text-xs"
                  >
                    Del
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-gray-500">
            No rate pools found. Create one to get started.
          </div>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════
   Tab 2: Indirect Rates
   ══════════════════════════════════════════════ */

function RatesTab() {
  const [rates, setRates] = useState<(IndirectRate & { period?: PeriodOption })[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [unitFilter, setUnitFilter] = useState("All");
  const [yearFilter, setYearFilter] = useState("All");

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    unit_id: "",
    period_id: "",
    rate_type: "Fringe" as RateType,
    base_type: "Direct_Labor" as BaseType,
    provisional_rate: "",
    target_rate: "",
    actual_rate: "",
    final_rate: "",
    submission_status: "Draft" as SubmissionStatus,
  });

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    const [rateRes, unitRes, periodRes] = await Promise.all([
      supabase
        .from("indirect_rates")
        .select("*, period:period!period_id(period_id, fiscal_year, fiscal_period)")
        .order("rate_type"),
      supabase
        .from("business_unit")
        .select("unit_id, name")
        .eq("is_deleted", false)
        .order("name"),
      supabase
        .from("period")
        .select("period_id, fiscal_year, fiscal_period")
        .eq("period_type", "Month")
        .order("fiscal_year", { ascending: false }),
    ]);
    if (rateRes.data) setRates(rateRes.data as unknown as (IndirectRate & { period?: PeriodOption })[]);
    if (unitRes.data) setUnits(unitRes.data);
    if (periodRes.data) setPeriods(periodRes.data);
    setLoading(false);
  }

  const years = [...new Set(periods.map((p) => p.fiscal_year))].sort(
    (a, b) => b - a
  );

  const filtered = rates.filter((r) => {
    if (unitFilter !== "All" && r.unit_id !== unitFilter) return false;
    if (yearFilter !== "All" && r.period?.fiscal_year !== Number(yearFilter))
      return false;
    return true;
  });

  function openCreate() {
    setEditId(null);
    setForm({
      unit_id: units[0]?.unit_id ?? "",
      period_id: periods[0]?.period_id ?? "",
      rate_type: "Fringe",
      base_type: "Direct_Labor",
      provisional_rate: "",
      target_rate: "",
      actual_rate: "",
      final_rate: "",
      submission_status: "Draft",
    });
    setShowForm(true);
    setError("");
  }

  function openEdit(r: IndirectRate) {
    setEditId(r.rate_id);
    setForm({
      unit_id: r.unit_id,
      period_id: r.period_id,
      rate_type: r.rate_type,
      base_type: r.base_type,
      provisional_rate: r.provisional_rate != null ? String(r.provisional_rate) : "",
      target_rate: r.target_rate != null ? String(r.target_rate) : "",
      actual_rate: r.actual_rate != null ? String(r.actual_rate) : "",
      final_rate: r.final_rate != null ? String(r.final_rate) : "",
      submission_status: r.submission_status,
    });
    setShowForm(true);
    setError("");
  }

  async function saveRate() {
    setSaving(true);
    setError("");

    const payload = {
      unit_id: form.unit_id,
      period_id: form.period_id,
      rate_type: form.rate_type,
      base_type: form.base_type,
      provisional_rate: form.provisional_rate ? Number(form.provisional_rate) : null,
      target_rate: form.target_rate ? Number(form.target_rate) : null,
      actual_rate: form.actual_rate ? Number(form.actual_rate) : null,
      final_rate: form.final_rate ? Number(form.final_rate) : null,
      submission_status: form.submission_status,
    };

    if (editId) {
      const { error: err } = await supabase
        .from("indirect_rates")
        .update(payload)
        .eq("rate_id", editId);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
    } else {
      const { error: err } = await supabase
        .from("indirect_rates")
        .insert(payload);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
    }

    setShowForm(false);
    setEditId(null);
    setSaving(false);
    await loadData();
  }

  async function deleteRate(rateId: string) {
    if (!window.confirm("Delete this rate?")) return;
    await supabase.from("indirect_rates").delete().eq("rate_id", rateId);
    await loadData();
  }

  function unitName(uid: string) {
    return units.find((u) => u.unit_id === uid)?.name ?? "—";
  }

  function periodLabel(p?: PeriodOption) {
    if (!p) return "—";
    return `FY${p.fiscal_year} P${p.fiscal_period}`;
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={error} />}

      <div className="flex flex-wrap items-center gap-3">
        <select
          className="input-field w-auto"
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
        >
          <option value="All">All Business Units</option>
          {units.map((u) => (
            <option key={u.unit_id} value={u.unit_id}>
              {u.name}
            </option>
          ))}
        </select>
        <select
          className="input-field w-auto"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
        >
          <option value="All">All Years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              FY {y}
            </option>
          ))}
        </select>
        <button
          onClick={openCreate}
          className="ml-auto rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
        >
          New Rate
        </button>
      </div>

      {showForm && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">
            {editId ? "Edit Rate" : "New Rate"}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Business Unit
              </label>
              <select
                className="input-field"
                value={form.unit_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, unit_id: e.target.value }))
                }
              >
                <option value="">Select...</option>
                {units.map((u) => (
                  <option key={u.unit_id} value={u.unit_id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Period
              </label>
              <select
                className="input-field"
                value={form.period_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, period_id: e.target.value }))
                }
              >
                <option value="">Select...</option>
                {periods.map((p) => (
                  <option key={p.period_id} value={p.period_id}>
                    FY{p.fiscal_year} P{p.fiscal_period}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Rate Type
              </label>
              <select
                className="input-field"
                value={form.rate_type}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    rate_type: e.target.value as RateType,
                  }))
                }
              >
                {RATE_TYPES.map((r) => (
                  <option key={r} value={r}>
                    {r.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Base Type
              </label>
              <select
                className="input-field"
                value={form.base_type}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    base_type: e.target.value as BaseType,
                  }))
                }
              >
                {BASE_TYPES.map((b) => (
                  <option key={b} value={b}>
                    {b.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Provisional Rate
              </label>
              <input
                type="number"
                step="0.0001"
                className="input-field"
                value={form.provisional_rate}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    provisional_rate: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Target Rate
              </label>
              <input
                type="number"
                step="0.0001"
                className="input-field"
                value={form.target_rate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, target_rate: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Actual Rate
              </label>
              <input
                type="number"
                step="0.0001"
                className="input-field"
                value={form.actual_rate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, actual_rate: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Final Rate
              </label>
              <input
                type="number"
                step="0.0001"
                className="input-field"
                value={form.final_rate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, final_rate: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Status
              </label>
              <select
                className="input-field"
                value={form.submission_status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    submission_status: e.target.value as SubmissionStatus,
                  }))
                }
              >
                {SUBMISSION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={saveRate}
              disabled={saving}
              className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
            >
              {saving ? "Saving..." : editId ? "Save" : "Create"}
            </button>
            <button
              onClick={() => {
                setShowForm(false);
                setError("");
              }}
              className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">BU</th>
              <th className="px-4 py-3 font-medium text-gray-400">Period</th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Rate Type
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Base Type
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Prov.
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Target
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Actual
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Final
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">Status</th>
              <th className="px-4 py-3 w-20" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((r) => (
              <tr
                key={r.rate_id}
                className="bg-gray-900 transition-colors hover:bg-gray-800/60"
              >
                <td className="px-4 py-3 text-white">{unitName(r.unit_id)}</td>
                <td className="px-4 py-3 text-gray-300">
                  {periodLabel(r.period)}
                </td>
                <td className="px-4 py-3 text-gray-300">
                  {r.rate_type.replace(/_/g, " ")}
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {r.base_type.replace(/_/g, " ")}
                </td>
                <td className="px-4 py-3 text-right text-teal-400">
                  {rate4(r.provisional_rate)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {rate4(r.target_rate)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {rate4(r.actual_rate)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {rate4(r.final_rate)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[r.submission_status]}`}
                  >
                    {r.submission_status}
                  </span>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button
                    onClick={() => openEdit(r)}
                    className="text-gray-500 hover:text-teal-400 text-xs"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deleteRate(r.rate_id)}
                    className="text-gray-600 hover:text-red-400 text-xs"
                  >
                    Del
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-gray-500">
            No indirect rates found.
          </div>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════
   Tab 3: Wrap Rate Builder
   ══════════════════════════════════════════════ */

function WrapRateTab() {
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [pools, setPools] = useState<IcsPool[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPerson, setSelectedPerson] = useState("");
  const [selectedYear, setSelectedYear] = useState(
    String(new Date().getFullYear())
  );
  const [billRate, setBillRate] = useState<number | null>(null);

  useEffect(() => {
    async function load() {
      const [pplRes, poolRes] = await Promise.all([
        supabase
          .from("person")
          .select(
            "person_id, first_name, last_name, salary, role:role!role_id(department:department!department_id(unit_id))"
          )
          .eq("is_deleted", false)
          .order("last_name"),
        supabase.from("ics_pool").select("*").order("fiscal_year", { ascending: false }),
      ]);
      if (pplRes.data) setPeople(pplRes.data as unknown as PersonOption[]);
      if (poolRes.data) setPools(poolRes.data as IcsPool[]);
      setLoading(false);
    }
    load();
  }, []);

  // When person changes, look up their bill rate from contract_labor
  useEffect(() => {
    if (!selectedPerson) {
      setBillRate(null);
      return;
    }
    async function fetchBillRate() {
      const { data } = await supabase
        .from("contract_labor")
        .select("bill_rate")
        .eq("assigned_person_id", selectedPerson)
        .not("bill_rate", "is", null)
        .limit(1)
        .single();
      setBillRate(data?.bill_rate ?? null);
    }
    fetchBillRate();
  }, [selectedPerson]);

  const years = [...new Set(pools.map((p) => p.fiscal_year))].sort(
    (a, b) => b - a
  );

  const person = people.find((p) => p.person_id === selectedPerson);
  const salary = person?.salary ?? null;
  const unitId = person?.role?.department?.unit_id ?? null;

  // Get rates for this person's BU and selected year
  function getPoolRate(poolType: RateType): number | null {
    if (!unitId) return null;
    const pool = pools.find(
      (p) =>
        p.unit_id === unitId &&
        p.fiscal_year === Number(selectedYear) &&
        p.pool_type === poolType
    );
    return pool?.provisional_rate ?? null;
  }

  const baseHourly = salary != null ? salary / STANDARD_HOURS : null;
  const fringeRate = getPoolRate("Fringe");
  const ohRate = getPoolRate("Overhead");
  const gaRate = getPoolRate("G_and_A");

  let loadedHourly: number | null = null;
  if (baseHourly != null) {
    loadedHourly =
      baseHourly *
      (1 + (fringeRate ?? 0)) *
      (1 + (ohRate ?? 0)) *
      (1 + (gaRate ?? 0));
  }
  const loadedAnnual = loadedHourly != null ? loadedHourly * STANDARD_HOURS : null;

  let margin: number | null = null;
  if (billRate != null && loadedHourly != null && billRate > 0) {
    margin = ((billRate - loadedHourly) / billRate) * 100;
  }

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">
            Employee
          </label>
          <select
            className="input-field w-auto"
            value={selectedPerson}
            onChange={(e) => setSelectedPerson(e.target.value)}
          >
            <option value="">Select person...</option>
            {people.map((p) => (
              <option key={p.person_id} value={p.person_id}>
                {p.first_name} {p.last_name}
                {p.salary != null ? ` (${usd(p.salary)})` : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">
            Fiscal Year
          </label>
          <select
            className="input-field w-auto"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
          >
            {years.length > 0 ? (
              years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))
            ) : (
              <option value={new Date().getFullYear()}>
                {new Date().getFullYear()}
              </option>
            )}
          </select>
        </div>
      </div>

      {person && salary != null && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Left: Breakdown */}
          <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-4">
            <h3 className="text-sm font-semibold text-white">
              Cost Buildup for {person.first_name} {person.last_name}
            </h3>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-gray-800">
                <Row label="Annual Salary" value={usd(salary)} />
                <Row
                  label="Base Hourly (÷ 2,080)"
                  value={`$${baseHourly!.toFixed(2)}/hr`}
                />
                <Row
                  label="Fringe Rate"
                  value={fringeRate != null ? pct(fringeRate) : "No pool data"}
                  dim={fringeRate == null}
                />
                <Row
                  label="Overhead Rate"
                  value={ohRate != null ? pct(ohRate) : "No pool data"}
                  dim={ohRate == null}
                />
                <Row
                  label="G&A Rate"
                  value={gaRate != null ? pct(gaRate) : "No pool data"}
                  dim={gaRate == null}
                />
              </tbody>
            </table>
          </div>

          {/* Right: Result */}
          <div className="space-y-4">
            <div className="rounded-lg border border-gray-800 bg-gray-950 p-6">
              <p className="text-xs font-medium text-gray-500">
                Loaded Hourly Rate
              </p>
              <p className="mt-1 text-2xl font-bold text-teal-400">
                {loadedHourly != null
                  ? `$${loadedHourly.toFixed(2)}/hr`
                  : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-gray-800 bg-gray-950 p-6">
              <p className="text-xs font-medium text-gray-500">
                Loaded Annual Cost
              </p>
              <p className="mt-1 text-2xl font-bold text-white">
                {usd(loadedAnnual)}
              </p>
            </div>
            {billRate != null && (
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-6">
                <p className="text-xs font-medium text-gray-500">
                  Bill Rate vs Loaded Cost
                </p>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="text-sm text-gray-400">
                    Bill: ${billRate.toFixed(2)}/hr
                  </span>
                  <span className="text-sm text-gray-400">
                    Loaded: $
                    {loadedHourly != null ? loadedHourly.toFixed(2) : "—"}/hr
                  </span>
                </div>
                <p
                  className={`mt-1 text-lg font-bold ${margin != null && margin >= 0 ? "text-emerald-400" : "text-red-400"}`}
                >
                  {margin != null ? `${margin.toFixed(1)}% margin` : "—"}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {person && salary == null && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
          No salary on record for {person.first_name} {person.last_name}.
        </div>
      )}

      {!person && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
          Select an employee to see their wrap rate breakdown.
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════
   Tab 4: Labor Cost Calculator
   ══════════════════════════════════════════════ */

function LaborCostTab() {
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [pools, setPools] = useState<IcsPool[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPerson, setSelectedPerson] = useState("");
  const [payPeriod, setPayPeriod] = useState<PayPeriodType>("Bi_Weekly");
  const [selectedYear, setSelectedYear] = useState(
    String(new Date().getFullYear())
  );

  useEffect(() => {
    async function load() {
      const [pplRes, poolRes] = await Promise.all([
        supabase
          .from("person")
          .select(
            "person_id, first_name, last_name, salary, role:role!role_id(department:department!department_id(unit_id))"
          )
          .eq("is_deleted", false)
          .order("last_name"),
        supabase.from("ics_pool").select("*").order("fiscal_year", { ascending: false }),
      ]);
      if (pplRes.data) setPeople(pplRes.data as unknown as PersonOption[]);
      if (poolRes.data) setPools(poolRes.data as IcsPool[]);
      setLoading(false);
    }
    load();
  }, []);

  const years = [...new Set(pools.map((p) => p.fiscal_year))].sort(
    (a, b) => b - a
  );
  const ppConfig = PAY_PERIODS.find((p) => p.type === payPeriod)!;
  const person = people.find((p) => p.person_id === selectedPerson);
  const salary = person?.salary ?? null;
  const unitId = person?.role?.department?.unit_id ?? null;

  function getPoolRate(poolType: RateType): number | null {
    if (!unitId) return null;
    const pool = pools.find(
      (p) =>
        p.unit_id === unitId &&
        p.fiscal_year === Number(selectedYear) &&
        p.pool_type === poolType
    );
    return pool?.provisional_rate ?? null;
  }

  const effectiveHourly = salary != null ? salary / STANDARD_HOURS : null;
  const periodRate = salary != null ? salary / ppConfig.periodsPerYear : null;

  const fringeRate = getPoolRate("Fringe");
  const ohRate = getPoolRate("Overhead");
  const gaRate = getPoolRate("G_and_A");
  const wrapMultiplier =
    (1 + (fringeRate ?? 0)) * (1 + (ohRate ?? 0)) * (1 + (gaRate ?? 0));

  const loadedHourly =
    effectiveHourly != null ? effectiveHourly * wrapMultiplier : null;
  const loadedPeriod =
    periodRate != null ? periodRate * wrapMultiplier : null;
  const loadedAnnual = salary != null ? salary * wrapMultiplier : null;

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">
            Employee
          </label>
          <select
            className="input-field w-auto"
            value={selectedPerson}
            onChange={(e) => setSelectedPerson(e.target.value)}
          >
            <option value="">Select person...</option>
            {people.map((p) => (
              <option key={p.person_id} value={p.person_id}>
                {p.first_name} {p.last_name}
                {p.salary != null ? ` (${usd(p.salary)})` : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">
            Pay Period
          </label>
          <select
            className="input-field w-auto"
            value={payPeriod}
            onChange={(e) => setPayPeriod(e.target.value as PayPeriodType)}
          >
            {PAY_PERIODS.map((pp) => (
              <option key={pp.type} value={pp.type}>
                {pp.label} ({pp.periodsPerYear}x/yr, {pp.hoursPerPeriod}
                hrs)
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">
            Fiscal Year (rates)
          </label>
          <select
            className="input-field w-auto"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
          >
            {years.length > 0 ? (
              years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))
            ) : (
              <option value={new Date().getFullYear()}>
                {new Date().getFullYear()}
              </option>
            )}
          </select>
        </div>
      </div>

      {person && salary != null && (
        <div className="max-w-2xl rounded-lg border border-gray-800 bg-gray-900 p-6">
          <h3 className="mb-4 text-sm font-semibold text-white">
            Labor Cost — {person.first_name} {person.last_name} (
            {ppConfig.label})
          </h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                <th className="py-2 text-left font-medium text-gray-400">
                  Metric
                </th>
                <th className="py-2 text-right font-medium text-gray-400">
                  Base
                </th>
                <th className="py-2 text-right font-medium text-gray-400">
                  Loaded ({pct(wrapMultiplier - 1)} wrap)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              <tr>
                <td className="py-3 text-gray-300">Annual Salary</td>
                <td className="py-3 text-right text-white">{usd(salary)}</td>
                <td className="py-3 text-right text-teal-400">
                  {usd(loadedAnnual)}
                </td>
              </tr>
              <tr>
                <td className="py-3 text-gray-300">Effective Hourly</td>
                <td className="py-3 text-right text-white">
                  {effectiveHourly != null
                    ? `$${effectiveHourly.toFixed(2)}/hr`
                    : "—"}
                </td>
                <td className="py-3 text-right text-teal-400">
                  {loadedHourly != null
                    ? `$${loadedHourly.toFixed(2)}/hr`
                    : "—"}
                </td>
              </tr>
              <tr>
                <td className="py-3 text-gray-300">
                  Period Rate ({ppConfig.label})
                </td>
                <td className="py-3 text-right text-white">
                  {periodRate != null ? usd(periodRate) : "—"}
                </td>
                <td className="py-3 text-right text-teal-400">
                  {loadedPeriod != null ? usd(loadedPeriod) : "—"}
                </td>
              </tr>
              <tr>
                <td className="py-3 text-gray-300">Hours per Period</td>
                <td className="py-3 text-right text-white">
                  {ppConfig.hoursPerPeriod}
                </td>
                <td className="py-3 text-right text-gray-500">—</td>
              </tr>
              <tr>
                <td className="py-3 text-gray-300">Periods per Year</td>
                <td className="py-3 text-right text-white">
                  {ppConfig.periodsPerYear}
                </td>
                <td className="py-3 text-right text-gray-500">—</td>
              </tr>
            </tbody>
          </table>

          {/* Rate breakdown footer */}
          <div className="mt-4 border-t border-gray-800 pt-3 text-xs text-gray-500 space-y-1">
            <p>
              Fringe: {fringeRate != null ? pct(fringeRate) : "—"} | OH:{" "}
              {ohRate != null ? pct(ohRate) : "—"} | G&A:{" "}
              {gaRate != null ? pct(gaRate) : "—"}
            </p>
            <p>Wrap multiplier: {wrapMultiplier.toFixed(4)}x</p>
          </div>
        </div>
      )}

      {person && salary == null && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
          No salary on record for {person.first_name} {person.last_name}.
        </div>
      )}

      {!person && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
          Select an employee to calculate their labor costs.
        </div>
      )}
    </div>
  );
}

/* ── Shared small components ── */

function Spinner() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
      {message}
    </div>
  );
}

function Row({
  label,
  value,
  dim,
}: {
  label: string;
  value: string;
  dim?: boolean;
}) {
  return (
    <tr>
      <td className="py-2.5 text-gray-400">{label}</td>
      <td
        className={`py-2.5 text-right ${dim ? "text-gray-600" : "text-white"}`}
      >
        {value}
      </td>
    </tr>
  );
}
