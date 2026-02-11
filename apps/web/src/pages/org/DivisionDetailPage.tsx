import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  Division,
  DivisionType,
  BusinessUnit,
  BusinessMode,
} from "@/types/database";

const DIVISION_TYPES: DivisionType[] = [
  "Professional_Services",
  "Creative",
  "Digital",
  "Commerce",
  "Experiences",
  "Media",
];

export default function DivisionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [division, setDivision] = useState<Division | null>(null);
  const [units, setUnits] = useState<BusinessUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    type: "" as DivisionType,
  });

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    const [divRes, unitsRes] = await Promise.all([
      supabase
        .from("division")
        .select("*")
        .eq("division_id", id!)
        .single(),
      supabase
        .from("business_unit")
        .select("*")
        .eq("division_id", id!)
        .eq("is_deleted", false)
        .order("name"),
    ]);

    if (divRes.data) {
      setDivision(divRes.data);
      setFormData({ name: divRes.data.name, type: divRes.data.type });
    }
    if (unitsRes.data) setUnits(unitsRes.data);
    setLoading(false);
  }

  async function saveDivision() {
    if (!division) return;
    setSaving(true);
    await supabase
      .from("division")
      .update({ name: formData.name, type: formData.type })
      .eq("division_id", division.division_id);
    await loadData();
    setEditing(false);
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  if (!division) {
    return <p className="py-20 text-center text-gray-500">Division not found.</p>;
  }

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/org" className="hover:text-gray-300">
          Organization
        </Link>
        <span>/</span>
        <span className="text-gray-300">{division.name}</span>
      </div>

      {/* Division Info */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
        <div className="flex items-start justify-between">
          {editing ? (
            <div className="space-y-3">
              <input
                value={formData.name}
                onChange={(e) =>
                  setFormData((f) => ({ ...f, name: e.target.value }))
                }
                className="block w-full max-w-md rounded-md border border-gray-700 bg-gray-800 px-3 py-2 text-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 focus:outline-none"
              />
              <select
                value={formData.type}
                onChange={(e) =>
                  setFormData((f) => ({
                    ...f,
                    type: e.target.value as DivisionType,
                  }))
                }
                className="block w-full max-w-md rounded-md border border-gray-700 bg-gray-800 px-3 py-2 text-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 focus:outline-none"
              >
                {DIVISION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <button
                  onClick={saveDivision}
                  disabled={saving}
                  className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
                <button
                  onClick={() => setEditing(false)}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-gray-400 hover:text-gray-200"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div>
              <h1 className="text-2xl font-bold text-white">{division.name}</h1>
              <p className="mt-1 text-sm text-gray-400">
                {division.type.replace(/_/g, " ")} Division
              </p>
            </div>
          )}
          {!editing && (
            <button
              onClick={() => setEditing(true)}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200"
            >
              Edit
            </button>
          )}
        </div>
      </div>

      {/* Business Units */}
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Business Units</h2>
          <Link
            to={`/org/divisions/${division.division_id}/units/new`}
            className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-500"
          >
            New Business Unit
          </Link>
        </div>
        <div className="mt-4 space-y-3">
          {units.map((unit) => (
            <Link
              key={unit.unit_id}
              to={`/org/units/${unit.unit_id}`}
              className="flex items-center justify-between rounded-lg border border-gray-800 bg-gray-900 p-4 transition-colors hover:border-gray-700"
            >
              <div>
                <p className="font-medium text-white">{unit.name}</p>
                {unit.dba_name && (
                  <p className="text-sm text-gray-500">{unit.dba_name}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <ModeBadge mode={unit.mode} locked={unit.mode_locked} />
                <StatusBadge status={unit.status} />
                <svg
                  className="h-5 w-5 text-gray-600"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m8.25 4.5 7.5 7.5-7.5 7.5"
                  />
                </svg>
              </div>
            </Link>
          ))}
          {units.length === 0 && (
            <p className="py-8 text-center text-sm text-gray-500">
              No business units yet.{" "}
              <Link
                to={`/org/divisions/${division.division_id}/units/new`}
                className="text-teal-400 hover:text-teal-300"
              >
                Create one
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ModeBadge({
  mode,
  locked,
}: {
  mode: BusinessMode;
  locked: boolean;
}) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        mode === "GovCon"
          ? "bg-teal-900/50 text-teal-300"
          : "bg-purple-900/50 text-purple-300"
      }`}
      title={locked ? "Mode locked — cannot be changed" : undefined}
    >
      {mode}
      {locked && " (locked)"}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Active: "bg-green-900/50 text-green-300",
    Dormant: "bg-yellow-900/50 text-yellow-300",
    Dissolved: "bg-red-900/50 text-red-300",
    Pending: "bg-gray-800 text-gray-400",
  };
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles[status] ?? styles.Pending}`}
    >
      {status}
    </span>
  );
}
