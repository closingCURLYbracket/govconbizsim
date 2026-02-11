import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  EmploymentType,
  ClearanceLevel,
  DeptFunction,
  Role,
} from "@/types/database";

const EMPLOYMENT_TYPES: EmploymentType[] = [
  "W2_FT",
  "W2_PT",
  "1099",
  "Intern",
  "Temp",
];
const CLEARANCE_LEVELS: ClearanceLevel[] = [
  "None",
  "Confidential",
  "Secret",
  "TS",
  "TS_SCI",
];

interface RoleOption extends Role {
  department: { name: string; function: DeptFunction };
}

interface PersonOption {
  person_id: string;
  first_name: string;
  last_name: string;
}

export default function NewPersonPage() {
  const navigate = useNavigate();
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    employee_number: "",
    role_id: "",
    manager_id: "",
    employment_type: "W2_FT" as EmploymentType,
    clearance_level: "None" as ClearanceLevel,
    hire_date: new Date().toISOString().split("T")[0],
  });

  useEffect(() => {
    async function load() {
      const [rolesRes, peopleRes] = await Promise.all([
        supabase
          .from("role")
          .select("*, department(name, function)")
          .eq("is_active", true)
          .order("title"),
        supabase
          .from("person")
          .select("person_id, first_name, last_name")
          .eq("is_deleted", false)
          .order("last_name"),
      ]);
      if (rolesRes.data) setRoles(rolesRes.data as RoleOption[]);
      if (peopleRes.data) setPeople(peopleRes.data);
    }
    load();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    if (!form.first_name || !form.last_name || !form.role_id) {
      setError("First name, last name, and role are required.");
      setSaving(false);
      return;
    }

    const { data, error: err } = await supabase
      .from("person")
      .insert({
        first_name: form.first_name,
        last_name: form.last_name,
        email: form.email || null,
        employee_number: form.employee_number || null,
        role_id: form.role_id,
        manager_id: form.manager_id || null,
        employment_type: form.employment_type,
        clearance_level: form.clearance_level,
        hire_date: form.hire_date,
      })
      .select("person_id")
      .single();

    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }

    navigate(`/people/${data.person_id}`);
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/people" className="hover:text-gray-300">
          People
        </Link>
        <span>/</span>
        <span className="text-gray-300">New Employee</span>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <form
        onSubmit={submit}
        className="rounded-lg border border-gray-800 bg-gray-900 p-6"
      >
        <h2 className="mb-5 text-lg font-semibold text-white">
          Add New Employee
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="First Name" required>
            <input
              className="input-field"
              value={form.first_name}
              onChange={(e) =>
                setForm((f) => ({ ...f, first_name: e.target.value }))
              }
              required
            />
          </Field>
          <Field label="Last Name" required>
            <input
              className="input-field"
              value={form.last_name}
              onChange={(e) =>
                setForm((f) => ({ ...f, last_name: e.target.value }))
              }
              required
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
                setForm((f) => ({ ...f, employee_number: e.target.value }))
              }
              placeholder="e.g. EMP-0042"
            />
          </Field>
          <Field label="Role" required>
            <select
              className="input-field"
              value={form.role_id}
              onChange={(e) =>
                setForm((f) => ({ ...f, role_id: e.target.value }))
              }
              required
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

        <div className="mt-6 flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Employee"}
          </button>
          <Link
            to="/people"
            className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-400">
        {label}
        {required && <span className="ml-1 text-red-400">*</span>}
      </label>
      {children}
    </div>
  );
}
