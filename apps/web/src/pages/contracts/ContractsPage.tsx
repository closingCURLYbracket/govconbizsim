import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { ContractWithUnit, ContractStatus } from "@/types/database";

const STATUS_STYLES: Record<ContractStatus, string> = {
  Active: "bg-emerald-900/50 text-emerald-300",
  Awarded: "bg-blue-900/50 text-blue-300",
  Proposal: "bg-amber-900/50 text-amber-300",
  Pursuit: "bg-gray-700/50 text-gray-300",
  Submitted: "bg-teal-900/50 text-teal-300",
  Closeout: "bg-orange-900/50 text-orange-300",
  Completed: "bg-emerald-900/50 text-emerald-400",
  Lost: "bg-red-900/50 text-red-300",
};

function StatusBadge({ status }: { status: ContractStatus }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

function usd(value: number | null): string {
  if (value == null) return "—";
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

export default function ContractsPage() {
  const [contracts, setContracts] = useState<ContractWithUnit[]>([]);
  const [units, setUnits] = useState<{ unit_id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ContractStatus | "All">(
    "All"
  );
  const [unitFilter, setUnitFilter] = useState("All");

  useEffect(() => {
    async function load() {
      const [contractRes, unitRes] = await Promise.all([
        supabase
          .from("contract")
          .select("*, business_unit(name), project(count)")
          .eq("is_deleted", false)
          .order("name"),
        supabase
          .from("business_unit")
          .select("unit_id, name")
          .eq("is_deleted", false)
          .order("name"),
      ]);

      if (contractRes.data)
        setContracts(contractRes.data as ContractWithUnit[]);
      if (unitRes.data) setUnits(unitRes.data);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = contracts.filter((c) => {
    const matchesSearch =
      search === "" ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.contract_number?.toLowerCase().includes(search.toLowerCase()) ??
        false) ||
      (c.customer_name?.toLowerCase().includes(search.toLowerCase()) ?? false);

    const matchesStatus =
      statusFilter === "All" || c.status === statusFilter;

    const matchesUnit = unitFilter === "All" || c.unit_id === unitFilter;

    return matchesSearch && matchesStatus && matchesUnit;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Contracts</h1>
          <p className="mt-1 text-sm text-gray-400">
            {contracts.length} contract{contracts.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Link
          to="/contracts/new"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
        >
          New Contract
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          placeholder="Search name, number, or customer..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input-field max-w-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as ContractStatus | "All")
          }
          className="input-field w-auto"
        >
          <option value="All">All Statuses</option>
          <option value="Pursuit">Pursuit</option>
          <option value="Proposal">Proposal</option>
          <option value="Submitted">Submitted</option>
          <option value="Awarded">Awarded</option>
          <option value="Active">Active</option>
          <option value="Closeout">Closeout</option>
          <option value="Completed">Completed</option>
          <option value="Lost">Lost</option>
        </select>
        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="input-field w-auto"
        >
          <option value="All">All Business Units</option>
          {units.map((u) => (
            <option key={u.unit_id} value={u.unit_id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Name</th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Contract #
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">Customer</th>
              <th className="px-4 py-3 font-medium text-gray-400">Type</th>
              <th className="px-4 py-3 font-medium text-gray-400">Status</th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Total Value
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Funded
              </th>
              <th className="px-4 py-3 font-medium text-gray-400 text-right">
                Unfunded
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Business Unit
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((c) => (
              <tr
                key={c.contract_id}
                className="bg-gray-900 transition-colors hover:bg-gray-800/60"
              >
                <td className="px-4 py-3">
                  <Link
                    to={`/contracts/${c.contract_id}`}
                    className="font-medium text-white hover:text-teal-400"
                  >
                    {c.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {c.contract_number ?? "—"}
                </td>
                <td className="px-4 py-3 text-gray-300">
                  {c.customer_name ?? "—"}
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {c.contract_type.replace(/_/g, " ")}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={c.status} />
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {usd(c.total_value)}
                </td>
                <td className="px-4 py-3 text-right text-emerald-400">
                  {usd(c.funded_value)}
                </td>
                <td className="px-4 py-3 text-right text-amber-400">
                  {usd(c.unfunded_value)}
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {c.business_unit?.name ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-gray-500">
            {contracts.length === 0 ? (
              <>
                No contracts yet.{" "}
                <Link
                  to="/contracts/new"
                  className="text-teal-400 hover:text-teal-300"
                >
                  Create one
                </Link>
              </>
            ) : (
              "No results match your filters."
            )}
          </div>
        )}
      </div>
    </div>
  );
}
