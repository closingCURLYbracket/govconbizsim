import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/contexts/ToastContext";
import type { SystemRole } from "@/types/database";

const PERMISSIONS = [
  { key: "can_manage_users", label: "Manage Users", group: "Admin" },
  { key: "can_manage_settings", label: "Manage Settings", group: "Admin" },
  { key: "can_view_all_data", label: "View All Data", group: "Data" },
  { key: "can_edit_all_data", label: "Edit All Data", group: "Data" },
  { key: "can_approve_timesheets", label: "Approve Timesheets", group: "Approvals" },
  { key: "can_approve_expenses", label: "Approve Expenses", group: "Approvals" },
  { key: "can_manage_contracts", label: "Manage Contracts", group: "Operations" },
  { key: "can_manage_billing", label: "Manage Billing", group: "Operations" },
  { key: "can_run_reports", label: "Run Reports", group: "Operations" },
  { key: "can_close_periods", label: "Close Periods", group: "Operations" },
] as const;

type PermKey = (typeof PERMISSIONS)[number]["key"];

export default function RolePermissionsPage() {
  const { addToast } = useToast();
  const [roles, setRoles] = useState<SystemRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from("system_role").select("*").order("is_system", { ascending: false }).order("name");
      if (data) setRoles(data as SystemRole[]);
      setLoading(false);
    }
    load();
  }, []);

  async function togglePerm(roleId: string, key: PermKey, current: boolean) {
    const role = roles.find((r) => r.role_id === roleId);
    if (!role || (role.is_system && role.name === "Admin")) {
      addToast("Cannot modify the Admin role", "warning");
      return;
    }
    const { error } = await supabase
      .from("system_role")
      .update({ [key]: !current })
      .eq("role_id", roleId);
    if (error) {
      addToast("Failed to update permission", "error");
      return;
    }
    setRoles((r) =>
      r.map((x) => (x.role_id === roleId ? { ...x, [key]: !current } : x))
    );
  }

  async function createRole() {
    if (!newName.trim()) return;
    const roleId = `ROLE-${newName.toUpperCase().replace(/\s+/g, "-").slice(0, 20)}`;
    const row: Partial<SystemRole> = {
      role_id: roleId,
      name: newName.trim(),
      description: newDesc.trim() || null,
      is_system: false,
      is_active: true,
      can_manage_users: false,
      can_manage_settings: false,
      can_view_all_data: false,
      can_edit_all_data: false,
      can_approve_timesheets: false,
      can_approve_expenses: false,
      can_manage_contracts: false,
      can_manage_billing: false,
      can_run_reports: false,
      can_close_periods: false,
    };
    const { error } = await supabase.from("system_role").insert(row);
    if (error) {
      addToast("Failed to create role", "error");
      return;
    }
    setRoles((r) => [...r, row as SystemRole]);
    setShowNew(false);
    setNewName("");
    setNewDesc("");
    addToast("Role created", "success");
  }

  async function deleteRole(roleId: string) {
    const role = roles.find((r) => r.role_id === roleId);
    if (role?.is_system) {
      addToast("Cannot delete system roles", "warning");
      return;
    }
    const { error } = await supabase.from("system_role").delete().eq("role_id", roleId);
    if (error) {
      addToast("Failed to delete role", "error");
      return;
    }
    setRoles((r) => r.filter((x) => x.role_id !== roleId));
    addToast("Role deleted", "success");
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  const groups = [...new Set(PERMISSIONS.map((p) => p.group))];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Role Permissions</h1>
          <p className="mt-1 text-sm text-gray-400">{roles.length} roles</p>
        </div>
        <button
          onClick={() => setShowNew(!showNew)}
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
        >
          New Role
        </button>
      </div>

      {showNew && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Create Custom Role</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">
                Role Name <span className="text-red-400">*</span>
              </label>
              <input className="input-field" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Description</label>
              <input className="input-field" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={createRole} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">
              Create
            </button>
            <button onClick={() => setShowNew(false)} className="rounded-md border border-gray-600 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400 min-w-[160px]">Role</th>
              {PERMISSIONS.map((p) => (
                <th key={p.key} className="px-3 py-3 text-center font-medium text-gray-400 text-xs whitespace-nowrap">
                  {p.label}
                </th>
              ))}
              <th className="px-4 py-3 font-medium text-gray-400">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {roles.map((role) => {
              const isAdmin = role.is_system && role.name === "Admin";
              return (
                <tr key={role.role_id} className="bg-gray-900 hover:bg-gray-800/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-white font-medium">{role.name}</span>
                      {role.is_system && (
                        <span className="rounded bg-gray-700/50 px-1.5 py-0.5 text-[10px] text-gray-400">System</span>
                      )}
                    </div>
                    {role.description && <p className="text-xs text-gray-500 mt-0.5">{role.description}</p>}
                  </td>
                  {PERMISSIONS.map((p) => (
                    <td key={p.key} className="px-3 py-3 text-center">
                      <button
                        onClick={() => togglePerm(role.role_id, p.key, role[p.key])}
                        disabled={isAdmin}
                        className={`inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          role[p.key] ? "bg-teal-600" : "bg-gray-700"
                        } ${isAdmin ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            role[p.key] ? "translate-x-4" : "translate-x-0.5"
                          }`}
                        />
                      </button>
                    </td>
                  ))}
                  <td className="px-4 py-3">
                    {!role.is_system && (
                      <button
                        onClick={() => deleteRole(role.role_id)}
                        className="text-xs text-red-400 hover:text-red-300"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
        <h3 className="text-sm font-semibold text-gray-300 mb-2">Permission Groups</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs text-gray-500">
          {groups.map((g) => (
            <div key={g}>
              <span className="font-medium text-gray-400">{g}:</span>{" "}
              {PERMISSIONS.filter((p) => p.group === g).map((p) => p.label).join(", ")}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
