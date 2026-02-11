import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { IcsPool, SubmissionStatus, RateType } from "@/types/database";

interface BUOption {
  unit_id: string;
  name: string;
}

interface Contract {
  contract_id: string;
  total_value: number | null;
}

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 });
}

function pct(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${(v * 100).toFixed(2)}%`;
}

const POOL_SCHEDULES: Record<RateType, string> = {
  Fringe: "Schedule B: Fringe Benefits",
  Overhead: "Schedule C: Overhead",
  G_and_A: "Schedule D: G&A",
  B_and_P: "Schedule E: B&P",
  IR_and_D: "Schedule E: IR&D",
  Material_Handling: "Schedule F: Material Handling",
};

function getStatusBadgeClass(status: SubmissionStatus): string {
  switch (status) {
    case "Draft":
      return "bg-gray-700/50 text-gray-300";
    case "Provisional":
      return "bg-amber-900/50 text-amber-300";
    case "Final":
      return "bg-emerald-900/50 text-emerald-300";
    case "Audited":
      return "bg-blue-900/50 text-blue-300";
    default:
      return "bg-gray-700/50 text-gray-300";
  }
}

export default function ICSPrepPage() {
  const [pools, setPools] = useState<IcsPool[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUnit, setSelectedUnit] = useState("");
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [directCosts, setDirectCosts] = useState(0);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (selectedUnit) {
      loadDirectCosts();
      loadPools();
    }
  }, [selectedUnit, selectedYear]);

  async function loadData() {
    setLoading(true);
    const { data: unitsData } = await supabase
      .from("business_unit")
      .select("unit_id, name")
      .eq("is_deleted", false)
      .order("name");

    if (unitsData && unitsData.length > 0) {
      setUnits(unitsData);
      setSelectedUnit(unitsData[0].unit_id);
    }
    setLoading(false);
  }

  async function loadPools() {
    const { data } = await supabase
      .from("ics_pool")
      .select("*")
      .eq("unit_id", selectedUnit)
      .eq("fiscal_year", selectedYear)
      .order("pool_type");

    if (data) {
      setPools(data as IcsPool[]);
    }
  }

  async function loadDirectCosts() {
    const { data } = await supabase
      .from("contract")
      .select("contract_id, total_value")
      .eq("unit_id", selectedUnit)
      .eq("status", "Active");

    if (data) {
      const total = (data as Contract[]).reduce((sum, c) => sum + (c.total_value ?? 0), 0);
      setDirectCosts(total);
    }
  }

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i);

  const poolsByType = pools.reduce((acc, pool) => {
    if (!acc[pool.pool_type]) {
      acc[pool.pool_type] = [];
    }
    acc[pool.pool_type].push(pool);
    return acc;
  }, {} as Record<RateType, IcsPool[]>);

  const statusCounts = pools.reduce((acc, pool) => {
    acc[pool.submission_status] = (acc[pool.submission_status] || 0) + 1;
    return acc;
  }, {} as Record<SubmissionStatus, number>);

  function exportCSV() {
    const headers = [
      "Schedule",
      "Pool Type",
      "Base Description",
      "Base Amount",
      "Pool Amount",
      "Provisional Rate",
      "Claimed Rate",
      "Final Rate",
      "Status",
    ];

    const rows = pools.map((pool) => [
      POOL_SCHEDULES[pool.pool_type] || pool.pool_type,
      pool.pool_type.replace(/_/g, " "),
      pool.base_description || "",
      pool.base_amount.toString(),
      pool.pool_amount.toString(),
      pool.provisional_rate?.toString() || "",
      pool.claimed_rate?.toString() || "",
      pool.final_rate?.toString() || "",
      pool.submission_status,
    ]);

    const csvContent = [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ICS_Schedule_FY${selectedYear}_${units.find((u) => u.unit_id === selectedUnit)?.name || "Export"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  const selectedUnitName = units.find((u) => u.unit_id === selectedUnit)?.name || "";

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-3">
        <Link to="/compliance" className="text-gray-500 hover:text-gray-300 text-sm">
          Compliance
        </Link>
        <span className="text-gray-600">/</span>
        <h1 className="text-2xl font-bold text-white">ICS Prep</h1>
      </div>

      {/* Filters & Export */}
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">Business Unit</label>
          <select
            className="input-field w-auto min-w-[200px]"
            value={selectedUnit}
            onChange={(e) => setSelectedUnit(e.target.value)}
          >
            {units.map((u) => (
              <option key={u.unit_id} value={u.unit_id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">Fiscal Year</label>
          <select
            className="input-field w-auto"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                FY {y}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={exportCSV}
          disabled={pools.length === 0}
          className="ml-auto rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Export CSV
        </button>
      </div>

      {/* Status Overview */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
        <h3 className="mb-3 text-sm font-semibold text-white">Status Overview</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="space-y-1">
            <div className="text-2xl font-bold text-gray-300">{statusCounts.Draft || 0}</div>
            <div className="text-xs text-gray-500">Draft</div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-bold text-amber-400">{statusCounts.Provisional || 0}</div>
            <div className="text-xs text-gray-500">Provisional</div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-bold text-emerald-400">{statusCounts.Final || 0}</div>
            <div className="text-xs text-gray-500">Final</div>
          </div>
          <div className="space-y-1">
            <div className="text-2xl font-bold text-blue-400">{statusCounts.Audited || 0}</div>
            <div className="text-xs text-gray-500">Audited</div>
          </div>
        </div>
      </div>

      {/* ICS Schedule Summary */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
        <h3 className="mb-4 text-sm font-semibold text-white">
          ICS Schedule Summary - {selectedUnitName} FY{selectedYear}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(["Fringe", "Overhead", "G_and_A", "B_and_P", "IR_and_D", "Material_Handling"] as RateType[]).map(
            (poolType) => {
              const pool = pools.find((p) => p.pool_type === poolType);
              return (
                <div key={poolType} className="rounded border border-gray-800 bg-gray-950 p-3">
                  <div className="mb-1 text-xs font-medium text-gray-400">{poolType.replace(/_/g, " ")}</div>
                  <div className="text-lg font-semibold text-white">{usd(pool?.pool_amount)}</div>
                  <div className="text-sm text-teal-400">
                    Rate: {pct(pool?.claimed_rate ?? pool?.provisional_rate)}
                  </div>
                </div>
              );
            }
          )}
        </div>
      </div>

      {/* Schedule A - Direct Costs */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-5">
        <h3 className="mb-3 text-sm font-semibold text-white">Schedule A: Direct Costs</h3>
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">Estimated Direct Costs (Active Contracts)</span>
            <span className="font-semibold text-white">{usd(directCosts)}</span>
          </div>
          <div className="text-xs text-gray-500">
            Based on total value of all active contracts for {selectedUnitName}
          </div>
        </div>
      </div>

      {/* Pool Schedule Cards */}
      {(["Fringe", "Overhead", "G_and_A", "B_and_P", "IR_and_D", "Material_Handling"] as RateType[]).map(
        (poolType) => {
          const poolsOfType = poolsByType[poolType] || [];
          if (poolsOfType.length === 0) return null;

          return (
            <div key={poolType} className="rounded-lg border border-gray-800 bg-gray-900 p-5">
              <h3 className="mb-4 text-sm font-semibold text-white">{POOL_SCHEDULES[poolType]}</h3>
              <div className="space-y-4">
                {poolsOfType.map((pool) => (
                  <div
                    key={pool.pool_id}
                    className="rounded-lg border border-gray-800 bg-gray-950 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-sm font-medium text-white">
                          {pool.base_description || "No description"}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">Pool ID: {pool.pool_id.slice(0, 8)}</div>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${getStatusBadgeClass(pool.submission_status)}`}>
                        {pool.submission_status}
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <div className="text-xs text-gray-500">Base Amount</div>
                        <div className="text-sm font-semibold text-gray-300">{usd(pool.base_amount)}</div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500">Pool Amount</div>
                        <div className="text-sm font-semibold text-teal-400">{usd(pool.pool_amount)}</div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500">Provisional Rate</div>
                        <div className="text-sm font-semibold text-gray-300">{pct(pool.provisional_rate)}</div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500">Claimed Rate</div>
                        <div className="text-sm font-semibold text-gray-300">{pct(pool.claimed_rate)}</div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500">Final Rate</div>
                        <div className="text-sm font-semibold text-emerald-400">{pct(pool.final_rate)}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        }
      )}

      {/* Empty State */}
      {pools.length === 0 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-12 text-center">
          <div className="text-sm text-gray-500">
            No ICS pool data found for {selectedUnitName} in FY{selectedYear}.
          </div>
          <div className="mt-2 text-xs text-gray-600">
            Select a different business unit or fiscal year, or add pool data to the ics_pool table.
          </div>
        </div>
      )}
    </div>
  );
}
