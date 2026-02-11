import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, pct, downloadCSV } from "@/lib/reportUtils";

type Tab = "client" | "service-line" | "margin";

interface ClientRow {
  customer_name: string;
  revenue: number;
  invoice_count: number;
  avg_invoice: number;
}

interface ServiceRow {
  contract_type: string;
  contract_count: number;
  total_value: number;
  total_billed: number;
}

interface MarginRow {
  contract_id: string;
  name: string;
  revenue: number;
  cost: number;
  margin: number;
  margin_pct: number;
}

export default function CommercialRevenueReportsPage() {
  const [tab, setTab] = useState<Tab>("client");
  const [loading, setLoading] = useState(false);
  const [clientData, setClientData] = useState<ClientRow[]>([]);
  const [serviceData, setServiceData] = useState<ServiceRow[]>([]);
  const [marginData, setMarginData] = useState<MarginRow[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "service-line" || t === "margin") setTab(t);
  }, []);

  useEffect(() => {
    if (tab === "client") loadClientData();
    else if (tab === "service-line") loadServiceData();
    else loadMarginData();
  }, [tab]);

  async function loadClientData() {
    setLoading(true);
    const { data, error } = await supabase
      .from("billing_event")
      .select("amount, contract:contract!contract_id(customer_name)")
      .in("status", ["Submitted", "Paid", "Partial"]);
    if (error) { console.error(error); setLoading(false); return; }
    const map = new Map<string, { revenue: number; count: number }>();
    (data as any[])?.forEach((r) => {
      const name = r.contract?.customer_name || "Unknown";
      const entry = map.get(name) || { revenue: 0, count: 0 };
      entry.revenue += r.amount || 0;
      entry.count += 1;
      map.set(name, entry);
    });
    setClientData(
      Array.from(map.entries())
        .map(([customer_name, v]) => ({
          customer_name,
          revenue: v.revenue,
          invoice_count: v.count,
          avg_invoice: v.count > 0 ? v.revenue / v.count : 0,
        }))
        .sort((a, b) => b.revenue - a.revenue)
    );
    setLoading(false);
  }

  async function loadServiceData() {
    setLoading(true);
    const { data: contracts, error: cErr } = await supabase
      .from("contract")
      .select("contract_id, contract_type, total_value")
      .eq("is_deleted", false);
    if (cErr) { console.error(cErr); setLoading(false); return; }
    const { data: billing, error: bErr } = await supabase
      .from("billing_event")
      .select("contract_id, amount")
      .in("status", ["Submitted", "Paid", "Partial"]);
    if (bErr) { console.error(bErr); setLoading(false); return; }
    const billedMap = new Map<string, number>();
    (billing as any[])?.forEach((b) => {
      billedMap.set(b.contract_id, (billedMap.get(b.contract_id) || 0) + (b.amount || 0));
    });
    const typeMap = new Map<string, ServiceRow>();
    (contracts as any[])?.forEach((c) => {
      const t = c.contract_type || "Other";
      const entry = typeMap.get(t) || { contract_type: t, contract_count: 0, total_value: 0, total_billed: 0 };
      entry.contract_count += 1;
      entry.total_value += c.total_value || 0;
      entry.total_billed += billedMap.get(c.contract_id) || 0;
      typeMap.set(t, entry);
    });
    setServiceData(Array.from(typeMap.values()).sort((a, b) => b.total_value - a.total_value));
    setLoading(false);
  }

  async function loadMarginData() {
    setLoading(true);
    const { data, error } = await supabase
      .from("contract")
      .select("contract_id, name, total_value, actual_cost")
      .eq("is_deleted", false)
      .eq("status", "Active");
    if (error) { console.error(error); setLoading(false); return; }
    setMarginData(
      (data as any[])?.map((c) => {
        const revenue = c.total_value || 0;
        const cost = c.actual_cost || 0;
        const margin = revenue - cost;
        return {
          contract_id: c.contract_id,
          name: c.name,
          revenue,
          cost,
          margin,
          margin_pct: revenue > 0 ? (margin / revenue) * 100 : 0,
        };
      }).sort((a: MarginRow, b: MarginRow) => b.margin - a.margin) || []
    );
    setLoading(false);
  }

  const totalClientRev = clientData.reduce((s, r) => s + r.revenue, 0);
  const totalServiceVal = serviceData.reduce((s, r) => s + r.total_value, 0);
  const avgMargin = marginData.length > 0 ? marginData.reduce((s, r) => s + r.margin_pct, 0) / marginData.length : 0;

  const tabs: { key: Tab; label: string }[] = [
    { key: "client", label: "By Client (R104)" },
    { key: "service-line", label: "By Service Line (R105)" },
    { key: "margin", label: "Gross Margin (R106)" },
  ];

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="text-sm text-gray-400">
          <Link to="/reports/commercial" className="hover:text-teal-400">Commercial Reports</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-200">Revenue &amp; Profitability</span>
        </div>
        <div>
          <h1 className="text-3xl font-bold text-white">Revenue &amp; Profitability Reports</h1>
          <p className="text-gray-400 mt-1">Client revenue, service line performance, and gross margin analysis</p>
        </div>
        <div className="flex gap-2 border-b border-gray-800">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`px-4 py-2 font-medium transition-colors ${tab === t.key ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>
              {t.label}
            </button>
          ))}
        </div>

        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}

        {tab === "client" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                <div className="text-sm text-gray-400">Total Revenue</div>
                <div className="text-3xl font-bold text-white mt-2">{usd(totalClientRev)}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                <div className="text-sm text-gray-400">Total Clients</div>
                <div className="text-3xl font-bold text-white mt-2">{clientData.length}</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                <div className="text-sm text-gray-400">Avg Revenue / Client</div>
                <div className="text-3xl font-bold text-white mt-2">{usd(clientData.length > 0 ? totalClientRev / clientData.length : 0)}</div>
              </div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Revenue by Client</h2>
                <button onClick={() => downloadCSV("revenue-by-client.csv", ["Client", "Revenue", "Invoice Count", "Avg Invoice"], clientData.map((r) => [r.customer_name, r.revenue, r.invoice_count, r.avg_invoice]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Client</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Revenue</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Invoice Count</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Avg Invoice</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {clientData.map((r) => (
                      <tr key={r.customer_name} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.customer_name}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.revenue)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.invoice_count}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.avg_invoice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "service-line" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Service Lines</div><div className="text-3xl font-bold text-white mt-2">{serviceData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Contract Value</div><div className="text-3xl font-bold text-white mt-2">{usd(totalServiceVal)}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Billed</div><div className="text-3xl font-bold text-white mt-2">{usd(serviceData.reduce((s, r) => s + r.total_billed, 0))}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Revenue by Service Line</h2>
                <button onClick={() => downloadCSV("revenue-by-service.csv", ["Type", "Contract Count", "Total Value", "Billed"], serviceData.map((r) => [r.contract_type, r.contract_count, r.total_value, r.total_billed]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Type</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Contract Count</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Total Value</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Billed</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {serviceData.map((r) => (
                      <tr key={r.contract_type} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.contract_type}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{r.contract_count}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.total_value)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.total_billed)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "margin" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Active Contracts</div><div className="text-3xl font-bold text-white mt-2">{marginData.length}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Total Margin</div><div className="text-3xl font-bold text-white mt-2">{usd(marginData.reduce((s, r) => s + r.margin, 0))}</div></div>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-6"><div className="text-sm text-gray-400">Avg Margin %</div><div className="text-3xl font-bold text-white mt-2">{pct(avgMargin)}</div></div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-white">Gross Margin Analysis</h2>
                <button onClick={() => downloadCSV("gross-margin.csv", ["Contract", "Revenue", "Cost", "Margin", "Margin %"], marginData.map((r) => [r.name, r.revenue, r.cost, r.margin, r.margin_pct.toFixed(1)]))} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors">Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-800/50"><tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Contract</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Revenue</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Cost</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Margin</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Margin %</th>
                  </tr></thead>
                  <tbody className="divide-y divide-gray-800">
                    {marginData.map((r) => (
                      <tr key={r.contract_id} className="hover:bg-gray-800/30">
                        <td className="px-4 py-3 text-sm text-white">{r.name}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.revenue)}</td>
                        <td className="px-4 py-3 text-sm text-gray-300 text-right">{usd(r.cost)}</td>
                        <td className={`px-4 py-3 text-sm text-right font-semibold ${r.margin >= 0 ? "text-emerald-400" : "text-red-400"}`}>{usd(r.margin)}</td>
                        <td className={`px-4 py-3 text-sm text-right font-semibold ${r.margin_pct >= 15 ? "text-emerald-400" : r.margin_pct >= 5 ? "text-amber-400" : "text-red-400"}`}>{pct(r.margin_pct)}</td>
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
