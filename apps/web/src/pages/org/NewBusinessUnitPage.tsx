import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  BusinessMode,
  LegalStructure,
  SetAsideType,
} from "@/types/database";

const LEGAL_STRUCTURES: LegalStructure[] = [
  "DBA",
  "LLC",
  "Corp",
  "S_Corp",
  "Sole_Prop",
  "Partnership",
];
const SET_ASIDES: SetAsideType[] = [
  "None",
  "8a",
  "SDVOSB",
  "VOSB",
  "HUBZone",
  "WOSB",
  "EDWOSB",
  "Small_Business",
];

export default function NewBusinessUnitPage() {
  const { id: divisionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    dba_name: "",
    mode: "Commercial" as BusinessMode,
    legal_structure: "" as string,
    naics_codes: "",
    set_aside_status: "None" as SetAsideType,
    govcon_eligible: false,
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const { data, error: err } = await supabase
      .from("business_unit")
      .insert({
        division_id: divisionId,
        name: form.name,
        dba_name: form.dba_name || null,
        mode: form.mode,
        legal_structure: form.legal_structure || null,
        naics_codes: form.naics_codes || null,
        set_aside_status: form.set_aside_status,
        govcon_eligible: form.govcon_eligible,
        status: "Active",
      })
      .select("unit_id")
      .single();

    if (err) {
      setError(err.message);
      setSaving(false);
    } else if (data) {
      navigate(`/org/units/${data.unit_id}`);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/org" className="hover:text-gray-300">
          Organization
        </Link>
        <span>/</span>
        <Link
          to={`/org/divisions/${divisionId}`}
          className="hover:text-gray-300"
        >
          Division
        </Link>
        <span>/</span>
        <span className="text-gray-300">New Business Unit</span>
      </div>

      <h1 className="text-2xl font-bold text-white">New Business Unit</h1>

      <form onSubmit={handleSubmit} className="max-w-lg space-y-6">
        {error && (
          <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              Name
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g., VISTAGAN"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              DBA Name
            </label>
            <input
              value={form.dba_name}
              onChange={(e) =>
                setForm((f) => ({ ...f, dba_name: e.target.value }))
              }
              placeholder="e.g., VISTAGAN Consulting"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              Mode
            </label>
            <select
              value={form.mode}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  mode: e.target.value as BusinessMode,
                }))
              }
              className="input-field"
            >
              <option value="GovCon">GovCon</option>
              <option value="Commercial">Commercial</option>
            </select>
            <p className="mt-1 text-xs text-gray-500">
              Cannot be changed after the first transaction is recorded.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              Legal Structure
            </label>
            <select
              value={form.legal_structure}
              onChange={(e) =>
                setForm((f) => ({ ...f, legal_structure: e.target.value }))
              }
              className="input-field"
            >
              <option value="">— None —</option>
              {LEGAL_STRUCTURES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              NAICS Codes
            </label>
            <input
              value={form.naics_codes}
              onChange={(e) =>
                setForm((f) => ({ ...f, naics_codes: e.target.value }))
              }
              placeholder="Comma-separated codes"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              Set-Aside Status
            </label>
            <select
              value={form.set_aside_status}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  set_aside_status: e.target.value as SetAsideType,
                }))
              }
              className="input-field"
            >
              {SET_ASIDES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.govcon_eligible}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    govcon_eligible: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-teal-600 focus:ring-teal-500"
              />
              <span className="text-sm font-medium text-gray-400">
                GovCon Eligible
              </span>
            </label>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Business Unit"}
          </button>
          <Link
            to={`/org/divisions/${divisionId}`}
            className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
