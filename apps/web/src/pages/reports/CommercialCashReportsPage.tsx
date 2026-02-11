import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, formatDate, downloadCSV } from "@/lib/reportUtils";

type Tab = "ar" | "ap" | "forecast";

interface AgingRow {
  id: string;
  reference: string;
  customer_or_vendor: string;
  amount: number;
  date: string;
  days_outstanding: number;
  bucket: string;
}

interface ForecastRow {
  forecast_id: string;
  period_label: string;
  projected_inflows: number;
  projected_outflows: number;
  net_cash: number;
  runway_months: number | null;
}

function agingBucket(days: number): string {
  if (days <= 30) return "0-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

export default function CommercialCashReportsPage() {
  const [tab, setTab] = useState<Tab>("ar");
  const [loading, setLoading] = useState(false);
  const [arData, setArData] = useState<AgingRow[]>([]);
  const [apData, setApData] = useState<AgingRow[]>([]);
  const [forecastData, setForecastData] = useState<ForecastRow[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "ap" || t === "forecast") setTab(t);
  }, []);

  useEffect(() => {
    if (tab === "ar") loadAR();
    else if (tab === "ap") loadAP();
    else loadForecast();
  }, [tab]);

  async function loadAR() {
    setLoading(true);
    const { data, error } = await supabase
      .from("billing_event")
      .select("billing_event_id, invoice_number, amount, date_submitted, contract:contract!contract_id(customer_name)")
      .in("status", ["Submitted", "Partial"]);
    if (error) { console.error(error); setLoading(false); return; }
    const today = new Date();
    setArData(
      (data as any[])?.map((r) => {
        const days = Math.max(0, Math.floor((today.getTime() - new Date(r.date_submitted).getTime()) / 86400000));
        return {
          id: r.billing_event_id,
          reference: r.invoice_number || r.billing_event_id.slice(0, 8),
          customer_or_vendor: r.contract?.customer_name || "Unknown",
          amount: r.amount || 0,
          date: r.date_submitted,
          days_outstanding: days,
          bucket: agingBucket(days),
        };
      }).sort((a: AgingRow, b: AgingRow) => b.days_outstanding - a.days_outstanding) || []
    );
    setLoading(false);
  }

  async function loadAP() {
    setLoading(true);
    const { data, error } = await supabase
      .from("expense_report")
      .select("expense_report_id, description, total_amount, submitted_at, status")
      .eq("status", "Approved");
    if (error) { console.error(error); setLoading(false); return; }
    const today = new Date();
    setApData(
      (data as any[])?.map((r) => {
        const days = Math.max(0, Math.floor((today.getTime() - new Date(r.submitted_at).getTime()) / 86400000));
        return {
          id: r.expense_report_id,
          reference: r.description || r.expense_report_id.slice(0, 8),
          customer_or_vendor: "Internal",
          amount: r.total_amount || 0,
          date: r.submitted_at,
          days_outstanding: days,
          bucket: agingBucket(days),
        };
      }).sort((a: AgingRow, b: AgingRow) => b.days_outstanding - a.days_outstanding) || []
    );
    setLoading(false);
  }

  async function loadForecast() {
    setLoading(true);
    const { data, error } = await supabase
      .from("cash_flow_forecast")
      .select("*")
      .order("period_label", { ascending: true });
    if (error) { console.error(error); setLoading(false); return; }
    setForecastData(
      (data as any[])?.map((r) => ({
        forecast_id: r.forecast_id || r.id,
        period_label: r.period_label,
        projected_inflows: r.projected_inflows || 0,
        projected_outflows: r.projected_outflows || 0,
        net_cash: (r.projected_inflows || 0) - (r.projected_outflows || 0),
        runway_months: r.runway_months ?? null,
      })) || []
    );
    setLoading(false);
  }

  const bucketTotals = (rows: AgingRow[]) => {
    const buckets: Record<string, number> = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
    rows.forEach((r) => { buckets[r.bucket] = (buckets[r.bucket] || 0) + r.amount; });
    return buckets;
  };

  const arBuckets = bucketTotals(arData);
  const apBuckets = bucketTotals(apData);
  const totalAR = arData.reduce((s, r) => s + r.amount, 0);
  const totalAP = apData.reduce((s, r) => s + r.amount, 0);
  const totalNetForecast = forecastData.reduce((s, r) => s + r.net_cash, 0);

  const tabs: { key: Tab; label: string }[] = [
    { key: "ar", label: "AR Aging (R107)" },
    { key: "ap", label: "AP Aging (R108)" },
    { key: "forecast", label: "Cash Forecast (R109)" },
  ];

  function renderAgingTable(rows: AgingRow[], prefix: string) {
    const bk = prefix === "ar" ? arBuckets : apBuckets;
    const total = prefix === "ar" ? totalAR : totalAP;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Outstanding</div><div className="text-3xl font-bold text-white mt-2">{usd(total)}</div></div>
          {Object.entries(bk).map(([b, v]) => (
            <div key={b} className="bg-gray-900 border border-gray-800 rounded-lg p-6">
              <div className="text-sm text-gray-400">{b} Days</div>
              <div className={`text-2xl font-bold mt-2 ${b === "90+" ? "text-red-400" : b === "61-90" ? "text-amber-400" : "text-white"}`}>{usd(v)}</div>
            </div>
          ))}
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-gray-800 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-white">{prefix === "ar" ? "Accounts Receivable" : "Accounts Payable"} Aging</h2>
            <button onClick={() => downloadCSV(`${prefix}-aging.csv`, ["Reference", "Party", "Amount", "Date", "Days", "Bucket"], rows.map((r) => [r.reference, r.customer_or_vendor, r.amount, r.date, r.days_outstanding, r.bucket]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-800/50"><tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Reference</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Party</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Amount</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Date</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Days</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Bucket</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-800">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-800/30">
                    <td className="px-4 py-3 text-sm text-white">{r.reference}</td>
                    <td className="px-4 py-3 text-sm text-gray-300">{r.customer_or_vendor}</td>
                    <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.amount)}</td>
                    <td className="px-4 py-3 text-sm text-gray-300">{formatDate(r.date)}</td>
                    <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.days_outstanding}</td>
                    <td className="px-4 py-3 text-sm"><span className={`px-2 py-1 rounded text-xs font-medium ${r.bucket === "90+" ? "bg-red-900/30 text-red-400" : r.bucket === "61-90" ? "bg-amber-900/30 text-amber-400" : "bg-gray-800 text-gray-300"}`}>{r.bucket}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="text-sm text-gray-400">
          <Link to="/reports/commercial" className="hover:text-teal-400">Commercial Reports</Link>
          <span className="mx-2">/</span><span className="text-gray-200">Cash Management</span>
        </div>
        <div>
          <h1 className="text-3xl font-bold text-white">Cash Management Reports</h1>
          <p className="text-gray-400 mt-1">AR aging, AP aging, and cash flow forecasts</p>
        </div>
        <div className="flex gap-2 border-b border-gray-800">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`px-4 py-2 font-medium transition-colors ${tab === t.key ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>{t.label}</button>
          ))}
        </div>
        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}
        {tab === "ar" && !loading && renderAgingTable(arData, "ar")}
        {tab === "ap" && !loading && renderAgingTable(apData, "ap")}
        {tab === "forecast" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Periods</div><div className="text-3xl font-bold text-white mt-2">{forecastData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Net Cash</div><div className={`text-3xl font-bold mt-2 ${totalNetForecast >= 0 ? "text-emerald-400" : "text-red-400"}`}>{usd(totalNetForecast)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Avg Runway</div><div className="text-3xl font-bold text-white mt-2">{forecastData.length > 0 ? (forecastData.reduce((s, r) => s + (r.runway_months || 0), 0) / forecastData.length).toFixed(1) : "0"} mo</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Cash Flow Forecast</h2>
                <button onClick={() => downloadCSV("cash-forecast.csv", ["Period", "Inflows", "Outflows", "Net", "Runway (mo)"], forecastData.map((r) => [r.period_label, r.projected_inflows, r.projected_outflows, r.net_cash, r.runway_months ?? ""]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Period</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Inflows</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Outflows</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Net</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Runway (mo)</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {forecastData.map((r) => (
                      <tr key={r.forecast_id} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.period_label}</td>
                        <td className="px-4 py-3 text-sm text-emerald-400 text-right">{usd(r.projected_inflows)}</td>
                        <td className="px-4 py-3 text-sm text-red-400 text-right">{usd(r.projected_outflows)}</td>
                        <td className={`px-4 py-3 text-sm text-right font-semibold ${r.net_cash >= 0 ? "text-emerald-400" : "text-red-400"}`}>{usd(r.net_cash)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.runway_months != null ? `${r.runway_months.toFixed(1)}` : "\u2014"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
