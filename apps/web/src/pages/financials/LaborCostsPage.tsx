import { useEffect, useState, useMemo, useCallback } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  IcsPool,
  RateType,
  PayPeriodType,
  LaborCategory,
} from "@/types/database";

/* ── Constants ── */

const STANDARD_HOURS = 2080;

const PAY_PERIODS: {
  type: PayPeriodType;
  label: string;
  periodsPerYear: number;
  hoursPerPeriod: number;
}[] = [
  { type: "Weekly", label: "Weekly", periodsPerYear: 52, hoursPerPeriod: 40 },
  {
    type: "Bi_Weekly",
    label: "Bi-Weekly",
    periodsPerYear: 26,
    hoursPerPeriod: 80,
  },
  {
    type: "Semi_Monthly",
    label: "Semi-Monthly",
    periodsPerYear: 24,
    hoursPerPeriod: 86.67,
  },
  {
    type: "Monthly",
    label: "Monthly",
    periodsPerYear: 12,
    hoursPerPeriod: 173.33,
  },
];

const DEFAULT_RATES = { fringe: 0.35, oh: 0.45, ga: 0.1 };

/* ── Helpers ── */

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function usd0(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function pct(v: number): string {
  return `${(v * 100).toFixed(2)}%`;
}

/* ── Data shapes ── */

interface PersonRow {
  person_id: string;
  first_name: string;
  last_name: string;
  salary: number | null;
  role: {
    lcat_id: string | null;
    department: { unit_id: string; name: string };
  } | null;
}

interface BUOption {
  unit_id: string;
  name: string;
}

/* ══════════════════════════════════════════════
   Main Page
   ══════════════════════════════════════════════ */

export default function LaborCostsPage() {
  /* ── shared state ── */
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [pools, setPools] = useState<IcsPool[]>([]);
  const [lcats, setLcats] = useState<LaborCategory[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [loading, setLoading] = useState(true);

  /* ── individual employee selectors ── */
  const [selectedPerson, setSelectedPerson] = useState("");
  const [payPeriod, setPayPeriod] = useState<PayPeriodType>("Semi_Monthly");
  const [selectedYear, setSelectedYear] = useState(
    String(new Date().getFullYear())
  );

  /* ── team summary selectors ── */
  const [teamUnit, setTeamUnit] = useState("");

  /* ── what-if overrides ── */
  const [whatIf, setWhatIf] = useState(false);
  const [wiFringe, setWiFringe] = useState(DEFAULT_RATES.fringe);
  const [wiOh, setWiOh] = useState(DEFAULT_RATES.oh);
  const [wiGa, setWiGa] = useState(DEFAULT_RATES.ga);

  /* ── active section ── */
  const [section, setSection] = useState<
    "employee" | "team"
  >("employee");

  /* ── load data ── */
  useEffect(() => {
    async function load() {
      const [pplRes, poolRes, lcatRes, unitRes] = await Promise.all([
        supabase
          .from("person")
          .select(
            "person_id, first_name, last_name, salary, role:role!role_id(lcat_id, department:department!department_id(unit_id, name))"
          )
          .eq("is_deleted", false)
          .eq("status", "Active")
          .order("last_name"),
        supabase
          .from("ics_pool")
          .select("*")
          .order("fiscal_year", { ascending: false }),
        supabase.from("labor_category").select("*").order("title"),
        supabase
          .from("business_unit")
          .select("unit_id, name")
          .eq("is_deleted", false)
          .order("name"),
      ]);
      if (pplRes.data) setPeople(pplRes.data as unknown as PersonRow[]);
      if (poolRes.data) setPools(poolRes.data as IcsPool[]);
      if (lcatRes.data) setLcats(lcatRes.data as LaborCategory[]);
      if (unitRes.data) setUnits(unitRes.data);
      setLoading(false);
    }
    load();
  }, []);

  /* ── derived ── */
  const years = useMemo(
    () => [...new Set(pools.map((p) => p.fiscal_year))].sort((a, b) => b - a),
    [pools]
  );

  const ppConfig = PAY_PERIODS.find((p) => p.type === payPeriod)!;

  /** Get pool rate for a unit/year/type; returns null if not found */
  const getPoolRate = useCallback(
    (unitId: string | null, poolType: RateType): number | null => {
      if (!unitId) return null;
      const pool = pools.find(
        (p) =>
          p.unit_id === unitId &&
          p.fiscal_year === Number(selectedYear) &&
          p.pool_type === poolType
      );
      return pool?.provisional_rate ?? null;
    },
    [pools, selectedYear]
  );

  /** Get effective rates (what-if overrides or actual pool rates) */
  function getEffectiveRates(unitId: string | null) {
    if (whatIf) {
      return { fringe: wiFringe, oh: wiOh, ga: wiGa };
    }
    return {
      fringe: getPoolRate(unitId, "Fringe") ?? DEFAULT_RATES.fringe,
      oh: getPoolRate(unitId, "Overhead") ?? DEFAULT_RATES.oh,
      ga: getPoolRate(unitId, "G_and_A") ?? DEFAULT_RATES.ga,
    };
  }

  /** Has actual pool rates? */
  function hasActualRates(unitId: string | null) {
    return (
      getPoolRate(unitId, "Fringe") != null ||
      getPoolRate(unitId, "Overhead") != null ||
      getPoolRate(unitId, "G_and_A") != null
    );
  }

  /** Get LCAT bill rate midpoint for a person */
  function getBillRate(person: PersonRow): number | null {
    const lcatId = person.role?.lcat_id;
    if (!lcatId) return null;
    const lcat = lcats.find((l) => l.lcat_id === lcatId);
    if (!lcat) return null;
    if (lcat.bill_rate_low != null && lcat.bill_rate_high != null) {
      return (lcat.bill_rate_low + lcat.bill_rate_high) / 2;
    }
    return lcat.bill_rate_high ?? lcat.bill_rate_low ?? null;
  }

  /** Get LCAT for a person */
  function getLcat(person: PersonRow): LaborCategory | null {
    const lcatId = person.role?.lcat_id;
    if (!lcatId) return null;
    return lcats.find((l) => l.lcat_id === lcatId) ?? null;
  }

  /** Calculate loaded hourly rate */
  function calcLoaded(salary: number, unitId: string | null): number {
    const rates = getEffectiveRates(unitId);
    const base = salary / STANDARD_HOURS;
    return base * (1 + rates.fringe) * (1 + rates.oh) * (1 + rates.ga);
  }

  /** Margin calc */
  function calcMargin(
    billRate: number | null,
    loadedHourly: number
  ): number | null {
    if (billRate == null || billRate <= 0) return null;
    return ((billRate - loadedHourly) / billRate) * 100;
  }

  function marginColor(margin: number | null): string {
    if (margin == null) return "text-gray-500";
    if (margin >= 20) return "text-emerald-400";
    if (margin >= 10) return "text-amber-400";
    return "text-red-400";
  }

  /* ── selected person data ── */
  const person = people.find((p) => p.person_id === selectedPerson);
  const salary = person?.salary ?? null;
  const unitId = person?.role?.department?.unit_id ?? null;
  const rates = getEffectiveRates(unitId);
  const usingDefaults = !whatIf && !hasActualRates(unitId);

  const baseHourly = salary != null ? salary / STANDARD_HOURS : null;
  const fringeDollar =
    baseHourly != null ? baseHourly * rates.fringe : null;
  const afterFringe =
    baseHourly != null ? baseHourly * (1 + rates.fringe) : null;
  const ohDollar = afterFringe != null ? afterFringe * rates.oh : null;
  const afterOh =
    afterFringe != null ? afterFringe * (1 + rates.oh) : null;
  const gaDollar = afterOh != null ? afterOh * rates.ga : null;
  const loadedHourly =
    afterOh != null ? afterOh * (1 + rates.ga) : null;

  const periodGross =
    salary != null ? salary / ppConfig.periodsPerYear : null;

  const billRate = person ? getBillRate(person) : null;
  const margin =
    loadedHourly != null ? calcMargin(billRate, loadedHourly) : null;
  const lcat = person ? getLcat(person) : null;

  /* ── team data ── */
  const teamPeople = useMemo(() => {
    if (!teamUnit) return [];
    return people.filter(
      (p) =>
        p.role?.department?.unit_id === teamUnit && p.salary != null
    );
  }, [people, teamUnit]);

  const teamRows = useMemo(() => {
    return teamPeople.map((p) => {
      const s = p.salary!;
      const uid = p.role?.department?.unit_id ?? null;
      const hourly = s / STANDARD_HOURS;
      const loaded = calcLoaded(s, uid);
      const br = getBillRate(p);
      const m = calcMargin(br, loaded);
      return {
        person: p,
        salary: s,
        hourly,
        loaded,
        billRate: br,
        margin: m,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamPeople, whatIf, wiFringe, wiOh, wiGa, selectedYear, pools, lcats]);

  const teamTotalSalary = teamRows.reduce((s, r) => s + r.salary, 0);
  const teamAvgMargin =
    teamRows.filter((r) => r.margin != null).length > 0
      ? teamRows.reduce((s, r) => s + (r.margin ?? 0), 0) /
        teamRows.filter((r) => r.margin != null).length
      : null;

  /* ── CSV export ── */
  function exportCsv() {
    const header =
      "Name,Salary,Hourly Rate,Loaded Rate,Bill Rate,Margin %\n";
    const rows = teamRows
      .map((r) =>
        [
          `"${r.person.first_name} ${r.person.last_name}"`,
          r.salary.toFixed(2),
          r.hourly.toFixed(2),
          r.loaded.toFixed(2),
          r.billRate != null ? r.billRate.toFixed(2) : "",
          r.margin != null ? r.margin.toFixed(1) : "",
        ].join(",")
      )
      .join("\n");
    const totalsRow = [
      '"TOTALS"',
      teamTotalSalary.toFixed(2),
      "",
      "",
      "",
      teamAvgMargin != null ? teamAvgMargin.toFixed(1) : "",
    ].join(",");
    const csv = header + rows + "\n" + totalsRow;
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "labor-costs.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  /* ── reset what-if ── */
  function resetWhatIf() {
    const actualFringe = getPoolRate(unitId ?? (teamUnit || null), "Fringe");
    const actualOh = getPoolRate(unitId ?? (teamUnit || null), "Overhead");
    const actualGa = getPoolRate(unitId ?? (teamUnit || null), "G_and_A");
    setWiFringe(actualFringe ?? DEFAULT_RATES.fringe);
    setWiOh(actualOh ?? DEFAULT_RATES.oh);
    setWiGa(actualGa ?? DEFAULT_RATES.ga);
    setWhatIf(false);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/financials"
            className="text-gray-500 hover:text-gray-300 text-sm"
          >
            Financials
          </Link>
          <span className="text-gray-600">/</span>
          <h1 className="text-2xl font-bold text-white">
            Labor Cost Calculator
          </h1>
        </div>
      </div>

      {/* Section toggle + fiscal year + what-if */}
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex gap-1 rounded-lg bg-gray-900 p-1">
          <button
            onClick={() => setSection("employee")}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              section === "employee"
                ? "bg-gray-800 text-teal-400"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Employee Cost
          </button>
          <button
            onClick={() => setSection("team")}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              section === "team"
                ? "bg-gray-800 text-teal-400"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            Team Summary
          </button>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-400">
            Fiscal Year (rates)
          </label>
          <select
            className="input-field w-auto"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
          >
            {years.length > 0 ? (
              years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))
            ) : (
              <option value={new Date().getFullYear()}>
                {new Date().getFullYear()}
              </option>
            )}
          </select>
        </div>

        {/* What-If toggle */}
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => {
              if (!whatIf) {
                const refUnit = unitId ?? (teamUnit || null);
                setWiFringe(
                  getPoolRate(refUnit, "Fringe") ?? DEFAULT_RATES.fringe
                );
                setWiOh(
                  getPoolRate(refUnit, "Overhead") ?? DEFAULT_RATES.oh
                );
                setWiGa(
                  getPoolRate(refUnit, "G_and_A") ?? DEFAULT_RATES.ga
                );
              }
              setWhatIf(!whatIf);
            }}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              whatIf
                ? "bg-purple-700 text-white"
                : "border border-gray-700 text-gray-300 hover:bg-gray-800"
            }`}
          >
            {whatIf ? "What-If Active" : "What-If Mode"}
          </button>
          {whatIf && (
            <button
              onClick={resetWhatIf}
              className="rounded-md border border-gray-700 px-3 py-2 text-xs font-medium text-gray-400 hover:text-white"
            >
              Reset to Actual
            </button>
          )}
        </div>
      </div>

      {/* What-If Sliders */}
      {whatIf && (
        <div className="rounded-lg border border-purple-800/60 bg-purple-950/30 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-purple-300">
            What-If Rate Adjustments
          </h3>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            <RateSlider
              label="Fringe"
              value={wiFringe}
              onChange={setWiFringe}
            />
            <RateSlider
              label="Overhead"
              value={wiOh}
              onChange={setWiOh}
            />
            <RateSlider label="G&A" value={wiGa} onChange={setWiGa} />
          </div>
          <p className="text-xs text-gray-500">
            Wrap multiplier:{" "}
            <span className="text-purple-300">
              {((1 + wiFringe) * (1 + wiOh) * (1 + wiGa)).toFixed(4)}x
            </span>
          </p>
        </div>
      )}

      {/* ── Employee Cost Section ── */}
      {section === "employee" && (
        <div className="space-y-6">
          {/* Selectors */}
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Employee
              </label>
              <select
                className="input-field w-auto min-w-[260px]"
                value={selectedPerson}
                onChange={(e) => setSelectedPerson(e.target.value)}
              >
                <option value="">Select person...</option>
                {people.map((p) => (
                  <option key={p.person_id} value={p.person_id}>
                    {p.first_name} {p.last_name}
                    {p.role?.department?.name
                      ? ` — ${p.role.department.name}`
                      : ""}
                    {p.salary != null ? ` (${usd0(p.salary)})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Pay Period
              </label>
              <select
                className="input-field w-auto"
                value={payPeriod}
                onChange={(e) =>
                  setPayPeriod(e.target.value as PayPeriodType)
                }
              >
                {PAY_PERIODS.map((pp) => (
                  <option key={pp.type} value={pp.type}>
                    {pp.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {person && salary != null && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* ── CARD 1: Employee Cost Card ── */}
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-4">
                <h3 className="text-sm font-semibold text-white">
                  Employee Cost Card
                </h3>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-gray-800">
                    <TRow
                      label="Annual Salary"
                      value={usd0(salary)}
                    />
                    <TRow
                      label="Pay Period Type"
                      value={ppConfig.label}
                    />
                    <TRow
                      label="Periods / Year"
                      value={String(ppConfig.periodsPerYear)}
                    />
                    <TRow
                      label="Hours / Period"
                      value={String(ppConfig.hoursPerPeriod)}
                    />
                    <TRow
                      label="Annual Hours"
                      value={String(STANDARD_HOURS)}
                    />
                    <TRow
                      label="Effective Hourly Rate"
                      value={`${usd(baseHourly)}/hr`}
                      highlight
                    />
                    <TRow
                      label="Period Gross Pay"
                      value={usd(periodGross)}
                      highlight
                    />
                  </tbody>
                </table>
              </div>

              {/* ── CARD 2: Wrap Rate Breakdown ── */}
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    Wrap Rate Breakdown
                  </h3>
                  {usingDefaults && (
                    <span className="rounded-full bg-amber-900/50 px-2 py-0.5 text-xs font-medium text-amber-300">
                      Default Rates
                    </span>
                  )}
                  {whatIf && (
                    <span className="rounded-full bg-purple-900/50 px-2 py-0.5 text-xs font-medium text-purple-300">
                      What-If
                    </span>
                  )}
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800">
                      <th className="py-2 text-left font-medium text-gray-400">
                        Component
                      </th>
                      <th className="py-2 text-right font-medium text-gray-400">
                        Rate
                      </th>
                      <th className="py-2 text-right font-medium text-gray-400">
                        $/hr
                      </th>
                      <th className="py-2 text-right font-medium text-gray-400">
                        Subtotal
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    <tr>
                      <td className="py-2.5 text-gray-300">Base Hourly</td>
                      <td className="py-2.5 text-right text-gray-500">—</td>
                      <td className="py-2.5 text-right text-white">
                        {usd(baseHourly)}
                      </td>
                      <td className="py-2.5 text-right text-white">
                        {usd(baseHourly)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-gray-300">+ Fringe</td>
                      <td className="py-2.5 text-right text-gray-400">
                        {pct(rates.fringe)}
                      </td>
                      <td className="py-2.5 text-right text-gray-300">
                        {usd(fringeDollar)}
                      </td>
                      <td className="py-2.5 text-right text-white">
                        {usd(afterFringe)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-gray-300">+ Overhead</td>
                      <td className="py-2.5 text-right text-gray-400">
                        {pct(rates.oh)}
                      </td>
                      <td className="py-2.5 text-right text-gray-300">
                        {usd(ohDollar)}
                      </td>
                      <td className="py-2.5 text-right text-white">
                        {usd(afterOh)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-gray-300">+ G&A</td>
                      <td className="py-2.5 text-right text-gray-400">
                        {pct(rates.ga)}
                      </td>
                      <td className="py-2.5 text-right text-gray-300">
                        {usd(gaDollar)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-teal-400">
                        {usd(loadedHourly)}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div className="border-t border-gray-800 pt-3 flex items-center justify-between">
                  <span className="text-xs text-gray-500">
                    Fully Loaded Rate
                  </span>
                  <span className="text-lg font-bold text-teal-400">
                    {loadedHourly != null
                      ? `${usd(loadedHourly)}/hr`
                      : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-gray-500">
                  <span>Loaded Annual</span>
                  <span className="text-white font-medium">
                    {loadedHourly != null
                      ? usd0(loadedHourly * STANDARD_HOURS)
                      : "—"}
                  </span>
                </div>
              </div>

              {/* ── CARD 3: Cost Comparison ── */}
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-4 lg:col-span-2">
                <h3 className="text-sm font-semibold text-white">
                  Cost Comparison
                </h3>
                {lcat ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                    <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
                      <p className="text-xs text-gray-500">Labor Category</p>
                      <p className="mt-1 text-sm font-medium text-white">
                        {lcat.title}
                      </p>
                      {lcat.bill_rate_low != null &&
                        lcat.bill_rate_high != null && (
                          <p className="mt-0.5 text-xs text-gray-500">
                            Range: {usd(lcat.bill_rate_low)} –{" "}
                            {usd(lcat.bill_rate_high)}
                          </p>
                        )}
                    </div>
                    <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
                      <p className="text-xs text-gray-500">
                        Bill Rate (midpoint)
                      </p>
                      <p className="mt-1 text-lg font-bold text-white">
                        {billRate != null ? `${usd(billRate)}/hr` : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
                      <p className="text-xs text-gray-500">Loaded Cost</p>
                      <p className="mt-1 text-lg font-bold text-teal-400">
                        {loadedHourly != null
                          ? `${usd(loadedHourly)}/hr`
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
                      <p className="text-xs text-gray-500">Margin</p>
                      <p
                        className={`mt-1 text-lg font-bold ${marginColor(margin)}`}
                      >
                        {margin != null ? `${margin.toFixed(1)}%` : "N/A"}
                      </p>
                      {margin != null && (
                        <p className="mt-0.5 text-xs text-gray-500">
                          {margin >= 20
                            ? "Healthy"
                            : margin >= 10
                              ? "Moderate"
                              : "Low margin"}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-gray-500">
                    No labor category assigned to this employee's role. Assign
                    an LCAT to see bill rate comparison.
                  </div>
                )}
              </div>
            </div>
          )}

          {person && salary == null && (
            <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
              No salary on record for {person.first_name}{" "}
              {person.last_name}.
            </div>
          )}

          {!person && (
            <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
              Select an employee to see their fully-burdened labor costs.
            </div>
          )}
        </div>
      )}

      {/* ── Team Cost Summary Section ── */}
      {section === "team" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Business Unit
              </label>
              <select
                className="input-field w-auto min-w-[240px]"
                value={teamUnit}
                onChange={(e) => setTeamUnit(e.target.value)}
              >
                <option value="">Select business unit...</option>
                {units.map((u) => (
                  <option key={u.unit_id} value={u.unit_id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            {teamUnit && teamRows.length > 0 && (
              <button
                onClick={exportCsv}
                className="rounded-md border border-gray-700 px-4 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white"
              >
                Export CSV
              </button>
            )}
          </div>

          {/* Summary Cards */}
          {teamUnit && teamRows.length > 0 && (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <MetricCard
                  label="Employees"
                  value={String(teamRows.length)}
                />
                <MetricCard
                  label="Total Annual Salary"
                  value={usd0(teamTotalSalary)}
                />
                <MetricCard
                  label="Total Loaded Cost"
                  value={usd0(
                    teamRows.reduce(
                      (s, r) => s + r.loaded * STANDARD_HOURS,
                      0
                    )
                  )}
                />
                <MetricCard
                  label="Avg Margin"
                  value={
                    teamAvgMargin != null
                      ? `${teamAvgMargin.toFixed(1)}%`
                      : "N/A"
                  }
                  color={marginColor(teamAvgMargin)}
                />
              </div>

              <div className="overflow-x-auto rounded-lg border border-gray-800">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-800 bg-gray-900/50">
                    <tr>
                      <th className="px-4 py-3 font-medium text-gray-400">
                        Name
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        Salary
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        Hourly Rate
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        Loaded Rate
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        Bill Rate
                      </th>
                      <th className="px-4 py-3 font-medium text-gray-400 text-right">
                        Margin
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {teamRows.map((r) => (
                      <tr
                        key={r.person.person_id}
                        className="bg-gray-900 transition-colors hover:bg-gray-800/60"
                      >
                        <td className="px-4 py-3 text-white">
                          {r.person.first_name} {r.person.last_name}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-300">
                          {usd0(r.salary)}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-300">
                          {usd(r.hourly)}
                        </td>
                        <td className="px-4 py-3 text-right text-teal-400">
                          {usd(r.loaded)}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-300">
                          {r.billRate != null ? usd(r.billRate) : "—"}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-medium ${marginColor(r.margin)}`}
                        >
                          {r.margin != null
                            ? `${r.margin.toFixed(1)}%`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                    {/* Totals row */}
                    <tr className="border-t-2 border-gray-700 bg-gray-950">
                      <td className="px-4 py-3 font-semibold text-white">
                        Totals ({teamRows.length})
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-white">
                        {usd0(teamTotalSalary)}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-500">
                        —
                      </td>
                      <td className="px-4 py-3 text-right text-gray-500">
                        —
                      </td>
                      <td className="px-4 py-3 text-right text-gray-500">
                        —
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold ${marginColor(teamAvgMargin)}`}
                      >
                        {teamAvgMargin != null
                          ? `${teamAvgMargin.toFixed(1)}% avg`
                          : "—"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {teamUnit && teamRows.length === 0 && (
            <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
              No active employees with salary in this business unit.
            </div>
          )}

          {!teamUnit && (
            <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
              Select a business unit to see the team cost summary.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Shared components ── */

function TRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <tr>
      <td className="py-2.5 text-gray-400">{label}</td>
      <td
        className={`py-2.5 text-right ${highlight ? "font-medium text-teal-400" : "text-white"}`}
      >
        {value}
      </td>
    </tr>
  );
}

function MetricCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${color ?? "text-white"}`}>
        {value}
      </p>
    </div>
  );
}

function RateSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-medium text-gray-400">{label}</label>
        <span className="text-sm font-medium text-purple-300">
          {(value * 100).toFixed(1)}%
        </span>
      </div>
      <input
        type="range"
        min="0"
        max="100"
        step="0.5"
        value={value * 100}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="w-full accent-purple-500"
      />
      <div className="flex justify-between text-[10px] text-gray-600">
        <span>0%</span>
        <span>50%</span>
        <span>100%</span>
      </div>
    </div>
  );
}
