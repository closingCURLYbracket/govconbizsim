import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";

interface Contract {
  contract_id: string;
  unit_id: string;
  name: string;
  contract_number: string;
  contract_type: string;
  vehicle_type: string;
  customer_name: string;
  start_date: string;
  end_date: string;
  total_value: number;
  ceiling_value: number | null;
  funded_value: number | null;
  unfunded_value: number | null;
  backlog_value: number | null;
  revenue_method: string;
  percent_complete: number | null;
  payment_terms: string;
  status: string;
  win_probability: number | null;
  margin_target: number | null;
  is_deleted: boolean;
}

type TabType = "Status" | "Backlog" | "Profitability" | "Pipeline";

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 });
}

function downloadCSV(filename: string, headers: string[], rows: string[][]) {
  const csv = [headers.join(","), ...rows.map(r => r.map(c => `"${c}"`).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function getStatusColor(status: string): string {
  const statusColors: Record<string, string> = {
    Active: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    Awarded: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    Pursuit: "bg-gray-500/10 text-gray-400 border-gray-500/20",
    Proposal: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    Submitted: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    Closeout: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    Completed: "bg-teal-500/10 text-teal-400 border-teal-500/20",
    Lost: "bg-red-500/10 text-red-400 border-red-500/20",
  };
  return statusColors[status] || "bg-gray-500/10 text-gray-400 border-gray-500/20";
}

export default function ContractReportsPage() {
  const [activeTab, setActiveTab] = useState<TabType>("Status");
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadContracts();
  }, []);

  async function loadContracts() {
    setLoading(true);
    const { data, error } = await supabase
      .from("contracts")
      .select("*")
      .eq("is_deleted", false)
      .order("end_date", { ascending: true });

    if (error) {
      console.error("Error loading contracts:", error);
    } else {
      setContracts(data || []);
    }
    setLoading(false);
  }

  const activeContracts = contracts.filter(c => c.status === "Active");
  const totalActiveValue = activeContracts.reduce((sum, c) => sum + (c.total_value || 0), 0);
  const avgComplete = activeContracts.length > 0
    ? activeContracts.reduce((sum, c) => sum + (c.percent_complete || 0), 0) / activeContracts.length
    : 0;

  const backlogContracts = contracts.filter(c => c.status === "Active" || c.status === "Awarded");
  const totalFunded = backlogContracts.reduce((sum, c) => sum + (c.funded_value || 0), 0);
  const totalUnfunded = backlogContracts.reduce((sum, c) => sum + (c.unfunded_value || 0), 0);
  const totalBacklog = totalFunded + totalUnfunded;

  const profitabilityContracts = contracts.filter(c => c.status === "Active");

  const pipelineContracts = contracts.filter(c =>
    c.status === "Pursuit" || c.status === "Proposal" || c.status === "Submitted"
  );
  const totalPipeline = pipelineContracts.reduce((sum, c) => sum + (c.total_value || 0), 0);
  const weightedPipeline = pipelineContracts.reduce(
    (sum, c) => sum + (c.total_value || 0) * ((c.win_probability || 0) / 100),
    0
  );

  function exportStatusCSV() {
    const headers = ["Name", "Type", "Customer", "Start Date", "End Date", "Total Value", "% Complete", "Status"];
    const rows = activeContracts.map(c => [
      c.name,
      c.contract_type,
      c.customer_name,
      c.start_date,
      c.end_date,
      (c.total_value || 0).toString(),
      (c.percent_complete || 0).toString() + "%",
      c.status,
    ]);
    downloadCSV("contract-status-report.csv", headers, rows);
  }

  function exportBacklogCSV() {
    const headers = ["Contract Name", "Total Value", "Funded", "Unfunded", "Backlog", "Burn Rate"];
    const rows = backlogContracts.map(c => {
      const burnRate = (c.total_value || 0) * ((c.percent_complete || 0) / 100);
      return [
        c.name,
        (c.total_value || 0).toString(),
        (c.funded_value || 0).toString(),
        (c.unfunded_value || 0).toString(),
        (c.backlog_value || 0).toString(),
        burnRate.toString(),
      ];
    });
    downloadCSV("contract-backlog-report.csv", headers, rows);
  }

  function exportProfitabilityCSV() {
    const headers = ["Contract Name", "Type", "Total Value", "Margin Target %", "Estimated Margin $"];
    const rows = profitabilityContracts.map(c => {
      const marginDollars = (c.total_value || 0) * ((c.margin_target || 0) / 100);
      return [
        c.name,
        c.contract_type,
        (c.total_value || 0).toString(),
        (c.margin_target || 0).toString() + "%",
        marginDollars.toString(),
      ];
    });
    downloadCSV("contract-profitability-report.csv", headers, rows);
  }

  function exportPipelineCSV() {
    const headers = ["Name", "Customer", "Type", "Value", "Win Probability %", "Weighted Value"];
    const rows = pipelineContracts.map(c => {
      const weightedValue = (c.total_value || 0) * ((c.win_probability || 0) / 100);
      return [
        c.name,
        c.customer_name,
        c.contract_type,
        (c.total_value || 0).toString(),
        (c.win_probability || 0).toString() + "%",
        weightedValue.toString(),
      ];
    });
    downloadCSV("contract-pipeline-report.csv", headers, rows);
  }

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Breadcrumb */}
        <div className="text-sm text-gray-400">
          <Link to="/reports/utilization" className="hover:text-teal-400">
            Reports
          </Link>
          <span className="mx-2">/</span>
          <span className="text-gray-200">Contracts</span>
        </div>

        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-white">Contract Reports</h1>
          <p className="text-gray-400 mt-1">View contract status, backlog, profitability, and pipeline</p>
        </div>

        {/* Tab Bar */}
        <div className="flex gap-2 border-b border-gray-800">
          {(["Status", "Backlog", "Profitability", "Pipeline"] as TabType[]).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 font-medium transition-colors ${
                activeTab === tab
                  ? "text-teal-400 border-b-2 border-teal-400"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center text-gray-400 py-12">Loading contracts...</div>
        ) : (
          <>
            {/* Status Report */}
            {activeTab === "Status" && (
              <div className="space-y-6">
                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                    <div className="text-sm text-gray-400">Total Active Contracts</div>
                    <div className="text-3xl font-bold text-white mt-2">{activeContracts.length}</div>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                    <div className="text-sm text-gray-400">Total Value (Active)</div>
                    <div className="text-3xl font-bold text-white mt-2">{usd(totalActiveValue)}</div>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                    <div className="text-sm text-gray-400">Avg % Complete</div>
                    <div className="text-3xl font-bold text-white mt-2">{avgComplete.toFixed(1)}%</div>
                  </div>
                </div>

                {/* Table */}
                <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                  <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-white">Active Contracts</h2>
                    <button
                      onClick={exportStatusCSV}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors"
                    >
                      Export CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-800/50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Name</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Type</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Customer</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Start</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">End</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Value</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">% Complete</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {activeContracts.map(contract => (
                          <tr key={contract.contract_id} className="hover:bg-gray-800/30">
                            <td className="px-4 py-3 text-sm text-white">{contract.name}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{contract.contract_type}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{contract.customer_name}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{contract.start_date}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{contract.end_date}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{usd(contract.total_value)}</td>
                            <td className="px-4 py-3 text-sm text-gray-300">{contract.percent_complete || 0}%</td>
                            <td className="px-4 py-3">
                              <span className={`px-2 py-1 text-xs font-medium border rounded ${getStatusColor(contract.status)}`}>
                                {contract.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Backlog Report */}
            {activeTab === "Backlog" && (
              <div className="space-y-6">
                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                    <div className="text-sm text-gray-400">Total Funded Backlog</div>
                    <div className="text-3xl font-bold text-white mt-2">{usd(totalFunded)}</div>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                    <div className="text-sm text-gray-400">Total Unfunded</div>
                    <div className="text-3xl font-bold text-white mt-2">{usd(totalUnfunded)}</div>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                    <div className="text-sm text-gray-400">Total Combined Backlog</div>
                    <div className="text-3xl font-bold text-white mt-2">{usd(totalBacklog)}</div>
                  </div>
                </div>

                {/* Table */}
                <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                  <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-white">Backlog Details</h2>
                    <button
                      onClick={exportBacklogCSV}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors"
                    >
                      Export CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-800/50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Contract Name</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Total Value</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Funded</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Unfunded</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Backlog</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Burn Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {backlogContracts.map(contract => {
                          const burnRate = (contract.total_value || 0) * ((contract.percent_complete || 0) / 100);
                          return (
                            <tr key={contract.contract_id} className="hover:bg-gray-800/30">
                              <td className="px-4 py-3 text-sm text-white">{contract.name}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(contract.total_value)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(contract.funded_value)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(contract.unfunded_value)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(contract.backlog_value)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(burnRate)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Profitability Report */}
            {activeTab === "Profitability" && (
              <div className="space-y-6">
                <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                  <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-white">Active Contract Profitability</h2>
                    <button
                      onClick={exportProfitabilityCSV}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors"
                    >
                      Export CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-800/50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Contract Name</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Type</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Total Value</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Margin Target %</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Estimated Margin $</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {profitabilityContracts.map(contract => {
                          const marginDollars = (contract.total_value || 0) * ((contract.margin_target || 0) / 100);
                          const marginPercent = contract.margin_target || 0;
                          let marginColor = "text-red-400";
                          if (marginPercent >= 15) marginColor = "text-green-400";
                          else if (marginPercent >= 10) marginColor = "text-amber-400";

                          return (
                            <tr key={contract.contract_id} className="hover:bg-gray-800/30">
                              <td className="px-4 py-3 text-sm text-white">{contract.name}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{contract.contract_type}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(contract.total_value)}</td>
                              <td className={`px-4 py-3 text-sm font-semibold ${marginColor}`}>
                                {marginPercent.toFixed(1)}%
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(marginDollars)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Pipeline Report */}
            {activeTab === "Pipeline" && (
              <div className="space-y-6">
                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                    <div className="text-sm text-gray-400">Total Pipeline Value</div>
                    <div className="text-3xl font-bold text-white mt-2">{usd(totalPipeline)}</div>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                    <div className="text-sm text-gray-400">Weighted Pipeline</div>
                    <div className="text-3xl font-bold text-white mt-2">{usd(weightedPipeline)}</div>
                  </div>
                  <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
                    <div className="text-sm text-gray-400">Pipeline Count</div>
                    <div className="text-3xl font-bold text-white mt-2">{pipelineContracts.length}</div>
                  </div>
                </div>

                {/* Table */}
                <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                  <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-white">Pipeline Opportunities</h2>
                    <button
                      onClick={exportPipelineCSV}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition-colors"
                    >
                      Export CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-800/50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Name</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Customer</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Type</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Value</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Win Probability</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Weighted Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {pipelineContracts.map(contract => {
                          const weightedValue = (contract.total_value || 0) * ((contract.win_probability || 0) / 100);
                          return (
                            <tr key={contract.contract_id} className="hover:bg-gray-800/30">
                              <td className="px-4 py-3 text-sm text-white">{contract.name}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{contract.customer_name}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{contract.contract_type}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(contract.total_value)}</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{contract.win_probability || 0}%</td>
                              <td className="px-4 py-3 text-sm text-gray-300">{usd(weightedValue)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
