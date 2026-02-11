import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/contexts/ToastContext";
import { useImpersonation, type ImpersonatedPerson } from "@/contexts/ImpersonationContext";
import type { Person, SystemRole, UserSystemRole } from "@/types/database";

interface UserRow extends Person {
  systemRole?: SystemRole;
  assignmentId?: string;
}

export default function UserManagementPage() {
  const { addToast } = useToast();
  const { impersonate } = useImpersonation();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<SystemRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    async function load() {
      const [pRes, rRes, aRes] = await Promise.all([
        supabase.from("person").select("*").eq("is_deleted", false).order("last_name"),
        supabase.from("system_role").select("*").eq("is_active", true).order("name"),
        supabase.from("user_system_role").select("*"),
      ]);
      const people = (pRes.data ?? []) as Person[];
      const sysRoles = (rRes.data ?? []) as SystemRole[];
      const assignments = (aRes.data ?? []) as UserSystemRole[];

      const merged: UserRow[] = people.map((p) => {
        const a = assignments.find((x) => x.user_id === p.person_id);
        const r = a ? sysRoles.find((x) => x.role_id === a.role_id) : undefined;
        return { ...p, systemRole: r, assignmentId: a?.assignment_id };
      });
      setUsers(merged);
      setRoles(sysRoles);
      setLoading(false);
    }
    load();
  }, []);

  async function assignRole(personId: string, roleId: string) {
    if (!roleId) return;
    const existing = users.find((u) => u.person_id === personId);
    const row = {
      assignment_id: existing?.assignmentId || `USR-${personId}-${roleId}`,
      user_id: personId,
      role_id: roleId,
    };
    const { error } = await supabase.from("user_system_role").upsert(row, { onConflict: "user_id,role_id" });
    if (error) {
      addToast("Failed to assign role", "error");
      return;
    }
    const role = roles.find((r) => r.role_id === roleId);
    setUsers((u) =>
      u.map((x) =>
        x.person_id === personId ? { ...x, systemRole: role, assignmentId: row.assignment_id } : x
      )
    );
    addToast("Role assigned", "success");
  }

  async function deactivate(personId: string) {
    const { error } = await supabase
      .from("person")
      .update({ status: "Terminated", is_deleted: true })
      .eq("person_id", personId);
    if (error) {
      addToast("Failed to deactivate user", "error");
      return;
    }
    setUsers((u) => u.filter((x) => x.person_id !== personId));
    addToast("User deactivated", "success");
  }

  async function handleImpersonate(person: UserRow) {
    const { data } = await supabase
      .from("person")
      .select("role:role!role_id(department:department!department_id(unit_id, business_unit:business_unit!unit_id(name)))")
      .eq("person_id", person.person_id)
      .single();
    const role = data?.role as unknown as { department: { unit_id: string; business_unit: { name: string } } } | null;
    impersonate({
      person_id: person.person_id,
      first_name: person.first_name,
      last_name: person.last_name,
      email: person.email,
      unit_id: role?.department?.unit_id ?? null,
      unit_name: role?.department?.business_unit?.name ?? null,
    } as ImpersonatedPerson);
    addToast(`Impersonating ${person.first_name} ${person.last_name}`, "info");
  }

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    return (
      u.first_name.toLowerCase().includes(q) ||
      u.last_name.toLowerCase().includes(q) ||
      (u.email ?? "").toLowerCase().includes(q)
    );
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
      <div>
        <h1 className="text-2xl font-bold text-white">User Management</h1>
        <p className="mt-1 text-sm text-gray-400">{users.length} users</p>
      </div>

      <input
        className="input-field max-w-sm"
        placeholder="Search by name or email..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Name</th>
              <th className="px-4 py-3 font-medium text-gray-400">Email</th>
              <th className="px-4 py-3 font-medium text-gray-400">Status</th>
              <th className="px-4 py-3 font-medium text-gray-400">System Role</th>
              <th className="px-4 py-3 font-medium text-gray-400">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.map((u) => (
              <tr key={u.person_id} className="bg-gray-900 hover:bg-gray-800/60">
                <td className="px-4 py-3 text-white">
                  {u.first_name} {u.last_name}
                </td>
                <td className="px-4 py-3 text-gray-300">{u.email ?? "—"}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      u.status === "Active"
                        ? "bg-emerald-900/50 text-emerald-300"
                        : u.status === "On_Leave"
                          ? "bg-yellow-900/50 text-yellow-300"
                          : "bg-red-900/50 text-red-300"
                    }`}
                  >
                    {u.status.replace(/_/g, " ")}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <select
                    className="rounded border border-gray-700 bg-gray-800 px-2 py-1 text-xs text-gray-300 focus:border-teal-500 focus:outline-none"
                    value={u.systemRole?.role_id ?? ""}
                    onChange={(e) => assignRole(u.person_id, e.target.value)}
                  >
                    <option value="">No role</option>
                    {roles.map((r) => (
                      <option key={r.role_id} value={r.role_id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleImpersonate(u)}
                      className="text-xs text-teal-400 hover:text-teal-300"
                    >
                      Impersonate
                    </button>
                    <button
                      onClick={() => deactivate(u.person_id)}
                      className="text-xs text-red-400 hover:text-red-300"
                    >
                      Deactivate
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
