import { useState, useEffect } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";

interface BusinessUnit {
  unit_id: string;
  name: string;
}

interface Holiday {
  holiday_id: string;
  unit_id: string;
  fiscal_year: number;
  holiday_name: string;
  holiday_date: string;
  hours: number;
  is_paid: boolean;
  is_active: boolean;
}

interface HolidayFormData {
  holiday_name: string;
  holiday_date: string;
  hours: number;
  is_paid: boolean;
  is_active: boolean;
}

const INITIAL_FORM_DATA: HolidayFormData = {
  holiday_name: "",
  holiday_date: "",
  hours: 8,
  is_paid: true,
  is_active: true,
};

const FISCAL_YEARS = [2024, 2025, 2026, 2027];

const FEDERAL_HOLIDAYS = [
  { name: "New Year's Day", month: 0, day: 1 },
  { name: "Martin Luther King Jr. Day", month: 0, day: 20 }, // 3rd Monday in January (approximation)
  { name: "Presidents' Day", month: 1, day: 17 }, // 3rd Monday in February (approximation)
  { name: "Memorial Day", month: 4, day: 26 }, // Last Monday in May (approximation)
  { name: "Juneteenth", month: 5, day: 19 },
  { name: "Independence Day", month: 6, day: 4 },
  { name: "Labor Day", month: 8, day: 1 }, // 1st Monday in September (approximation)
  { name: "Columbus Day", month: 9, day: 13 }, // 2nd Monday in October (approximation)
  { name: "Veterans Day", month: 10, day: 11 },
  { name: "Thanksgiving", month: 10, day: 27 }, // 4th Thursday in November (approximation)
  { name: "Christmas", month: 11, day: 25 },
];

