import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  BusinessUnit,
  BusinessMode,
  LegalStructure,
  SetAsideType,
  UnitStatus,
  Division,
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
const STATUSES: UnitStatus[] = ["Active", "Dormant", "Dissolved", "Pending"];

export default function BusinessUnitDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [unit, setUnit] = useState<BusinessUnit | null>(null);
  const [division, setDivision] = useState<Division | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<BusinessUnit>>({});

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    const unitRes = await supabase
      .from("business_unit")
      .select("*")
      .eq("unit_id", id!)
      .single();

    if (unitRes.data) {
      setUnit(unitRes.data);
      setForm(unitRes.data);

      const divRes = await supabase
        .from("division")
        .select("*")
        .eq("division_id", unitRes.data.division_id)
        .single();
      if (divRes.data) setDivision(divRes.data);
    }
    setLoading(false);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!unit) return;
    setSaving(true);
    setError(null);

    const { error: err } = await supabase
      .from("business_unit")
      .update({
        name: form.name,
        dba_name: form.dba_name || null,
        legal_structure: form.legal_structure || null,
        mode: unit.mode_locked ? unit.mode : form.mode,
        naics_codes: form.naics_codes || null,
        set_aside_status: form.set_aside_status || null,
        govcon_eligible: form.govcon_eligible,
        status: form.status,
      })
      .eq("unit_id", unit.unit_id);

    if (err) {
      setError(err.message);
    } else {
      await loadData();
      setEditing(false);
    }
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  if (!unit) {
    return (
      <p className="py-20 text-center text-gray-500">Business unit not found.</p>
    );
  }

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/org" className="hover:text-gray-300">
          Organization
        </Link>
        <span>/</span>
        {division && (
          <>
            <Link
              to={`/org/divisions/${division.division_id}`}
              className="hover:text-gray-300"
            >
              {division.name}
            </Link>
            <span>/</span>
          </>
        )}
        <span className="text-gray-300">{unit.name}</span>
      </div>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">{unit.name}</h1>
          {unit.dba_name && (
            <p className="mt-1 text-sm text-gray-400">{unit.dba_name}</p>
          )}
        </div>
        {!editing && (
          <button
            onClick={() => setEditing(true)}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200"
          >
            Edit
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="space-y-6">
          {error && (
            <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-4">
            <Field label="Name">
              <input
                required
                value={form.name ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="input-field"
              />
            </Field>

            <Field label="DBA Name">
              <input
                value={form.dba_name ?? ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, dba_name: e.target.value }))
                }
                className="input-field"
              />
            </Field>

            <Field label="Mode">
              {unit.mode_locked ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-300">{unit.mode}</span>
                  <span className="rounded bg-yellow-900/50 px-2 py-0.5 text-xs text-yellow-300">
                    Locked
                  </span>
                </div>
              ) : (
                <select
                  value={form.mode ?? "Commercial"}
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
              )}
            </Field>

            <Field label="Legal Structure">
              <select
                value={form.legal_structure ?? ""}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    legal_structure: (e.target.value || null) as LegalStructure | null,
                  }))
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
            </Field>

            <Field label="NAICS Codes">
              <input
                value={form.naics_codes ?? ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, naics_codes: e.target.value }))
                }
                placeholder="Comma-separated codes"
                className="input-field"
              />
            </Field>

            <Field label="Set-Aside Status">
              <select
                value={form.set_aside_status ?? "None"}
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
            </Field>

            <Field label="GovCon Eligible">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.govcon_eligible ?? false}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      govcon_eligible: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-teal-600 focus:ring-teal-500"
                />
                <span className="text-sm text-gray-300">Yes</span>
              </label>
            </Field>

            <Field label="Status">
              <select
                value={form.status ?? "Active"}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as UnitStatus,
                  }))
                }
                className="input-field"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
            <button
              type="button"
              onClick={() => {
                setForm(unit);
                setEditing(false);
              }}
              className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
            <Detail label="Mode">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  unit.mode === "GovCon"
                    ? "bg-teal-900/50 text-teal-300"
                    : "bg-purple-900/50 text-purple-300"
                }`}
              >
                {unit.mode}
                {unit.mode_locked && " (locked)"}
              </span>
            </Detail>
            <Detail label="Status">
              <span className="text-sm text-gray-300">{unit.status}</span>
            </Detail>
            <Detail label="Legal Structure">
              <span className="text-sm text-gray-300">
                {unit.legal_structure?.replace(/_/g, " ") ?? "—"}
              </span>
            </Detail>
            <Detail label="NAICS Codes">
              <span className="text-sm text-gray-300">
                {unit.naics_codes || "—"}
              </span>
            </Detail>
            <Detail label="Set-Aside">
              <span className="text-sm text-gray-300">
                {unit.set_aside_status ?? "—"}
              </span>
            </Detail>
            <Detail label="GovCon Eligible">
              <span className="text-sm text-gray-300">
                {unit.govcon_eligible ? "Yes" : "No"}
              </span>
            </Detail>
          </div>
        </div>
      )}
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
      <label className="block text-sm font-medium text-gray-400 mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}
