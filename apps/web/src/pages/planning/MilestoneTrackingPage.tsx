import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { formatDate, downloadCSV } from "@/lib/reportUtils";
import type { Milestone, MilestoneStatus } from "@/types/database";

/* ── helper types ── */

interface BUOption {
  unit_id: string;
  name: string;
}

interface ContractOption {
  contract_id: string;
  name: string;
  unit_id: string;
}

interface PersonOption {
  person_id: string;
  first_name: string;
  last_name: string;
}

type Tab = "List" | "Timeline";

const ALL_STATUSES: MilestoneStatus[] = [
  "Not_Started",
  "In_Progress",
  "Completed",
  "At_Risk",
  "Missed",
];

const STATUS_BADGE: Record<MilestoneStatus, string> = {
  Not_Started: "bg-gray-700/50 text-gray-300",
  In_Progress: "bg-blue-900/50 text-blue-300",
  Completed: "bg-emerald-900/50 text-emerald-300",
  At_Risk: "bg-amber-900/50 text-amber-300",
  Missed: "bg-red-900/50 text-red-300",
};

const STATUS_DOT_COLOR: Record<MilestoneStatus, string> = {
  Not_Started: "bg-gray-400",
  In_Progress: "bg-blue-400",
  Completed: "bg-emerald-400",
  At_Risk: "bg-amber-400",
  Missed: "bg-red-400",
};

function statusLabel(s: MilestoneStatus): string {
  return s.replace(/_/g, " ");
}

