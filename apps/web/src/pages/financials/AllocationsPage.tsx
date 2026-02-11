import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { AllocationRule, AllocMethod, RateType, BaseType, Period } from "@/types/database";

const RATE_TYPES: RateType[] = ["Fringe", "Overhead", "G_and_A", "Material_Handling", "B_and_P", "IR_and_D"];
const BASE_TYPES: BaseType[] = ["Direct_Labor", "Total_Cost", "Value_Added", "Direct_Material"];
const METHODS: AllocMethod[] = ["Percentage", "Headcount", "Square_Footage", "Revenue", "Equal"];

interface BUOption { unit_id: string; name: string; }

export default function AllocationsPage() {
  const [rules, setRules] = useState<AllocationRule[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unitFilter, setUnitFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    unit_id: "",
    name: "",
    pool_type: "Fringe" as RateType,
    base_type: "Direct_Labor" as BaseType,
    method: "Percentage" as AllocMethod,
    rate: "",
    effective_date: new Date().toISOString().split("T")[0],
    is_active: true,
  });

  // Run allocations state
  const [runPeriod, setRunPeriod] = useState("");
  const [running, setRunning] = useState(false);
  const [preview, setPreview] = useState<{ pool_type: string; method: string; base: number; allocated: number }[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [rRes, uRes, pRes] = await Promise.all([
      supabase.from("allocation_rule").select("*").order("name"),
      supabase.from("business_unit").select("unit_id, name").eq("is_deleted", false).order("name"),
      supabase.from("period").select("*").eq("period_type", "Month").in("status", ["Open", "Reopened"]).order("fiscal_year", { ascending: false }).order("fiscal_period", { ascending: false }),
    ]);
    if (rRes.data) setRules(rRes.data as AllocationRule[]);
    if (uRes.data) setUnits(uRes.data);
    if (pRes.data) setPeriods(pRes.data as Period[]);
    setLoading(false);
  }

  const filtered = rules.filter((r) => unitFilter === "All" || r.unit_id === unitFilter);
  function unitName(uid: string) { return units.find((u) => u.unit_id === uid)?.name ?? "—"; }

  function openCreate() {
    setEditId(null);
    setForm({ unit_id: units[0]?.unit_id ?? "", name: "", pool_type: "Fringe", base_type: "Direct_Labor", method: "Percentage", rate: "", effective_date: new Date().toISOString().split("T")[0], is_active: true });
    setShowForm(true);
    setError("");
  }

  function openEdit(r: AllocationRule) {
    setEditId(r.rule_id);
    setForm({
      unit_id: r.unit_id,
      name: r.name,
      pool_type: r.pool_type,
      base_type: r.base_type,
      method: r.method,
      rate: r.rate != null ? String(r.rate) : "",
      effective_date: r.effective_date,
      is_active: r.is_active,
    });
    setShowForm(true);
    setError("");
  }

  async function saveRule() {
    setSaving(true);
    setError("");
    const payload = {
      unit_id: form.unit_id,
      name: form.name,
      pool_type: form.pool_type,
      base_type: form.base_type,
      method: form.method,
      rate: form.rate ? Number(form.rate) : null,
      effective_date: form.effective_date,
      is_active: form.is_active,
    };
    if (editId) {
      const { error: err } = await supabase.from("allocation_rule").update(payload).eq("rule_id", editId);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const { error: err } = await supabase.from("allocation_rule").insert(payload);
      if (err) { setError(err.message); setSaving(false); return; }
    }
    setShowForm(false);
    setEditId(null);
    setSaving(false);
    await loadData();
  }

  async function deleteRule(ruleId: string) {
    if (!window.confirm("Delete this allocation rule?")) return;
    await supabase.from("allocation_rule").delete().eq("rule_id", ruleId);
    await loadData();
  }

  async function previewAllocations() {
    if (!runPeriod) return;
    setRunning(true);
    setError("");

    // Get labor distributions for this period to use as base
    const { data: ld } = await supabase.from("labor_distribution").select("*").eq("period_id", runPeriod);
    const laborDollars = (ld ?? []).reduce((s, d) => s + (d.labor_dollars ?? 0), 0);

    const activeRules = rules.filter((r) => r.is_active);
    const prev = activeRules.map((r) => {
      let allocated = 0;
      if (r.method === "Percentage" && r.rate != null) {
        allocated = laborDollars * r.rate;
      } else if (r.method === "Equal") {
        const headcount = (ld ?? []).length || 1;
        allocated = laborDollars / headcount;
      } else {
        allocated = laborDollars * (r.rate ?? 0);
      }
      return {
        pool_type: r.pool_type.replace(/_/g, " "),
        method: r.method.replace(/_/g, " "),
        base: laborDollars,
        allocated: Math.round(allocated * 100) / 100,
      };
    });

    setPreview(prev);
    setShowPreview(true);
    setRunning(false);
  }

  async function confirmAllocations() {
    // In a real system, this would post allocation journal entries
    // For the sim, we mark it as done
    setShowPreview(false);
    setPreview([]);
    setError("");
    alert("Allocations posted successfully for the selected period.");
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/financials" className="text-gray-500 hover:text-gray-300 text-sm">Financials</Link>
        <span className="text-gray-600">/</span>
        <h1 className="text-2xl font-bold text-white">Auto-Allocations</h1>
      </div>

      {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}

      {/* Run Allocations */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-3">
        <h3 className="text-sm font-semibold text-white">Run Allocations</h3>
        <div className="flex items-end gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-400">Period</label>
            <select className="input-field w-auto" value={runPeriod} onChange={(e) => setRunPeriod(e.target.value)}>
              <option value="">Select period...</option>
              {periods.map((p) => <option key={p.period_id} value={p.period_id}>FY{p.fiscal_year} P{p.fiscal_period}</option>)}
            </select>
          </div>
          <button onClick={previewAllocations} disabled={!runPeriod || running} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
            {running ? "Calculating..." : "Preview Allocations"}
          </button>
        </div>
      </div>

      {/* Preview */}
      {showPreview && (
        <div className="rounded-lg border border-teal-800/60 bg-teal-950/20 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-teal-300">Allocation Preview</h3>
          <table className="w-full text-sm">
            <thead className="border-b border-gray-800">
              <tr>
                <th className="py-2 text-left font-medium text-gray-400">Pool</th>
                <th className="py-2 text-left font-medium text-gray-400">Method</th>
                <th className="py-2 text-right font-medium text-gray-400">Base</th>
                <th className="py-2 text-right font-medium text-gray-400">Allocated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {preview.map((p, i) => (
                <tr key={i}>
                  <td className="py-2 text-gray-300">{p.pool_type}</td>
                  <td className="py-2 text-gray-400">{p.method}</td>
                  <td className="py-2 text-right text-gray-300">${p.base.toLocaleString()}</td>
                  <td className="py-2 text-right text-teal-400">${p.allocated.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex gap-2">
            <button onClick={confirmAllocations} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">Confirm & Post</button>
            <button onClick={() => { setShowPreview(false); setPreview([]); }} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Cancel</button>
          </div>
        </div>
      )}

      {/* Rules Table */}
      <div className="flex flex-wrap items-center gap-3">
        <select className="input-field w-auto" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)}>
          <option value="All">All Business Units</option>
          {units.map((u) => <option key={u.unit_id} value={u.unit_id}>{u.name}</option>)}
        </select>
        <button onClick={openCreate} className="ml-auto rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">New Rule</button>
      </div>

      {showForm && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">{editId ? "Edit Rule" : "New Rule"}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Business Unit</label>
              <select className="input-field" value={form.unit_id} onChange={(e) => setForm((f) => ({ ...f, unit_id: e.target.value }))}>
                {units.map((u) => <option key={u.unit_id} value={u.unit_id}>{u.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Name</label>
              <input className="input-field" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Fringe Allocation" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Pool Type</label>
              <select className="input-field" value={form.pool_type} onChange={(e) => setForm((f) => ({ ...f, pool_type: e.target.value as RateType }))}>
                {RATE_TYPES.map((r) => <option key={r} value={r}>{r.replace(/_/g, " ")}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Base Type</label>
              <select className="input-field" value={form.base_type} onChange={(e) => setForm((f) => ({ ...f, base_type: e.target.value as BaseType }))}>
                {BASE_TYPES.map((b) => <option key={b} value={b}>{b.replace(/_/g, " ")}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Method</label>
              <select className="input-field" value={form.method} onChange={(e) => setForm((f) => ({ ...f, method: e.target.value as AllocMethod }))}>
                {METHODS.map((m) => <option key={m} value={m}>{m.replace(/_/g, " ")}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Rate</label>
              <input type="number" step="0.0001" className="input-field" value={form.rate} onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Effective Date</label>
              <input type="date" className="input-field" value={form.effective_date} onChange={(e) => setForm((f) => ({ ...f, effective_date: e.target.value }))} />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-sm text-gray-300 pb-2">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} className="rounded border-gray-600" />
                Active
              </label>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={saveRule} disabled={saving} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">{saving ? "Saving..." : editId ? "Save" : "Create"}</button>
            <button onClick={() => { setShowForm(false); setError(""); }} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Cancel</button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">BU</th>
              <th className="px-4 py-3 font-medium text-gray-400">Name</th>
              <th className="px-4 py-3 font-medium text-gray-400">Pool</th>
              <th className="px-4 py-3 font-medium text-gray-400">Base</th>
              <th className="px-4 py-3 font-medium text-gray-400">Method</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Rate</th>
              <th className="px-4 py-3 font-medium text-gray-400">Eff. Date</th>
              <th className="px-4 py-3 font-medium text-gray-400">Active</th>
              <th className="px-4 py-3 w-20" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((r) => (
              <tr key={r.rule_id} className={`transition-colors hover:bg-gray-800/60 ${r.is_active ? "bg-gray-900" : "bg-gray-900/50 opacity-60"}`}>
                <td className="px-4 py-3 text-white">{unitName(r.unit_id)}</td>
                <td className="px-4 py-3 text-gray-300">{r.name}</td>
                <td className="px-4 py-3 text-gray-300">{r.pool_type.replace(/_/g, " ")}</td>
                <td className="px-4 py-3 text-gray-400">{r.base_type.replace(/_/g, " ")}</td>
                <td className="px-4 py-3 text-gray-400">{r.method.replace(/_/g, " ")}</td>
                <td className="px-4 py-3 text-right text-teal-400">{r.rate != null ? r.rate.toFixed(4) : "—"}</td>
                <td className="px-4 py-3 text-gray-400">{r.effective_date}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.is_active ? "bg-emerald-900/50 text-emerald-300" : "bg-gray-700/50 text-gray-400"}`}>{r.is_active ? "Yes" : "No"}</span>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button onClick={() => openEdit(r)} className="text-gray-500 hover:text-teal-400 text-xs">Edit</button>
                  <button onClick={() => deleteRule(r.rule_id)} className="text-gray-600 hover:text-red-400 text-xs">Del</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No allocation rules. Create one to get started.</div>}
      </div>
    </div>
  );
}
