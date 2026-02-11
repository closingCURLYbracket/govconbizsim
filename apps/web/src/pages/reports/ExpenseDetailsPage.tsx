import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, formatDate, downloadCSV } from "@/lib/reportUtils";
import type { ExpenseCategory } from "@/types/database";

const CATEGORIES: ExpenseCategory[] = [
  "Travel_Air", "Travel_Ground", "Lodging", "Meals", "Per_Diem", "Conference", "Other",
];

interface LineRow {
  line_id: string;
  expense_date: string;
  category: ExpenseCategory;
  description: string | null;
  amount: number;
  allowable_flag: boolean;
  reimbursable_flag: boolean;
  receipt_attached: boolean;
  person_name: string;
}

export default function ExpenseDetailsPage() {
  const [rows, setRows] = useState<LineRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 90);
    return d.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [catFilter, setCatFilter] = useState<string>("All");

  async function loadData() {
    setLoading(true);
    const { data, error } = await supabase
      .from("expense_line")
      .select(`
        line_id, expense_date, category, description, amount,
        allowable_flag, reimbursable_flag, receipt_attached,
        expense_report:expense_report!report_id (
          person:person!person_id ( first_name, last_name )
        )
      `)
      .gte("expense_date", startDate)
      .lte("expense_date", endDate)
      .order("expense_date", { ascending: false }) as unknown as {
      data: Array<{
        line_id: string;
        expense_date: string;
        category: ExpenseCategory;
        description: string | null;
        amount: number;
        allowable_flag: boolean;
        reimbursable_flag: boolean;
        receipt_attached: boolean;
        expense_report: {
          person: { first_name: string; last_name: string };
        };
      }> | null;
      error: any;
    };

    if (error) {
      console.error("Error loading expense lines:", error);
      setLoading(false);
      return;
    }

    const mapped: LineRow[] = (data ?? []).map((r) => ({
      line_id: r.line_id,
      expense_date: r.expense_date,
      category: r.category,
      description: r.description,
      amount: r.amount,
      allowable_flag: r.allowable_flag,
      reimbursable_flag: r.reimbursable_flag,
      receipt_attached: r.receipt_attached,
      person_name: `${r.expense_report.person.first_name} ${r.expense_report.person.last_name}`,
    }));

    setRows(mapped);
    setLoading(false);
  }

  useEffect(() => { loadData(); }, []);

  const filtered = useMemo(
    () => (catFilter === "All" ? rows : rows.filter((r) => r.category === catFilter)),
    [rows, catFilter],
  );

  // Summaries
  const totalAmount = filtered.reduce((s, r) => s + r.amount, 0);
  const allowableTotal = filtered.filter((r) => r.allowable_flag).reduce((s, r) => s + r.amount, 0);
  const nonAllowableTotal = totalAmount - allowableTotal;

  const byCategory = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.forEach((r) => {
      map[r.category] = (map[r.category] || 0) + r.amount;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  function exportCSV() {
    const headers = [
      "Date", "Person", "Category", "Description",
      "Amount", "Allowable", "Reimbursable", "Receipt",
    ];
    const csvRows = filtered.map((r) => [
      r.expense_date,
      r.person_name,
      r.category.replace(/_/g, " "),
      r.description ?? "",
      r.amount,
      r.allowable_flag ? "Yes" : "No",
      r.reimbursable_flag ? "Yes" : "No",
      r.receipt_attached ? "Yes" : "No",
    ]);
    downloadCSV("expense_details.csv", headers, csvRows);
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Breadcrumb */}
        <div className="mb-6 text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">Reports</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-100">Expense &amp; ODC Details</span>
        </div>

        <h1 className="text-3xl font-bold mb-6">Expense &amp; ODC Details</h1>

        {/* Filters */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
          <div className="flex flex-wrap gap-4 items-end">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Category</label>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="input-field"
              >
                <option value="All">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
                ))}
              </select>
            </div>
            <button
              onClick={loadData}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded transition-colors"
            >
              Refresh
            </button>
            <button
              onClick={exportCSV}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded transition-colors"
            >
              Export CSV
            </button>
          </div>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
          </div>
        )}

        {!loading && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <p className="text-xs text-gray-500">Total Amount</p>
                <p className="mt-1 text-2xl font-bold text-white">{usd(totalAmount)}</p>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <p className="text-xs text-gray-500">Allowable Total</p>
                <p className="mt-1 text-2xl font-bold text-emerald-400">{usd(allowableTotal)}</p>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <p className="text-xs text-gray-500">Non-Allowable Total</p>
                <p className="mt-1 text-2xl font-bold text-red-400">{usd(nonAllowableTotal)}</p>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <p className="text-xs text-gray-500">By Category</p>
                <div className="mt-1 space-y-1 text-sm">
                  {byCategory.map(([cat, amt]) => (
                    <div key={cat} className="flex justify-between">
                      <span className="text-gray-400">{cat.replace(/_/g, " ")}</span>
                      <span className="font-medium text-white">{usd(amt)}</span>
                    </div>
                  ))}
                  {byCategory.length === 0 && (
                    <span className="text-gray-500">No data</span>
                  )}
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto rounded-lg border border-gray-800">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-800 bg-gray-900/50">
                  <tr>
                    <th className="px-4 py-3 font-medium text-gray-400">Date</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Person</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Category</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Description</th>
                    <th className="px-4 py-3 font-medium text-gray-400 text-right">Amount</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Allow.</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Reimb.</th>
                    <th className="px-4 py-3 font-medium text-gray-400">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {filtered.map((r) => (
                    <tr
                      key={r.line_id}
                      className={`transition-colors hover:bg-gray-800/60 ${
                        r.allowable_flag ? "bg-gray-900" : "bg-red-950/20"
                      }`}
                    >
                      <td className="px-4 py-3 text-gray-300">{formatDate(r.expense_date)}</td>
                      <td className="px-4 py-3 text-white">{r.person_name}</td>
                      <td className="px-4 py-3 text-gray-300">{r.category.replace(/_/g, " ")}</td>
                      <td className="px-4 py-3 text-gray-400 max-w-xs truncate">{r.description ?? "---"}</td>
                      <td className="px-4 py-3 text-right text-white">{usd(r.amount)}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          r.allowable_flag
                            ? "bg-emerald-900/50 text-emerald-300"
                            : "bg-red-900/50 text-red-300"
                        }`}>
                          {r.allowable_flag ? "Yes" : "No"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-400">{r.reimbursable_flag ? "Yes" : "No"}</td>
                      <td className="px-4 py-3 text-gray-400">{r.receipt_attached ? "Yes" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <div className="py-12 text-center text-sm text-gray-500">
                  No expense lines found for the selected filters.
                </div>
              )}
            </div>

            {/* Row count */}
            <p className="mt-3 text-xs text-gray-500 text-right">
              Showing {filtered.length} of {rows.length} lines
            </p>
          </>
        )}
      </div>
    </div>
  );
}
