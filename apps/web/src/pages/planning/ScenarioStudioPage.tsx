import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  Scenario,
  ScenarioStatus,
  Snapshot,
  SnapshotType,
} from "@/types/database";

/* ── Helpers ── */

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "\u2014";
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function summarizeDataJson(data: Record<string, unknown>): string {
  const keys = Object.keys(data);
  if (keys.length === 0) return "(empty)";
  const parts: string[] = [];
  for (const key of keys.slice(0, 4)) {
    const val = data[key];
    if (typeof val === "number") {
      parts.push(`${key}: ${val.toLocaleString()}`);
    } else {
      parts.push(`${key}: ${String(val)}`);
    }
  }
  if (keys.length > 4) parts.push(`+${keys.length - 4} more`);
  return parts.join(", ");
}

/* ── Status badge styles ── */

const SCENARIO_STATUS_STYLES: Record<ScenarioStatus, string> = {
  Draft: "bg-gray-700/50 text-gray-300",
  Active: "bg-emerald-900/50 text-emerald-300",
  Archived: "bg-amber-900/50 text-amber-300",
};

const SNAPSHOT_TYPE_STYLES: Record<SnapshotType, string> = {
  Monthly: "bg-blue-900/50 text-blue-300",
  Quarterly: "bg-purple-900/50 text-purple-300",
  Annual: "bg-teal-900/50 text-teal-300",
  Ad_Hoc: "bg-gray-700/50 text-gray-300",
};

/* ── Sub-nav links ── */

const SUB_NAV = [
  { label: "KPIs", to: "/planning/kpis" },
  { label: "Milestones", to: "/planning/milestones" },
  { label: "Scenarios", to: "/planning/scenarios" },
];

/* ── Types ── */

type TabKey = "scenarios" | "snapshots" | "compare";

interface BUOption {
  unit_id: string;
  name: string;
}

interface ScenarioRow extends Scenario {
  base_snapshot?: { label: string } | null;
}

interface ScenarioForm {
  name: string;
  description: string;
  status: ScenarioStatus;
  base_snapshot_id: string;
}

const EMPTY_FORM: ScenarioForm = {
  name: "",
  description: "",
  status: "Draft",
  base_snapshot_id: "",
};

/* ================================================================
   Component
   ================================================================ */

