import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useActivePersonId } from "@/contexts/ImpersonationContext";
import type {
  ExpenseReport,
  ExpenseLine,
  ExpenseCategory,
  ApprovalStatus,
} from "@/types/database";

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const CATEGORIES: ExpenseCategory[] = ["Travel_Air", "Travel_Ground", "Lodging", "Meals", "Per_Diem", "Conference", "Other"];

const STATUS_STYLES: Record<string, string> = {
  Pending: "bg-amber-900/50 text-amber-300",
  Approved: "bg-emerald-900/50 text-emerald-300",
  Rejected: "bg-red-900/50 text-red-300",
  Escalated: "bg-purple-900/50 text-purple-300",
  Delegated: "bg-blue-900/50 text-blue-300",
};

interface ReportRow extends ExpenseReport {
  person?: { first_name: string; last_name: string };
  project?: { name: string } | null;
}

interface ProjectOption {
  project_id: string;
  name: string;
}

export default function ExpensesPage() {
  const { personId: activePersonId } = useActivePersonId();
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [lines, setLines] = useState<ExpenseLine[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Current view
  const [view, setView] = useState<"list" | "detail" | "new">("list");
  const [selectedReport, setSelectedReport] = useState<string | null>(null);

  // New report form
  const [reportForm, setReportForm] = useState({ project_id: "" });
  const [saving, setSaving] = useState(false);

  // New line form
  const [showLineForm, setShowLineForm] = useState(false);
  const [lineForm, setLineForm] = useState({
    expense_date: new Date().toISOString().split("T")[0],
    category: "Other" as ExpenseCategory,
    description: "",
    amount: "",
    receipt_attached: false,
    per_diem_compliant: false,
    allowable_flag: true,
    reimbursable_flag: true,
  });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [rRes, pRes] = await Promise.all([
      supabase.from("expense_report").select("*, person:person!person_id(first_name, last_name), project:project!project_id(name)").order("submitted_at", { ascending: false }),
      supabase.from("project").select("project_id, name").eq("status", "Active").order("name"),
    ]);
    if (rRes.data) setReports(rRes.data as unknown as ReportRow[]);
    if (pRes.data) setProjects(pRes.data);
    setLoading(false);
  }

  async function loadLines(reportId: string) {
    const { data } = await supabase.from("expense_line").select("*").eq("report_id", reportId).order("expense_date");
    if (data) setLines(data as ExpenseLine[]);
  }

  async function createReport() {
    if (!activePersonId) { setError("No active person. Impersonate someone first."); return; }
    setSaving(true);
    setError("");
    const { data, error: err } = await supabase.from("expense_report").insert({
      person_id: activePersonId,
      project_id: reportForm.project_id || null,
      total_amount: 0,
      status: "Pending" as ApprovalStatus,
    }).select().single();
    if (err) { setError(err.message); setSaving(false); return; }
    setSaving(false);
    setView("detail");
    setSelectedReport(data.report_id);
    await loadData();
    await loadLines(data.report_id);
  }

  async function addLine() {
    if (!selectedReport) return;
    setSaving(true);
    setError("");
    const { error: err } = await supabase.from("expense_line").insert({
      report_id: selectedReport,
      expense_date: lineForm.expense_date,
      category: lineForm.category,
      description: lineForm.description || null,
      amount: Number(lineForm.amount) || 0,
      receipt_attached: lineForm.receipt_attached,
      per_diem_compliant: lineForm.per_diem_compliant,
      allowable_flag: lineForm.allowable_flag,
      reimbursable_flag: lineForm.reimbursable_flag,
    });
    if (err) { setError(err.message); setSaving(false); return; }

    // Update total
    const total = lines.reduce((s, l) => s + l.amount, 0) + (Number(lineForm.amount) || 0);
    await supabase.from("expense_report").update({ total_amount: total }).eq("report_id", selectedReport);

    setSaving(false);
    setShowLineForm(false);
    setLineForm({ expense_date: new Date().toISOString().split("T")[0], category: "Other", description: "", amount: "", receipt_attached: false, per_diem_compliant: false, allowable_flag: true, reimbursable_flag: true });
    await loadLines(selectedReport);
    await loadData();
  }

  async function splitMeal(lineId: string) {
    const line = lines.find((l) => l.line_id === lineId);
    if (!line || !selectedReport) return;
    // Split: 80% allowable, 20% unallowable (alcohol estimate)
    const allowable = Math.round(line.amount * 0.8 * 100) / 100;
    const unallowable = Math.round((line.amount - allowable) * 100) / 100;

    await Promise.all([
      supabase.from("expense_line").update({ amount: allowable, allowable_flag: true, description: `${line.description ?? "Meal"} (allowable portion)` }).eq("line_id", lineId),
      supabase.from("expense_line").insert({
        report_id: selectedReport,
        expense_date: line.expense_date,
        category: line.category,
        description: `${line.description ?? "Meal"} (unallowable — alcohol)`,
        amount: unallowable,
        receipt_attached: line.receipt_attached,
        per_diem_compliant: false,
        allowable_flag: false,
        reimbursable_flag: false,
      }),
    ]);
    await loadLines(selectedReport);
    await loadData();
  }

  async function submitReport() {
    if (!selectedReport) return;
    const { error: err } = await supabase.from("expense_report").update({
      status: "Pending" as ApprovalStatus,
      submitted_at: new Date().toISOString(),
    }).eq("report_id", selectedReport);
    if (err) { setError(err.message); return; }
    await loadData();
  }

  async function approveReport(reportId: string) {
    const { error: err } = await supabase.from("expense_report").update({
      status: "Approved" as ApprovalStatus,
      approved_by: activePersonId,
    }).eq("report_id", reportId);
    if (err) { setError(err.message); return; }
    await loadData();
  }

  function openDetail(reportId: string) {
    setSelectedReport(reportId);
    setView("detail");
    loadLines(reportId);
  }

  const report = reports.find((r) => r.report_id === selectedReport);

  const allowableTotal = lines.filter((l) => l.allowable_flag).reduce((s, l) => s + l.amount, 0);
  const unallowableTotal = lines.filter((l) => !l.allowable_flag).reduce((s, l) => s + l.amount, 0);

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" /></div>;
  }

  // ── Detail View ──
  if (view === "detail" && report) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <button onClick={() => { setView("list"); setSelectedReport(null); }} className="text-gray-500 hover:text-gray-300 text-sm">Expenses</button>
          <span className="text-gray-600">/</span>
          <h1 className="text-2xl font-bold text-white">Expense Report</h1>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[report.status] ?? ""}`}>{report.status}</span>
        </div>

        {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
            <p className="text-xs text-gray-500">Total</p>
            <p className="mt-1 text-lg font-bold text-white">{usd(report.total_amount)}</p>
          </div>
          <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
            <p className="text-xs text-gray-500">Allowable</p>
            <p className="mt-1 text-lg font-bold text-emerald-400">{usd(allowableTotal)}</p>
          </div>
          <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
            <p className="text-xs text-gray-500">Unallowable</p>
            <p className="mt-1 text-lg font-bold text-red-400">{usd(unallowableTotal)}</p>
          </div>
          <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
            <p className="text-xs text-gray-500">Lines</p>
            <p className="mt-1 text-lg font-bold text-white">{lines.length}</p>
          </div>
        </div>

        <div className="flex gap-2">
          <button onClick={() => setShowLineForm(true)} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">Add Line</button>
          {report.status === "Pending" && (
            <button onClick={submitReport} className="rounded-md border border-gray-700 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800">Submit Report</button>
          )}
        </div>

        {/* Line form */}
        {showLineForm && (
          <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">New Expense Line</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Date</label>
                <input type="date" className="input-field" value={lineForm.expense_date} onChange={(e) => setLineForm((f) => ({ ...f, expense_date: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Category</label>
                <select className="input-field" value={lineForm.category} onChange={(e) => setLineForm((f) => ({ ...f, category: e.target.value as ExpenseCategory }))}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Amount</label>
                <input type="number" step="0.01" className="input-field" value={lineForm.amount} onChange={(e) => setLineForm((f) => ({ ...f, amount: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Description</label>
                <input className="input-field" value={lineForm.description} onChange={(e) => setLineForm((f) => ({ ...f, description: e.target.value }))} />
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input type="checkbox" checked={lineForm.allowable_flag} onChange={(e) => setLineForm((f) => ({ ...f, allowable_flag: e.target.checked }))} className="rounded border-gray-600" />
                Allowable
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input type="checkbox" checked={lineForm.reimbursable_flag} onChange={(e) => setLineForm((f) => ({ ...f, reimbursable_flag: e.target.checked }))} className="rounded border-gray-600" />
                Reimbursable
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input type="checkbox" checked={lineForm.receipt_attached} onChange={(e) => setLineForm((f) => ({ ...f, receipt_attached: e.target.checked }))} className="rounded border-gray-600" />
                Receipt Attached
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input type="checkbox" checked={lineForm.per_diem_compliant} onChange={(e) => setLineForm((f) => ({ ...f, per_diem_compliant: e.target.checked }))} className="rounded border-gray-600" />
                Per Diem Compliant
              </label>
            </div>
            <div className="flex gap-2">
              <button onClick={addLine} disabled={saving} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
                {saving ? "Saving..." : "Add"}
              </button>
              <button onClick={() => setShowLineForm(false)} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Cancel</button>
            </div>
          </div>
        )}

        {/* Lines table */}
        <div className="overflow-x-auto rounded-lg border border-gray-800">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-800 bg-gray-900/50">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-400">Date</th>
                <th className="px-4 py-3 font-medium text-gray-400">Category</th>
                <th className="px-4 py-3 font-medium text-gray-400">Description</th>
                <th className="px-4 py-3 font-medium text-gray-400 text-right">Amount</th>
                <th className="px-4 py-3 font-medium text-gray-400">Allow.</th>
                <th className="px-4 py-3 font-medium text-gray-400">Reimb.</th>
                <th className="px-4 py-3 font-medium text-gray-400">Per Diem</th>
                <th className="px-4 py-3 font-medium text-gray-400">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {lines.map((l) => (
                <tr key={l.line_id} className={`transition-colors hover:bg-gray-800/60 ${l.allowable_flag ? "bg-gray-900" : "bg-red-950/20"}`}>
                  <td className="px-4 py-3 text-gray-300">{l.expense_date}</td>
                  <td className="px-4 py-3 text-gray-300">{l.category.replace(/_/g, " ")}</td>
                  <td className="px-4 py-3 text-gray-400">{l.description ?? "—"}</td>
                  <td className="px-4 py-3 text-right text-white">{usd(l.amount)}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${l.allowable_flag ? "bg-emerald-900/50 text-emerald-300" : "bg-red-900/50 text-red-300"}`}>
                      {l.allowable_flag ? "Yes" : "No"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-400">{l.reimbursable_flag ? "Yes" : "No"}</td>
                  <td className="px-4 py-3 text-gray-400">{l.per_diem_compliant ? "Yes" : "—"}</td>
                  <td className="px-4 py-3">
                    {l.category === "Meals" && l.allowable_flag && (
                      <button onClick={() => splitMeal(l.line_id)} className="text-amber-500 hover:text-amber-400 text-xs">Split Meal</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {lines.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No expense lines. Add one above.</div>}
        </div>
      </div>
    );
  }

  // ── New Report View ──
  if (view === "new") {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <button onClick={() => setView("list")} className="text-gray-500 hover:text-gray-300 text-sm">Expenses</button>
          <span className="text-gray-600">/</span>
          <h1 className="text-2xl font-bold text-white">New Expense Report</h1>
        </div>
        {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4 max-w-lg">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-400">Project (optional)</label>
            <select className="input-field" value={reportForm.project_id} onChange={(e) => setReportForm({ project_id: e.target.value })}>
              <option value="">None</option>
              {projects.map((p) => <option key={p.project_id} value={p.project_id}>{p.name}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <button onClick={createReport} disabled={saving} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
              {saving ? "Creating..." : "Create Report"}
            </button>
            <button onClick={() => setView("list")} className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200">Cancel</button>
          </div>
        </div>
      </div>
    );
  }

  // ── List View ──
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Expense Reports</h1>
        <button onClick={() => setView("new")} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">
          New Report
        </button>
      </div>

      {error && <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">{error}</div>}

      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Employee</th>
              <th className="px-4 py-3 font-medium text-gray-400">Project</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">Amount</th>
              <th className="px-4 py-3 font-medium text-gray-400">Status</th>
              <th className="px-4 py-3 font-medium text-gray-400">Submitted</th>
              <th className="px-4 py-3 font-medium text-gray-400">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {reports.map((r) => (
              <tr key={r.report_id} className="bg-gray-900 transition-colors hover:bg-gray-800/60">
                <td className="px-4 py-3 text-white">{r.person ? `${r.person.first_name} ${r.person.last_name}` : "—"}</td>
                <td className="px-4 py-3 text-gray-300">{r.project?.name ?? "—"}</td>
                <td className="px-4 py-3 text-right text-teal-400">{usd(r.total_amount)}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[r.status] ?? ""}`}>{r.status}</span>
                </td>
                <td className="px-4 py-3 text-gray-400">{r.submitted_at ? new Date(r.submitted_at).toLocaleDateString() : "—"}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => openDetail(r.report_id)} className="text-gray-500 hover:text-teal-400 text-xs">View</button>
                    {r.status === "Pending" && (
                      <button onClick={() => approveReport(r.report_id)} className="text-emerald-500 hover:text-emerald-400 text-xs">Approve</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {reports.length === 0 && <div className="py-12 text-center text-sm text-gray-500">No expense reports. Create one to get started.</div>}
      </div>
    </div>
  );
}
