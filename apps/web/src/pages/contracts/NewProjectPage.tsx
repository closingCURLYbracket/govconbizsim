import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import type { ProjectType } from "@/types/database";

const PROJECT_TYPES: ProjectType[] = ["Billable", "Internal", "R_and_D", "B_and_P"];

export default function NewProjectPage() {
  const { contractId } = useParams();
  const navigate = useNavigate();
  const [contractName, setContractName] = useState("");
  const [unitId, setUnitId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    wbs_code: "",
    project_type: "Billable" as ProjectType,
    budget: "",
    status: "Active",
  });

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("contract")
        .select("name, unit_id")
        .eq("contract_id", contractId)
        .single();
      if (data) {
        setContractName(data.name);
        setUnitId(data.unit_id);
      }
    }
    load();
  }, [contractId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    if (!form.name) {
      setError("Project name is required.");
      setSaving(false);
      return;
    }

    const { data, error: err } = await supabase
      .from("project")
      .insert({
        contract_id: contractId,
        unit_id: unitId,
        name: form.name,
        wbs_code: form.wbs_code || null,
        project_type: form.project_type,
        budget: form.budget ? Number(form.budget) : null,
        status: form.status,
      })
      .select("project_id")
      .single();

    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }

    navigate(`/contracts/${contractId}/projects/${data.project_id}`);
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
          {contractName || "..."}
        </Link>
        <span>/</span>
        <span className="text-gray-300">New Project</span>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <form
        onSubmit={submit}
        className="max-w-2xl rounded-lg border border-gray-800 bg-gray-900 p-6"
      >
        <h2 className="mb-5 text-lg font-semibold text-white">New Project</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Project Name" required>
            <input
              className="input-field"
              value={form.name}
              onChange={(e) =>
                setForm((f) => ({ ...f, name: e.target.value }))
              }
              required
            />
          </Field>
          <Field label="WBS Code">
            <input
              className="input-field"
              value={form.wbs_code}
              onChange={(e) =>
                setForm((f) => ({ ...f, wbs_code: e.target.value }))
              }
              placeholder="e.g. 1.1.1"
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

        <div className="mt-6 flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Project"}
          </button>
          <Link
            to={`/contracts/${contractId}`}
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
