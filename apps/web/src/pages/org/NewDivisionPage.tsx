import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import type { DivisionType, GovconModeOverride } from "@/types/database";

const DIVISION_TYPES: DivisionType[] = [
  "Professional_Services",
  "Creative",
  "Digital",
  "Commerce",
  "Experiences",
  "Media",
];

export default function NewDivisionPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [type, setType] = useState<DivisionType>("Professional_Services");
  const [modeOverride, setModeOverride] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    // Get the holding company ID
    const { data: holding } = await supabase
      .from("holding_company")
      .select("holding_id")
      .limit(1)
      .single();

    if (!holding) {
      setError("No holding company found. Run the seed data first.");
      setSaving(false);
      return;
    }

    const { data, error: err } = await supabase
      .from("division")
      .insert({
        holding_id: holding.holding_id,
        name,
        type,
        govcon_mode_override: modeOverride
          ? (modeOverride as GovconModeOverride)
          : null,
      })
      .select("division_id")
      .single();

    if (err) {
      setError(err.message);
      setSaving(false);
    } else if (data) {
      navigate(`/org/divisions/${data.division_id}`);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/org" className="hover:text-gray-300">
          Organization
        </Link>
        <span>/</span>
        <span className="text-gray-300">New Division</span>
      </div>

      <h1 className="text-2xl font-bold text-white">New Division</h1>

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
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., VISTAGAN Group"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              Type
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as DivisionType)}
              className="input-field"
            >
              {DIVISION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-400 mb-1">
              GovCon Mode Override
            </label>
            <select
              value={modeOverride}
              onChange={(e) => setModeOverride(e.target.value)}
              className="input-field"
            >
              <option value="">Inherit from Holding Company</option>
              <option value="ON">ON — Force GovCon</option>
              <option value="OFF">OFF — Force Commercial</option>
            </select>
            <p className="mt-1 text-xs text-gray-500">
              Overrides the holding company&apos;s default mode for this
              division.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Division"}
          </button>
          <Link
            to="/org"
            className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
