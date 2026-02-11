import { useEffect, useState, useMemo, useCallback } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { trafficLight, TRAFFIC_STYLES, downloadCSV } from "@/lib/reportUtils";
import type { KpiTarget, KpiCategory, Period } from "@/types/database";

/* ── local helpers ── */

interface BUOption {
  unit_id: string;
  name: string;
}

const CATEGORIES: KpiCategory[] = [
  "Financial",
  "Operational",
  "Growth",
  "Compliance",
  "HR",
];

const EMPTY_FORM: Omit<KpiTarget, "kpi_id"> = {
  unit_id: "",
  period_id: null,
  category: "Financial",
  name: "",
  target_value: 0,
  actual_value: null,
  threshold_green: 0,
  threshold_amber: 0,
  higher_is_better: true,
  notes: null,
};

/* ── component ── */

export default function KpiDashboardPage() {
  /* data */
  const [kpis, setKpis] = useState<KpiTarget[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  /* filters */
  const [unitFilter, setUnitFilter] = useState("");
  const [periodFilter, setPeriodFilter] = useState<string>("All");

  /* form */
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<KpiTarget, "kpi_id">>(EMPTY_FORM);

  /* ── load reference data (units + periods) ── */
  useEffect(() => {
    async function loadRefs() {
      const [uRes, pRes] = await Promise.all([
        supabase
          .from("business_unit")
          .select("unit_id, name")
          .eq("is_deleted", false)
          .order("name"),
        supabase
          .from("period")
          .select("*")
          .order("fiscal_year", { ascending: false })
          .order("fiscal_period"),
      ]);
      if (uRes.data) {
        setUnits(uRes.data);
        if (uRes.data.length > 0) setUnitFilter(uRes.data[0].unit_id);
      }
      if (pRes.data) setPeriods(pRes.data as Period[]);
    }
    loadRefs();
  }, []);

  /* ── load KPIs whenever unit or period changes ── */
  const loadKpis = useCallback(async () => {
    if (!unitFilter) return;
    setLoading(true);
    setError("");

    let query = supabase
      .from("kpi_target")
      .select("*")
      .eq("unit_id", unitFilter)
      .order("category")
      .order("name");

    if (periodFilter !== "All") {
      query = query.eq("period_id", periodFilter);
    }

    const { data, error: err } = await query;
    if (err) {
      setError(err.message);
    } else {
      setKpis((data ?? []) as KpiTarget[]);
    }
    setLoading(false);
  }, [unitFilter, periodFilter]);

  useEffect(() => {
    loadKpis();
  }, [loadKpis]);

  /* ── computed ── */

  const kpiWithColors = useMemo(
    () =>
      kpis.map((k) => ({
        ...k,
        color: trafficLight(
          k.actual_value,
          k.threshold_green,
          k.threshold_amber,
          k.higher_is_better
        ),
      })),
    [kpis]
  );

  const grouped = useMemo(() => {
    const map: Partial<Record<KpiCategory, typeof kpiWithColors>> = {};
    for (const k of kpiWithColors) {
      if (!map[k.category]) map[k.category] = [];
      map[k.category]!.push(k);
    }
    return map;
  }, [kpiWithColors]);

  const totalCount = kpiWithColors.length;
  const greenCount = kpiWithColors.filter((k) => k.color === "green").length;
  const amberCount = kpiWithColors.filter((k) => k.color === "amber").length;
  const redCount = kpiWithColors.filter((k) => k.color === "red").length;

  /* ── CRUD helpers ── */

  function openAdd() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, unit_id: unitFilter, period_id: periodFilter === "All" ? null : periodFilter });
    setShowForm(true);
  }

  function openEdit(k: KpiTarget) {
    setEditingId(k.kpi_id);
    setForm({
      unit_id: k.unit_id,
      period_id: k.period_id,
      category: k.category,
      name: k.name,
      target_value: k.target_value,
      actual_value: k.actual_value,
      threshold_green: k.threshold_green,
      threshold_amber: k.threshold_amber,
      higher_is_better: k.higher_is_better,
      notes: k.notes,
    });
    setShowForm(true);
  }

  function cancelForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function saveKpi() {
    setSaving(true);
    setError("");

    const payload = {
      unit_id: form.unit_id || unitFilter,
      period_id: form.period_id || null,
      category: form.category,
      name: form.name.trim(),
      target_value: Number(form.target_value),
      actual_value: form.actual_value != null ? Number(form.actual_value) : null,
      threshold_green: Number(form.threshold_green),
      threshold_amber: Number(form.threshold_amber),
      higher_is_better: form.higher_is_better,
      notes: form.notes?.trim() || null,
    };

    if (!payload.name) {
      setError("Name is required.");
      setSaving(false);
      return;
    }

    if (editingId) {
      const { error: err } = await supabase
        .from("kpi_target")
        .update(payload)
        .eq("kpi_id", editingId);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
    } else {
      const { error: err } = await supabase.from("kpi_target").insert(payload);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
    }

    setSaving(false);
    cancelForm();
    await loadKpis();
  }

  async function deleteKpi(kpiId: string) {
    if (!confirm("Delete this KPI?")) return;
    const { error: err } = await supabase
      .from("kpi_target")
      .delete()
      .eq("kpi_id", kpiId);
    if (err) {
      setError(err.message);
      return;
    }
    await loadKpis();
  }

  /* ── CSV export ── */
  function exportCSV() {
    const headers = [
      "Category",
      "Name",
      "Target",
      "Actual",
      "Green Threshold",
      "Amber Threshold",
      "Higher Is Better",
      "Status",
      "Notes",
    ];
    const rows = kpiWithColors.map((k) => [
      k.category,
      k.name,
      k.target_value,
      k.actual_value,
      k.threshold_green,
      k.threshold_amber,
      k.higher_is_better ? "Yes" : "No",
      k.color,
      k.notes,
    ]);
    downloadCSV("kpi_dashboard.csv", headers, rows);
  }

  /* ── period label helper ── */
  function periodLabel(p: Period): string {
    return `FY${p.fiscal_year} ${p.period_type} ${p.fiscal_period}`;
  }

  /* ── spinner ── */
  if (!unitFilter && loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  /* ── render ── */
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-white">KPI Dashboard</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={exportCSV}
            disabled={kpis.length === 0}
            className="rounded-md border border-gray-700 px-3 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800 disabled:opacity-50"
          >
            Export CSV
          </button>
          <button
            onClick={openAdd}
            className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white hover:bg-teal-700"
          >
            + Add KPI
          </button>
        </div>
      </div>

      {/* Sub-nav */}
      <div className="flex items-center gap-2 text-sm">
        <span className="rounded-md bg-teal-600/20 px-3 py-1.5 font-medium text-teal-400 border border-teal-600/30">
          KPIs
        </span>
        <Link
          to="/planning/milestones"
          className="rounded-md px-3 py-1.5 font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200 border border-gray-800"
        >
          Milestones
        </Link>
        <Link
          to="/planning/scenarios"
          className="rounded-md px-3 py-1.5 font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200 border border-gray-800"
        >
          Scenarios
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="input-field w-auto"
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
        >
          {units.map((u) => (
            <option key={u.unit_id} value={u.unit_id}>
              {u.name}
            </option>
          ))}
        </select>
        <select
          className="input-field w-auto"
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
        >
          <option value="All">All Periods</option>
          {periods.map((p) => (
            <option key={p.period_id} value={p.period_id}>
              {periodLabel(p)}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Total KPIs</p>
          <p className="mt-1 text-lg font-bold text-white">{totalCount}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Green</p>
          <p className="mt-1 text-lg font-bold text-emerald-400">{greenCount}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Amber</p>
          <p className="mt-1 text-lg font-bold text-amber-400">{amberCount}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Red</p>
          <p className={`mt-1 text-lg font-bold ${redCount > 0 ? "text-red-400" : "text-gray-400"}`}>
            {redCount}
          </p>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
        </div>
      )}

      {/* Inline Add/Edit Form */}
      {showForm && (
        <div className="rounded-lg border border-gray-700 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">
            {editingId ? "Edit KPI" : "Add KPI"}
          </h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Name */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Name</label>
              <input
                type="text"
                className="input-field w-full"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Revenue Growth"
              />
            </div>

            {/* Category */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Category</label>
              <select
                className="input-field w-full"
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as KpiCategory })
                }
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Period */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Period</label>
              <select
                className="input-field w-full"
                value={form.period_id ?? ""}
                onChange={(e) =>
                  setForm({ ...form, period_id: e.target.value || null })
                }
              >
                <option value="">None</option>
                {periods.map((p) => (
                  <option key={p.period_id} value={p.period_id}>
                    {periodLabel(p)}
                  </option>
                ))}
              </select>
            </div>

            {/* Target Value */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Target Value</label>
              <input
                type="number"
                className="input-field w-full"
                value={form.target_value}
                onChange={(e) =>
                  setForm({ ...form, target_value: Number(e.target.value) })
                }
              />
            </div>

            {/* Actual Value */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Actual Value</label>
              <input
                type="number"
                className="input-field w-full"
                value={form.actual_value ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    actual_value:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                placeholder="Leave blank if N/A"
              />
            </div>

            {/* Green Threshold */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">
                Green Threshold
              </label>
              <input
                type="number"
                className="input-field w-full"
                value={form.threshold_green}
                onChange={(e) =>
                  setForm({ ...form, threshold_green: Number(e.target.value) })
                }
              />
            </div>

            {/* Amber Threshold */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">
                Amber Threshold
              </label>
              <input
                type="number"
                className="input-field w-full"
                value={form.threshold_amber}
                onChange={(e) =>
                  setForm({ ...form, threshold_amber: Number(e.target.value) })
                }
              />
            </div>

            {/* Higher Is Better */}
            <div className="flex items-end gap-2 pb-1">
              <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.higher_is_better}
                  onChange={(e) =>
                    setForm({ ...form, higher_is_better: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-teal-600 focus:ring-teal-500"
                />
                Higher is better
              </label>
            </div>

            {/* Notes */}
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs text-gray-400 mb-1">Notes</label>
              <input
                type="text"
                className="input-field w-full"
                value={form.notes ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    notes: e.target.value || null,
                  })
                }
                placeholder="Optional notes"
              />
            </div>
          </div>

          {/* Form actions */}
          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={saveKpi}
              disabled={saving}
              className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : editingId ? "Update KPI" : "Create KPI"}
            </button>
            <button
              onClick={cancelForm}
              className="rounded-md border border-gray-700 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* KPIs grouped by category */}
      {!loading && totalCount === 0 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 py-12 text-center">
          <p className="text-sm text-gray-500">
            No KPIs found. Click "+ Add KPI" to create one.
          </p>
        </div>
      )}

      {!loading &&
        CATEGORIES.map((cat) => {
          const items = grouped[cat];
          if (!items || items.length === 0) return null;

          return (
            <div key={cat} className="space-y-3">
              <h2 className="text-lg font-semibold text-white">{cat}</h2>

              <div className="overflow-x-auto rounded-lg border border-gray-800">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-800 bg-gray-900/50">
                    <tr>
                      <th className="px-4 py-3 font-medium text-gray-400">
                        Name
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        Target
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        Actual
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-center">
                        Status
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400">
                        Notes
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {items.map((k) => (
                      <tr
                        key={k.kpi_id}
                        className="bg-gray-900 transition-colors hover:bg-gray-800/60"
                      >
                        <td className="px-4 py-3 text-white font-medium">
                          {k.name}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-300">
                          {k.target_value.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-300">
                          {k.actual_value != null
                            ? k.actual_value.toLocaleString()
                            : "---"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-block rounded-full px-3 py-0.5 text-xs font-semibold ${TRAFFIC_STYLES[k.color]}`}
                          >
                            {k.color.charAt(0).toUpperCase() + k.color.slice(1)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-500 text-xs max-w-xs truncate">
                          {k.notes ?? ""}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => openEdit(k)}
                              className="text-xs text-gray-500 hover:text-teal-400"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => deleteKpi(k.kpi_id)}
                              className="text-xs text-gray-500 hover:text-red-400"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
    </div>
  );
}
