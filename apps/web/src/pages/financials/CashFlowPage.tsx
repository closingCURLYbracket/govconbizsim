import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { CashFlowForecast, Period } from "@/types/database";

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

interface BUOption { unit_id: string; name: string; }

export default function CashFlowPage() {
  const [forecasts, setForecasts] = useState<(CashFlowForecast & { period?: Period })[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unitFilter, setUnitFilter] = useState("All");
  const [yearFilter, setYearFilter] = useState(String(new Date().getFullYear()));
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    unit_id: "",
    period_id: "",
    beginning_cash: "",
    projected_inflows: "",
    projected_outflows: "",
    unbilled_ar: "",
    outstanding_ar: "",
  });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [fRes, uRes, pRes] = await Promise.all([
      supabase.from("cash_flow_forecast").select("*, period:period!period_id(*)").order("period_id"),
      supabase.from("business_unit").select("unit_id, name").eq("is_deleted", false).order("name"),
      supabase.from("period").select("*").eq("period_type", "Month").order("fiscal_year").order("fiscal_period"),
    ]);
    if (fRes.data) setForecasts(fRes.data as unknown as (CashFlowForecast & { period?: Period })[]);
    if (uRes.data) setUnits(uRes.data);
    if (pRes.data) setPeriods(pRes.data as Period[]);
    setLoading(false);
  }

  const years = [...new Set(periods.map((p) => p.fiscal_year))].sort((a, b) => b - a);

  const filtered = forecasts.filter((f) => {
    if (unitFilter !== "All" && f.unit_id !== unitFilter) return false;
    if (yearFilter !== "All" && f.period?.fiscal_year !== Number(yearFilter)) return false;
    return true;
  });

  // Summary metrics
  const latestForecast = filtered[filtered.length - 1];
  const avgOutflow = filtered.length > 0 ? filtered.reduce((s, f) => s + f.projected_outflows, 0) / filtered.length : 0;
  // DSO = (Outstanding AR / Annualized Revenue) × 365
  const annualizedRevenue = latestForecast ? latestForecast.projected_inflows * 12 : 0;
  const dso = annualizedRevenue > 0 && latestForecast?.outstanding_ar
    ? Math.round((latestForecast.outstanding_ar / annualizedRevenue) * 365)
    : null;

  // Projection: next 6-12 months
  const projection = useMemo(() => {
    if (filtered.length === 0) return [];
    const last = filtered[filtered.length - 1];
    const avgIn = filtered.reduce((s, f) => s + f.projected_inflows, 0) / filtered.length;
    const avgOut = avgOutflow;
    const rows = [];
    let cash = last.ending_cash;
    for (let i = 1; i <= 12; i++) {
      const netFlow = avgIn - avgOut;
      cash = cash + netFlow;
      rows.push({ month: `+${i}`, inflow: avgIn, outflow: avgOut, net: netFlow, ending: cash, runway: avgOut > 0 ? cash / avgOut : null });
    }
    return rows;
  }, [filtered, avgOutflow]);

  function unitName(uid: string) { return units.find((u) => u.unit_id === uid)?.name ?? "—"; }
  function periodLabel(p?: Period) { return p ? `FY${p.fiscal_year} P${p.fiscal_period}` : "—"; }

  function openCreate() {
    setEditId(null);
    setForm({ unit_id: units[0]?.unit_id ?? "", period_id: periods[0]?.period_id ?? "", beginning_cash: "", projected_inflows: "", projected_outflows: "", unbilled_ar: "", outstanding_ar: "" });
    setShowForm(true);
    setError("");
  }

  function openEdit(f: CashFlowForecast) {
    setEditId(f.forecast_id);
    setForm({
      unit_id: f.unit_id,
      period_id: f.period_id,
      beginning_cash: String(f.beginning_cash),
      projected_inflows: String(f.projected_inflows),
      projected_outflows: String(f.projected_outflows),
      unbilled_ar: String(f.unbilled_ar),
      outstanding_ar: String(f.outstanding_ar),
    });
    setShowForm(true);
    setError("");
  }

  async function saveForecast() {
    setSaving(true);
    setError("");
    const begin = Number(form.beginning_cash) || 0;
    const inflows = Number(form.projected_inflows) || 0;
    const outflows = Number(form.projected_outflows) || 0;
    const net = inflows - outflows;
    const ending = begin + net;
    const runway = outflows > 0 ? ending / outflows : null;

    const payload = {
      unit_id: form.unit_id,
      period_id: form.period_id,
      beginning_cash: begin,
      projected_inflows: inflows,
      projected_outflows: outflows,
      net_cash_flow: net,
      ending_cash: ending,
      unbilled_ar: Number(form.unbilled_ar) || 0,
      outstanding_ar: Number(form.outstanding_ar) || 0,
      months_runway: runway != null ? Number(runway.toFixed(1)) : null,
    };

    if (editId) {
      const { error: err } = await supabase.from("cash_flow_forecast").update(payload).eq("forecast_id", editId);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const { error: err } = await supabase.from("cash_flow_forecast").insert(payload);
      if (err) { setError(err.message); setSaving(false); return; }
    }
    setShowForm(false);
    setEditId(null);
    setSaving(false);
    await loadData();
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/financials" className="text-gray-500 hover:text-gray-300 text-sm">Financials</Link>
        <span className="text-gray-600">/</span>
        <h1 className="text-2xl font-bold text-white">Cash Flow Forecast</h1>
      </div>

      {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Ending Cash</p>
          <p className="mt-1 text-lg font-bold text-white">{usd(latestForecast?.ending_cash)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Net Cash Flow</p>
          <p className={`mt-1 text-lg font-bold ${(latestForecast?.net_cash_flow ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>{usd(latestForecast?.net_cash_flow)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Unbilled AR</p>
          <p className="mt-1 text-lg font-bold text-amber-400">{usd(latestForecast?.unbilled_ar)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Outstanding AR</p>
          <p className="mt-1 text-lg font-bold text-amber-400">{usd(latestForecast?.outstanding_ar)}</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">DSO (Days)</p>
          <p className={`mt-1 text-lg font-bold ${dso != null && dso <= 45 ? "text-emerald-400" : dso != null && dso <= 60 ? "text-amber-400" : "text-red-400"}`}>
            {dso != null ? `${dso} days` : "—"}
          </p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Months Runway</p>
          <p className={`mt-1 text-lg font-bold ${(latestForecast?.months_runway ?? 0) >= 6 ? "text-emerald-400" : (latestForecast?.months_runway ?? 0) >= 3 ? "text-amber-400" : "text-red-400"}`}>
            {latestForecast?.months_runway != null ? `${latestForecast.months_runway} mo` : "—"}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select className="input-field w-auto" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)}>
          <option value="All">All Business Units</option>
          {units.map((u) => <option key={u.unit_id} value={u.unit_id}>{u.name}</option>)}
        </select>
        <select className="input-field w-auto" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
          <option value="All">All Years</option>
          {years.map((y) => <option key={y} value={y}>FY {y}</option>)}
        </select>
        <button onClick={openCreate} className="ml-auto rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">New Forecast</button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">{editId ? "Edit Forecast" : "New Forecast"}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Business Unit</label>
              <select className="input-field" value={form.unit_id} onChange={(e) => setForm((f) => ({ ...f, unit_id: e.target.value }))}>
                {units.map((u) => <option key={u.unit_id} value={u.unit_id}>{u.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Period</label>
              <select className="input-field" value={form.period_id} onChange={(e) => setForm((f) => ({ ...f, period_id: e.target.value }))}>
                {periods.map((p) => <option key={p.period_id} value={p.period_id}>FY{p.fiscal_year} P{p.fiscal_period}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Beginning Cash</label>
              <input type="number" className="input-field" value={form.beginning_cash} onChange={(e) => setForm((f) => ({ ...f, beginning_cash: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Projected Inflows</label>
              <input type="number" className="input-field" value={form.projected_inflows} onChange={(e) => setForm((f) => ({ ...f, projected_inflows: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Projected Outflows</label>
              <input type="number" className="input-field" value={form.projected_outflows} onChange={(e) => setForm((f) => ({ ...f, projected_outflows: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Unbilled AR</label>
              <input type="number" className="input-field" value={form.unbilled_ar} onChange={(e) => setForm((f) => ({ ...f, unbilled_ar: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Outstanding AR</label>
              <input type="number" className="input-field" value={form.outstanding_ar} onChange={(e) => setForm((f) => ({ ...f, outstanding_ar: e.target.value }))} />
            </div>
          </div>
          {(Number(form.beginning_cash) || Number(form.projected_inflows) || Number(form.projected_outflows)) > 0 && (
            <p className="text-xs text-gray-400">
              Net: <span className="text-teal-400">{usd((Number(form.projected_inflows) || 0) - (Number(form.projected_outflows) || 0))}</span>
              {" | "}Ending: <span className="text-white">{usd((Number(form.beginning_cash) || 0) + (Number(form.projected_inflows) || 0) - (Number(form.projected_outflows) || 0))}</span>
            </p>
          )}
          <div className="flex gap-2">
            <button onClick={saveForecast} disabled={saving} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">{saving ? "Saving..." : editId ? "Save" : "Create"}</button>
            <button onClick={() => { setShowForm(false); setError(""); }} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Cancel</button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">BU</th>
              <th className="px-4 py-3 font-medium text-gray-400">Period</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Begin</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Inflows</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Outflows</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Net</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Ending</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Runway</th>
              <th className="px-4 py-3 w-16" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((f) => (
              <tr key={f.forecast_id} className="bg-gray-900 transition-colors hover:bg-gray-800/60">
                <td className="px-4 py-3 text-white">{unitName(f.unit_id)}</td>
                <td className="px-4 py-3 text-gray-300">{periodLabel(f.period)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{usd(f.beginning_cash)}</td>
                <td className="px-4 py-3 text-right text-emerald-400">{usd(f.projected_inflows)}</td>
                <td className="px-4 py-3 text-right text-red-400">{usd(f.projected_outflows)}</td>
                <td className={`px-4 py-3 text-right font-medium ${f.net_cash_flow >= 0 ? "text-emerald-400" : "text-red-400"}`}>{usd(f.net_cash_flow)}</td>
                <td className="px-4 py-3 text-right text-white font-medium">{usd(f.ending_cash)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{f.months_runway != null ? `${f.months_runway} mo` : "—"}</td>
                <td className="px-4 py-3"><button onClick={() => openEdit(f)} className="text-gray-500 hover:text-teal-400 text-xs">Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No cash flow forecasts.</div>}
      </div>

      {/* Projection */}
      {projection.length > 0 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">12-Month Projection (based on averages)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-800">
                <tr>
                  <th className="py-2 text-left font-medium text-gray-400">Month</th>
                  <th className="py-2 text-right font-medium text-gray-400">Inflows</th>
                  <th className="py-2 text-right font-medium text-gray-400">Outflows</th>
                  <th className="py-2 text-right font-medium text-gray-400">Net</th>
                  <th className="py-2 text-right font-medium text-gray-400">Ending Cash</th>
                  <th className="py-2 text-right font-medium text-gray-400">Runway</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {projection.map((r) => (
                  <tr key={r.month}>
                    <td className="py-2 text-gray-300">{r.month}</td>
                    <td className="py-2 text-right text-emerald-400/70">{usd(r.inflow)}</td>
                    <td className="py-2 text-right text-red-400/70">{usd(r.outflow)}</td>
                    <td className={`py-2 text-right ${r.net >= 0 ? "text-emerald-400/70" : "text-red-400/70"}`}>{usd(r.net)}</td>
                    <td className={`py-2 text-right font-medium ${r.ending >= 0 ? "text-white" : "text-red-400"}`}>{usd(r.ending)}</td>
                    <td className="py-2 text-right text-gray-400">{r.runway != null ? `${r.runway.toFixed(1)} mo` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
