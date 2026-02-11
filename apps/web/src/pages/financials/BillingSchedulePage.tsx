import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";

interface Contract {
  contract_id: string;
  name: string;
  contract_type: string;
  total_value: number;
  status: string;
}

interface BillingSchedule {
  schedule_id: string;
  contract_id: string;
  milestone_name: string;
  planned_date: string;
  actual_date: string | null;
  amount: number;
  invoiced: boolean;
  billing_id: string | null;
}

interface MilestoneForm {
  milestone_name: string;
  planned_date: string;
  amount: string;
}

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
}

export default function BillingSchedulePage() {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [selectedContractId, setSelectedContractId] = useState<string>("");
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
  const [schedules, setSchedules] = useState<BillingSchedule[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<BillingSchedule>>({});

  const [newMilestone, setNewMilestone] = useState<MilestoneForm>({
    milestone_name: "",
    planned_date: "",
    amount: "",
  });

  // Load contracts
  useEffect(() => {
    loadContracts();
  }, []);

  // Load schedules when contract selected
  useEffect(() => {
    if (selectedContractId) {
      loadSchedules();
      const contract = contracts.find((c) => c.contract_id === selectedContractId);
      setSelectedContract(contract || null);
    } else {
      setSchedules([]);
      setSelectedContract(null);
    }
  }, [selectedContractId, contracts]);

  async function loadContracts() {
    setLoading(true);
    const { data, error } = await supabase
      .from("contract")
      .select("contract_id, name, contract_type, total_value, status")
      .in("contract_type", ["FFP", "Milestone", "Fixed_Price", "CPFF"])
      .in("status", ["Active", "Awarded"])
      .eq("is_deleted", false)
      .order("name");

    if (error) {
      console.error("Error loading contracts:", error);
    } else {
      setContracts(data || []);
    }
    setLoading(false);
  }

  async function loadSchedules() {
    setLoading(true);
    const { data, error } = await supabase
      .from("billing_schedule")
      .select("*")
      .eq("contract_id", selectedContractId)
      .order("planned_date");

    if (error) {
      console.error("Error loading schedules:", error);
    } else {
      setSchedules(data || []);
    }
    setLoading(false);
  }

  async function handleAddMilestone() {
    if (!selectedContractId || !newMilestone.milestone_name || !newMilestone.planned_date || !newMilestone.amount) {
      alert("Please fill in all fields");
      return;
    }

    const { error } = await supabase.from("billing_schedule").insert({
      schedule_id: crypto.randomUUID(),
      contract_id: selectedContractId,
      milestone_name: newMilestone.milestone_name,
      planned_date: newMilestone.planned_date,
      amount: parseFloat(newMilestone.amount),
      invoiced: false,
      actual_date: null,
      billing_id: null,
    });

    if (error) {
      console.error("Error adding milestone:", error);
      alert("Failed to add milestone");
    } else {
      setNewMilestone({ milestone_name: "", planned_date: "", amount: "" });
      loadSchedules();
    }
  }

  async function handleDeleteMilestone(scheduleId: string) {
    if (!confirm("Delete this milestone?")) return;

    const { error } = await supabase
      .from("billing_schedule")
      .delete()
      .eq("schedule_id", scheduleId);

    if (error) {
      console.error("Error deleting milestone:", error);
      alert("Failed to delete milestone");
    } else {
      loadSchedules();
    }
  }

  function startEdit(schedule: BillingSchedule) {
    setEditingId(schedule.schedule_id);
    setEditForm(schedule);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditForm({});
  }

  async function saveEdit() {
    if (!editingId) return;

    const { error } = await supabase
      .from("billing_schedule")
      .update({
        milestone_name: editForm.milestone_name,
        planned_date: editForm.planned_date,
        actual_date: editForm.actual_date,
        amount: editForm.amount,
      })
      .eq("schedule_id", editingId);

    if (error) {
      console.error("Error updating milestone:", error);
      alert("Failed to update milestone");
    } else {
      setEditingId(null);
      setEditForm({});
      loadSchedules();
    }
  }

  async function generateInvoice(schedule: BillingSchedule) {
    if (schedule.invoiced) return;

    const billingId = crypto.randomUUID();

    // Create billing_event
    const { error: billingError } = await supabase.from("billing_event").insert({
      billing_id: billingId,
      contract_id: schedule.contract_id,
      amount: schedule.amount,
      status: "Draft",
      billing_date: new Date().toISOString().split("T")[0],
    });

    if (billingError) {
      console.error("Error creating billing event:", billingError);
      alert("Failed to create invoice");
      return;
    }

    // Update billing_schedule
    const { error: updateError } = await supabase
      .from("billing_schedule")
      .update({
        invoiced: true,
        billing_id: billingId,
      })
      .eq("schedule_id", schedule.schedule_id);

    if (updateError) {
      console.error("Error updating schedule:", updateError);
      alert("Failed to update schedule");
    } else {
      loadSchedules();
    }
  }

  // Calculate summary
  const totalScheduled = schedules.reduce((sum, s) => sum + s.amount, 0);
  const totalInvoiced = schedules.filter((s) => s.invoiced).reduce((sum, s) => sum + s.amount, 0);
  const totalValue = selectedContract?.total_value || 0;
  const remaining = totalValue - totalInvoiced;
  const progressPercent = totalValue > 0 ? (totalInvoiced / totalValue) * 100 : 0;

  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">
      {/* Breadcrumb */}
      <div className="mb-6 text-sm text-gray-400">
        <Link to="/financials" className="hover:text-teal-400">
          Financials
        </Link>
        {" / "}
        <span className="text-white">Billing Schedule</span>
      </div>

      <h1 className="text-3xl font-bold mb-6">Billing Schedule</h1>

      {/* Contract Selector */}
      <div className="mb-6">
        <label className="block text-sm font-medium mb-2">Select Contract</label>
        <select
          value={selectedContractId}
          onChange={(e) => setSelectedContractId(e.target.value)}
          className="input-field w-full max-w-md"
        >
          <option value="">-- Select a Contract --</option>
          {contracts.map((c) => (
            <option key={c.contract_id} value={c.contract_id}>
              {c.name} ({c.contract_type}) - {usd(c.total_value)}
            </option>
          ))}
        </select>
      </div>

      {selectedContract && (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <div className="text-sm text-gray-400 mb-1">Total Contract Value</div>
              <div className="text-2xl font-bold">{usd(totalValue)}</div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <div className="text-sm text-gray-400 mb-1">Total Scheduled</div>
              <div className="text-2xl font-bold">{usd(totalScheduled)}</div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <div className="text-sm text-gray-400 mb-1">Total Invoiced</div>
              <div className="text-2xl font-bold text-teal-400">{usd(totalInvoiced)}</div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <div className="text-sm text-gray-400 mb-1">Remaining</div>
              <div className="text-2xl font-bold">{usd(remaining)}</div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 mb-6">
            <div className="text-sm text-gray-400 mb-2">
              Invoicing Progress: {progressPercent.toFixed(1)}%
            </div>
            <div className="w-full bg-gray-700 rounded-full h-4">
              <div
                className="bg-teal-600 h-4 rounded-full transition-all"
                style={{ width: `${Math.min(progressPercent, 100)}%` }}
              />
            </div>
          </div>

          {/* Add Milestone Form */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Add Milestone</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Milestone Name</label>
                <input
                  type="text"
                  value={newMilestone.milestone_name}
                  onChange={(e) => setNewMilestone({ ...newMilestone, milestone_name: e.target.value })}
                  className="input-field w-full"
                  placeholder="e.g. Phase 1 Completion"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Planned Date</label>
                <input
                  type="date"
                  value={newMilestone.planned_date}
                  onChange={(e) => setNewMilestone({ ...newMilestone, planned_date: e.target.value })}
                  className="input-field w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Amount</label>
                <input
                  type="number"
                  step="0.01"
                  value={newMilestone.amount}
                  onChange={(e) => setNewMilestone({ ...newMilestone, amount: e.target.value })}
                  className="input-field w-full"
                  placeholder="0.00"
                />
              </div>
              <div className="flex items-end">
                <button
                  onClick={handleAddMilestone}
                  className="bg-teal-600 hover:bg-teal-700 px-4 py-2 rounded font-medium w-full"
                >
                  Add Milestone
                </button>
              </div>
            </div>
          </div>

          {/* Schedule Table */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-800">
                  <tr>
                    <th className="text-left px-4 py-3 text-sm font-medium">Milestone Name</th>
                    <th className="text-left px-4 py-3 text-sm font-medium">Planned Date</th>
                    <th className="text-left px-4 py-3 text-sm font-medium">Actual Date</th>
                    <th className="text-right px-4 py-3 text-sm font-medium">Amount</th>
                    <th className="text-right px-4 py-3 text-sm font-medium">% of Total</th>
                    <th className="text-center px-4 py-3 text-sm font-medium">Invoiced</th>
                    <th className="text-center px-4 py-3 text-sm font-medium">Invoice Link</th>
                    <th className="text-center px-4 py-3 text-sm font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                        Loading...
                      </td>
                    </tr>
                  ) : schedules.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                        No milestones scheduled. Add one above.
                      </td>
                    </tr>
                  ) : (
                    schedules.map((schedule) => {
                      const isOverdue =
                        !schedule.invoiced && schedule.planned_date < today;
                      const percentOfTotal =
                        totalValue > 0 ? (schedule.amount / totalValue) * 100 : 0;

                      if (editingId === schedule.schedule_id) {
                        return (
                          <tr key={schedule.schedule_id} className="bg-gray-850">
                            <td className="px-4 py-3">
                              <input
                                type="text"
                                value={editForm.milestone_name || ""}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, milestone_name: e.target.value })
                                }
                                className="input-field w-full"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="date"
                                value={editForm.planned_date || ""}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, planned_date: e.target.value })
                                }
                                className="input-field w-full"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="date"
                                value={editForm.actual_date || ""}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, actual_date: e.target.value || null })
                                }
                                className="input-field w-full"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                step="0.01"
                                value={editForm.amount || 0}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, amount: parseFloat(e.target.value) })
                                }
                                className="input-field w-full"
                              />
                            </td>
                            <td className="px-4 py-3 text-right">—</td>
                            <td className="px-4 py-3 text-center">—</td>
                            <td className="px-4 py-3 text-center">—</td>
                            <td className="px-4 py-3 text-center space-x-2">
                              <button
                                onClick={saveEdit}
                                className="text-teal-400 hover:text-teal-300 text-sm"
                              >
                                Save
                              </button>
                              <button
                                onClick={cancelEdit}
                                className="text-gray-400 hover:text-gray-300 text-sm"
                              >
                                Cancel
                              </button>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr
                          key={schedule.schedule_id}
                          className={isOverdue ? "bg-red-900/20" : ""}
                        >
                          <td className="px-4 py-3">
                            {schedule.milestone_name}
                            {isOverdue && (
                              <span className="ml-2 text-xs text-red-400">(Overdue)</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {new Date(schedule.planned_date).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3">
                            {schedule.actual_date
                              ? new Date(schedule.actual_date).toLocaleDateString()
                              : "—"}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            {usd(schedule.amount)}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-400">
                            {percentOfTotal.toFixed(1)}%
                          </td>
                          <td className="px-4 py-3 text-center">
                            {schedule.invoiced ? (
                              <span className="text-teal-400">Yes</span>
                            ) : (
                              <span className="text-gray-500">No</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {schedule.billing_id ? (
                              <Link
                                to={`/financials/billing/${schedule.billing_id}`}
                                className="text-teal-400 hover:underline"
                              >
                                View
                              </Link>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-4 py-3 text-center space-x-2">
                            {!schedule.invoiced && (
                              <>
                                <button
                                  onClick={() => startEdit(schedule)}
                                  className="text-blue-400 hover:text-blue-300 text-sm"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleDeleteMilestone(schedule.schedule_id)}
                                  className="text-red-400 hover:text-red-300 text-sm"
                                >
                                  Delete
                                </button>
                                <button
                                  onClick={() => generateInvoice(schedule)}
                                  className="text-teal-400 hover:text-teal-300 text-sm font-medium"
                                >
                                  Generate Invoice
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                  {schedules.length > 0 && (
                    <tr className="bg-gray-800 font-semibold">
                      <td className="px-4 py-3" colSpan={3}>
                        Total
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {usd(totalScheduled)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {totalValue > 0
                          ? ((totalScheduled / totalValue) * 100).toFixed(1)
                          : "0.0"}
                        %
                      </td>
                      <td colSpan={3}></td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
