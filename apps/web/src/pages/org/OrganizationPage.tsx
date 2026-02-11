import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  HoldingCompany,
  DivisionWithUnits,
  BusinessMode,
} from "@/types/database";

const DIVISION_COLORS: Record<string, string> = {
  Professional_Services: "bg-teal-500",
  Creative: "bg-purple-500",
  Digital: "bg-blue-500",
  Commerce: "bg-amber-500",
  Experiences: "bg-rose-500",
  Media: "bg-indigo-500",
};

function ModeBadge({ mode }: { mode: BusinessMode }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        mode === "GovCon"
          ? "bg-teal-900/50 text-teal-300"
          : "bg-purple-900/50 text-purple-300"
      }`}
    >
      {mode}
    </span>
  );
}

export default function OrganizationPage() {
  const [holding, setHolding] = useState<HoldingCompany | null>(null);
  const [divisions, setDivisions] = useState<DivisionWithUnits[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({ name: "", legal_name: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const [holdingRes, divisionRes] = await Promise.all([
      supabase.from("holding_company").select("*").limit(1).single(),
      supabase
        .from("division")
        .select("*, business_unit(count)")
        .eq("is_active", true)
        .order("name"),
    ]);

    if (holdingRes.data) {
      setHolding(holdingRes.data);
      setFormData({
        name: holdingRes.data.name,
        legal_name: holdingRes.data.legal_name,
      });
    }
    if (divisionRes.data) {
      setDivisions(divisionRes.data as DivisionWithUnits[]);
    }
    setLoading(false);
  }

  async function saveHolding() {
    if (!holding) return;
    setSaving(true);
    await supabase
      .from("holding_company")
      .update({
        name: formData.name,
        legal_name: formData.legal_name,
        updated_at: new Date().toISOString(),
      })
      .eq("holding_id", holding.holding_id);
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

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-white">Organization</h1>

      {/* Holding Company Card */}
      {holding && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                Holding Company
              </p>
              {editing ? (
                <div className="mt-2 space-y-3">
                  <input
                    value={formData.name}
                    onChange={(e) =>
                      setFormData((f) => ({ ...f, name: e.target.value }))
                    }
                    className="block w-full max-w-md rounded-md border border-gray-700 bg-gray-800 px-3 py-2 text-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 focus:outline-none"
                    placeholder="Name"
                  />
                  <input
                    value={formData.legal_name}
                    onChange={(e) =>
                      setFormData((f) => ({
                        ...f,
                        legal_name: e.target.value,
                      }))
                    }
                    className="block w-full max-w-md rounded-md border border-gray-700 bg-gray-800 px-3 py-2 text-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 focus:outline-none"
                    placeholder="Legal name"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={saveHolding}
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
                <>
                  <h2 className="mt-1 text-xl font-semibold text-white">
                    {holding.name}
                  </h2>
                  <p className="text-sm text-gray-400">{holding.legal_name}</p>
                </>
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
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Detail label="Default Mode" value={holding.default_mode} />
            <Detail
              label="Fiscal Year"
              value={holding.fiscal_year_type}
            />
            <Detail label="Currency" value={holding.default_currency} />
            <Detail
              label="Accounting"
              value={holding.accounting_basis}
            />
          </div>
        </div>
      )}

      {/* Divisions */}
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Divisions</h2>
          <Link
            to="/org/divisions/new"
            className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-500"
          >
            New Division
          </Link>
        </div>
        <div className="mt-4 space-y-3">
          {divisions.map((div) => {
            const unitCount = div.business_unit[0]?.count ?? 0;
            const mode: BusinessMode =
              div.govcon_mode_override === "ON"
                ? "GovCon"
                : div.govcon_mode_override === "OFF"
                  ? "Commercial"
                  : (holding?.default_mode ?? "Commercial");

            return (
              <Link
                key={div.division_id}
                to={`/org/divisions/${div.division_id}`}
                className="flex items-center justify-between rounded-lg border border-gray-800 bg-gray-900 p-4 transition-colors hover:border-gray-700"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`h-3 w-3 rounded-full ${DIVISION_COLORS[div.type] ?? "bg-gray-500"}`}
                  />
                  <div>
                    <p className="font-medium text-white">{div.name}</p>
                    <p className="text-sm text-gray-500">
                      {div.type.replace(/_/g, " ")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <ModeBadge mode={mode} />
                  <span className="text-sm text-gray-400">
                    {unitCount} unit{unitCount !== 1 ? "s" : ""}
                  </span>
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
            );
          })}
          {divisions.length === 0 && (
            <p className="py-8 text-center text-sm text-gray-500">
              No divisions yet.{" "}
              <Link
                to="/org/divisions/new"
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

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-0.5 text-sm text-gray-300">{value}</p>
    </div>
  );
}
