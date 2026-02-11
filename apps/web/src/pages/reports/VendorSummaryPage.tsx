import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { usd, downloadCSV } from "@/lib/reportUtils";

type Tab = "Vendors" | "Subcontractors";

interface VendorRow { description: string; total_spend: number; line_count: number; categories: Record<string, number>; }
interface SubcontractRow { contract_name: string; customer_name: string; total_value: number; status: string; vendor_name: string; sub_value: number; }

const Card = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
    <div className="text-sm text-gray-400">{label}</div>
    <div className="text-2xl font-bold mt-1">{children}</div>
  </div>
);

export default function VendorSummaryPage() {
  const [activeTab, setActiveTab] = useState<Tab>("Vendors");
  const [loading, setLoading] = useState(false);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [subs, setSubs] = useState<SubcontractRow[]>([]);

  const loadVendors = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from("expense_line").select("description, amount, category");
      if (error) throw error;
      const map = new Map<string, VendorRow>();
      (data ?? []).forEach((line) => {
        const key = line.description?.trim() || "Unspecified";
        if (!map.has(key)) map.set(key, { description: key, total_spend: 0, line_count: 0, categories: {} });
        const row = map.get(key)!;
        row.total_spend += line.amount || 0;
        row.line_count += 1;
        const cat = line.category || "Other";
        row.categories[cat] = (row.categories[cat] || 0) + (line.amount || 0);
      });
      setVendors(Array.from(map.values()).sort((a, b) => b.total_spend - a.total_spend));
    } catch (err) { console.error("Error loading vendor data:", err); }
    finally { setLoading(false); }
  };

  const loadSubs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from("subcontractor").select(`sub_id, value, status, contract:contract!contract_id(name, customer_name, total_value), vendor:vendor!vendor_id(name)`);
      if (error) throw error;
      const rows: SubcontractRow[] = (data ?? []).map((s: any) => ({
        contract_name: s.contract?.name ?? "—", customer_name: s.contract?.customer_name ?? "—",
        total_value: s.contract?.total_value ?? 0, status: s.status ?? "—",
        vendor_name: s.vendor?.name ?? "—", sub_value: s.value ?? 0,
      }));
      setSubs(rows.sort((a, b) => b.sub_value - a.sub_value));
    } catch (err) { console.error("Error loading subcontractor data:", err); }
    finally { setLoading(false); }
  };

  useEffect(() => { activeTab === "Vendors" ? loadVendors() : loadSubs(); }, [activeTab]);

  const totalVendorSpend = vendors.reduce((s, v) => s + v.total_spend, 0);
  const totalSubValue = subs.reduce((s, r) => s + r.sub_value, 0);

  const exportVendorCSV = () => downloadCSV("vendor_summary.csv",
    ["Vendor / Description", "Total Spend", "Line Items", "Top Category"],
    vendors.map((v) => { const tc = Object.entries(v.categories).sort((a, b) => b[1] - a[1])[0]; return [v.description, v.total_spend, v.line_count, tc ? tc[0] : ""]; }));

  const exportSubCSV = () => downloadCSV("subcontractor_summary.csv",
    ["Vendor", "Contract", "Customer", "Sub Value", "Contract Value", "Status"],
    subs.map((s) => [s.vendor_name, s.contract_name, s.customer_name, s.sub_value, s.total_value, s.status]));

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6 text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">Reports</Link>
          <span className="mx-2">/</span><span className="text-gray-100">R024 Vendor &amp; Subcontractor</span>
        </div>
        <h1 className="text-3xl font-bold mb-6">Vendor &amp; Subcontractor Report</h1>

        <div className="flex gap-2 mb-6 border-b border-gray-800">
          {(["Vendors", "Subcontractors"] as Tab[]).map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-2 font-medium transition-colors ${activeTab === tab ? "text-teal-400 border-b-2 border-teal-400" : "text-gray-400 hover:text-gray-200"}`}>{tab}</button>
          ))}
        </div>

        {loading && <div className="text-center py-12 text-gray-400">Loading...</div>}

        {activeTab === "Vendors" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card label="Total Vendor Spend">{usd(totalVendorSpend)}</Card>
              <Card label="Unique Vendors">{vendors.length}</Card>
              <Card label="Total Line Items">{vendors.reduce((s, v) => s + v.line_count, 0)}</Card>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold">Vendor Spend by Description</h2>
                <button onClick={exportVendorCSV} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded transition-colors">Export CSV</button>
              </div>
              <table className="w-full">
                <thead className="bg-gray-800/50 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Vendor / Description</th>
                    <th className="text-right px-4 py-3">Total Spend</th>
                    <th className="text-right px-4 py-3">Lines</th>
                    <th className="text-left px-4 py-3">Top Category</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-gray-800">
                  {vendors.map((v) => {
                    const topCat = Object.entries(v.categories).sort((a, b) => b[1] - a[1])[0];
                    return (
                      <tr key={v.description} className="hover:bg-gray-800/50">
                        <td className="px-4 py-3 text-white">{v.description}</td>
                        <td className="px-4 py-3 text-right">{usd(v.total_spend)}</td>
                        <td className="px-4 py-3 text-right text-gray-400">{v.line_count}</td>
                        <td className="px-4 py-3 text-gray-400">{topCat ? `${topCat[0]} (${usd(topCat[1])})` : "—"}</td>
                      </tr>);
                  })}
                  {vendors.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">No vendor expense data found.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "Subcontractors" && !loading && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card label="Total Sub Value">{usd(totalSubValue)}</Card>
              <Card label="Subcontracts">{subs.length}</Card>
              <Card label="Active Subs"><span className="text-emerald-400">{subs.filter((s) => s.status === "Active").length}</span></Card>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                <h2 className="text-lg font-semibold">Subcontractor Details</h2>
                <button onClick={exportSubCSV} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded transition-colors">Export CSV</button>
              </div>
              <table className="w-full">
                <thead className="bg-gray-800/50 text-sm">
                  <tr>
                    <th className="text-left px-4 py-3">Vendor</th>
                    <th className="text-left px-4 py-3">Contract</th>
                    <th className="text-left px-4 py-3">Customer</th>
                    <th className="text-right px-4 py-3">Sub Value</th>
                    <th className="text-left px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-gray-800">
                  {subs.map((s, i) => (
                    <tr key={i} className="hover:bg-gray-800/50">
                      <td className="px-4 py-3 text-white">{s.vendor_name}</td>
                      <td className="px-4 py-3 text-gray-300">{s.contract_name}</td>
                      <td className="px-4 py-3 text-gray-400">{s.customer_name}</td>
                      <td className="px-4 py-3 text-right">{usd(s.sub_value)}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded text-xs ${s.status === "Active" ? "bg-emerald-900/30 text-emerald-400" : s.status === "Completed" ? "bg-teal-900/30 text-teal-400" : "bg-gray-800 text-gray-400"}`}>{s.status}</span>
                      </td>
                    </tr>
                  ))}
                  {subs.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No subcontractor data found.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
