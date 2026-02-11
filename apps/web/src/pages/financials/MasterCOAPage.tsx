import { useState, useEffect } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/contexts/ToastContext";

type AccountType = "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
type NormalBalance = "Debit" | "Credit";

interface ChartOfAccount {
  account_id: string;
  unit_id: string;
  account_number: string;
  name: string;
  type: AccountType;
  subtype: string | null;
  is_allowable: boolean;
  normal_balance: NormalBalance;
  is_active: boolean;
  unit_name?: string;
}

interface BusinessUnit {
  unit_id: string;
  name: string;
}

interface EditState {
  account_id: string;
  name: string;
  subtype: string;
  is_allowable: boolean;
  normal_balance: NormalBalance;
  is_active: boolean;
}

const suggestSubtype = (accountNumber: string): string => {
  const num = parseInt(accountNumber);
  if (isNaN(num)) return "";

  if (num >= 1000 && num < 2000) {
    if (num < 1100) return "Cash";
    if (num < 1200) return "AR";
    if (num < 1300) return "Unbilled";
    if (num < 1400) return "Prepaid";
    return "Fixed_Assets";
  } else if (num >= 5000 && num < 6000) {
    if (num < 5100) return "Direct_Labor";
    if (num < 5200) return "Materials";
    if (num < 5300) return "Subcontractors";
    if (num < 5400) return "ODC";
    return "Travel";
  } else if (num >= 6000 && num < 7000) {
    if (num < 6100) return "Benefits";
    if (num < 6200) return "FICA";
    if (num < 6300) return "FUTA";
    if (num < 6400) return "Workers_Comp";
    if (num < 6500) return "401k";
    return "PTO";
  } else if (num >= 7000 && num < 8000) {
    if (num < 7100) return "Indirect_Labor";
    if (num < 7200) return "Facilities";
    if (num < 7300) return "IT";
    return "Depreciation";
  } else if (num >= 8000 && num < 9000) {
    if (num < 8100) return "Executive";
    if (num < 8200) return "BD";
    if (num < 8300) return "Admin";
    if (num < 8400) return "Accounting";
    return "Legal";
  } else if (num >= 9000 && num < 10000) {
    if (num < 9100) return "Entertainment";
    if (num < 9200) return "Lobbying";
    if (num < 9300) return "Penalties";
    return "Interest";
  }
  return "";
};