export default function HolidaySchedulePage() {
  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [selectedYear, setSelectedYear] = useState<number>(2024);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<HolidayFormData>(INITIAL_FORM_DATA);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load business units
  useEffect(() => {
    loadBusinessUnits();
  }, []);

  // Load holidays when filters change
  useEffect(() => {
    if (selectedUnitId) {
      loadHolidays();
    }
  }, [selectedUnitId, selectedYear]);

  const loadBusinessUnits = async () => {
    try {
      const { data, error } = await supabase
        .from("business_unit")
        .select("unit_id, name")
        .order("name");

      if (error) throw error;

      setBusinessUnits(data || []);
      if (data && data.length > 0 && !selectedUnitId) {
        setSelectedUnitId(data[0].unit_id);
      }
    } catch (err) {
      console.error("Error loading business units:", err);
      setError("Failed to load business units");
    }
  };

  const loadHolidays = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("holiday_schedule")
        .select("*")
        .eq("unit_id", selectedUnitId)
        .eq("fiscal_year", selectedYear)
        .order("holiday_date");

      if (error) throw error;

      setHolidays(data || []);
    } catch (err) {
      console.error("Error loading holidays:", err);
      setError("Failed to load holidays");
    } finally {
      setLoading(false);
    }
  };

  const seedFederalHolidays = async () => {
    if (!selectedUnitId || !selectedYear) {
      setError("Please select a business unit and fiscal year");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const holidaysToInsert = FEDERAL_HOLIDAYS.map((holiday) => {
        const date = new Date(selectedYear, holiday.month, holiday.day);
        const dateStr = date.toISOString().split("T")[0];

        return {
          holiday_id: `HOL-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          unit_id: selectedUnitId,
          fiscal_year: selectedYear,
          holiday_name: holiday.name,
          holiday_date: dateStr,
          hours: 8,
          is_paid: true,
          is_active: true,
        };
      });

      const { error } = await supabase
        .from("holiday_schedule")
        .insert(holidaysToInsert);

      if (error) throw error;

      await loadHolidays();
    } catch (err) {
      console.error("Error seeding federal holidays:", err);
      setError("Failed to seed federal holidays");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedUnitId) {
      setError("Please select a business unit");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      if (editingId) {
        // Update existing holiday
        const { error } = await supabase
          .from("holiday_schedule")
          .update({
            holiday_name: formData.holiday_name,
            holiday_date: formData.holiday_date,
            hours: formData.hours,
            is_paid: formData.is_paid,
            is_active: formData.is_active,
          })
          .eq("holiday_id", editingId);

        if (error) throw error;
      } else {
        // Insert new holiday
        const { error } = await supabase.from("holiday_schedule").insert({
          holiday_id: `HOL-${Date.now()}`,
          unit_id: selectedUnitId,
          fiscal_year: selectedYear,
          holiday_name: formData.holiday_name,
          holiday_date: formData.holiday_date,
          hours: formData.hours,
          is_paid: formData.is_paid,
          is_active: formData.is_active,
        });

        if (error) throw error;
      }

      setFormData(INITIAL_FORM_DATA);
      setShowForm(false);
      setEditingId(null);
      await loadHolidays();
    } catch (err) {
      console.error("Error saving holiday:", err);
      setError("Failed to save holiday");
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (holiday: Holiday) => {
    setFormData({
      holiday_name: holiday.holiday_name,
      holiday_date: holiday.holiday_date,
      hours: holiday.hours,
      is_paid: holiday.is_paid,
      is_active: holiday.is_active,
    });
    setEditingId(holiday.holiday_id);
    setShowForm(true);
  };

  const handleDelete = async (holidayId: string) => {
    if (!confirm("Are you sure you want to delete this holiday?")) {
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const { error } = await supabase
        .from("holiday_schedule")
        .delete()
        .eq("holiday_id", holidayId);

      if (error) throw error;

      await loadHolidays();
    } catch (err) {
      console.error("Error deleting holiday:", err);
      setError("Failed to delete holiday");
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setFormData(INITIAL_FORM_DATA);
    setShowForm(false);
    setEditingId(null);
    setError(null);
  };

  const totalHolidays = holidays.filter((h) => h.is_active).length;
  const totalPaidHours = holidays
    .filter((h) => h.is_active && h.is_paid)
    .reduce((sum, h) => sum + Number(h.hours), 0);

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        {/* Breadcrumb */}
        <div className="text-sm text-gray-400">
          <span>People</span>
          <span className="mx-2">/</span>
          <span className="text-gray-100">Holiday Schedule</span>
        </div>

        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-gray-100">Holiday Schedule</h1>
        </div>

        {/* Sub-navigation */}
        <div className="flex gap-2">
          <Link
            to="/people/leave-balances"
            className="px-4 py-2 rounded-md border border-gray-800 text-gray-300 hover:bg-gray-800 transition-colors"
          >
            Balances
          </Link>
          <Link
            to="/people/accrual-plans"
            className="px-4 py-2 rounded-md border border-gray-800 text-gray-300 hover:bg-gray-800 transition-colors"
          >
            Accrual Plans
          </Link>
          <div className="px-4 py-2 rounded-md bg-teal-600/20 text-teal-400 border border-teal-600/30">
            Holiday Schedule
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div className="bg-red-900/20 border border-red-800 text-red-400 px-4 py-3 rounded-md">
            {error}
          </div>
        )}

        {/* Filters */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Business Unit
              </label>
              <select
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                className="input-field w-full"
              >
                <option value="">Select Business Unit</option>
                {businessUnits.map((unit) => (
                  <option key={unit.unit_id} value={unit.unit_id}>
                    {unit.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Fiscal Year
              </label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="input-field w-full"
              >
                {FISCAL_YEARS.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Summary Card */}
        {selectedUnitId && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
            <h2 className="text-lg font-semibold text-gray-100 mb-4">
              Summary for {selectedYear}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="text-3xl font-bold text-teal-400">
                  {totalHolidays}
                </div>
                <div className="text-sm text-gray-400">Total Holidays</div>
              </div>
              <div>
                <div className="text-3xl font-bold text-teal-400">
                  {totalPaidHours.toFixed(2)}
                </div>
                <div className="text-sm text-gray-400">Total Paid Hours</div>
              </div>
            </div>
          </div>
        )}

        {/* Actions */}
        {selectedUnitId && (
          <div className="flex gap-3">
            <button
              onClick={seedFederalHolidays}
              disabled={loading}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-100 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Seed Federal Holidays
            </button>
            <button
              onClick={() => {
                setShowForm(true);
                setEditingId(null);
                setFormData(INITIAL_FORM_DATA);
              }}
              disabled={loading}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Add Holiday
            </button>
          </div>
        )}

        {/* Add/Edit Form */}
        {showForm && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
            <h2 className="text-xl font-semibold text-gray-100 mb-4">
              {editingId ? "Edit Holiday" : "Add Holiday"}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Holiday Name *
                  </label>
                  <input
                    type="text"
                    value={formData.holiday_name}
                    onChange={(e) =>
                      setFormData({ ...formData, holiday_name: e.target.value })
                    }
                    required
                    className="input-field w-full"
                    placeholder="e.g., New Year's Day"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Date *
                  </label>
                  <input
                    type="date"
                    value={formData.holiday_date}
                    onChange={(e) =>
                      setFormData({ ...formData, holiday_date: e.target.value })
                    }
                    required
                    className="input-field w-full"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Hours *
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max="24"
                    value={formData.hours}
                    onChange={(e) =>
                      setFormData({ ...formData, hours: Number(e.target.value) })
                    }
                    required
                    className="input-field w-full"
                  />
                </div>

                <div className="flex items-center gap-6 pt-8">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.is_paid}
                      onChange={(e) =>
                        setFormData({ ...formData, is_paid: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-gray-700 bg-gray-800 text-teal-600 focus:ring-teal-600"
                    />
                    <span className="text-sm text-gray-300">Paid</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.is_active}
                      onChange={(e) =>
                        setFormData({ ...formData, is_active: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-gray-700 bg-gray-800 text-teal-600 focus:ring-teal-600"
                    />
                    <span className="text-sm text-gray-300">Active</span>
                  </label>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {editingId ? "Update Holiday" : "Add Holiday"}
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={loading}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-100 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Holidays Table */}
        {selectedUnitId && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-800 border-b border-gray-700">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Holiday Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Hours
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Paid
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Active
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {loading && (
                    <tr>
                      <td colSpan={6} className="px-6 py-4 text-center text-gray-400">
                        Loading...
                      </td>
                    </tr>
                  )}
                  {!loading && holidays.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-4 text-center text-gray-400">
                        No holidays found. Click "Seed Federal Holidays" or "Add Holiday" to get started.
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    holidays.map((holiday) => (
                      <tr key={holiday.holiday_id} className="hover:bg-gray-800/50">
                        <td className="px-6 py-4 text-sm text-gray-100">
                          {holiday.holiday_name}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-300">
                          {new Date(holiday.holiday_date + "T00:00:00").toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-300">
                          {Number(holiday.hours).toFixed(2)}
                        </td>
                        <td className="px-6 py-4 text-sm">
                          {holiday.is_paid ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-900/20 text-green-400 border border-green-800">
                              Paid
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-700 text-gray-300 border border-gray-600">
                              Unpaid
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm">
                          {holiday.is_active ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-900/20 text-teal-400 border border-teal-800">
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-700 text-gray-300 border border-gray-600">
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm space-x-2">
                          <button
                            onClick={() => handleEdit(holiday)}
                            className="text-teal-400 hover:text-teal-300 transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(holiday.holiday_id)}
                            className="text-red-400 hover:text-red-300 transition-colors"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
