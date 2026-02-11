import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { Period, PeriodStatus, PeriodType } from "@/types/database";

const STATUS_STYLES: Record<PeriodStatus, string> = {
  Forecast: "bg-gray-700/50 text-gray-300",
  Open: "bg-emerald-900/50 text-emerald-300",
  Closed: "bg-blue-900/50 text-blue-300",
  Reopened: "bg-amber-900/50 text-amber-300",
};

const PERIOD_TYPES: PeriodType[] = ["Month", "Quarter", "Year"];

export default function PeriodsPage() {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [holdings, setHoldings] = useState<{ holding_id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [yearFilter, setYearFilter] = useState(String(new Date().getFullYear()));
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    holding_id: "",
    period_type: "Month" as PeriodType,
    fiscal_year: String(new Date().getFullYear()),
    fiscal_period: "1",
    start_date: "",
    end_date: "",
  });

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    const [pRes, hRes] = await Promise.all([
      supabase.from("period").select("*").order("fiscal_year", { ascending: false }).order("fiscal_period"),
      supabase.from("holding_company").select("holding_id, name").eq("is_active", true),
    ]);
    if (pRes.data) setPeriods(pRes.data as Period[]);
    if (hRes.data) setHoldings(hRes.data);
    if (hRes.data?.[0]) setForm((f) => ({ ...f, holding_id: hRes.data![0].holding_id }));
    setLoading(false);
  }

  const years = [...new Set(periods.map((p) => p.fiscal_year))].sort((a, b) => b - a);
  const filtered = periods.filter((p) => yearFilter === "All" || p.fiscal_year === Number(yearFilter));

  async function savePeriod() {
    setSaving(true);
    setError("");
    const { error: err } = await supabase.from("period").insert({
      holding_id: form.holding_id,
      period_type: form.period_type,
      fiscal_year: Number(form.fiscal_year),
      fiscal_period: Number(form.fiscal_period),
      start_date: form.start_date,
      end_date: form.end_date,
      status: "Forecast" as PeriodStatus,
    });
    if (err) { setError(err.message); setSaving(false); return; }
    setShowForm(false);
    setSaving(false);
    await loadData();
  }

  async function updateStatus(periodId: string, newStatus: PeriodStatus) {
    const { error: err } = await supabase.from("period").update({ status: newStatus }).eq("period_id", periodId);
    if (err) { setError(err.message); return; }
    await loadData();
  }

  async function seedFiscalYear(fy: number) {
    const existing = periods.filter((p) => p.fiscal_year === fy && p.period_type === "Month");
    if (existing.length >= 12) { setError(`FY${fy} already has 12 monthly periods.`); return; }
    const holdingId = holdings[0]?.holding_id;
    if (!holdingId) { setError("No holding company found."); return; }

    const rows = [];
    for (let m = 1; m <= 12; m++) {
      const start = new Date(fy, m - 1, 1);
      const end = new Date(fy, m, 0);
      rows.push({
        holding_id: holdingId,
        period_type: "Month" as PeriodType,
        fiscal_year: fy,
        fiscal_period: m,
        start_date: start.toISOString().split("T")[0],
        end_date: end.toISOString().split("T")[0],
        status: "Forecast" as PeriodStatus,
      });
    }
    const { error: err } = await supabase.from("period").insert(rows);
    if (err) { setError(err.message); return; }
    await loadData();
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-white">Period Management</h1>
          <Link to="/admin/period-close" className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white">
            Period Close
          </Link>
        </div>
        <div className="flex gap-2">
          <button onClick={() => seedFiscalYear(2025)} className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white">
            Seed FY2025
          </button>
          <button onClick={() => seedFiscalYear(2026)} className="rounded-md border border-gray-700 px-3 py-1.5 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white">
            Seed FY2026
          </button>
          <button onClick={() => setShowForm(true)} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">
            New Period
          </button>
        </div>
      </div>

      {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}

      <div className="flex items-center gap-3">
        <select className="input-field w-auto" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
          <option value="All">All Years</option>
          {years.map((y) => <option key={y} value={y}>FY {y}</option>)}
        </select>
      </div>

      {showForm && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">New Period</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Holding Company</label>
              <select className="input-field" value={form.holding_id} onChange={(e) => setForm((f) => ({ ...f, holding_id: e.target.value }))}>
                {holdings.map((h) => <option key={h.holding_id} value={h.holding_id}>{h.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Type</label>
              <select className="input-field" value={form.period_type} onChange={(e) => setForm((f) => ({ ...f, period_type: e.target.value as PeriodType }))}>
                {PERIOD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Fiscal Year</label>
              <input type="number" className="input-field" value={form.fiscal_year} onChange={(e) => setForm((f) => ({ ...f, fiscal_year: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Period #</label>
              <input type="number" min="1" max="12" className="input-field" value={form.fiscal_period} onChange={(e) => setForm((f) => ({ ...f, fiscal_period: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">Start Date</label>
              <input type="date" className="input-field" value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">End Date</label>
              <input type="date" className="input-field" value={form.end_date} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} />
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={savePeriod} disabled={saving} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
              {saving ? "Saving..." : "Create"}
            </button>
            <button onClick={() => setShowForm(false)} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Cancel</button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">FY</th>
              <th className="px-4 py-3 font-medium text-gray-400">Period</th>
              <th className="px-4 py-3 font-medium text-gray-400">Type</th>
              <th className="px-4 py-3 font-medium text-gray-400">Start</th>
              <th className="px-4 py-3 font-medium text-gray-400">End</th>
              <th className="px-4 py-3 font-medium text-gray-400">Status</th>
              <th className="px-4 py-3 font-medium text-gray-400">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((p) => (
              <tr key={p.period_id} className="bg-gray-900 transition-colors hover:bg-gray-800/60">
                <td className="px-4 py-3 text-white">{p.fiscal_year}</td>
                <td className="px-4 py-3 text-gray-300">P{p.fiscal_period}</td>
                <td className="px-4 py-3 text-gray-300">{p.period_type}</td>
                <td className="px-4 py-3 text-gray-300">{p.start_date}</td>
                <td className="px-4 py-3 text-gray-300">{p.end_date}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[p.status]}`}>{p.status}</span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    {p.status === "Forecast" && (
                      <button onClick={() => updateStatus(p.period_id, "Open")} className="rounded bg-emerald-900/50 px-2 py-0.5 text-xs text-emerald-300 hover:bg-emerald-900">Open</button>
                    )}
                    {p.status === "Open" && (
                      <button onClick={() => updateStatus(p.period_id, "Closed")} className="rounded bg-blue-900/50 px-2 py-0.5 text-xs text-blue-300 hover:bg-blue-900">Close</button>
                    )}
                    {p.status === "Closed" && (
                      <button onClick={() => updateStatus(p.period_id, "Reopened")} className="rounded bg-amber-900/50 px-2 py-0.5 text-xs text-amber-300 hover:bg-amber-900">Reopen</button>
                    )}
                    {p.status === "Reopened" && (
                      <button onClick={() => updateStatus(p.period_id, "Closed")} className="rounded bg-blue-900/50 px-2 py-0.5 text-xs text-blue-300 hover:bg-blue-900">Close</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No periods found. Seed FY2025/2026 or create one manually.</div>}
      </div>
    </div>
  );
}
