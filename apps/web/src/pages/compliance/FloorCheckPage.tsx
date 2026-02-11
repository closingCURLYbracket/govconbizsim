import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

interface BusinessUnit {
  unit_id: string;
  unit_name: string;
}

interface Person {
  person_id: string;
  first_name: string;
  last_name: string;
  role?: {
    department?: {
      unit_id: string;
    };
  };
}

interface SelectedPerson {
  person_id: string;
  name: string;
  present: boolean;
  charge_code_verified: boolean;
  notes: string;
}

interface FloorCheckRecord {
  check_id: string;
  unit_id: string;
  check_date: string;
  performed_by: string;
  person_id: string;
  present: boolean;
  charge_code_verified: boolean;
  notes: string | null;
}

interface FloorCheckHistory {
  check_date: string;
  unit_name: string;
  performed_by: string;
  total_checked: number;
  present_count: number;
  verified_count: number;
  records: FloorCheckRecord[];
}

export default function FloorCheckPage() {
  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [employeeCount, setEmployeeCount] = useState<number>(5);
  const [selectedEmployees, setSelectedEmployees] = useState<SelectedPerson[]>([]);
  const [performedBy, setPerformedBy] = useState<string>("");
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [history, setHistory] = useState<FloorCheckHistory[]>([]);
  const [expandedDates, setExpandedDates] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    loadBusinessUnits();
    loadHistory();
  }, []);

  const loadBusinessUnits = async () => {
    const { data, error } = await supabase
      .from("business_unit")
      .select("unit_id, unit_name")
      .eq("is_deleted", false)
      .order("unit_name");

    if (error) {
      console.error("Error loading business units:", error);
      return;
    }

    setBusinessUnits(data || []);
  };

  const loadHistory = async () => {
    const { data, error } = await supabase
      .from("floor_check")
      .select(`
        check_id,
        unit_id,
        check_date,
        performed_by,
        person_id,
        present,
        charge_code_verified,
        notes,
        business_unit:business_unit!unit_id(unit_name),
        person:person!person_id(first_name, last_name)
      `)
      .order("check_date", { ascending: false })
      .order("check_id");

    if (error) {
      console.error("Error loading history:", error);
      return;
    }

    // Group by date and check_id prefix (assuming check_id format includes date)
    const grouped = new Map<string, FloorCheckHistory>();

    (data || []).forEach((record: any) => {
      const key = `${record.check_date}-${record.unit_id}-${record.performed_by}`;

      if (!grouped.has(key)) {
        grouped.set(key, {
          check_date: record.check_date,
          unit_name: record.business_unit?.unit_name || "Unknown",
          performed_by: record.performed_by,
          total_checked: 0,
          present_count: 0,
          verified_count: 0,
          records: [],
        });
      }

      const group = grouped.get(key)!;
      group.total_checked++;
      if (record.present) group.present_count++;
      if (record.charge_code_verified) group.verified_count++;
      group.records.push(record);
    });

    setHistory(Array.from(grouped.values()));
  };

  const generateRandomSelection = async () => {
    if (!selectedUnitId) {
      alert("Please select a business unit");
      return;
    }

    setLoading(true);

    const { data, error } = await supabase
      .from("person")
      .select("person_id, first_name, last_name, role:role!role_id(department:department!department_id(unit_id))")
      .eq("status", "Active")
      .eq("is_deleted", false);

    if (error) {
      console.error("Error loading employees:", error);
      setLoading(false);
      return;
    }

    // Filter by unit_id (FK joins return arrays, cast to flat type)
    const allPersons = (data || []) as unknown as Person[];
    const unitEmployees = allPersons.filter(
      (person) => person.role?.department?.unit_id === selectedUnitId
    );

    if (unitEmployees.length === 0) {
      alert("No active employees found in this business unit");
      setLoading(false);
      return;
    }

    // Shuffle and select N employees
    const shuffled = [...unitEmployees].sort(() => Math.random() - 0.5);
    const selected = shuffled.slice(0, Math.min(employeeCount, shuffled.length));

    const selectedPersons: SelectedPerson[] = selected.map((person) => ({
      person_id: person.person_id,
      name: `${person.first_name} ${person.last_name}`,
      present: false,
      charge_code_verified: false,
      notes: "",
    }));

    setSelectedEmployees(selectedPersons);
    setLoading(false);
  };

  const updateEmployee = (person_id: string, field: keyof SelectedPerson, value: any) => {
    setSelectedEmployees((prev) =>
      prev.map((emp) =>
        emp.person_id === person_id ? { ...emp, [field]: value } : emp
      )
    );
  };

  const saveFloorCheck = async () => {
    if (!selectedUnitId || !performedBy.trim()) {
      alert("Please fill in all required fields");
      return;
    }

    if (selectedEmployees.length === 0) {
      alert("Please generate a random selection first");
      return;
    }

    setSaving(true);

    const checkId = `FC-${Date.now()}`;
    const checkDate = new Date().toISOString().split("T")[0];

    const records = selectedEmployees.map((emp) => ({
      check_id: checkId,
      unit_id: selectedUnitId,
      check_date: checkDate,
      performed_by: performedBy.trim(),
      person_id: emp.person_id,
      present: emp.present,
      charge_code_verified: emp.charge_code_verified,
      notes: emp.notes.trim() || null,
    }));

    const { error } = await supabase.from("floor_check").insert(records);

    if (error) {
      console.error("Error saving floor check:", error);
      alert("Failed to save floor check");
      setSaving(false);
      return;
    }

    // Reset form
    setSelectedUnitId("");
    setEmployeeCount(5);
    setSelectedEmployees([]);
    setPerformedBy("");
    setIsCreating(false);
    setSaving(false);

    // Reload history
    loadHistory();
  };

  const toggleDateExpansion = (checkDate: string) => {
    setExpandedDates((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(checkDate)) {
        newSet.delete(checkDate);
      } else {
        newSet.add(checkDate);
      }
      return newSet;
    });
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">
      {/* Breadcrumb */}
      <nav className="text-sm text-gray-400 mb-6">
        <span>Compliance</span>
        <span className="mx-2">/</span>
        <span className="text-white">DCAA Floor Check</span>
      </nav>

      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">DCAA Floor Check</h1>
        {!isCreating && (
          <button
            onClick={() => setIsCreating(true)}
            className="px-6 py-2 bg-teal-600 hover:bg-teal-700 rounded-lg font-medium transition-colors"
          >
            New Floor Check
          </button>
        )}
      </div>

      {/* New Floor Check Form */}
      {isCreating && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold">New Floor Check</h2>
            <button
              onClick={() => {
                setIsCreating(false);
                setSelectedEmployees([]);
                setSelectedUnitId("");
                setPerformedBy("");
              }}
              className="text-gray-400 hover:text-white"
            >
              Cancel
            </button>
          </div>

          {/* Selection Form */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium mb-2">Business Unit</label>
              <select
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                className="input-field w-full"
              >
                <option value="">Select a business unit</option>
                {businessUnits.map((unit) => (
                  <option key={unit.unit_id} value={unit.unit_id}>
                    {unit.unit_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Number of Employees</label>
              <select
                value={employeeCount}
                onChange={(e) => setEmployeeCount(Number(e.target.value))}
                className="input-field w-full"
              >
                <option value={3}>3 employees</option>
                <option value={5}>5 employees</option>
                <option value={10}>10 employees</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Performed By</label>
              <input
                type="text"
                value={performedBy}
                onChange={(e) => setPerformedBy(e.target.value)}
                placeholder="Your name"
                className="input-field w-full"
              />
            </div>
          </div>

          <button
            onClick={generateRandomSelection}
            disabled={loading || !selectedUnitId}
            className="px-6 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-gray-700 disabled:cursor-not-allowed rounded-lg font-medium transition-colors mb-6"
          >
            {loading ? "Loading..." : "Generate Random Selection"}
          </button>

          {/* Selected Employees */}
          {selectedEmployees.length > 0 && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                {selectedEmployees.map((emp) => (
                  <div
                    key={emp.person_id}
                    className="bg-gray-950 border border-gray-800 rounded-lg p-4"
                  >
                    <h3 className="font-semibold mb-3">{emp.name}</h3>

                    <div className="space-y-3">
                      <label className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          checked={emp.present}
                          onChange={(e) =>
                            updateEmployee(emp.person_id, "present", e.target.checked)
                          }
                          className="w-4 h-4 rounded border-gray-700 bg-gray-900 text-teal-600 focus:ring-teal-600 focus:ring-offset-gray-950"
                        />
                        <span className="text-sm">Present</span>
                      </label>

                      <label className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          checked={emp.charge_code_verified}
                          onChange={(e) =>
                            updateEmployee(
                              emp.person_id,
                              "charge_code_verified",
                              e.target.checked
                            )
                          }
                          className="w-4 h-4 rounded border-gray-700 bg-gray-900 text-teal-600 focus:ring-teal-600 focus:ring-offset-gray-950"
                        />
                        <span className="text-sm">Charge Code Verified</span>
                      </label>

                      <div>
                        <label className="block text-sm mb-1">Notes</label>
                        <input
                          type="text"
                          value={emp.notes}
                          onChange={(e) =>
                            updateEmployee(emp.person_id, "notes", e.target.value)
                          }
                          placeholder="Optional notes"
                          className="input-field w-full text-sm"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={saveFloorCheck}
                disabled={saving || !performedBy.trim()}
                className="px-6 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-gray-700 disabled:cursor-not-allowed rounded-lg font-medium transition-colors"
              >
                {saving ? "Saving..." : "Save Floor Check"}
              </button>
            </>
          )}
        </div>
      )}

      {/* History */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
        <div className="p-6 border-b border-gray-800">
          <h2 className="text-xl font-semibold">Floor Check History</h2>
        </div>

        {history.length === 0 ? (
          <div className="p-6 text-center text-gray-400">
            No floor checks recorded yet
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-950 text-gray-400 text-sm">
                <tr>
                  <th className="px-6 py-3 text-left font-medium">Date</th>
                  <th className="px-6 py-3 text-left font-medium">Business Unit</th>
                  <th className="px-6 py-3 text-left font-medium">Performed By</th>
                  <th className="px-6 py-3 text-center font-medium">Employees Checked</th>
                  <th className="px-6 py-3 text-center font-medium">Present %</th>
                  <th className="px-6 py-3 text-center font-medium">Charge Code %</th>
                  <th className="px-6 py-3 text-center font-medium"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {history.map((check) => {
                  const isExpanded = expandedDates.has(check.check_date);
                  const presentPercent = ((check.present_count / check.total_checked) * 100).toFixed(0);
                  const verifiedPercent = ((check.verified_count / check.total_checked) * 100).toFixed(0);

                  return (
                    <>
                      <tr
                        key={`${check.check_date}-${check.performed_by}`}
                        className="hover:bg-gray-950 cursor-pointer"
                        onClick={() => toggleDateExpansion(check.check_date)}
                      >
                        <td className="px-6 py-4">
                          {new Date(check.check_date + "T00:00:00").toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4">{check.unit_name}</td>
                        <td className="px-6 py-4">{check.performed_by}</td>
                        <td className="px-6 py-4 text-center">{check.total_checked}</td>
                        <td className="px-6 py-4 text-center">{presentPercent}%</td>
                        <td className="px-6 py-4 text-center">{verifiedPercent}%</td>
                        <td className="px-6 py-4 text-center">
                          <svg
                            className={`w-5 h-5 inline-block transition-transform ${
                              isExpanded ? "rotate-180" : ""
                            }`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 9l-7 7-7-7"
                            />
                          </svg>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td colSpan={7} className="px-6 py-4 bg-gray-950">
                            <div className="space-y-2">
                              {check.records.map((record: any) => (
                                <div
                                  key={record.check_id + record.person_id}
                                  className="flex items-center justify-between p-3 bg-gray-900 rounded border border-gray-800"
                                >
                                  <span className="font-medium">
                                    {record.person?.first_name} {record.person?.last_name}
                                  </span>
                                  <div className="flex items-center space-x-4 text-sm">
                                    <span
                                      className={
                                        record.present ? "text-green-400" : "text-red-400"
                                      }
                                    >
                                      {record.present ? "Present" : "Absent"}
                                    </span>
                                    <span
                                      className={
                                        record.charge_code_verified
                                          ? "text-green-400"
                                          : "text-yellow-400"
                                      }
                                    >
                                      {record.charge_code_verified
                                        ? "Verified"
                                        : "Not Verified"}
                                    </span>
                                    {record.notes && (
                                      <span className="text-gray-400 italic">
                                        {record.notes}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
