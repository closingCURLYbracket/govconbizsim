import { useState, useEffect } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type { AccrualPlan, LeaveType, AccrualFrequency } from "@/types/database";

interface BusinessUnit {
  unit_id: string;
  name: string;
}

const LEAVE_TYPES: LeaveType[] = [
  "Vacation",
  "Sick",
  "Personal",
  "FMLA",
  "Bereavement",
  "Jury_Duty",
  "Military",
];

const ACCRUAL_FREQUENCIES: AccrualFrequency[] = [
  "Per_Pay_Period",
  "Monthly",
  "Annual",
];

const formatFrequency = (freq: AccrualFrequency): string => {
  switch (freq) {
    case "Per_Pay_Period":
      return "Per Pay Period";
    case "Monthly":
      return "Monthly";
    case "Annual":
      return "Annual";
    default:
      return freq;
  }
};

const formatLeaveType = (type: LeaveType): string => {
  return type.replace(/_/g, " ");
};

const formatTenureRange = (start: number, end: number | null): string => {
  if (end === null) {
    return `${start}+ months`;
  }
  return `${start}-${end} months`;
};

export default function AccrualPlansPage() {
  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [plans, setPlans] = useState<AccrualPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Form state
  const [formData, setFormData] = useState<Partial<AccrualPlan>>({
    plan_name: "",
    leave_type: "Vacation",
    tenure_start_months: 0,
    tenure_end_months: null,
    accrual_rate_hours: 0,
    accrual_frequency: "Per_Pay_Period",
    max_balance_hours: null,
    carryover_max_hours: null,
    is_active: true,
  });

  useEffect(() => {
    fetchBusinessUnits();
  }, []);

  useEffect(() => {
    if (selectedUnitId) {
      fetchPlans();
    }
  }, [selectedUnitId]);

  const fetchBusinessUnits = async () => {
    try {
      const { data, error } = await supabase
        .from("business_unit")
        .select("unit_id, name")
        .order("name");

      if (error) throw error;

      setBusinessUnits(data || []);
      if (data && data.length > 0) {
        setSelectedUnitId(data[0].unit_id);
      }
    } catch (error) {
      console.error("Error fetching business units:", error);
    }
  };

  const fetchPlans = async () => {
    if (!selectedUnitId) return;

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("accrual_plan")
        .select("*")
        .eq("unit_id", selectedUnitId)
        .order("leave_type")
        .order("tenure_start_months");

      if (error) throw error;

      setPlans(data || []);
    } catch (error) {
      console.error("Error fetching plans:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenForm = () => {
    setEditingPlanId(null);
    setFormData({
      plan_name: "",
      leave_type: "Vacation",
      tenure_start_months: 0,
      tenure_end_months: null,
      accrual_rate_hours: 0,
      accrual_frequency: "Per_Pay_Period",
      max_balance_hours: null,
      carryover_max_hours: null,
      is_active: true,
    });
    setShowForm(true);
  };

  const handleEdit = (plan: AccrualPlan) => {
    setEditingPlanId(plan.plan_id);
    setFormData({
      plan_name: plan.plan_name,
      leave_type: plan.leave_type,
      tenure_start_months: plan.tenure_start_months,
      tenure_end_months: plan.tenure_end_months,
      accrual_rate_hours: plan.accrual_rate_hours,
      accrual_frequency: plan.accrual_frequency,
      max_balance_hours: plan.max_balance_hours,
      carryover_max_hours: plan.carryover_max_hours,
      is_active: plan.is_active,
    });
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingPlanId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedUnitId) return;

    try {
      if (editingPlanId) {
        // Update existing plan
        const { error } = await supabase
          .from("accrual_plan")
          .update({
            plan_name: formData.plan_name,
            leave_type: formData.leave_type,
            tenure_start_months: formData.tenure_start_months,
            tenure_end_months: formData.tenure_end_months,
            accrual_rate_hours: formData.accrual_rate_hours,
            accrual_frequency: formData.accrual_frequency,
            max_balance_hours: formData.max_balance_hours,
            carryover_max_hours: formData.carryover_max_hours,
            is_active: formData.is_active,
          })
          .eq("plan_id", editingPlanId);

        if (error) throw error;
      } else {
        // Create new plan
        const { error } = await supabase.from("accrual_plan").insert({
          plan_id: `plan_${Date.now()}`,
          unit_id: selectedUnitId,
          plan_name: formData.plan_name,
          leave_type: formData.leave_type,
          tenure_start_months: formData.tenure_start_months,
          tenure_end_months: formData.tenure_end_months,
          accrual_rate_hours: formData.accrual_rate_hours,
          accrual_frequency: formData.accrual_frequency,
          max_balance_hours: formData.max_balance_hours,
          carryover_max_hours: formData.carryover_max_hours,
          is_active: formData.is_active,
        });

        if (error) throw error;
      }

      handleCloseForm();
      fetchPlans();
    } catch (error) {
      console.error("Error saving plan:", error);
      alert("Failed to save plan. Please try again.");
    }
  };

  const handleDelete = async (planId: string) => {
    try {
      const { error } = await supabase
        .from("accrual_plan")
        .delete()
        .eq("plan_id", planId);

      if (error) throw error;

      setDeleteConfirmId(null);
      fetchPlans();
    } catch (error) {
      console.error("Error deleting plan:", error);
      alert("Failed to delete plan. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <div className="max-w-7xl mx-auto p-6">
        {/* Breadcrumb */}
        <div className="mb-6 text-sm text-gray-400">
          <span>People</span>
          <span className="mx-2">/</span>
          <span className="text-gray-100">Accrual Plans</span>
        </div>

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-100 mb-6">
            Leave Accrual Plans
          </h1>

          {/* Sub-navigation */}
          <div className="flex gap-2 mb-6">
            <Link
              to="/people/leave-balances"
              className="px-4 py-2 rounded border border-gray-800 text-gray-300 hover:bg-gray-800 transition-colors"
            >
              Balances
            </Link>
            <div className="px-4 py-2 rounded bg-teal-600/20 text-teal-400 border border-teal-600/30">
              Accrual Plans
            </div>
            <Link
              to="/people/holidays"
              className="px-4 py-2 rounded border border-gray-800 text-gray-300 hover:bg-gray-800 transition-colors"
            >
              Holiday Schedule
            </Link>
          </div>

          {/* Business Unit Filter and New Plan Button */}
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-4">
              <label className="text-gray-300 font-medium">
                Business Unit:
              </label>
              <select
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                className="input-field"
              >
                {businessUnits.map((unit) => (
                  <option key={unit.unit_id} value={unit.unit_id}>
                    {unit.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleOpenForm}
              className="px-4 py-2 bg-teal-600 text-white rounded hover:bg-teal-700 transition-colors"
            >
              New Plan
            </button>
          </div>
        </div>

        {/* Form Modal */}
        {showForm && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-900 rounded-lg border border-gray-800 p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <h2 className="text-xl font-bold text-gray-100 mb-4">
                {editingPlanId ? "Edit Accrual Plan" : "New Accrual Plan"}
              </h2>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-gray-300 mb-1">
                    Plan Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.plan_name}
                    onChange={(e) =>
                      setFormData({ ...formData, plan_name: e.target.value })
                    }
                    className="input-field w-full"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Leave Type <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={formData.leave_type}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          leave_type: e.target.value as LeaveType,
                        })
                      }
                      className="input-field w-full"
                      required
                    >
                      {LEAVE_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {formatLeaveType(type)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-gray-300 mb-1">
                      Accrual Frequency <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={formData.accrual_frequency}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          accrual_frequency: e.target
                            .value as AccrualFrequency,
                        })
                      }
                      className="input-field w-full"
                      required
                    >
                      {ACCRUAL_FREQUENCIES.map((freq) => (
                        <option key={freq} value={freq}>
                          {formatFrequency(freq)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Tenure Start (months){" "}
                      <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="number"
                      value={formData.tenure_start_months}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          tenure_start_months: parseInt(e.target.value) || 0,
                        })
                      }
                      className="input-field w-full"
                      min="0"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-gray-300 mb-1">
                      Tenure End (months)
                    </label>
                    <input
                      type="number"
                      value={formData.tenure_end_months ?? ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          tenure_end_months: e.target.value
                            ? parseInt(e.target.value)
                            : null,
                        })
                      }
                      className="input-field w-full"
                      min="0"
                      placeholder="Leave blank for no end"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-gray-300 mb-1">
                    Accrual Rate (hours){" "}
                    <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="number"
                    value={formData.accrual_rate_hours}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        accrual_rate_hours: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="input-field w-full"
                    step="0.01"
                    min="0"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-gray-300 mb-1">
                      Max Balance (hours)
                    </label>
                    <input
                      type="number"
                      value={formData.max_balance_hours ?? ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          max_balance_hours: e.target.value
                            ? parseFloat(e.target.value)
                            : null,
                        })
                      }
                      className="input-field w-full"
                      step="0.01"
                      min="0"
                      placeholder="No limit"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-300 mb-1">
                      Carryover Max (hours)
                    </label>
                    <input
                      type="number"
                      value={formData.carryover_max_hours ?? ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          carryover_max_hours: e.target.value
                            ? parseFloat(e.target.value)
                            : null,
                        })
                      }
                      className="input-field w-full"
                      step="0.01"
                      min="0"
                      placeholder="No limit"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="is_active"
                    checked={formData.is_active}
                    onChange={(e) =>
                      setFormData({ ...formData, is_active: e.target.checked })
                    }
                    className="w-4 h-4"
                  />
                  <label htmlFor="is_active" className="text-gray-300">
                    Active
                  </label>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={handleCloseForm}
                    className="px-4 py-2 border border-gray-800 text-gray-300 rounded hover:bg-gray-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-teal-600 text-white rounded hover:bg-teal-700 transition-colors"
                  >
                    {editingPlanId ? "Update Plan" : "Create Plan"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Plans Table */}
        <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-gray-400">
              Loading plans...
            </div>
          ) : plans.length === 0 ? (
            <div className="p-8 text-center text-gray-400">
              No accrual plans found for this business unit.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-800/50 border-b border-gray-800">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-300">
                      Plan Name
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-300">
                      Leave Type
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-300">
                      Tenure Range
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-300">
                      Accrual Rate
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-300">
                      Frequency
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-300">
                      Max Balance
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-300">
                      Carryover Max
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-300">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-300">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {plans.map((plan) => (
                    <tr
                      key={plan.plan_id}
                      className="hover:bg-gray-800/30 transition-colors"
                    >
                      <td className="px-4 py-3 text-sm text-gray-100">
                        {plan.plan_name}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {formatLeaveType(plan.leave_type)}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {formatTenureRange(
                          plan.tenure_start_months,
                          plan.tenure_end_months
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {plan.accrual_rate_hours} hrs
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {formatFrequency(plan.accrual_frequency)}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {plan.max_balance_hours
                          ? `${plan.max_balance_hours} hrs`
                          : "No limit"}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {plan.carryover_max_hours
                          ? `${plan.carryover_max_hours} hrs`
                          : "No limit"}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {plan.is_active ? (
                          <span className="px-2 py-1 text-xs rounded bg-emerald-600/20 text-emerald-400 border border-emerald-600/30">
                            Active
                          </span>
                        ) : (
                          <span className="px-2 py-1 text-xs rounded bg-gray-600/20 text-gray-400 border border-gray-600/30">
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleEdit(plan)}
                            className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                          >
                            Edit
                          </button>
                          {deleteConfirmId === plan.plan_id ? (
                            <div className="flex gap-1">
                              <button
                                onClick={() => handleDelete(plan.plan_id)}
                                className="px-3 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setDeleteConfirmId(null)}
                                className="px-3 py-1 text-xs border border-gray-700 text-gray-300 rounded hover:bg-gray-800 transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setDeleteConfirmId(plan.plan_id)}
                              className="px-3 py-1 text-xs bg-red-600/20 text-red-400 border border-red-600/30 rounded hover:bg-red-600/30 transition-colors"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
