import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  PersonWithDetails,
  PersonStatus,
  ClearanceLevel,
} from "@/types/database";

const STATUS_STYLES: Record<PersonStatus, string> = {
  Active: "bg-emerald-900/50 text-emerald-300",
  On_Leave: "bg-yellow-900/50 text-yellow-300",
  Terminated: "bg-red-900/50 text-red-300",
  Pending: "bg-gray-700/50 text-gray-300",
};

const CLEARANCE_STYLES: Record<ClearanceLevel, string> = {
  None: "bg-gray-700/50 text-gray-400",
  Confidential: "bg-blue-900/50 text-blue-300",
  Secret: "bg-amber-900/50 text-amber-300",
  TS: "bg-orange-900/50 text-orange-300",
  TS_SCI: "bg-red-900/50 text-red-300",
};

function StatusBadge({ status }: { status: PersonStatus }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

function ClearanceBadge({ level }: { level: ClearanceLevel }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${CLEARANCE_STYLES[level]}`}
    >
      {level.replace(/_/g, "/")}
    </span>
  );
}

export default function PeoplePage() {
  const [people, setPeople] = useState<PersonWithDetails[]>([]);
  const [departments, setDepartments] = useState<
    { department_id: string; name: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PersonStatus | "All">("All");
  const [deptFilter, setDeptFilter] = useState("All");

  useEffect(() => {
    async function load() {
      const [personRes, deptRes] = await Promise.all([
        supabase
          .from("person")
          .select(
            "*, role(*, department(name, function)), manager:person!manager_id(first_name, last_name)"
          )
          .eq("is_deleted", false)
          .order("last_name"),
        supabase
          .from("department")
          .select("department_id, name")
          .eq("is_active", true)
          .order("name"),
      ]);

      if (personRes.data) setPeople(personRes.data as PersonWithDetails[]);
      if (deptRes.data) setDepartments(deptRes.data);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = people.filter((p) => {
    const matchesSearch =
      search === "" ||
      `${p.first_name} ${p.last_name}`
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      (p.employee_number?.toLowerCase().includes(search.toLowerCase()) ??
        false);

    const matchesStatus =
      statusFilter === "All" || p.status === statusFilter;

    const matchesDept =
      deptFilter === "All" ||
      p.role?.department_id === deptFilter;

    return matchesSearch && matchesStatus && matchesDept;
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
          <h1 className="text-2xl font-bold text-white">People</h1>
          <p className="mt-1 text-sm text-gray-400">
            {people.length} employee{people.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Link
          to="/people/new"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
        >
          Add Person
        </Link>
      </div>

      {/* Sub-nav */}
      <div className="flex items-center gap-2 text-sm">
        <span className="rounded-md bg-teal-600/20 px-3 py-1.5 font-medium text-teal-400 border border-teal-600/30">Directory</span>
        <Link to="/people/leave-balances" className="rounded-md px-3 py-1.5 font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200 border border-gray-800">Leave Balances</Link>
        <Link to="/people/accrual-plans" className="rounded-md px-3 py-1.5 font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200 border border-gray-800">Accrual Plans</Link>
        <Link to="/people/holidays" className="rounded-md px-3 py-1.5 font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200 border border-gray-800">Holiday Schedule</Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          placeholder="Search by name or employee #..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input-field max-w-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as PersonStatus | "All")
          }
          className="input-field w-auto"
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active</option>
          <option value="On_Leave">On Leave</option>
          <option value="Terminated">Terminated</option>
          <option value="Pending">Pending</option>
        </select>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="input-field w-auto"
        >
          <option value="All">All Departments</option>
          {departments.map((d) => (
            <option key={d.department_id} value={d.department_id}>
              {d.name}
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
              <th className="px-4 py-3 font-medium text-gray-400">Emp #</th>
              <th className="px-4 py-3 font-medium text-gray-400">Role</th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Department
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">
                Clearance
              </th>
              <th className="px-4 py-3 font-medium text-gray-400">Manager</th>
              <th className="px-4 py-3 font-medium text-gray-400">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((p) => (
              <tr
                key={p.person_id}
                className="bg-gray-900 transition-colors hover:bg-gray-800/60"
              >
                <td className="px-4 py-3">
                  <Link
                    to={`/people/${p.person_id}`}
                    className="font-medium text-white hover:text-teal-400"
                  >
                    {p.first_name} {p.last_name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {p.employee_number ?? "—"}
                </td>
                <td className="px-4 py-3 text-gray-300">
                  {p.role?.title ?? "—"}
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {p.role?.department?.name ?? "—"}
                </td>
                <td className="px-4 py-3">
                  <ClearanceBadge level={p.clearance_level} />
                </td>
                <td className="px-4 py-3 text-gray-400">
                  {p.manager
                    ? `${p.manager.first_name} ${p.manager.last_name}`
                    : "—"}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={p.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-gray-500">
            {people.length === 0 ? (
              <>
                No people yet.{" "}
                <Link
                  to="/people/new"
                  className="text-teal-400 hover:text-teal-300"
                >
                  Add one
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