function daysOverdue(m: Milestone): number | null {
  if (m.status !== "Missed" && m.status !== "At_Risk") return null;
  const target = new Date(m.target_date + "T00:00:00");
  const ref = m.actual_date ? new Date(m.actual_date + "T00:00:00") : new Date();
  const diff = Math.floor((ref.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : null;
}

/* ── blank form state ── */

interface MilestoneForm {
  name: string;
  category: string;
  contract_id: string;
  target_date: string;
  actual_date: string;
  status: MilestoneStatus;
  owner_person_id: string;
  notes: string;
}

const EMPTY_FORM: MilestoneForm = {
  name: "",
  category: "",
  contract_id: "",
  target_date: "",
  actual_date: "",
  status: "Not_Started",
  owner_person_id: "",
  notes: "",
};

/* ── Component ── */

export default function MilestoneTrackingPage() {
  /* data */
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [contracts, setContracts] = useState<ContractOption[]>([]);
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [loading, setLoading] = useState(true);

  /* filters */
  const [unitFilter, setUnitFilter] = useState("All");
  const [contractFilter, setContractFilter] = useState("All");

  /* tabs */
  const [tab, setTab] = useState<Tab>("List");

  /* form */
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MilestoneForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  /* ── load data ── */
  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    const [mRes, uRes, cRes, pRes] = await Promise.all([
      supabase
        .from("milestone")
        .select("*")
        .order("target_date"),
      supabase
        .from("business_unit")
        .select("unit_id, name")
        .eq("is_deleted", false)
        .order("name"),
      supabase
        .from("contract")
        .select("contract_id, name, unit_id")
        .eq("is_deleted", false)
        .order("name"),
      supabase
        .from("person")
        .select("person_id, first_name, last_name")
        .eq("is_deleted", false)
        .eq("status", "Active")
        .order("last_name"),
    ]);
    if (mRes.data) setMilestones(mRes.data as Milestone[]);
    if (uRes.data) setUnits(uRes.data as BUOption[]);
    if (cRes.data) setContracts(cRes.data as ContractOption[]);
    if (pRes.data) setPeople(pRes.data as PersonOption[]);
    setLoading(false);
  }

  /* ── filtered data ── */
  const filtered = useMemo(() => {
    return milestones.filter((m) => {
      if (unitFilter !== "All" && m.unit_id !== unitFilter) return false;
      if (contractFilter !== "All" && m.contract_id !== contractFilter) return false;
      return true;
    });
  }, [milestones, unitFilter, contractFilter]);

  /* contracts scoped to selected BU */
  const filteredContracts = useMemo(() => {
    if (unitFilter === "All") return contracts;
    return contracts.filter((c) => c.unit_id === unitFilter);
  }, [contracts, unitFilter]);

  /* ── summary ── */
  const totalCount = filtered.length;
  const completedCount = filtered.filter((m) => m.status === "Completed").length;
  const atRiskCount = filtered.filter((m) => m.status === "At_Risk").length;
  const missedCount = filtered.filter((m) => m.status === "Missed").length;

  /* ── person lookup ── */
  const personMap = useMemo(() => {
    const map: Record<string, string> = {};
    people.forEach((p) => {
      map[p.person_id] = `${p.first_name} ${p.last_name}`;
    });
    return map;
  }, [people]);

  /* ── contract lookup ── */
  const contractMap = useMemo(() => {
    const map: Record<string, string> = {};
    contracts.forEach((c) => {
      map[c.contract_id] = c.name;
    });
    return map;
  }, [contracts]);

  /* ── CRUD ── */
  function openAdd() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      ...(unitFilter !== "All" ? {} : {}),
    });
    setShowForm(true);
  }

  function openEdit(m: Milestone) {
    setEditingId(m.milestone_id);
    setForm({
      name: m.name,
      category: m.category,
      contract_id: m.contract_id ?? "",
      target_date: m.target_date,
      actual_date: m.actual_date ?? "",
      status: m.status,
      owner_person_id: m.owner_person_id ?? "",
      notes: m.notes ?? "",
    });
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSave() {
    if (!form.name.trim() || !form.target_date) return;
    setSaving(true);

    const unitId = unitFilter !== "All" ? unitFilter : units[0]?.unit_id ?? "";

    const payload = {
      unit_id: unitId,
      name: form.name.trim(),
      category: form.category.trim(),
      contract_id: form.contract_id || null,
      target_date: form.target_date,
      actual_date: form.actual_date || null,
      status: form.status,
      owner_person_id: form.owner_person_id || null,
      notes: form.notes.trim() || null,
    };

    if (editingId) {
      await supabase.from("milestone").update(payload).eq("milestone_id", editingId);
    } else {
      await supabase.from("milestone").insert(payload);
    }
    setSaving(false);
    closeForm();
    await load();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this milestone?")) return;
    await supabase.from("milestone").delete().eq("milestone_id", id);
    await load();
  }

  /* ── CSV ── */
  function exportCSV() {
    const headers = ["Name", "Category", "Target Date", "Actual Date", "Status", "Days Overdue", "Owner", "Contract", "Notes"];
    const rows = filtered.map((m) => [
      m.name,
      m.category,
      m.target_date,
      m.actual_date ?? "",
      statusLabel(m.status),
      daysOverdue(m) ?? "",
      m.owner_person_id ? personMap[m.owner_person_id] ?? "" : "",
      m.contract_id ? contractMap[m.contract_id] ?? "" : "",
      m.notes ?? "",
    ]);
    downloadCSV("milestones.csv", headers, rows);
  }

  /* ── Timeline helpers ── */
  const timelineData = useMemo(() => {
    if (filtered.length === 0) return { items: [], minTs: 0, maxTs: 0, range: 1 };
    const timestamps = filtered.map((m) => new Date(m.target_date + "T00:00:00").getTime());
    const minTs = Math.min(...timestamps);
    const maxTs = Math.max(...timestamps);
    const range = maxTs - minTs || 1;
    return { items: filtered, minTs, maxTs, range };
  }, [filtered]);

  /* ── render ── */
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
      <nav className="flex items-center gap-1 rounded-lg border border-gray-800 bg-gray-900 p-1">
        <Link
          to="/planning/kpis"
          className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
        >
          KPIs
        </Link>
        <Link
          to="/planning/milestones"
          className="rounded-md px-4 py-2 text-sm font-medium bg-teal-600 text-white"
        >
          Milestones
        </Link>
        <Link
          to="/planning/scenarios"
          className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
        >
          Scenarios
        </Link>
      </nav>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-white">Milestone Tracking</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={exportCSV}
            className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-700 transition-colors"
          >
            Export CSV
          </button>
          <button
            onClick={openAdd}
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 transition-colors"
          >
            + Add Milestone
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Total</p>
          <p className="mt-1 text-2xl font-bold text-white">{totalCount}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Completed</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400">{completedCount}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">At Risk</p>
          <p className="mt-1 text-2xl font-bold text-amber-400">{atRiskCount}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
          <p className="text-xs text-gray-500">Missed</p>
          <p className="mt-1 text-2xl font-bold text-red-400">{missedCount}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="input-field w-auto"
          value={unitFilter}
          onChange={(e) => {
            setUnitFilter(e.target.value);
            setContractFilter("All");
          }}
        >
          <option value="All">All Business Units</option>
          {units.map((u) => (
            <option key={u.unit_id} value={u.unit_id}>{u.name}</option>
          ))}
        </select>
        <select
          className="input-field w-auto"
          value={contractFilter}
          onChange={(e) => setContractFilter(e.target.value)}
        >
          <option value="All">All Contracts</option>
          {filteredContracts.map((c) => (
            <option key={c.contract_id} value={c.contract_id}>{c.name}</option>
          ))}
        </select>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-gray-800">
        {(["List", "Timeline"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === t
                ? "border-teal-500 text-teal-400"
                : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* List Tab */}
      {tab === "List" && (
        <div className="overflow-x-auto rounded-lg border border-gray-800">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-800 bg-gray-900/50">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-400">Name</th>
                <th className="px-4 py-3 font-medium text-gray-400">Category</th>
                <th className="px-4 py-3 font-medium text-gray-400">Target Date</th>
                <th className="px-4 py-3 font-medium text-gray-400">Actual Date</th>
                <th className="px-4 py-3 font-medium text-gray-400">Status</th>
                <th className="px-4 py-3 font-medium text-gray-400 text-right">Days Overdue</th>
                <th className="px-4 py-3 font-medium text-gray-400">Owner</th>
                <th className="px-4 py-3 font-medium text-gray-400 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {filtered.map((m) => {
                const overdue = daysOverdue(m);
                return (
                  <tr
                    key={m.milestone_id}
                    className="bg-gray-900 transition-colors hover:bg-gray-800/60"
                  >
                    <td className="px-4 py-3 text-white font-medium">{m.name}</td>
                    <td className="px-4 py-3 text-gray-300">{m.category}</td>
                    <td className="px-4 py-3 text-gray-300">{formatDate(m.target_date)}</td>
                    <td className="px-4 py-3 text-gray-300">{formatDate(m.actual_date)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[m.status]}`}
                      >
                        {statusLabel(m.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {overdue != null ? (
                        <span className="text-red-400 font-medium">{overdue}d</span>
                      ) : (
                        <span className="text-gray-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      {m.owner_person_id ? personMap[m.owner_person_id] ?? "—" : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEdit(m)}
                          className="text-gray-400 hover:text-teal-400 text-xs transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(m.milestone_id)}
                          className="text-gray-400 hover:text-red-400 text-xs transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="py-12 text-center text-sm text-gray-500">
              No milestones found. Click &quot;+ Add Milestone&quot; to create one.
            </div>
          )}
        </div>
      )}

      {/* Timeline Tab */}
      {tab === "Timeline" && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-6">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-500">
              No milestones to display on the timeline.
            </div>
          ) : (
            <>
              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4">
                {ALL_STATUSES.map((s) => (
                  <div key={s} className="flex items-center gap-1.5">
                    <span className={`inline-block h-3 w-3 rounded-full ${STATUS_DOT_COLOR[s]}`} />
                    <span className="text-xs text-gray-400">{statusLabel(s)}</span>
                  </div>
                ))}
              </div>

              {/* Date labels */}
              <div className="relative">
                <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                  <span>{formatDate(new Date(timelineData.minTs).toISOString().split("T")[0])}</span>
                  <span>{formatDate(new Date(timelineData.maxTs).toISOString().split("T")[0])}</span>
                </div>

                {/* Track */}
                <div className="relative h-2 rounded-full bg-gray-800">
                  {/* Midpoint marker */}
                  <div
                    className="absolute top-0 h-full w-px bg-gray-700"
                    style={{ left: "50%" }}
                  />
                </div>

                {/* Milestone rows */}
                <div className="mt-6 space-y-3">
                  {filtered.map((m) => {
                    const ts = new Date(m.target_date + "T00:00:00").getTime();
                    const pctPos = ((ts - timelineData.minTs) / timelineData.range) * 100;
                    const clampedPct = Math.max(0, Math.min(100, pctPos));

                    return (
                      <div key={m.milestone_id} className="relative flex items-center">
                        {/* Label */}
                        <div className="w-48 flex-shrink-0 pr-3 text-right">
                          <span className="text-xs text-gray-300 truncate block">{m.name}</span>
                        </div>

                        {/* Track line */}
                        <div className="relative flex-1 h-6">
                          {/* Background line */}
                          <div className="absolute top-1/2 left-0 right-0 h-px bg-gray-800 -translate-y-1/2" />

                          {/* Dot */}
                          <div
                            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 group"
                            style={{ left: `${clampedPct}%` }}
                          >
                            <div
                              className={`h-4 w-4 rounded-full border-2 border-gray-900 ${STATUS_DOT_COLOR[m.status]} cursor-pointer transition-transform hover:scale-125`}
                            />
                            {/* Tooltip */}
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-10">
                              <div className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 shadow-xl text-xs whitespace-nowrap">
                                <p className="text-white font-medium">{m.name}</p>
                                <p className="text-gray-400">{formatDate(m.target_date)}</p>
                                <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium mt-1 ${STATUS_BADGE[m.status]}`}>
                                  {statusLabel(m.status)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Date */}
                        <div className="w-28 flex-shrink-0 pl-3">
                          <span className="text-xs text-gray-500">{formatDate(m.target_date)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Add / Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-gray-800 bg-gray-900 shadow-2xl">
            {/* Modal header */}
            <div className="flex items-center justify-between border-b border-gray-800 px-6 py-4">
              <h2 className="text-lg font-semibold text-white">
                {editingId ? "Edit Milestone" : "Add Milestone"}
              </h2>
              <button
                onClick={closeForm}
                className="text-gray-500 hover:text-gray-300 transition-colors"
              >
                &#x2715;
              </button>
            </div>

            {/* Modal body */}
            <div className="space-y-4 px-6 py-5">
              {/* Name */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Name *</label>
                <input
                  type="text"
                  className="input-field w-full"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Milestone name"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Category</label>
                <input
                  type="text"
                  className="input-field w-full"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  placeholder="e.g. Deliverable, Review, Phase Gate"
                />
              </div>

              {/* Contract */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Contract</label>
                <select
                  className="input-field w-full"
                  value={form.contract_id}
                  onChange={(e) => setForm({ ...form, contract_id: e.target.value })}
                >
                  <option value="">No contract</option>
                  {filteredContracts.map((c) => (
                    <option key={c.contract_id} value={c.contract_id}>{c.name}</option>
                  ))}
                </select>
              </div>

              {/* Dates row */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Target Date *</label>
                  <input
                    type="date"
                    className="input-field w-full"
                    value={form.target_date}
                    onChange={(e) => setForm({ ...form, target_date: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Actual Date</label>
                  <input
                    type="date"
                    className="input-field w-full"
                    value={form.actual_date}
                    onChange={(e) => setForm({ ...form, actual_date: e.target.value })}
                  />
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Status</label>
                <select
                  className="input-field w-full"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as MilestoneStatus })}
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>{statusLabel(s)}</option>
                  ))}
                </select>
              </div>

              {/* Owner */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Owner</label>
                <select
                  className="input-field w-full"
                  value={form.owner_person_id}
                  onChange={(e) => setForm({ ...form, owner_person_id: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {people.map((p) => (
                    <option key={p.person_id} value={p.person_id}>
                      {p.first_name} {p.last_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Notes</label>
                <textarea
                  className="input-field w-full"
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional notes..."
                />
              </div>
            </div>

            {/* Modal footer */}
            <div className="flex items-center justify-end gap-3 border-t border-gray-800 px-6 py-4">
              <button
                onClick={closeForm}
                className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.name.trim() || !form.target_date}
                className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {saving ? "Saving..." : editingId ? "Update" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