export default function MasterCOAPage() {
  const { addToast } = useToast();
  const [accounts, setAccounts] = useState<ChartOfAccount[]>([]);
  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [allowableFilter, setAllowableFilter] = useState<string>("all");
  const [searchText, setSearchText] = useState("");

  // Selection and editing
  const [selectedAccounts, setSelectedAccounts] = useState<Set<string>>(new Set());
  const [editingAccount, setEditingAccount] = useState<EditState | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      // Load business units
      const { data: unitsData, error: unitsError } = await supabase
        .from("business_unit")
        .select("unit_id, name")
        .eq("is_deleted", false)
        .order("name");

      if (unitsError) throw unitsError;
      setBusinessUnits(unitsData || []);

      // Load all accounts with unit names
      const { data: accountsData, error: accountsError } = await supabase
        .from("chart_of_accounts")
        .select(`
          account_id,
          unit_id,
          account_number,
          name,
          type,
          subtype,
          is_allowable,
          normal_balance,
          is_active,
          business_unit!inner(name)
        `)
        .order("account_number")
        .order("unit_id");

      if (accountsError) throw accountsError;

      const formattedAccounts = (accountsData || []).map((acc: any) => ({
        ...acc,
        unit_name: acc.business_unit?.name || "Unknown",
      }));

      setAccounts(formattedAccounts);
    } catch (error) {
      console.error("Error loading data:", error);
    } finally {
      setLoading(false);
    }
  };

  const filteredAccounts = accounts.filter((acc) => {
    if (selectedUnits.length > 0 && !selectedUnits.includes(acc.unit_id)) return false;
    if (typeFilter !== "all" && acc.type !== typeFilter) return false;
    if (activeFilter === "active" && !acc.is_active) return false;
    if (activeFilter === "inactive" && acc.is_active) return false;
    if (allowableFilter === "allowable" && !acc.is_allowable) return false;
    if (allowableFilter === "unallowable" && acc.is_allowable) return false;
    if (searchText) {
      const search = searchText.toLowerCase();
      if (
        !acc.account_number.toLowerCase().includes(search) &&
        !acc.name.toLowerCase().includes(search)
      ) {
        return false;
      }
    }
    return true;
  });

  // Statistics
  const stats = {
    total: filteredAccounts.length,
    byType: {
      Asset: filteredAccounts.filter((a) => a.type === "Asset").length,
      Liability: filteredAccounts.filter((a) => a.type === "Liability").length,
      Equity: filteredAccounts.filter((a) => a.type === "Equity").length,
      Revenue: filteredAccounts.filter((a) => a.type === "Revenue").length,
      Expense: filteredAccounts.filter((a) => a.type === "Expense").length,
    },
    activePercent:
      filteredAccounts.length > 0
        ? Math.round(
            (filteredAccounts.filter((a) => a.is_active).length / filteredAccounts.length) * 100
          )
        : 0,
  };

  const handleEdit = (account: ChartOfAccount) => {
    setEditingAccount({
      account_id: account.account_id,
      name: account.name,
      subtype: account.subtype || "",
      is_allowable: account.is_allowable,
      normal_balance: account.normal_balance,
      is_active: account.is_active,
    });
  };

  const handleSave = async () => {
    if (!editingAccount) return;

    try {
      const { error } = await supabase
        .from("chart_of_accounts")
        .update({
          name: editingAccount.name,
          subtype: editingAccount.subtype || null,
          is_allowable: editingAccount.is_allowable,
          normal_balance: editingAccount.normal_balance,
          is_active: editingAccount.is_active,
        })
        .eq("account_id", editingAccount.account_id);

      if (error) throw error;

      await loadData();
      setEditingAccount(null);
    } catch (error) {
      console.error("Error saving account:", error);
      addToast("Failed to save account", "error");
    }
  };

  const handleCancel = () => {
    setEditingAccount(null);
  };

  const handleDelete = async (accountId: string) => {
    if (!window.confirm("Are you sure you want to delete this account?")) return;

    try {
      const { error } = await supabase
        .from("chart_of_accounts")
        .delete()
        .eq("account_id", accountId);

      if (error) throw error;

      await loadData();
      setSelectedAccounts((prev) => {
        const next = new Set(prev);
        next.delete(accountId);
        return next;
      });
    } catch (error) {
      console.error("Error deleting account:", error);
      addToast("Failed to delete account", "error");
    }
  };

  const handleBulkUpdate = async (updates: Partial<ChartOfAccount>) => {
    if (selectedAccounts.size === 0) return;

    try {
      const accountIds = Array.from(selectedAccounts);

      for (const accountId of accountIds) {
        const { error } = await supabase
          .from("chart_of_accounts")
          .update(updates)
          .eq("account_id", accountId);

        if (error) throw error;
      }

      await loadData();
      setSelectedAccounts(new Set());
    } catch (error) {
      console.error("Error updating accounts:", error);
      addToast("Failed to update accounts", "error");
    }
  };

  const toggleSelectAll = () => {
    if (selectedAccounts.size === filteredAccounts.length) {
      setSelectedAccounts(new Set());
    } else {
      setSelectedAccounts(new Set(filteredAccounts.map((a) => a.account_id)));
    }
  };

  const toggleSelect = (accountId: string) => {
    setSelectedAccounts((prev) => {
      const next = new Set(prev);
      if (next.has(accountId)) {
        next.delete(accountId);
      } else {
        next.add(accountId);
      }
      return next;
    });
  };

  const toggleUnitFilter = (unitId: string) => {
    setSelectedUnits((prev) => {
      if (prev.includes(unitId)) {
        return prev.filter((id) => id !== unitId);
      } else {
        return [...prev, unitId];
      }
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-gray-400">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6">
      {/* Breadcrumb */}
      <div className="mb-6 flex items-center gap-2 text-sm text-gray-400">
        <Link to="/financials" className="hover:text-teal-400 transition-colors">
          Financials
        </Link>
        <span>/</span>
        <Link to="/financials/accounts" className="hover:text-teal-400 transition-colors">
          Chart of Accounts
        </Link>
        <span>/</span>
        <span className="text-gray-100">Master Editor</span>
      </div>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-100 mb-2">Master Chart of Accounts</h1>
        <p className="text-gray-400">View and edit all accounts across all business units</p>
      </div>

      {/* Statistics Bar */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
        <div className="grid grid-cols-7 gap-4">
          <div>
            <div className="text-sm text-gray-400 mb-1">Total Accounts</div>
            <div className="text-2xl font-bold text-gray-100">{stats.total}</div>
          </div>
          <div>
            <div className="text-sm text-gray-400 mb-1">Assets</div>
            <div className="text-2xl font-bold text-blue-400">{stats.byType.Asset}</div>
          </div>
          <div>
            <div className="text-sm text-gray-400 mb-1">Liabilities</div>
            <div className="text-2xl font-bold text-red-400">{stats.byType.Liability}</div>
          </div>
          <div>
            <div className="text-sm text-gray-400 mb-1">Equity</div>
            <div className="text-2xl font-bold text-purple-400">{stats.byType.Equity}</div>
          </div>
          <div>
            <div className="text-sm text-gray-400 mb-1">Revenue</div>
            <div className="text-2xl font-bold text-green-400">{stats.byType.Revenue}</div>
          </div>
          <div>
            <div className="text-sm text-gray-400 mb-1">Expense</div>
            <div className="text-2xl font-bold text-orange-400">{stats.byType.Expense}</div>
          </div>
          <div>
            <div className="text-sm text-gray-400 mb-1">Active</div>
            <div className="text-2xl font-bold text-teal-400">{stats.activePercent}%</div>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          {/* Business Unit Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Business Units
            </label>
            <div className="flex flex-wrap gap-2">
              {businessUnits.map((unit) => (
                <button
                  key={unit.unit_id}
                  onClick={() => toggleUnitFilter(unit.unit_id)}
                  className={`px-3 py-1 rounded text-sm transition-colors ${
                    selectedUnits.includes(unit.unit_id)
                      ? "bg-teal-600 text-white"
                      : "bg-gray-800 text-gray-300 hover:bg-gray-700"
                  }`}
                >
                  {unit.name}
                </button>
              ))}
              {selectedUnits.length > 0 && (
                <button
                  onClick={() => setSelectedUnits([])}
                  className="px-3 py-1 rounded text-sm bg-gray-700 text-gray-300 hover:bg-gray-600"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Search */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Search</label>
            <input
              type="text"
              placeholder="Account number or name..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="input-field w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Type Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Type</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input-field w-full"
            >
              <option value="all">All Types</option>
              <option value="Asset">Asset</option>
              <option value="Liability">Liability</option>
              <option value="Equity">Equity</option>
              <option value="Revenue">Revenue</option>
              <option value="Expense">Expense</option>
            </select>
          </div>

          {/* Active Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Status</label>
            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
              className="input-field w-full"
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>

          {/* Allowable Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Allowability</label>
            <select
              value={allowableFilter}
              onChange={(e) => setAllowableFilter(e.target.value)}
              className="input-field w-full"
            >
              <option value="all">All</option>
              <option value="allowable">Allowable Only</option>
              <option value="unallowable">Unallowable Only</option>
            </select>
          </div>
        </div>

        {/* Bulk Actions */}
        {selectedAccounts.size > 0 && (
          <div className="mt-4 pt-4 border-t border-gray-800">
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-400">
                {selectedAccounts.size} account(s) selected
              </span>
              <button
                onClick={() => handleBulkUpdate({ is_active: true })}
                className="px-3 py-1 bg-teal-600 text-white rounded text-sm hover:bg-teal-700 transition-colors"
              >
                Activate Selected
              </button>
              <button
                onClick={() => handleBulkUpdate({ is_active: false })}
                className="px-3 py-1 bg-gray-700 text-white rounded text-sm hover:bg-gray-600 transition-colors"
              >
                Deactivate Selected
              </button>
              <button
                onClick={() => handleBulkUpdate({ is_allowable: true })}
                className="px-3 py-1 bg-green-600 text-white rounded text-sm hover:bg-green-700 transition-colors"
              >
                Set Allowable
              </button>
              <button
                onClick={() => handleBulkUpdate({ is_allowable: false })}
                className="px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700 transition-colors"
              >
                Set Unallowable
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-800 border-b border-gray-700">
              <tr>
                <th className="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={
                      filteredAccounts.length > 0 &&
                      selectedAccounts.size === filteredAccounts.length
                    }
                    onChange={toggleSelectAll}
                    className="rounded border-gray-600 bg-gray-700 text-teal-600 focus:ring-teal-600"
                  />
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">
                  Acct #
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">Name</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">BU</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">Type</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">
                  Subtype
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">
                  Allowable
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">
                  Balance
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">
                  Active
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-300">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-gray-400">
                    No accounts found
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((account) => {
                  const isEditing = editingAccount?.account_id === account.account_id;

                  return (
                    <tr
                      key={account.account_id}
                      className="hover:bg-gray-800/50 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedAccounts.has(account.account_id)}
                          onChange={() => toggleSelect(account.account_id)}
                          className="rounded border-gray-600 bg-gray-700 text-teal-600 focus:ring-teal-600"
                        />
                      </td>
                      <td className="px-4 py-3 text-sm font-mono text-gray-300">
                        {account.account_number}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editingAccount.name}
                            onChange={(e) =>
                              setEditingAccount({ ...editingAccount, name: e.target.value })
                            }
                            className="input-field w-full"
                          />
                        ) : (
                          account.name
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-400">{account.unit_name}</td>
                      <td className="px-4 py-3 text-sm">
                        <span
                          className={`px-2 py-1 rounded text-xs font-medium ${
                            account.type === "Asset"
                              ? "bg-blue-900/30 text-blue-400"
                              : account.type === "Liability"
                              ? "bg-red-900/30 text-red-400"
                              : account.type === "Equity"
                              ? "bg-purple-900/30 text-purple-400"
                              : account.type === "Revenue"
                              ? "bg-green-900/30 text-green-400"
                              : "bg-orange-900/30 text-orange-400"
                          }`}
                        >
                          {account.type}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editingAccount.subtype}
                            onChange={(e) =>
                              setEditingAccount({ ...editingAccount, subtype: e.target.value })
                            }
                            placeholder={suggestSubtype(account.account_number)}
                            className="input-field w-full"
                          />
                        ) : (
                          account.subtype || <span className="text-gray-500">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {isEditing ? (
                          <select
                            value={editingAccount.is_allowable ? "true" : "false"}
                            onChange={(e) =>
                              setEditingAccount({
                                ...editingAccount,
                                is_allowable: e.target.value === "true",
                              })
                            }
                            className="input-field"
                          >
                            <option value="true">Yes</option>
                            <option value="false">No</option>
                          </select>
                        ) : (
                          <span
                            className={`px-2 py-1 rounded text-xs font-medium ${
                              account.is_allowable
                                ? "bg-green-900/30 text-green-400"
                                : "bg-red-900/30 text-red-400"
                            }`}
                          >
                            {account.is_allowable ? "Yes" : "No"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-300">
                        {isEditing ? (
                          <select
                            value={editingAccount.normal_balance}
                            onChange={(e) =>
                              setEditingAccount({
                                ...editingAccount,
                                normal_balance: e.target.value as NormalBalance,
                              })
                            }
                            className="input-field"
                          >
                            <option value="Debit">Debit</option>
                            <option value="Credit">Credit</option>
                          </select>
                        ) : (
                          account.normal_balance
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {isEditing ? (
                          <select
                            value={editingAccount.is_active ? "true" : "false"}
                            onChange={(e) =>
                              setEditingAccount({
                                ...editingAccount,
                                is_active: e.target.value === "true",
                              })
                            }
                            className="input-field"
                          >
                            <option value="true">Yes</option>
                            <option value="false">No</option>
                          </select>
                        ) : (
                          <span
                            className={`px-2 py-1 rounded text-xs font-medium ${
                              account.is_active
                                ? "bg-teal-900/30 text-teal-400"
                                : "bg-gray-700 text-gray-400"
                            }`}
                          >
                            {account.is_active ? "Active" : "Inactive"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={handleSave}
                              className="px-3 py-1 bg-teal-600 text-white rounded text-xs hover:bg-teal-700 transition-colors"
                            >
                              Save
                            </button>
                            <button
                              onClick={handleCancel}
                              className="px-3 py-1 bg-gray-700 text-white rounded text-xs hover:bg-gray-600 transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleEdit(account)}
                              className="text-teal-400 hover:text-teal-300 transition-colors"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDelete(account.account_id)}
                              className="text-red-400 hover:text-red-300 transition-colors"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
