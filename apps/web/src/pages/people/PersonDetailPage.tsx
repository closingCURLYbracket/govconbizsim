import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  PersonWithDetails,
  Role,
  EmploymentType,
  PersonStatus,
  ClearanceLevel,
  DeptFunction,
} from "@/types/database";

const EMPLOYMENT_TYPES: EmploymentType[] = [
  "W2_FT",
  "W2_PT",
  "1099",
  "Intern",
  "Temp",
];
const PERSON_STATUSES: PersonStatus[] = [
  "Active",
  "On_Leave",
  "Terminated",
  "Pending",
];
const CLEARANCE_LEVELS: ClearanceLevel[] = [
  "None",
  "Confidential",
  "Secret",
  "TS",
  "TS_SCI",
];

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

interface RoleOption extends Role {
  department: { name: string; function: DeptFunction };
}

interface PersonOption {
  person_id: string;
  first_name: string;
  last_name: string;
}

export default function PersonDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [person, setPerson] = useState<PersonWithDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [people, setPeople] = useState<PersonOption[]>([]);

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    employee_number: "",
    role_id: "",
    manager_id: "",
    employment_type: "W2_FT" as EmploymentType,
    clearance_level: "None" as ClearanceLevel,
    status: "Active" as PersonStatus,
    hire_date: "",
  });

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    setLoading(true);
    const [personRes, rolesRes, peopleRes] = await Promise.all([
      supabase
        .from("person")
        .select(
          "*, role(*, department(name, function)), manager:person!manager_id(first_name, last_name)"
        )
        .eq("person_id", id)
        .single(),
      supabase
        .from("role")
        .select("*, department(name, function)")
        .eq("is_active", true)
        .order("title"),
      supabase
        .from("person")
        .select("person_id, first_name, last_name")
        .eq("is_deleted", false)
        .neq("person_id", id!)
        .order("last_name"),
    ]);

    if (personRes.data) {
      const p = personRes.data as PersonWithDetails;
      setPerson(p);
      setForm({
        first_name: p.first_name,
        last_name: p.last_name,
        email: p.email ?? "",
        employee_number: p.employee_number ?? "",
        role_id: p.role_id,
        manager_id: p.manager_id ?? "",
        employment_type: p.employment_type,
        clearance_level: p.clearance_level,
        status: p.status,
        hire_date: p.hire_date,
      });
    }
    if (rolesRes.data) setRoles(rolesRes.data as RoleOption[]);
    if (peopleRes.data) setPeople(peopleRes.data);
    setLoading(false);
  }

  async function save() {
    setSaving(true);
    setError("");
    const { error: err } = await supabase
      .from("person")
      .update({
        first_name: form.first_name,
        last_name: form.last_name,
        email: form.email || null,
        employee_number: form.employee_number || null,
        role_id: form.role_id,
        manager_id: form.manager_id || null,
        employment_type: form.employment_type,
        clearance_level: form.clearance_level,
        status: form.status,
        hire_date: form.hire_date,
      })
      .eq("person_id", id);

    if (err) {
      setError(err.message);
    } else {
      setEditing(false);
      await loadData();
    }
    setSaving(false);
  }

  async function softDelete() {
    const confirmed = window.confirm(
      `Remove ${person?.first_name} ${person?.last_name}? This will mark them as deleted.`
    );
    if (!confirmed) return;
    await supabase
      .from("person")
      .update({ is_deleted: true })
      .eq("person_id", id);
    navigate("/people");
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  if (!person) {
    return (
      <div className="py-20 text-center text-gray-500">Person not found.</div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/people" className="hover:text-gray-300">
          People
        </Link>
        <span>/</span>
        <span className="text-gray-300">
          {person.first_name} {person.last_name}
        </span>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
        {editing ? (
          /* ── Edit Mode ── */
          <div className="space-y-5">
            <h2 className="text-lg font-semibold text-white">
              Edit Employee
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="First Name">
                <input
                  className="input-field"
                  value={form.first_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, first_name: e.target.value }))
                  }
                />
              </Field>
              <Field label="Last Name">
                <input
                  className="input-field"
                  value={form.last_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, last_name: e.target.value }))
                  }
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  className="input-field"
                  value={form.email}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, email: e.target.value }))
                  }
                />
              </Field>
              <Field label="Employee Number">
                <input
                  className="input-field"
                  value={form.employee_number}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      employee_number: e.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="Role">
                <select
                  className="input-field"
                  value={form.role_id}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, role_id: e.target.value }))
                  }
                >
                  <option value="">Select role...</option>
                  {roles.map((r) => (
                    <option key={r.role_id} value={r.role_id}>
                      {r.title} — {r.department?.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Manager">
                <select
                  className="input-field"
                  value={form.manager_id}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, manager_id: e.target.value }))
                  }
                >
                  <option value="">None</option>
                  {people.map((p) => (
                    <option key={p.person_id} value={p.person_id}>
                      {p.first_name} {p.last_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Employment Type">
                <select
                  className="input-field"
                  value={form.employment_type}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      employment_type: e.target.value as EmploymentType,
                    }))
                  }
                >
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Clearance Level">
                <select
                  className="input-field"
                  value={form.clearance_level}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      clearance_level: e.target.value as ClearanceLevel,
                    }))
                  }
                >
                  {CLEARANCE_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l.replace(/_/g, "/")}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Status">
                <select
                  className="input-field"
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      status: e.target.value as PersonStatus,
                    }))
                  }
                >
                  {PERSON_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Hire Date">
                <input
                  type="date"
                  className="input-field"
                  value={form.hire_date}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, hire_date: e.target.value }))
                  }
                />
              </Field>
            </div>

            <div className="flex gap-2">
              <button
                onClick={save}
                disabled={saving}
                className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
              <button
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
                className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          /* ── View Mode ── */
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">
                  {person.first_name} {person.last_name}
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                  {person.employee_number ?? "No employee #"}
                </p>
                <div className="mt-2 flex gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[person.status]}`}
                  >
                    {person.status.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${CLEARANCE_STYLES[person.clearance_level]}`}
                  >
                    {person.clearance_level.replace(/_/g, "/")}
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setEditing(true)}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200"
                >
                  Edit
                </button>
                <button
                  onClick={softDelete}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-red-400 hover:bg-red-900/30 hover:text-red-300"
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              <Detail label="Role" value={person.role?.title ?? "—"} />
              <Detail
                label="Department"
                value={person.role?.department?.name ?? "—"}
              />
              <Detail
                label="Level"
                value={person.role?.level?.replace(/_/g, " ") ?? "—"}
              />
              <Detail
                label="Employment Type"
                value={person.employment_type.replace(/_/g, " ")}
              />
              <Detail label="Email" value={person.email ?? "—"} />
              <Detail label="Hire Date" value={person.hire_date} />
              <Detail
                label="Termination Date"
                value={person.termination_date ?? "—"}
              />
              <Detail
                label="Manager"
                value={
                  person.manager
                    ? `${person.manager.first_name} ${person.manager.last_name}`
                    : "None"
                }
              />
              <Detail
                label="Salary"
                value={
                  person.salary != null
                    ? person.salary.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 })
                    : "—"
                }
              />
              <Detail
                label="Cost Rate"
                value={
                  person.salary != null
                    ? `${(person.salary / 2080).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 })}/hr`
                    : "—"
                }
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-400">
        {label}
      </label>
      {children}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-0.5 text-sm text-gray-300">{value}</p>
    </div>
  );
}
