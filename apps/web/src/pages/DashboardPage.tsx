import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { HoldingCompany, DivisionWithUnits } from "@/types/database";

const DIVISION_COLORS: Record<string, string> = {
  Professional_Services: "bg-teal-500",
  Creative: "bg-purple-500",
  Digital: "bg-blue-500",
  Commerce: "bg-amber-500",
  Experiences: "bg-rose-500",
  Media: "bg-indigo-500",
};

export default function DashboardPage() {
  const [holding, setHolding] = useState<HoldingCompany | null>(null);
  const [divisions, setDivisions] = useState<DivisionWithUnits[]>([]);
  const [totalUnits, setTotalUnits] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [holdingRes, divisionRes] = await Promise.all([
        supabase.from("holding_company").select("*").limit(1).single(),
        supabase
          .from("division")
          .select("*, business_unit(count)")
          .eq("is_active", true)
          .order("name"),
      ]);

      if (holdingRes.data) setHolding(holdingRes.data);
      if (divisionRes.data) {
        const divs = divisionRes.data as DivisionWithUnits[];
        setDivisions(divs);
        setTotalUnits(
          divs.reduce((sum, d) => sum + (d.business_unit[0]?.count ?? 0), 0)
        );
      }
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  const metrics = [
    { label: "Divisions", value: String(divisions.length) },
    { label: "Business Units", value: String(totalUnits) },
    { label: "Active Contracts", value: "—" },
    { label: "Monthly Revenue", value: "—" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-400">
          {holding?.name ?? "Organization"} overview
        </p>
      </div>

      {/* Metrics cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="rounded-lg border border-gray-800 bg-gray-900 p-5"
          >
            <p className="text-sm font-medium text-gray-400">{metric.label}</p>
            <p className="mt-2 text-3xl font-semibold text-white">
              {metric.value}
            </p>
          </div>
        ))}
      </div>

      {/* Divisions overview */}
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Divisions</h2>
          <Link
            to="/org"
            className="text-sm font-medium text-teal-400 hover:text-teal-300"
          >
            View all &rarr;
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {divisions.map((div) => {
            const unitCount = div.business_unit[0]?.count ?? 0;
            const mode =
              div.govcon_mode_override === "ON"
                ? "GovCon"
                : div.govcon_mode_override === "OFF"
                  ? "Commercial"
                  : (holding?.default_mode ?? "Commercial");

            return (
              <Link
                key={div.division_id}
                to={`/org/divisions/${div.division_id}`}
                className="rounded-lg border border-gray-800 bg-gray-900 p-5 transition-colors hover:border-gray-700"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`h-3 w-3 rounded-full ${DIVISION_COLORS[div.type] ?? "bg-gray-500"}`}
                  />
                  <h3 className="font-medium text-white">{div.name}</h3>
                </div>
                <div className="mt-3 flex items-center gap-4 text-sm text-gray-400">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      mode === "GovCon"
                        ? "bg-teal-900/50 text-teal-300"
                        : "bg-purple-900/50 text-purple-300"
                    }`}
                  >
                    {mode}
                  </span>
                  <span>
                    {unitCount} business unit{unitCount !== 1 ? "s" : ""}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
