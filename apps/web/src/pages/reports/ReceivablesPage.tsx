import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, downloadCSV, formatDate } from "@/lib/reportUtils";

type TabType = "ar" | "ap";

interface ArRow {
  billing_id: string;
  invoice_number: string | null;
  amount: number;
  date_submitted: string | null;
  status: string;
  contract: { name: string } | null;
}

interface UnbilledRow {
  contract_id: string;
  contract_name: string;
  total_approved_hours: number;
  latest_entry_date: string;
}

interface ApRow {
  report_id: string;
  total_amount: number;
  submitted_at: string | null;
  status: string;
  paid_date: string | null;
  person: { first_name: string; last_name: string } | null;
}

function daysSince(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 86_400_000));
}

function agingBucket(days: number): string {
  if (days <= 30) return "0-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

const BUCKET_COLORS: Record<string, string> = {
  "0-30": "bg-emerald-900/50 text-emerald-300",
  "31-60": "bg-amber-900/50 text-amber-300",
  "61-90": "bg-orange-900/50 text-orange-300",
  "90+": "bg-red-900/50 text-red-300",
};

const TH = "px-4 py-3 text-xs font-medium text-gray-400 uppercase";

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
      <div className="text-sm text-gray-400">{label}</div>
      <div className="text-2xl font-bold text-white mt-2">{usd(value)}</div>
    </div>
  );
}