export default function ScenarioStudioPage() {
  /* ── Global state ── */
  const [units, setUnits] = useState<BUOption[]>([]);
  const [selectedUnit, setSelectedUnit] = useState("");
  const [activeTab, setActiveTab] = useState<TabKey>("scenarios");
  const [loading, setLoading] = useState(true);

  /* ── Scenarios state ── */
  const [scenarios, setScenarios] = useState<ScenarioRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ScenarioForm>({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);

  /* ── Snapshots state ── */
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [capturing, setCapturing] = useState(false);
  const [newSnapLabel, setNewSnapLabel] = useState("");
  const [newSnapType, setNewSnapType] = useState<SnapshotType>("Ad_Hoc");

  /* ── Compare state ── */
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");

  /* ── Initial load ── */
  useEffect(() => {
    loadUnits();
  }, []);

  useEffect(() => {
    if (selectedUnit) {
      loadScenarios();
      loadSnapshots();
    }
  }, [selectedUnit]);

  /* ── Loaders ── */

  async function loadUnits() {
    setLoading(true);
    const { data } = await supabase
      .from("business_unit")
      .select("unit_id, name")
      .eq("is_deleted", false)
      .order("name");

    if (data && data.length > 0) {
      setUnits(data);
      setSelectedUnit(data[0].unit_id);
    }
    setLoading(false);
  }

  async function loadScenarios() {
    const { data } = await supabase
      .from("scenario")
      .select("*, base_snapshot:snapshot!base_snapshot_id(label)")
      .eq("unit_id", selectedUnit)
      .order("created_at", { ascending: false });

    if (data) setScenarios(data as unknown as ScenarioRow[]);
  }

  async function loadSnapshots() {
    const { data } = await supabase
      .from("snapshot")
      .select("*")
      .eq("unit_id", selectedUnit)
      .order("captured_at", { ascending: false });

    if (data) setSnapshots(data as Snapshot[]);
  }

  /* ── Scenario CRUD ── */

  function openCreateForm() {
    setEditingId("__new__");
    setForm({ ...EMPTY_FORM });
  }

  function openEditForm(s: ScenarioRow) {
    setEditingId(s.scenario_id);
    setForm({
      name: s.name,
      description: s.description ?? "",
      status: s.status,
      base_snapshot_id: s.base_snapshot_id ?? "",
    });
  }

  function cancelForm() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
  }

  async function saveScenario() {
    if (!form.name.trim()) return;
    setSaving(true);

    const payload = {
      unit_id: selectedUnit,
      name: form.name.trim(),
      description: form.description.trim() || null,
      status: form.status,
      base_snapshot_id: form.base_snapshot_id || null,
    };

    if (editingId === "__new__") {
      await supabase.from("scenario").insert(payload);
    } else if (editingId) {
      await supabase
        .from("scenario")
        .update(payload)
        .eq("scenario_id", editingId);
    }

    setSaving(false);
    cancelForm();
    await loadScenarios();
  }

  async function deleteScenario(id: string) {
    if (!window.confirm("Delete this scenario?")) return;
    await supabase.from("scenario").delete().eq("scenario_id", id);
    await loadScenarios();
  }

  /* ── Snapshot capture ── */

  async function captureSnapshot() {
    if (!newSnapLabel.trim()) return;
    setCapturing(true);

    // Gather current data for this BU
    const [contractRes, personRes, billingRes] = await Promise.all([
      supabase
        .from("contract")
        .select("total_value")
        .eq("unit_id", selectedUnit)
        .eq("is_deleted", false),
      supabase
        .from("person")
        .select("person_id", { count: "exact", head: true })
        .eq("status", "Active")
        .in(
          "role_id",
          // sub-select: roles from departments in this BU
          (
            await supabase
              .from("role")
              .select("role_id, department!inner(unit_id)")
              .eq("department.unit_id", selectedUnit)
          ).data?.map((r: any) => r.role_id) ?? []
        ),
      supabase
        .from("billing_event")
        .select("amount, contract!inner(unit_id)")
        .eq("contract.unit_id", selectedUnit),
    ]);

    const contractTotalValue = (contractRes.data ?? []).reduce(
      (sum: number, c: any) => sum + (c.total_value ?? 0),
      0
    );
    const personCount = personRes.count ?? 0;
    const billingTotal = (billingRes.data ?? []).reduce(
      (sum: number, b: any) => sum + (b.amount ?? 0),
      0
    );

    const data_json: Record<string, unknown> = {
      contract_total_value: contractTotalValue,
      person_count: personCount,
      billing_total: billingTotal,
      captured_by: "ScenarioStudio",
    };

    await supabase.from("snapshot").insert({
      unit_id: selectedUnit,
      snapshot_type: newSnapType,
      label: newSnapLabel.trim(),
      data_json,
    });

    setNewSnapLabel("");
    setNewSnapType("Ad_Hoc");
    setCapturing(false);
    await loadSnapshots();
  }

  /* ── Compare logic ── */

  const snapshotA = useMemo(
    () => snapshots.find((s) => s.snapshot_id === compareA) ?? null,
    [snapshots, compareA]
  );
  const snapshotB = useMemo(
    () => snapshots.find((s) => s.snapshot_id === compareB) ?? null,
    [snapshots, compareB]
  );

  const comparisonKeys = useMemo(() => {
    if (!snapshotA || !snapshotB) return [];
    const allKeys = new Set([
      ...Object.keys(snapshotA.data_json),
      ...Object.keys(snapshotB.data_json),
    ]);
    return Array.from(allKeys).sort();
  }, [snapshotA, snapshotB]);

  function numericVal(v: unknown): number | null {
    if (typeof v === "number") return v;
    if (typeof v === "string") {
      const n = Number(v);
      return isNaN(n) ? null : n;
    }
    return null;
  }

  /* ── Render ── */

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-nav */}
      <div className="flex items-center gap-1 border-b border-gray-800 pb-0">
        {SUB_NAV.map((item) => {
          const isActive = item.to === "/planning/scenarios";
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`px-4 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "text-teal-400 border-b-2 border-teal-400"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Scenario Studio</h1>
          <p className="mt-1 text-sm text-gray-400">
            Create scenarios, capture snapshots, and compare business states
          </p>
        </div>
      </div>

      {/* BU filter */}
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">
            Business Unit
          </label>
          <select
            className="input-field w-auto min-w-[200px]"
            value={selectedUnit}
            onChange={(e) => setSelectedUnit(e.target.value)}
          >
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex gap-2 border-b border-gray-800">
        {(
          [
            { key: "scenarios", label: "Scenarios" },
            { key: "snapshots", label: "Snapshots" },
            { key: "compare", label: "Compare" },
          ] as { key: TabKey; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? "text-teal-400 border-b-2 border-teal-400"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ================================================================
         SCENARIOS TAB
         ================================================================ */}
      {activeTab === "scenarios" && (
        <div className="space-y-6">
          {/* Action bar */}
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              Scenarios ({scenarios.length})
            </h2>
            {editingId === null && (
              <button
                onClick={openCreateForm}
                className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 transition-colors"
              >
                New Scenario
              </button>
            )}
          </div>

          {/* CRUD Form */}
          {editingId !== null && (
            <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-white">
                {editingId === "__new__" ? "Create Scenario" : "Edit Scenario"}
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">
                    Name
                  </label>
                  <input
                    type="text"
                    className="input-field w-full"
                    value={form.name}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                    placeholder="Scenario name"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">
                    Status
                  </label>
                  <select
                    className="input-field w-full"
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as ScenarioStatus,
                      })
                    }
                  >
                    <option value="Draft">Draft</option>
                    <option value="Active">Active</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-400">
                    Description
                  </label>
                  <textarea
                    className="input-field w-full"
                    rows={3}
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    placeholder="Optional description"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">
                    Base Snapshot
                  </label>
                  <select
                    className="input-field w-full"
                    value={form.base_snapshot_id}
                    onChange={(e) =>
                      setForm({ ...form, base_snapshot_id: e.target.value })
                    }
                  >
                    <option value="">None</option>
                    {snapshots.map((s) => (
                      <option key={s.snapshot_id} value={s.snapshot_id}>
                        {s.label} ({s.snapshot_type}) &mdash;{" "}
                        {fmtDate(s.captured_at)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={saveScenario}
                  disabled={saving || !form.name.trim()}
                  className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
                <button
                  onClick={cancelForm}
                  className="rounded-md border border-gray-700 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Scenarios table */}
          <div className="rounded-lg border border-gray-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-800 bg-gray-900/50">
                  <tr>
                    <th className="px-4 py-3 font-medium text-gray-400">
                      Name
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-400">
                      Description
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-400">
                      Status
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-400">
                      Base Snapshot
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-400">
                      Created
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-400 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {scenarios.map((s) => (
                    <tr
                      key={s.scenario_id}
                      className="bg-gray-900 transition-colors hover:bg-gray-800/60"
                    >
                      <td className="px-4 py-3 text-white font-medium">
                        {s.name}
                      </td>
                      <td className="px-4 py-3 text-gray-300 max-w-xs truncate">
                        {s.description || "\u2014"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${SCENARIO_STATUS_STYLES[s.status]}`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-300">
                        {s.base_snapshot?.label ?? "\u2014"}
                      </td>
                      <td className="px-4 py-3 text-gray-400">
                        {fmtDate(s.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => openEditForm(s)}
                            className="rounded px-2 py-1 text-xs font-medium text-teal-400 hover:bg-teal-900/30 transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => deleteScenario(s.scenario_id)}
                            className="rounded px-2 py-1 text-xs font-medium text-red-400 hover:bg-red-900/30 transition-colors"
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
            {scenarios.length === 0 && (
              <div className="py-12 text-center text-sm text-gray-500">
                No scenarios yet. Click "New Scenario" to create one.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
         SNAPSHOTS TAB
         ================================================================ */}
      {activeTab === "snapshots" && (
        <div className="space-y-6">
          {/* Capture form */}
          <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">
              Capture Snapshot
            </h3>
            <p className="text-xs text-gray-500">
              Takes a point-in-time snapshot of contract values, headcount, and
              billing totals for this business unit.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">
                  Label
                </label>
                <input
                  type="text"
                  className="input-field w-full"
                  value={newSnapLabel}
                  onChange={(e) => setNewSnapLabel(e.target.value)}
                  placeholder="e.g. Q1 2026 Baseline"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">
                  Type
                </label>
                <select
                  className="input-field w-full"
                  value={newSnapType}
                  onChange={(e) =>
                    setNewSnapType(e.target.value as SnapshotType)
                  }
                >
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Annual">Annual</option>
                  <option value="Ad_Hoc">Ad Hoc</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  onClick={captureSnapshot}
                  disabled={capturing || !newSnapLabel.trim()}
                  className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {capturing ? "Capturing..." : "Capture Snapshot"}
                </button>
              </div>
            </div>
          </div>

          {/* Snapshots table */}
          <div className="rounded-lg border border-gray-800 overflow-hidden">
            <div className="border-b border-gray-800 bg-gray-900/50 px-4 py-3">
              <h3 className="text-sm font-semibold text-white">
                Snapshots ({snapshots.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-800 bg-gray-900/30">
                  <tr>
                    <th className="px-4 py-3 font-medium text-gray-400">
                      Label
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-400">
                      Type
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-400">
                      Captured At
                    </th>
                    <th className="px-4 py-3 font-medium text-gray-400">
                      Data Summary
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {snapshots.map((s) => (
                    <tr
                      key={s.snapshot_id}
                      className="bg-gray-900 transition-colors hover:bg-gray-800/60"
                    >
                      <td className="px-4 py-3 text-white font-medium">
                        {s.label}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${SNAPSHOT_TYPE_STYLES[s.snapshot_type]}`}
                        >
                          {s.snapshot_type.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-400">
                        {fmtDate(s.captured_at)}
                      </td>
                      <td className="px-4 py-3 text-gray-300 max-w-md truncate text-xs font-mono">
                        {summarizeDataJson(s.data_json)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {snapshots.length === 0 && (
              <div className="py-12 text-center text-sm text-gray-500">
                No snapshots yet. Capture one above.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
         COMPARE TAB
         ================================================================ */}
      {activeTab === "compare" && (
        <div className="space-y-6">
          {/* Selectors */}
          <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">
              Compare Snapshots
            </h3>
            <p className="text-xs text-gray-500">
              Select two snapshots to compare their data side by side.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">
                  Snapshot A
                </label>
                <select
                  className="input-field w-full"
                  value={compareA}
                  onChange={(e) => setCompareA(e.target.value)}
                >
                  <option value="">Select snapshot...</option>
                  {snapshots.map((s) => (
                    <option key={s.snapshot_id} value={s.snapshot_id}>
                      {s.label} ({s.snapshot_type}) &mdash;{" "}
                      {fmtDate(s.captured_at)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">
                  Snapshot B
                </label>
                <select
                  className="input-field w-full"
                  value={compareB}
                  onChange={(e) => setCompareB(e.target.value)}
                >
                  <option value="">Select snapshot...</option>
                  {snapshots.map((s) => (
                    <option key={s.snapshot_id} value={s.snapshot_id}>
                      {s.label} ({s.snapshot_type}) &mdash;{" "}
                      {fmtDate(s.captured_at)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Comparison table */}
          {snapshotA && snapshotB && (
            <div className="rounded-lg border border-gray-800 overflow-hidden">
              <div className="border-b border-gray-800 bg-gray-900/50 px-4 py-3">
                <h3 className="text-sm font-semibold text-white">
                  {snapshotA.label} vs {snapshotB.label}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-800 bg-gray-900/30">
                    <tr>
                      <th className="px-4 py-3 font-medium text-gray-400">
                        Key
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        {snapshotA.label}
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        {snapshotB.label}
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        Delta
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {comparisonKeys.map((key) => {
                      const rawA = snapshotA.data_json[key];
                      const rawB = snapshotB.data_json[key];
                      const numA = numericVal(rawA);
                      const numB = numericVal(rawB);
                      const delta =
                        numA !== null && numB !== null ? numB - numA : null;

                      let deltaColor = "text-gray-400";
                      if (delta !== null && delta > 0)
                        deltaColor = "text-emerald-400";
                      if (delta !== null && delta < 0)
                        deltaColor = "text-red-400";

                      const displayA =
                        numA !== null
                          ? numA.toLocaleString()
                          : String(rawA ?? "\u2014");
                      const displayB =
                        numB !== null
                          ? numB.toLocaleString()
                          : String(rawB ?? "\u2014");
                      const displayDelta =
                        delta !== null
                          ? `${delta >= 0 ? "+" : ""}${delta.toLocaleString()}`
                          : "\u2014";

                      return (
                        <tr
                          key={key}
                          className="bg-gray-900 transition-colors hover:bg-gray-800/60"
                        >
                          <td className="px-4 py-3 text-white font-medium font-mono text-xs">
                            {key}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-300 font-mono text-xs">
                            {displayA}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-300 font-mono text-xs">
                            {displayB}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-semibold font-mono text-xs ${deltaColor}`}
                          >
                            {displayDelta}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {comparisonKeys.length === 0 && (
                <div className="py-12 text-center text-sm text-gray-500">
                  Both snapshots have empty data.
                </div>
              )}
            </div>
          )}

          {/* Prompt to select */}
          {(!snapshotA || !snapshotB) && (
            <div className="rounded-lg border border-gray-800 bg-gray-900 p-12 text-center">
              <div className="text-sm text-gray-500">
                Select two snapshots above to see a side-by-side comparison.
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
