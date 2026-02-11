import { useEffect, useState } from "react";
import { useParams, Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { Project, ProjectType } from "@/types/database";

const PROJECT_TYPES: ProjectType[] = ["Billable", "Internal", "R_and_D", "B_and_P"];

interface LaborAssignment {
  contract_labor_id: string;
  bill_rate: number | null;
  hours_estimated: number | null;
  hours_actual: number;
  person: { person_id: string; first_name: string; last_name: string } | null;
}

interface PersonOption {
  person_id: string;
  first_name: string;
  last_name: string;
}

function usd(value: number | null): string {
  if (value == null) return "—";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export default function ProjectDetailPage() {
  const { contractId, id } = useParams();
  const [project, setProject] = useState<Project | null>(null);
  const [contractName, setContractName] = useState("");
  const [assignments, setAssignments] = useState<LaborAssignment[]>([]);
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Assign person state
  const [assigning, setAssigning] = useState(false);
  const [selPerson, setSelPerson] = useState("");
  const [selRate, setSelRate] = useState("");
  const [selHours, setSelHours] = useState("");

  const [form, setForm] = useState({
    name: "",
    wbs_code: "",
    project_type: "Billable" as ProjectType,
    budget: "",
    percent_complete: "",
    status: "Active",
  });

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    setLoading(true);
    const [projectRes, contractRes, laborRes, peopleRes] = await Promise.all([
      supabase.from("project").select("*").eq("project_id", id).single(),
      supabase
        .from("contract")
        .select("name")
        .eq("contract_id", contractId)
        .single(),
      supabase
        .from("contract_labor")
        .select(
          "contract_labor_id, bill_rate, hours_estimated, hours_actual, person:person!assigned_person_id(person_id, first_name, last_name)"
        )
        .eq("contract_id", contractId)
        .not("assigned_person_id", "is", null),
      supabase
        .from("person")
        .select("person_id, first_name, last_name")
        .eq("is_deleted", false)
        .order("last_name"),
    ]);

    if (projectRes.data) {
      const p = projectRes.data as Project;
      setProject(p);
      setForm({
        name: p.name,
        wbs_code: p.wbs_code ?? "",
        project_type: p.project_type,
        budget: p.budget != null ? String(p.budget) : "",
        percent_complete:
          p.percent_complete != null ? String(p.percent_complete) : "",
        status: p.status,
      });
    }
    if (contractRes.data) setContractName(contractRes.data.name);
    if (laborRes.data) setAssignments(laborRes.data as unknown as LaborAssignment[]);
    if (peopleRes.data) setPeople(peopleRes.data);
    setLoading(false);
  }

  async function save() {
    setSaving(true);
    setError("");
    const { error: err } = await supabase
      .from("project")
      .update({
        name: form.name,
        wbs_code: form.wbs_code || null,
        project_type: form.project_type,
        budget: form.budget ? Number(form.budget) : null,
        percent_complete: form.percent_complete
          ? Number(form.percent_complete)
          : null,
        status: form.status,
      })
      .eq("project_id", id);

    if (err) {
      setError(err.message);
    } else {
      setEditing(false);
      await loadData();
    }
    setSaving(false);
  }

  async function assignPerson() {
    if (!selPerson) {
      setError("Select a person to assign.");
      return;
    }
    setError("");
    const { error: err } = await supabase.from("contract_labor").insert({
      contract_id: contractId,
      lcat_id: contractId, // placeholder — schema requires lcat_id NOT NULL
      assigned_person_id: selPerson,
      bill_rate: selRate ? Number(selRate) : null,
      hours_estimated: selHours ? Number(selHours) : null,
    });

    if (err) {
      setError(err.message);
      return;
    }
    setAssigning(false);
    setSelPerson("");
    setSelRate("");
    setSelHours("");
    await loadData();
  }

  async function removeAssignment(laborId: string) {
    await supabase
      .from("contract_labor")
      .delete()
      .eq("contract_labor_id", laborId);
    await loadData();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="py-20 text-center text-gray-500">Project not found.</div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/contracts" className="hover:text-gray-300">
          Contracts
        </Link>
        <span>/</span>
        <Link
          to={`/contracts/${contractId}`}
          className="hover:text-gray-300"
        >
          {contractName}
        </Link>
        <span>/</span>
        <span className="text-gray-300">{project.name}</span>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Project card */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
        {editing ? (
          <div className="space-y-5">
            <h2 className="text-lg font-semibold text-white">Edit Project</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Name" required>
                <input
                  className="input-field"
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
              </Field>
              <Field label="WBS Code">
                <input
                  className="input-field"
                  value={form.wbs_code}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, wbs_code: e.target.value }))
                  }
                />
              </Field>
              <Field label="Type">
                <select
                  className="input-field"
                  value={form.project_type}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      project_type: e.target.value as ProjectType,
                    }))
                  }
                >
                  {PROJECT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Budget ($)">
                <input
                  type="number"
                  className="input-field"
                  value={form.budget}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, budget: e.target.value }))
                  }
                />
              </Field>
              <Field label="% Complete">
                <input
                  type="number"
                  min="0"
                  max="100"
                  className="input-field"
                  value={form.percent_complete}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      percent_complete: e.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="Status">
                <input
                  className="input-field"
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, status: e.target.value }))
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
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">
                  {project.name}
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                  {project.wbs_code ?? "No WBS code"}
                </p>
                <div className="mt-2 flex gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      project.status === "Active"
                        ? "bg-emerald-900/50 text-emerald-300"
                        : "bg-gray-700/50 text-gray-300"
                    }`}
                  >
                    {project.status}
                  </span>
                  <span className="rounded-full bg-gray-700/50 px-2 py-0.5 text-xs font-medium text-gray-300">
                    {project.project_type.replace(/_/g, " ")}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setEditing(true)}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200"
              >
                Edit
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              <Detail label="Budget" value={usd(project.budget)} />
              <Detail label="Actual Cost" value={usd(project.actual_cost)} />
              <Detail
                label="% Complete"
                value={
                  project.percent_complete != null
                    ? `${project.percent_complete}%`
                    : "—"
                }
              />
              <Detail label="BAC" value={usd(project.bac)} />
              <Detail label="BCWS (PV)" value={usd(project.bcws)} />
              <Detail label="BCWP (EV)" value={usd(project.bcwp)} />
              <Detail label="ACWP (AC)" value={usd(project.acwp)} />
            </div>
          </div>
        )}
      </div>

      {/* Assigned People */}
      {!editing && (
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">
              Assigned People
            </h3>
            {!assigning && (
              <button
                onClick={() => setAssigning(true)}
                className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-500"
              >
                Assign Person
              </button>
            )}
          </div>

          {assigning && (
            <div className="mt-3 flex flex-wrap items-end gap-3 rounded-lg border border-gray-800 bg-gray-900 p-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">
                  Person
                </label>
                <select
                  className="input-field w-auto"
                  value={selPerson}
                  onChange={(e) => setSelPerson(e.target.value)}
                >
                  <option value="">Select...</option>
                  {people.map((p) => (
                    <option key={p.person_id} value={p.person_id}>
                      {p.first_name} {p.last_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">
                  Bill Rate ($/hr)
                </label>
                <input
                  type="number"
                  className="input-field w-28"
                  value={selRate}
                  onChange={(e) => setSelRate(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">
                  Est. Hours
                </label>
                <input
                  type="number"
                  className="input-field w-28"
                  value={selHours}
                  onChange={(e) => setSelHours(e.target.value)}
                />
              </div>
              <button
                onClick={assignPerson}
                className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white hover:bg-teal-500"
              >
                Add
              </button>
              <button
                onClick={() => {
                  setAssigning(false);
                  setError("");
                }}
                className="rounded-md px-3 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
              >
                Cancel
              </button>
            </div>
          )}

          <div className="mt-3 overflow-x-auto rounded-lg border border-gray-800">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-800 bg-gray-900/50">
                <tr>
                  <th className="px-4 py-3 font-medium text-gray-400">Name</th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-right">
                    Bill Rate
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-right">
                    Est. Hours
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-right">
                    Actual Hours
                  </th>
                  <th className="px-4 py-3 w-16" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {assignments.map((a) => (
                  <tr
                    key={a.contract_labor_id}
                    className="bg-gray-900 transition-colors hover:bg-gray-800/60"
                  >
                    <td className="px-4 py-3 text-white">
                      {a.person
                        ? `${a.person.first_name} ${a.person.last_name}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-300">
                      {a.bill_rate != null ? `$${a.bill_rate}/hr` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-300">
                      {a.hours_estimated ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-300">
                      {a.hours_actual}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => removeAssignment(a.contract_labor_id)}
                        className="text-gray-600 hover:text-red-400"
                        title="Remove"
                      >
                        &times;
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {assignments.length === 0 && (
              <div className="py-8 text-center text-sm text-gray-500">
                No people assigned yet.
              </div>
            )}
          </div>
        </div>
      )}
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

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-0.5 text-sm text-gray-300">{value}</p>
    </div>
  );
}
