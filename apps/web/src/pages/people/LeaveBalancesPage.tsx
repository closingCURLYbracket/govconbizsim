import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { LeaveType, LeaveBalance, LeaveAdjustment } from "@/types/database";

const LEAVE_TYPES: LeaveType[] = ["Vacation", "Sick", "Personal", "FMLA", "Bereavement", "Jury_Duty", "Military"];

const LEAVE_COLORS: Record<LeaveType, string> = {
  Vacation: "bg-blue-900/50 text-blue-300",
  Sick: "bg-red-900/50 text-red-300",
  Personal: "bg-purple-900/50 text-purple-300",
  FMLA: "bg-amber-900/50 text-amber-300",
  Bereavement: "bg-gray-700/50 text-gray-300",
  Jury_Duty: "bg-teal-900/50 text-teal-300",
  Military: "bg-emerald-900/50 text-emerald-300",
};

// Default annual accrual rates (hours per year) for seeding
const DEFAULT_ACCRUALS: Partial<Record<LeaveType, number>> = {
  Vacation: 120,
  Sick: 64,
  Personal: 24,
};

interface PersonBalance {
  person_id: string;
  first_name: string;
  last_name: string;
  balances: Map<LeaveType, LeaveBalance>;
}

export default function LeaveBalancesPage() {
  const [people, setPeople] = useState<PersonBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [year, setYear] = useState(new Date().getFullYear());
  const [seeding, setSeeding] = useState(false);

  // Edit modal
  const [editPerson, setEditPerson] = useState<string | null>(null);
  const [editType, setEditType] = useState<LeaveType>("Vacation");
  const [editForm, setEditForm] = useState({
    beginning_balance: "",
    accrued_ytd: "",
    used_ytd: "",
    adjusted_hours: "",
  });
  const [saving, setSaving] = useState(false);

  // Adjustment log modal
  const [showAdjLog, setShowAdjLog] = useState<{ personId: string; leaveType: LeaveType } | null>(null);
  const [adjLog, setAdjLog] = useState<LeaveAdjustment[]>([]);
  const [adjLoading, setAdjLoading] = useState(false);

  // Adjustment form
  const [adjForm, setAdjForm] = useState({ hours: "", reason: "" });
  const [adjSaving, setAdjSaving] = useState(false);

  useEffect(() => { loadData(); }, [year]);

  async function loadData() {
    setLoading(true);
    const [pRes, bRes] = await Promise.all([
      supabase.from("person").select("person_id, first_name, last_name").eq("status", "Active").eq("is_deleted", false).order("last_name"),
      supabase.from("leave_balance").select("*").eq("fiscal_year", year),
    ]);

    const persons = pRes.data ?? [];
    const balances = (bRes.data ?? []) as LeaveBalance[];

    const result: PersonBalance[] = persons.map((p) => {
      const map = new Map<LeaveType, LeaveBalance>();
      for (const lt of LEAVE_TYPES) {
        const row = balances.find((b) => b.person_id === p.person_id && b.leave_type === lt);
        if (row) map.set(lt, row);
      }
      return { ...p, balances: map };
    });

    setPeople(result);
    setLoading(false);
  }

  async function seedBalances() {
    setSeeding(true);
    setError("");
    const { data: persons } = await supabase.from("person").select("person_id").eq("status", "Active").eq("is_deleted", false);
    if (!persons) { setSeeding(false); return; }

    const { data: existing } = await supabase.from("leave_balance").select("person_id, leave_type").eq("fiscal_year", year);
    const existingSet = new Set((existing ?? []).map((e: any) => `${e.person_id}:${e.leave_type}`));

    const inserts: Omit<LeaveBalance, "balance_id">[] = [];
    for (const p of persons) {
      for (const [lt, hrs] of Object.entries(DEFAULT_ACCRUALS)) {
        if (!existingSet.has(`${p.person_id}:${lt}`)) {
          inserts.push({
            person_id: p.person_id,
            leave_type: lt as LeaveType,
            fiscal_year: year,
            beginning_balance: 0,
            accrued_ytd: hrs,
            used_ytd: 0,
            adjusted_hours: 0,
            current_balance: hrs,
            last_accrual_date: null,
          });
        }
      }
    }

    if (inserts.length > 0) {
      const { error: err } = await supabase.from("leave_balance").insert(inserts);
      if (err) { setError(err.message); setSeeding(false); return; }
    }
    setSeeding(false);
    await loadData();
  }

  function openEdit(personId: string, lt: LeaveType) {
    const person = people.find((p) => p.person_id === personId);
    const bal = person?.balances.get(lt);
    setEditPerson(personId);
    setEditType(lt);
    setEditForm({
      beginning_balance: String(bal?.beginning_balance ?? 0),
      accrued_ytd: String(bal?.accrued_ytd ?? DEFAULT_ACCRUALS[lt] ?? 0),
      used_ytd: String(bal?.used_ytd ?? 0),
      adjusted_hours: String(bal?.adjusted_hours ?? 0),
    });
  }

  async function saveBalance() {
    if (!editPerson) return;
    setSaving(true);
    setError("");

    const beginning = Number(editForm.beginning_balance) || 0;
    const accrued = Number(editForm.accrued_ytd) || 0;
    const used = Number(editForm.used_ytd) || 0;
    const adjusted = Number(editForm.adjusted_hours) || 0;
    const current = beginning + accrued - used + adjusted;

    const { data: existing } = await supabase
      .from("leave_balance")
      .select("balance_id")
      .eq("person_id", editPerson)
      .eq("leave_type", editType)
      .eq("fiscal_year", year)
      .limit(1)
      .single();

    if (existing) {
      const { error: err } = await supabase.from("leave_balance").update({
        beginning_balance: beginning,
        accrued_ytd: accrued,
        used_ytd: used,
        adjusted_hours: adjusted,
        current_balance: current,
      }).eq("balance_id", existing.balance_id);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const { error: err } = await supabase.from("leave_balance").insert({
        person_id: editPerson,
        leave_type: editType,
        fiscal_year: year,
        beginning_balance: beginning,
        accrued_ytd: accrued,
        used_ytd: used,
        adjusted_hours: adjusted,
        current_balance: current,
        last_accrual_date: null,
      });
      if (err) { setError(err.message); setSaving(false); return; }
    }

    setSaving(false);
    setEditPerson(null);
    await loadData();
  }

  async function openAdjustmentLog(personId: string, lt: LeaveType) {
    setShowAdjLog({ personId, leaveType: lt });
    setAdjLoading(true);
    setAdjForm({ hours: "", reason: "" });

    const { data } = await supabase
      .from("leave_adjustment")
      .select("*")
      .eq("person_id", personId)
      .eq("leave_type", lt)
      .eq("fiscal_year", year)
      .order("adjusted_at", { ascending: false });

    setAdjLog((data ?? []) as LeaveAdjustment[]);
    setAdjLoading(false);
  }

  async function saveAdjustment() {
    if (!showAdjLog) return;
    setAdjSaving(true);
    setError("");

    const hrs = Number(adjForm.hours);
    if (!hrs) { setAdjSaving(false); return; }

    // Find the balance record
    const { data: bal } = await supabase
      .from("leave_balance")
      .select("balance_id, adjusted_hours, current_balance, beginning_balance, accrued_ytd, used_ytd")
      .eq("person_id", showAdjLog.personId)
      .eq("leave_type", showAdjLog.leaveType)
      .eq("fiscal_year", year)
      .limit(1)
      .single();

    if (!bal) {
      setError("No balance record found. Seed balances first.");
      setAdjSaving(false);
      return;
    }

    const newAdj = (bal.adjusted_hours || 0) + hrs;
    const newCurrent = (bal.beginning_balance || 0) + (bal.accrued_ytd || 0) - (bal.used_ytd || 0) + newAdj;

    // Insert adjustment log
    const { error: adjErr } = await supabase.from("leave_adjustment").insert({
      balance_id: bal.balance_id,
      person_id: showAdjLog.personId,
      leave_type: showAdjLog.leaveType,
      fiscal_year: year,
      adjustment_hours: hrs,
      reason: adjForm.reason || null,
      adjusted_at: new Date().toISOString(),
    });
    if (adjErr) { setError(adjErr.message); setAdjSaving(false); return; }

    // Update balance
    await supabase.from("leave_balance").update({
      adjusted_hours: newAdj,
      current_balance: newCurrent,
    }).eq("balance_id", bal.balance_id);

    setAdjSaving(false);
    setAdjForm({ hours: "", reason: "" });
    await openAdjustmentLog(showAdjLog.personId, showAdjLog.leaveType);
    await loadData();
  }

  function downloadCSV() {
    const headers = ["Employee", "Leave Type", "Beginning Balance", "Accrued YTD", "Used YTD", "Adjustments", "Current Balance"];
    const rows: string[][] = [];
    for (const p of people) {
      for (const lt of LEAVE_TYPES) {
        const bal = p.balances.get(lt);
        if (bal) {
          rows.push([
            `${p.first_name} ${p.last_name}`,
            lt.replace(/_/g, " "),
            String(bal.beginning_balance),
            String(bal.accrued_ytd),
            String(bal.used_ytd),
            String(bal.adjusted_hours),
            String(bal.current_balance),
          ]);
        }
      }
    }
    const csv = [headers.join(","), ...rows.map((r) => r.map((v) => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leave_balances_FY${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  // Summary
  const totalAccrued = people.reduce((s, p) => {
    let t = 0;
    p.balances.forEach((v) => { t += v.accrued_ytd; });
    return s + t;
  }, 0);
  const totalUsed = people.reduce((s, p) => {
    let t = 0;
    p.balances.forEach((v) => { t += v.used_ytd; });
    return s + t;
  }, 0);
  const totalCurrent = people.reduce((s, p) => {
    let t = 0;
    p.balances.forEach((v) => { t += v.current_balance; });
    return s + t;
  }, 0);
  const lowBalanceCount = people.filter((p) => {
    const vac = p.balances.get("Vacation");
    return vac && vac.current_balance < 16;
  }).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/people" className="hover:text-gray-300">People</Link>
        <span>/</span>
        <span className="text-gray-300">Leave Balances</span>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-2xl font-bold text-white">PTO & Leave Balances</h1>
        <div className="flex items-center gap-3 flex-wrap">
          <select className="input-field w-auto" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[2024, 2025, 2026, 2027].map((y) => <option key={y} value={y}>FY {y}</option>)}
          </select>
          <button onClick={downloadCSV} className="rounded-md border border-gray-700 px-3 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800">
            Export CSV
          </button>
          <button onClick={seedBalances} disabled={seeding} className="rounded-md border border-gray-700 px-3 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800 disabled:opacity-50">
            {seeding ? "Seeding..." : "Seed Default Balances"}
          </button>
        </div>
      </div>

      {/* Sub-nav links */}
      <div className="flex items-center gap-2 text-sm">
        <span className="rounded-md bg-teal-600/20 px-3 py-1.5 font-medium text-teal-400 border border-teal-600/30">Balances</span>
        <Link to="/people/accrual-plans" className="rounded-md px-3 py-1.5 font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200 border border-gray-800">Accrual Plans</Link>
        <Link to="/people/holidays" className="rounded-md px-3 py-1.5 font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200 border border-gray-800">Holiday Schedule</Link>
      </div>

      {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}

      {/* Summary */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Total Accrued YTD</p>
          <p className="mt-1 text-lg font-bold text-white">{totalAccrued.toLocaleString()} hrs</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Total Used YTD</p>
          <p className="mt-1 text-lg font-bold text-blue-400">{totalUsed.toLocaleString()} hrs</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Total Current Balance</p>
          <p className="mt-1 text-lg font-bold text-emerald-400">{totalCurrent.toLocaleString()} hrs</p>
        </div>
        <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
          <p className="text-xs text-gray-500">Low Balance (&lt;2 days)</p>
          <p className={`mt-1 text-lg font-bold ${lowBalanceCount > 0 ? "text-amber-400" : "text-gray-400"}`}>{lowBalanceCount}</p>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Employee</th>
              {LEAVE_TYPES.filter((lt) => DEFAULT_ACCRUALS[lt] != null).map((lt) => (
                <th key={lt} className="px-3 py-3 text-center font-medium text-gray-400">{lt.replace(/_/g, " ")}</th>
              ))}
              <th className="px-3 py-3 text-center font-medium text-gray-400">Total Balance</th>
              <th className="px-3 py-3 text-center font-medium text-gray-400">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {people.map((p) => {
              let totalBal = 0;
              p.balances.forEach((v) => { totalBal += v.current_balance; });

              return (
                <tr key={p.person_id} className="bg-gray-900 hover:bg-gray-800/60">
                  <td className="px-4 py-3 text-white font-medium">{p.first_name} {p.last_name}</td>
                  {LEAVE_TYPES.filter((lt) => DEFAULT_ACCRUALS[lt] != null).map((lt) => {
                    const bal = p.balances.get(lt);
                    const hrs = bal?.current_balance ?? 0;
                    const isLow = lt === "Vacation" && hrs < 16;
                    return (
                      <td key={lt} className="px-3 py-3 text-center">
                        {bal ? (
                          <button
                            onClick={() => openEdit(p.person_id, lt)}
                            className={`rounded px-2 py-0.5 text-xs font-medium ${isLow ? "bg-red-900/50 text-red-300" : LEAVE_COLORS[lt]}`}
                            title={`Begin: ${bal.beginning_balance} | Accrued: ${bal.accrued_ytd} | Used: ${bal.used_ytd} | Adj: ${bal.adjusted_hours} | Balance: ${bal.current_balance}`}
                          >
                            {hrs}h
                          </button>
                        ) : (
                          <button onClick={() => openEdit(p.person_id, lt)} className="text-gray-600 text-xs hover:text-gray-400">—</button>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-3 py-3 text-center font-medium text-teal-400">{totalBal}h</td>
                  <td className="px-3 py-3 text-center">
                    <button
                      onClick={() => openAdjustmentLog(p.person_id, "Vacation")}
                      className="text-xs text-gray-500 hover:text-teal-400"
                    >
                      Adjustments
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {people.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No active employees.</div>}
      </div>

      {/* Edit Balance Modal */}
      {editPerson && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/60" onClick={() => setEditPerson(null)} />
          <div className="relative w-full max-w-sm rounded-lg border border-gray-700 bg-gray-900 p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-semibold text-white">
              Edit {editType.replace(/_/g, " ")} — {people.find((p) => p.person_id === editPerson)?.first_name} {people.find((p) => p.person_id === editPerson)?.last_name}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Beginning Balance</label>
                <input type="number" step="0.5" className="input-field" value={editForm.beginning_balance} onChange={(e) => setEditForm((f) => ({ ...f, beginning_balance: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Accrued YTD</label>
                <input type="number" step="0.5" className="input-field" value={editForm.accrued_ytd} onChange={(e) => setEditForm((f) => ({ ...f, accrued_ytd: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Used YTD</label>
                <input type="number" step="0.5" className="input-field" value={editForm.used_ytd} onChange={(e) => setEditForm((f) => ({ ...f, used_ytd: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Adjustments</label>
                <input type="number" step="0.5" className="input-field" value={editForm.adjusted_hours} onChange={(e) => setEditForm((f) => ({ ...f, adjusted_hours: e.target.value }))} />
              </div>
              <p className="text-xs text-gray-500">
                Current Balance: {((Number(editForm.beginning_balance) || 0) + (Number(editForm.accrued_ytd) || 0) - (Number(editForm.used_ytd) || 0) + (Number(editForm.adjusted_hours) || 0)).toFixed(1)} hours
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={saveBalance} disabled={saving} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
                {saving ? "Saving..." : "Save"}
              </button>
              <button onClick={() => setEditPerson(null)} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Adjustment Log Modal */}
      {showAdjLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/60" onClick={() => setShowAdjLog(null)} />
          <div className="relative w-full max-w-lg rounded-lg border border-gray-700 bg-gray-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Adjustment Log — {people.find((p) => p.person_id === showAdjLog.personId)?.first_name} {people.find((p) => p.person_id === showAdjLog.personId)?.last_name}
              </h3>
              {/* Leave type selector */}
              <select
                className="input-field w-auto text-xs"
                value={showAdjLog.leaveType}
                onChange={(e) => openAdjustmentLog(showAdjLog.personId, e.target.value as LeaveType)}
              >
                {LEAVE_TYPES.map((lt) => <option key={lt} value={lt}>{lt.replace(/_/g, " ")}</option>)}
              </select>
            </div>

            {/* New adjustment form */}
            <div className="rounded-md border border-gray-800 bg-gray-950 p-3 space-y-2">
              <p className="text-xs font-medium text-gray-400">New Adjustment</p>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.5"
                  placeholder="Hours (+/-)"
                  className="input-field text-xs col-span-1"
                  value={adjForm.hours}
                  onChange={(e) => setAdjForm((f) => ({ ...f, hours: e.target.value }))}
                />
                <input
                  type="text"
                  placeholder="Reason"
                  className="input-field text-xs col-span-1"
                  value={adjForm.reason}
                  onChange={(e) => setAdjForm((f) => ({ ...f, reason: e.target.value }))}
                />
                <button
                  onClick={saveAdjustment}
                  disabled={adjSaving || !adjForm.hours}
                  className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50"
                >
                  {adjSaving ? "..." : "Add"}
                </button>
              </div>
            </div>

            {/* Log entries */}
            {adjLoading ? (
              <div className="text-center py-4 text-sm text-gray-500">Loading...</div>
            ) : adjLog.length === 0 ? (
              <div className="text-center py-4 text-sm text-gray-500">No adjustments recorded.</div>
            ) : (
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-gray-800">
                    <tr>
                      <th className="px-2 py-2 text-left text-gray-400">Date</th>
                      <th className="px-2 py-2 text-right text-gray-400">Hours</th>
                      <th className="px-2 py-2 text-left text-gray-400">Reason</th>
                      <th className="px-2 py-2 text-left text-gray-400">By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {adjLog.map((adj) => (
                      <tr key={adj.adjustment_id}>
                        <td className="px-2 py-1.5 text-gray-300">{new Date(adj.adjusted_at).toLocaleDateString()}</td>
                        <td className={`px-2 py-1.5 text-right font-medium ${adj.adjustment_hours > 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {adj.adjustment_hours > 0 ? "+" : ""}{adj.adjustment_hours}
                        </td>
                        <td className="px-2 py-1.5 text-gray-400">{adj.reason || "—"}</td>
                        <td className="px-2 py-1.5 text-gray-400">{adj.adjusted_by || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end">
              <button onClick={() => setShowAdjLog(null)} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