export default function ReceivablesPage() {
  const [activeTab, setActiveTab] = useState<TabType>("ar");
  const [arRows, setArRows] = useState<ArRow[]>([]);
  const [unbilledRows, setUnbilledRows] = useState<UnbilledRow[]>([]);
  const [apRows, setApRows] = useState<ApRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [arRes, apRes, unbilledRes] = await Promise.all([
      supabase.from("billing_event")
        .select("billing_id, invoice_number, amount, date_submitted, status, contract:contract!contract_id(name)")
        .in("status", ["Submitted", "Partial"])
        .order("date_submitted", { ascending: true }),
      supabase.from("expense_report")
        .select("report_id, total_amount, submitted_at, status, paid_date, person:person!person_id(first_name, last_name)")
        .eq("status", "Approved").is("paid_date", null)
        .order("submitted_at", { ascending: true }),
      supabase.rpc("get_unbilled_contracts").then((res) => res),
    ]);
    if (arRes.data) setArRows(arRes.data as unknown as ArRow[]);
    if (apRes.data) setApRows(apRes.data as unknown as ApRow[]);

    if (unbilledRes.error) {
      // Fallback: query approved billable time entries grouped by contract
      const teRes = await supabase.from("time_entry")
        .select("contract_id, hours, date, timesheet:timesheet!timesheet_id(status)")
        .eq("billable_flag", true).not("contract_id", "is", null);
      if (teRes.data) {
        const approved = (teRes.data as unknown as { contract_id: string; hours: number; date: string; timesheet: { status: string } }[])
          .filter((te) => te.timesheet?.status === "Approved");
        const grouped = new Map<string, { hours: number; latestDate: string }>();
        for (const te of approved) {
          const e = grouped.get(te.contract_id);
          if (e) { e.hours += Number(te.hours); if (te.date > e.latestDate) e.latestDate = te.date; }
          else grouped.set(te.contract_id, { hours: Number(te.hours), latestDate: te.date });
        }
        const ids = Array.from(grouped.keys());
        if (ids.length > 0) {
          const cRes = await supabase.from("contract").select("contract_id, name").in("contract_id", ids);
          const nm = new Map((cRes.data || []).map((c: { contract_id: string; name: string }) => [c.contract_id, c.name]));
          setUnbilledRows(ids.map((id) => {
            const info = grouped.get(id)!;
            return { contract_id: id, contract_name: nm.get(id) || "Unknown", total_approved_hours: info.hours, latest_entry_date: info.latestDate };
          }));
        }
      }
    } else if (unbilledRes.data) {
      setUnbilledRows(unbilledRes.data as UnbilledRow[]);
    }
    setLoading(false);
  }

  const arWithAging = arRows.map((r) => ({ ...r, days: daysSince(r.date_submitted), bucket: agingBucket(daysSince(r.date_submitted)) }));
  const totalAR = arWithAging.reduce((s, r) => s + r.amount, 0);
  const arBuckets = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  for (const r of arWithAging) arBuckets[r.bucket as keyof typeof arBuckets] += r.amount;

  const apWithAging = apRows.map((r) => ({ ...r, days: daysSince(r.submitted_at), bucket: agingBucket(daysSince(r.submitted_at)) }));
  const totalAP = apWithAging.reduce((s, r) => s + r.total_amount, 0);
  const apBuckets = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  for (const r of apWithAging) apBuckets[r.bucket as keyof typeof apBuckets] += r.total_amount;

  function exportArCSV() {
    downloadCSV("ar-aging-report.csv",
      ["Invoice #", "Contract", "Amount", "Date Submitted", "Days Outstanding", "Aging Bucket"],
      arWithAging.map((r) => [r.invoice_number || "", r.contract?.name || "", r.amount, r.date_submitted || "", r.days, r.bucket]));
  }

  function exportApCSV() {
    downloadCSV("ap-aging-report.csv",
      ["Report ID", "Person", "Total", "Date Submitted", "Days Outstanding", "Aging Bucket"],
      apWithAging.map((r) => [r.report_id, r.person ? `${r.person.first_name} ${r.person.last_name}` : "", r.total_amount, r.submitted_at || "", r.days, r.bucket]));
  }

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">Reports</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-200">Receivables &amp; Payables</span>
        </div>
        <div>
          <h1 className="text-3xl font-bold text-white">Receivables &amp; Payables</h1>
          <p className="text-gray-400 mt-1">AR aging, unbilled revenue, and AP aging analysis</p>
        </div>

        {/* Tab Bar */}
        <div className="flex gap-2 border-b border-gray-800">
          {([["ar", "AR Aging & Unbilled (R011)"], ["ap", "AP Aging (R012)"]] as [TabType, string][]).map(([key, label]) => (
            <button key={key} onClick={() => setActiveTab(key)}
              className={`px-4 py-2 font-medium transition-colors ${activeTab === key ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading aging data...</div>
        ) : (<>
          {activeTab === "ar" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <SummaryCard label="Total AR" value={totalAR} />
                <SummaryCard label="0-30 Days" value={arBuckets["0-30"]} />
                <SummaryCard label="31-60 Days" value={arBuckets["31-60"]} />
                <SummaryCard label="61-90 Days" value={arBuckets["61-90"]} />
                <SummaryCard label="90+ Days" value={arBuckets["90+"]} />
              </div>

              <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                  <h2 className="text-lg font-semibold text-white">Outstanding Invoices</h2>
                  <button onClick={exportArCSV} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-800/50">
                      <tr>
                        <th className={`${TH} text-left`}>Invoice #</th>
                        <th className={`${TH} text-left`}>Contract</th>
                        <th className={`${TH} text-right`}>Amount</th>
                        <th className={`${TH} text-left`}>Date Submitted</th>
                        <th className={`${TH} text-right`}>Days Out</th>
                        <th className={`${TH} text-left`}>Aging Bucket</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                      {arWithAging.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">No outstanding receivables</td></tr>}
                      {arWithAging.map((r) => (
                        <tr key={r.billing_id} className="hover:bg-gray-800/30">
                          <td className="px-4 py-3 text-sm text-white">{r.invoice_number || "\u2014"}</td>
                          <td className="px-4 py-3 text-sm text-gray-300">{r.contract?.name || "\u2014"}</td>
                          <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.amount)}</td>
                          <td className="px-4 py-3 text-sm text-gray-300">{formatDate(r.date_submitted)}</td>
                          <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.days}</td>
                          <td className="px-4 py-3"><span className={`px-2 py-1 text-xs font-medium rounded ${BUCKET_COLORS[r.bucket]}`}>{r.bucket}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Unbilled Revenue */}
              <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                <div className="p-4 border-b border-gray-800">
                  <h2 className="text-lg font-semibold text-white">Unbilled Revenue</h2>
                  <p className="text-sm text-gray-400 mt-1">Contracts with approved billable time but no recent invoice</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-800/50">
                      <tr>
                        <th className={`${TH} text-left`}>Contract</th>
                        <th className={`${TH} text-right`}>Approved Hours</th>
                        <th className={`${TH} text-left`}>Latest Entry</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                      {unbilledRows.length === 0 && <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-500">No unbilled contracts detected</td></tr>}
                      {unbilledRows.map((r) => (
                        <tr key={r.contract_id} className="hover:bg-gray-800/30">
                          <td className="px-4 py-3 text-sm text-white">{r.contract_name}</td>
                          <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.total_approved_hours.toFixed(1)}</td>
                          <td className="px-4 py-3 text-sm text-gray-300">{formatDate(r.latest_entry_date)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === "ap" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <SummaryCard label="Total AP" value={totalAP} />
                <SummaryCard label="0-30 Days" value={apBuckets["0-30"]} />
                <SummaryCard label="31-60 Days" value={apBuckets["31-60"]} />
                <SummaryCard label="61-90 Days" value={apBuckets["61-90"]} />
                <SummaryCard label="90+ Days" value={apBuckets["90+"]} />
              </div>

              <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                  <h2 className="text-lg font-semibold text-white">Approved Expense Reports (Unpaid)</h2>
                  <button onClick={exportApCSV} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-800/50">
                      <tr>
                        <th className={`${TH} text-left`}>Report ID</th>
                        <th className={`${TH} text-left`}>Person</th>
                        <th className={`${TH} text-right`}>Total</th>
                        <th className={`${TH} text-left`}>Date Submitted</th>
                        <th className={`${TH} text-right`}>Days Out</th>
                        <th className={`${TH} text-left`}>Aging Bucket</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                      {apWithAging.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">No outstanding payables</td></tr>}
                      {apWithAging.map((r) => (
                        <tr key={r.report_id} className="hover:bg-gray-800/30">
                          <td className="px-4 py-3 text-sm text-white font-mono">{r.report_id.slice(0, 8)}</td>
                          <td className="px-4 py-3 text-sm text-gray-300">{r.person ? `${r.person.first_name} ${r.person.last_name}` : "\u2014"}</td>
                          <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.total_amount)}</td>
                          <td className="px-4 py-3 text-sm text-gray-300">{r.submitted_at ? formatDate(r.submitted_at.split("T")[0]) : "\u2014"}</td>
                          <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.days}</td>
                          <td className="px-4 py-3"><span className={`px-2 py-1 text-xs font-medium rounded ${BUCKET_COLORS[r.bucket]}`}>{r.bucket}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>)}
      </div>
    </div>
  );
}
