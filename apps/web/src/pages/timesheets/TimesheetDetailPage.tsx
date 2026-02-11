import { useEffect, useState, useCallback } from "react";
import { useParams, Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { useActivePersonId } from "@/contexts/ImpersonationContext";
import type {
  Timesheet,
  TimeEntry,
  TimesheetStatus,
  LeaveType,
  TimeEntryCostType,
} from "@/types/database";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const STATUS_STYLES: Record<TimesheetStatus, string> = {
  Draft: "bg-gray-700/50 text-gray-300",
  Submitted: "bg-blue-900/50 text-blue-300",
  Certified: "bg-teal-900/50 text-teal-300",
  Approved: "bg-emerald-900/50 text-emerald-300",
  Rejected: "bg-red-900/50 text-red-300",
  Locked: "bg-purple-900/50 text-purple-300",
};

const LEAVE_TYPES: LeaveType[] = [
  "Vacation", "Sick", "Personal", "FMLA", "Bereavement", "Jury_Duty", "Military",
];

const INDIRECT_COST_TYPES: { value: TimeEntryCostType; label: string }[] = [
  { value: "Indirect", label: "Overhead" },
  { value: "B_and_P", label: "B&P" },
  { value: "IR_and_D", label: "IR&D" },
];

/** A charge line groups 7 time_entry rows (one per day) into a single row in the grid. */
interface ChargeLine {
  key: string;
  label: string;
  entryType: string;
  contractId: string | null;
  projectId: string | null;
  leaveType: string | null;
  costType: TimeEntryCostType;
  billable: boolean;
  entries: (TimeEntry | null)[]; // indexed 0=Mon .. 6=Sun
}

function getWeekDates(startStr: string): string[] {
  const dates: string[] = [];
  const d = new Date(startStr + "T00:00:00");
  for (let i = 0; i < 7; i++) {
    const cur = new Date(d);
    cur.setDate(d.getDate() + i);
    dates.push(cur.toISOString().split("T")[0]);
  }
  return dates;
}

function formatDateHeader(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function chargeLineKey(e: TimeEntry): string {
  if (e.contract_id && e.project_id)
    return `billable:${e.contract_id}:${e.project_id}`;
  if (e.entry_type === "Leave") return `leave:${e.leave_type ?? "Vacation"}`;
  return `indirect:${e.cost_type}`;
}

export default function TimesheetDetailPage() {
  const { id } = useParams();
  const { personId } = useActivePersonId();
  const [timesheet, setTimesheet] = useState<Timesheet | null>(null);
  const [lines, setLines] = useState<ChargeLine[]>([]);
  const [weekDates, setWeekDates] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);

  // For "Add Line"
  const [adding, setAdding] = useState(false);
  const [addType, setAddType] = useState<"Billable" | "Indirect" | "Indirect_Project" | "Leave">(
    "Billable"
  );
  const [contracts, setContracts] = useState<
    { contract_id: string; name: string }[]
  >([]);
  const [projects, setProjects] = useState<
    { project_id: string; name: string; contract_id: string | null; project_type: string }[]
  >([]);
  const [indirectProjects, setIndirectProjects] = useState<
    { project_id: string; name: string; project_type: string }[]
  >([]);
  const [selContract, setSelContract] = useState("");
  const [selProject, setSelProject] = useState("");
  const [selIndirectProject, setSelIndirectProject] = useState("");
  const [selLeaveType, setSelLeaveType] = useState<LeaveType>("Vacation");
  const [selCostType, setSelCostType] =
    useState<TimeEntryCostType>("Indirect");

  const isDraft = timesheet?.status === "Draft";

  const loadData = useCallback(async () => {
    const [tsRes, entryRes] = await Promise.all([
      supabase
        .from("timesheet")
        .select("*")
        .eq("timesheet_id", id)
        .single(),
      supabase
        .from("time_entry")
        .select("*")
        .eq("timesheet_id", id)
        .order("date"),
    ]);

    if (tsRes.data) {
      const ts = tsRes.data as Timesheet;
      // Validate ownership: impersonated person must match timesheet owner
      if (personId && ts.person_id !== personId) {
        setUnauthorized(true);
        setLoading(false);
        return;
      }
      setTimesheet(ts);
      const dates = getWeekDates(ts.week_start_date);
      setWeekDates(dates);

      if (entryRes.data) {
        buildLines(entryRes.data as TimeEntry[], dates);
      }
    }
    setLoading(false);
  }, [id, personId]);

  useEffect(() => {
    loadData();
    // Load contracts & projects for add-line selects
    Promise.all([
      supabase
        .from("contract")
        .select("contract_id, name")
        .eq("is_deleted", false)
        .in("status", ["Active", "Awarded"])
        .order("name"),
      supabase
        .from("project")
        .select("project_id, name, contract_id, project_type")
        .not("contract_id", "is", null)
        .eq("status", "Active")
        .order("name"),
      supabase
        .from("project")
        .select("project_id, name, project_type")
        .is("contract_id", null)
        .eq("status", "Active")
        .order("name"),
    ]).then(([cRes, pRes, indRes]) => {
      if (cRes.data) setContracts(cRes.data);
      if (pRes.data) setProjects(pRes.data as { project_id: string; name: string; contract_id: string | null; project_type: string }[]);
      if (indRes.data) setIndirectProjects(indRes.data as { project_id: string; name: string; project_type: string }[]);
    });
  }, [loadData]);

  function buildLines(allEntries: TimeEntry[], dates: string[]) {
    const map = new Map<string, ChargeLine>();

    for (const e of allEntries) {
      const key = chargeLineKey(e);
      if (!map.has(key)) {
        let label = "";
        if (e.contract_id && e.project_id) {
          label = `${e.contract_id}|${e.project_id}`;
        } else if (e.entry_type === "Leave") {
          label = `Leave — ${(e.leave_type ?? "Vacation").replace(/_/g, " ")}`;
        } else {
          const ct = INDIRECT_COST_TYPES.find((c) => c.value === e.cost_type);
          label = `Indirect — ${ct?.label ?? e.cost_type}`;
        }
        map.set(key, {
          key,
          label,
          entryType: e.entry_type,
          contractId: e.contract_id,
          projectId: e.project_id,
          leaveType: e.leave_type,
          costType: e.cost_type,
          billable: e.billable_flag,
          entries: Array(7).fill(null),
        });
      }
      const dayIdx = dates.indexOf(e.date);
      if (dayIdx >= 0) {
        map.get(key)!.entries[dayIdx] = e;
      }
    }

    setLines(Array.from(map.values()));
  }

  // Resolve billable labels (need contract/project names)
  const [labelCache, setLabelCache] = useState<Record<string, string>>({});

  useEffect(() => {
    // Build label cache for billable lines
    const billableLines = lines.filter((l) => l.contractId && l.projectId);
    if (billableLines.length === 0) return;
    const contractIds = [...new Set(billableLines.map((l) => l.contractId!))];
    const projectIds = [...new Set(billableLines.map((l) => l.projectId!))];

    Promise.all([
      supabase
        .from("contract")
        .select("contract_id, name")
        .in("contract_id", contractIds),
      supabase
        .from("project")
        .select("project_id, name")
        .in("project_id", projectIds),
    ]).then(([cRes, pRes]) => {
      const cMap: Record<string, string> = {};
      const pMap: Record<string, string> = {};
      cRes.data?.forEach((c) => (cMap[c.contract_id] = c.name));
      pRes.data?.forEach((p) => (pMap[p.project_id] = p.name));

      const cache: Record<string, string> = {};
      for (const line of billableLines) {
        cache[line.key] =
          `${cMap[line.contractId!] ?? "Contract"} — ${pMap[line.projectId!] ?? "Project"}`;
      }
      setLabelCache(cache);
    });
  }, [lines]);

  async function updateEntry(entryId: string, hours: number) {
    setError("");
    const clamped = Math.max(0, Math.min(24, hours));
    await supabase
      .from("time_entry")
      .update({ hours: clamped })
      .eq("entry_id", entryId);

    // Update local state
    setLines((prev) =>
      prev.map((line) => ({
        ...line,
        entries: line.entries.map((e) =>
          e && e.entry_id === entryId ? { ...e, hours: clamped } : e
        ),
      }))
    );

    // Recalculate totals
    const { data: freshEntries } = await supabase
      .from("time_entry")
      .select("hours, billable_flag")
      .eq("timesheet_id", id);

    if (freshEntries) {
      const total = freshEntries.reduce(
        (s, e) => s + Number(e.hours),
        0
      );
      const billable = freshEntries
        .filter((e) => e.billable_flag)
        .reduce((s, e) => s + Number(e.hours), 0);
      await supabase
        .from("timesheet")
        .update({ total_hours: total, billable_hours: billable })
        .eq("timesheet_id", id);
      setTimesheet((prev) =>
        prev ? { ...prev, total_hours: total, billable_hours: billable } : prev
      );
    }
  }

  async function addChargeLine() {
    if (!timesheet) return;
    setError("");

    let newEntries: Partial<TimeEntry>[] = [];

    if (addType === "Billable") {
      if (!selContract || !selProject) {
        setError("Select both a contract and project.");
        return;
      }
      // Check for duplicate
      const existing = lines.find(
        (l) => l.contractId === selContract && l.projectId === selProject
      );
      if (existing) {
        setError("That charge line already exists.");
        return;
      }
      newEntries = weekDates.map((date) => ({
        timesheet_id: timesheet.timesheet_id,
        date,
        hours: 0,
        contract_id: selContract,
        project_id: selProject,
        entry_type: "Regular" as const,
        billable_flag: true,
        cost_type: "Direct" as const,
      }));
    } else if (addType === "Indirect_Project") {
      if (!selIndirectProject) {
        setError("Select an indirect project.");
        return;
      }
      const existing = lines.find(
        (l) => l.projectId === selIndirectProject && !l.contractId
      );
      if (existing) {
        setError("That indirect project is already added.");
        return;
      }
      const proj = indirectProjects.find((p) => p.project_id === selIndirectProject);
      const costType: TimeEntryCostType =
        proj?.project_type === "B_and_P" ? "B_and_P"
          : proj?.project_type === "R_and_D" ? "IR_and_D"
          : "Indirect";
      newEntries = weekDates.map((date) => ({
        timesheet_id: timesheet.timesheet_id,
        date,
        hours: 0,
        project_id: selIndirectProject,
        entry_type: "Regular" as const,
        billable_flag: false,
        cost_type: costType,
      }));
    } else if (addType === "Leave") {
      const existing = lines.find(
        (l) => l.entryType === "Leave" && l.leaveType === selLeaveType
      );
      if (existing) {
        setError("That leave type is already added.");
        return;
      }
      newEntries = weekDates.map((date) => ({
        timesheet_id: timesheet.timesheet_id,
        date,
        hours: 0,
        entry_type: "Leave" as const,
        leave_type: selLeaveType,
        billable_flag: false,
        cost_type: "Indirect" as const,
      }));
    } else {
      const existing = lines.find(
        (l) =>
          l.entryType === "Regular" &&
          !l.contractId &&
          l.costType === selCostType
      );
      if (existing) {
        setError("That indirect code is already added.");
        return;
      }
      newEntries = weekDates.map((date) => ({
        timesheet_id: timesheet.timesheet_id,
        date,
        hours: 0,
        entry_type: "Regular" as const,
        billable_flag: false,
        cost_type: selCostType,
      }));
    }

    const { error: err } = await supabase
      .from("time_entry")
      .insert(newEntries);

    if (err) {
      setError(err.message);
      return;
    }

    setAdding(false);
    await loadData();
  }

  async function removeChargeLine(line: ChargeLine) {
    const entryIds = line.entries
      .filter((e): e is TimeEntry => e !== null)
      .map((e) => e.entry_id);

    if (entryIds.length > 0) {
      await supabase.from("time_entry").delete().in("entry_id", entryIds);
    }
    await loadData();
  }

  async function changeStatus(newStatus: TimesheetStatus) {
    setError("");
    const updates: Partial<Timesheet> = { status: newStatus };
    if (newStatus === "Certified") {
      updates.employee_certified_at = new Date().toISOString();
      updates.employee_certification_method = "Web";
    }
    if (newStatus === "Draft") {
      // Reopening clears cert
      updates.employee_certified_at = null;
      updates.employee_certification_method = null;
    }

    const { error: err } = await supabase
      .from("timesheet")
      .update(updates)
      .eq("timesheet_id", id);

    if (err) {
      setError(err.message);
      return;
    }
    await loadData();
  }

  // Compute totals
  const dayTotals = weekDates.map((_, dayIdx) =>
    lines.reduce((sum, line) => sum + (line.entries[dayIdx]?.hours ?? 0), 0)
  );
  const grandTotal = dayTotals.reduce((s, v) => s + v, 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  if (unauthorized) {
    return (
      <div className="py-20 text-center text-gray-500">
        You do not have access to this timesheet.{" "}
        <Link to="/timesheets" className="text-teal-400 hover:text-teal-300">
          Back to Timesheets
        </Link>
      </div>
    );
  }

  if (!timesheet) {
    return (
      <div className="py-20 text-center text-gray-500">
        Timesheet not found.
      </div>
    );
  }

  const weekLabel = `${formatDateHeader(timesheet.week_start_date)} – ${formatDateHeader(timesheet.week_end_date)}`;

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/timesheets" className="hover:text-gray-300">
          Timesheets
        </Link>
        <span>/</span>
        <span className="text-gray-300">Week of {weekLabel}</span>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">
            Week of {weekLabel}
          </h1>
          <div className="mt-1 flex items-center gap-3">
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[timesheet.status]}`}
            >
              {timesheet.status}
            </span>
            <span className="text-sm text-gray-400">
              {timesheet.total_hours} hrs total &middot;{" "}
              {timesheet.billable_hours} billable
            </span>
          </div>
        </div>
      </div>

      {/* Certification info */}
      {timesheet.employee_certified_at && (
        <div className="rounded-md border border-teal-800 bg-teal-900/20 px-4 py-2 text-sm text-teal-300">
          Certified on{" "}
          {new Date(timesheet.employee_certified_at).toLocaleString()} via{" "}
          {timesheet.employee_certification_method}
        </div>
      )}

      {/* Grid */}
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-3 py-3 text-left font-medium text-gray-400 min-w-[200px]">
                Charge Code
              </th>
              {weekDates.map((date, i) => (
                <th
                  key={date}
                  className="px-1 py-3 text-center font-medium text-gray-400 w-20"
                >
                  <div>{DAY_LABELS[i]}</div>
                  <div className="text-xs text-gray-500">
                    {formatDateHeader(date)}
                  </div>
                </th>
              ))}
              <th className="px-3 py-3 text-center font-medium text-gray-400 w-20">
                Total
              </th>
              {isDraft && (
                <th className="px-2 py-3 w-10" />
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {lines.map((line) => {
              const rowTotal = line.entries.reduce(
                (sum, e) => sum + (e?.hours ?? 0),
                0
              );
              const displayLabel =
                line.contractId && line.projectId
                  ? labelCache[line.key] ?? "Loading..."
                  : line.label;

              return (
                <tr key={line.key} className="bg-gray-900">
                  <td className="px-3 py-2 text-gray-300 text-xs font-medium">
                    {displayLabel}
                  </td>
                  {line.entries.map((entry, dayIdx) => (
                    <td key={dayIdx} className="px-1 py-2 text-center">
                      {isDraft ? (
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          max="24"
                          className="w-16 rounded border border-gray-700 bg-gray-800 px-1 py-1 text-center text-sm text-white focus:border-teal-500 focus:ring-1 focus:ring-teal-500 focus:outline-none"
                          value={entry?.hours ?? 0}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            // Optimistic local update
                            setLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key
                                  ? {
                                      ...l,
                                      entries: l.entries.map((en, idx) =>
                                        idx === dayIdx && en
                                          ? { ...en, hours: val }
                                          : en
                                      ),
                                    }
                                  : l
                              )
                            );
                          }}
                          onBlur={(e) => {
                            if (entry) {
                              updateEntry(
                                entry.entry_id,
                                parseFloat(e.target.value) || 0
                              );
                            }
                          }}
                        />
                      ) : (
                        <span className="text-gray-300">
                          {entry?.hours ?? 0}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-center font-medium text-white">
                    {rowTotal}
                  </td>
                  {isDraft && (
                    <td className="px-2 py-2 text-center">
                      <button
                        onClick={() => removeChargeLine(line)}
                        className="text-gray-600 hover:text-red-400"
                        title="Remove line"
                      >
                        &times;
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}

            {/* Totals row */}
            <tr className="bg-gray-800/50">
              <td className="px-3 py-2 font-semibold text-white">
                Daily Total
              </td>
              {dayTotals.map((total, i) => (
                <td
                  key={i}
                  className="px-1 py-2 text-center font-semibold text-white"
                >
                  {total}
                </td>
              ))}
              <td className="px-3 py-2 text-center font-bold text-teal-400">
                {grandTotal}
              </td>
              {isDraft && <td />}
            </tr>
          </tbody>
        </table>

        {lines.length === 0 && !adding && (
          <div className="py-8 text-center text-sm text-gray-500">
            No charge lines yet. Add one below.
          </div>
        )}
      </div>

      {/* Add line */}
      {isDraft && (
        <div>
          {adding ? (
            <div className="rounded-lg border border-gray-800 bg-gray-900 p-4 space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-400">
                    Type
                  </label>
                  <select
                    className="input-field w-auto"
                    value={addType}
                    onChange={(e) =>
                      setAddType(
                        e.target.value as "Billable" | "Indirect" | "Indirect_Project" | "Leave"
                      )
                    }
                  >
                    <option value="Billable">Billable</option>
                    <option value="Indirect">Indirect (Cost Pool)</option>
                    <option value="Indirect_Project">Indirect Project</option>
                    <option value="Leave">Leave</option>
                  </select>
                </div>

                {addType === "Billable" && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-400">
                        Contract
                      </label>
                      <select
                        className="input-field w-auto"
                        value={selContract}
                        onChange={(e) => {
                          setSelContract(e.target.value);
                          setSelProject("");
                        }}
                      >
                        <option value="">Select...</option>
                        {contracts.map((c) => (
                          <option key={c.contract_id} value={c.contract_id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-400">
                        Project
                      </label>
                      <select
                        className="input-field w-auto"
                        value={selProject}
                        onChange={(e) => setSelProject(e.target.value)}
                      >
                        <option value="">Select...</option>
                        {projects
                          .filter((p) => p.contract_id === selContract)
                          .map((p) => (
                            <option key={p.project_id} value={p.project_id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </>
                )}

                {addType === "Indirect_Project" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-400">
                      Indirect Project
                    </label>
                    <select
                      className="input-field w-auto"
                      value={selIndirectProject}
                      onChange={(e) => setSelIndirectProject(e.target.value)}
                    >
                      <option value="">Select...</option>
                      {indirectProjects.map((p) => (
                        <option key={p.project_id} value={p.project_id}>
                          {p.name} ({p.project_type.replace(/_/g, " ")})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {addType === "Leave" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-400">
                      Leave Type
                    </label>
                    <select
                      className="input-field w-auto"
                      value={selLeaveType}
                      onChange={(e) =>
                        setSelLeaveType(e.target.value as LeaveType)
                      }
                    >
                      {LEAVE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {addType === "Indirect" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-400">
                      Cost Pool
                    </label>
                    <select
                      className="input-field w-auto"
                      value={selCostType}
                      onChange={(e) =>
                        setSelCostType(e.target.value as TimeEntryCostType)
                      }
                    >
                      {INDIRECT_COST_TYPES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  onClick={addChargeLine}
                  className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white hover:bg-teal-500"
                >
                  Add
                </button>
                <button
                  onClick={() => {
                    setAdding(false);
                    setError("");
                  }}
                  className="rounded-md px-3 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="rounded-md border border-dashed border-gray-700 px-4 py-2 text-sm font-medium text-gray-400 hover:border-gray-500 hover:text-gray-300"
            >
              + Add Charge Line
            </button>
          )}
        </div>
      )}

      {/* Status actions */}
      <div className="flex items-center gap-3">
        {timesheet.status === "Draft" && (
          <button
            onClick={() => changeStatus("Submitted")}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Submit
          </button>
        )}
        {timesheet.status === "Submitted" && (
          <button
            onClick={() => changeStatus("Certified")}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
          >
            Certify
          </button>
        )}
        {timesheet.status === "Rejected" && (
          <button
            onClick={() => changeStatus("Draft")}
            className="rounded-md bg-gray-600 px-4 py-2 text-sm font-medium text-white hover:bg-gray-500"
          >
            Reopen
          </button>
        )}
        {(timesheet.status === "Approved" ||
          timesheet.status === "Locked") && (
          <span className="text-sm text-gray-500">
            This timesheet is {timesheet.status.toLowerCase()} and cannot be
            edited.
          </span>
        )}
      </div>
    </div>
  );
}
