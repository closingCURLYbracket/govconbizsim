import { useEffect, useState } from "react";
import { Link } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  ChartOfAccount,
  AccountType,
  NormalBalance,
  BusinessMode,
} from "@/types/database";

/* ── GovCon Standard Account Ranges ── */

interface RangeInfo {
  prefix: string;
  label: string;
  type: AccountType;
  style: string;
  allowable: boolean;
}

const RANGES: RangeInfo[] = [
  { prefix: "1", label: "1xxx — Assets", type: "Asset", style: "bg-blue-900/40 text-blue-300 border-blue-800/50", allowable: true },
  { prefix: "2", label: "2xxx — Liabilities", type: "Liability", style: "bg-amber-900/40 text-amber-300 border-amber-800/50", allowable: true },
  { prefix: "3", label: "3xxx — Equity", type: "Equity", style: "bg-purple-900/40 text-purple-300 border-purple-800/50", allowable: true },
  { prefix: "4", label: "4xxx — Revenue", type: "Revenue", style: "bg-emerald-900/40 text-emerald-300 border-emerald-800/50", allowable: true },
  { prefix: "5", label: "5xxx — Direct Costs", type: "Expense", style: "bg-sky-900/40 text-sky-300 border-sky-800/50", allowable: true },
  { prefix: "6", label: "6xxx — Fringe", type: "Expense", style: "bg-teal-900/40 text-teal-300 border-teal-800/50", allowable: true },
  { prefix: "7", label: "7xxx — Overhead", type: "Expense", style: "bg-indigo-900/40 text-indigo-300 border-indigo-800/50", allowable: true },
  { prefix: "8", label: "8xxx — G&A", type: "Expense", style: "bg-orange-900/40 text-orange-300 border-orange-800/50", allowable: true },
  { prefix: "9", label: "9xxx — Unallowable", type: "Expense", style: "bg-red-900/40 text-red-300 border-red-800/50", allowable: false },
];

function rangeForAccount(acctNum: string): RangeInfo | undefined {
  const first = acctNum.charAt(0);
  return RANGES.find((r) => r.prefix === first);
}

const ACCOUNT_TYPES: AccountType[] = [
  "Asset", "Liability", "Equity", "Revenue", "Expense",
];
const NORMAL_BALANCES: NormalBalance[] = ["Debit", "Credit"];

function suggestBalance(type: AccountType): NormalBalance {
  switch (type) {
    case "Asset":
    case "Expense":
      return "Debit";
    default:
      return "Credit";
  }
}

/* ── Standard COA Template ── */

interface TemplateAccount {
  account_number: string;
  name: string;
  type: AccountType;
  subtype: string;
  is_allowable: boolean;
  normal_balance: NormalBalance;
}

const STANDARD_COA: TemplateAccount[] = [
  // 1xxx Assets
  { account_number: "1000", name: "Cash - Operating", type: "Asset", subtype: "Cash", is_allowable: true, normal_balance: "Debit" },
  { account_number: "1100", name: "Accounts Receivable", type: "Asset", subtype: "AR", is_allowable: true, normal_balance: "Debit" },
  { account_number: "1200", name: "Unbilled Receivables", type: "Asset", subtype: "Unbilled", is_allowable: true, normal_balance: "Debit" },
  { account_number: "1300", name: "Prepaid Expenses", type: "Asset", subtype: "Prepaid", is_allowable: true, normal_balance: "Debit" },
  { account_number: "1500", name: "Fixed Assets", type: "Asset", subtype: "Fixed_Assets", is_allowable: true, normal_balance: "Debit" },
  { account_number: "1510", name: "Accumulated Depreciation", type: "Asset", subtype: "Depreciation", is_allowable: true, normal_balance: "Credit" },
  // 2xxx Liabilities
  { account_number: "2000", name: "Accounts Payable", type: "Liability", subtype: "AP", is_allowable: true, normal_balance: "Credit" },
  { account_number: "2100", name: "Accrued Payroll", type: "Liability", subtype: "Accrued_Payroll", is_allowable: true, normal_balance: "Credit" },
  { account_number: "2200", name: "Payroll Taxes Payable", type: "Liability", subtype: "Taxes", is_allowable: true, normal_balance: "Credit" },
  { account_number: "2300", name: "Accrued Expenses", type: "Liability", subtype: "Accrued", is_allowable: true, normal_balance: "Credit" },
  { account_number: "2400", name: "Deferred Revenue", type: "Liability", subtype: "Deferred_Revenue", is_allowable: true, normal_balance: "Credit" },
  // 3xxx Equity
  { account_number: "3000", name: "Owner's Equity", type: "Equity", subtype: "Owners_Equity", is_allowable: true, normal_balance: "Credit" },
  { account_number: "3100", name: "Retained Earnings", type: "Equity", subtype: "Retained_Earnings", is_allowable: true, normal_balance: "Credit" },
  // 4xxx Revenue
  { account_number: "4000", name: "Contract Revenue - T&M", type: "Revenue", subtype: "T_and_M", is_allowable: true, normal_balance: "Credit" },
  { account_number: "4100", name: "Contract Revenue - FFP", type: "Revenue", subtype: "FFP", is_allowable: true, normal_balance: "Credit" },
  { account_number: "4200", name: "Contract Revenue - Cost Plus", type: "Revenue", subtype: "Cost_Plus", is_allowable: true, normal_balance: "Credit" },
  { account_number: "4500", name: "Other Revenue", type: "Revenue", subtype: "Other", is_allowable: true, normal_balance: "Credit" },
  // 5xxx Direct Costs
  { account_number: "5000", name: "Direct Labor", type: "Expense", subtype: "Direct_Labor", is_allowable: true, normal_balance: "Debit" },
  { account_number: "5100", name: "Direct Materials", type: "Expense", subtype: "Materials", is_allowable: true, normal_balance: "Debit" },
  { account_number: "5200", name: "Subcontractor Costs", type: "Expense", subtype: "Subcontractors", is_allowable: true, normal_balance: "Debit" },
  { account_number: "5300", name: "Other Direct Costs (ODCs)", type: "Expense", subtype: "ODC", is_allowable: true, normal_balance: "Debit" },
  { account_number: "5400", name: "Travel - Direct", type: "Expense", subtype: "Travel", is_allowable: true, normal_balance: "Debit" },
  // 6xxx Fringe
  { account_number: "6000", name: "Employee Benefits", type: "Expense", subtype: "Benefits", is_allowable: true, normal_balance: "Debit" },
  { account_number: "6100", name: "FICA / Medicare", type: "Expense", subtype: "FICA", is_allowable: true, normal_balance: "Debit" },
  { account_number: "6200", name: "FUTA / SUTA", type: "Expense", subtype: "FUTA", is_allowable: true, normal_balance: "Debit" },
  { account_number: "6300", name: "Workers Compensation", type: "Expense", subtype: "Workers_Comp", is_allowable: true, normal_balance: "Debit" },
  { account_number: "6400", name: "401(k) Match", type: "Expense", subtype: "401k", is_allowable: true, normal_balance: "Debit" },
  { account_number: "6500", name: "PTO / Leave", type: "Expense", subtype: "PTO", is_allowable: true, normal_balance: "Debit" },
  // 7xxx Overhead
  { account_number: "7000", name: "Indirect Labor", type: "Expense", subtype: "Indirect_Labor", is_allowable: true, normal_balance: "Debit" },
  { account_number: "7100", name: "Facilities / Rent", type: "Expense", subtype: "Facilities", is_allowable: true, normal_balance: "Debit" },
  { account_number: "7200", name: "IT Infrastructure", type: "Expense", subtype: "IT", is_allowable: true, normal_balance: "Debit" },
  { account_number: "7300", name: "Depreciation - Overhead", type: "Expense", subtype: "Depreciation", is_allowable: true, normal_balance: "Debit" },
  { account_number: "7400", name: "Utilities", type: "Expense", subtype: "Utilities", is_allowable: true, normal_balance: "Debit" },
  { account_number: "7500", name: "Insurance - General", type: "Expense", subtype: "Insurance", is_allowable: true, normal_balance: "Debit" },
  // 8xxx G&A
  { account_number: "8000", name: "Executive Compensation", type: "Expense", subtype: "Executive", is_allowable: true, normal_balance: "Debit" },
  { account_number: "8100", name: "Business Development", type: "Expense", subtype: "BD", is_allowable: true, normal_balance: "Debit" },
  { account_number: "8200", name: "Administrative Staff", type: "Expense", subtype: "Admin", is_allowable: true, normal_balance: "Debit" },
  { account_number: "8300", name: "Accounting / Finance", type: "Expense", subtype: "Accounting", is_allowable: true, normal_balance: "Debit" },
  { account_number: "8400", name: "Legal Fees", type: "Expense", subtype: "Legal", is_allowable: true, normal_balance: "Debit" },
  { account_number: "8500", name: "Marketing", type: "Expense", subtype: "Marketing", is_allowable: true, normal_balance: "Debit" },
  { account_number: "8600", name: "Professional Development", type: "Expense", subtype: "Training", is_allowable: true, normal_balance: "Debit" },
  // 9xxx Unallowable
  { account_number: "9000", name: "Alcohol / Entertainment", type: "Expense", subtype: "Entertainment", is_allowable: false, normal_balance: "Debit" },
  { account_number: "9100", name: "Lobbying", type: "Expense", subtype: "Lobbying", is_allowable: false, normal_balance: "Debit" },
  { account_number: "9200", name: "Fines & Penalties", type: "Expense", subtype: "Penalties", is_allowable: false, normal_balance: "Debit" },
  { account_number: "9300", name: "Interest Expense", type: "Expense", subtype: "Interest", is_allowable: false, normal_balance: "Debit" },
  { account_number: "9400", name: "Donations / Contributions", type: "Expense", subtype: "Donations", is_allowable: false, normal_balance: "Debit" },
  { account_number: "9500", name: "Bad Debt Expense", type: "Expense", subtype: "Bad_Debt", is_allowable: false, normal_balance: "Debit" },
];

/* ── BU type with mode ── */

interface BUOption {
  unit_id: string;
  name: string;
  mode: BusinessMode;
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<ChartOfAccount[]>([]);
  const [units, setUnits] = useState<BUOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [unitFilter, setUnitFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState<AccountType | "All">("All");
  const [allowableFilter, setAllowableFilter] = useState<
    "All" | "Yes" | "No"
  >("All");

  // Collapsed ranges
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  // Form
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    unit_id: "",
    account_number: "",
    name: "",
    type: "Expense" as AccountType,
    subtype: "",
    is_allowable: true,
    normal_balance: "Debit" as NormalBalance,
    is_active: true,
  });

  // Template
  const [creatingTemplate, setCreatingTemplate] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    const [acctRes, unitRes] = await Promise.all([
      supabase
        .from("chart_of_accounts")
        .select("*")
        .order("account_number"),
      supabase
        .from("business_unit")
        .select("unit_id, name, mode")
        .eq("is_deleted", false)
        .order("name"),
    ]);
    if (acctRes.data) setAccounts(acctRes.data as ChartOfAccount[]);
    if (unitRes.data) setUnits(unitRes.data as BUOption[]);
    setLoading(false);
  }

  // Determine if the selected BU is GovCon mode
  const selectedUnit = units.find((u) => u.unit_id === unitFilter);
  const isGovCon = unitFilter === "All" || selectedUnit?.mode === "GovCon";

  const filtered = accounts.filter((a) => {
    if (unitFilter !== "All" && a.unit_id !== unitFilter) return false;
    if (typeFilter !== "All" && a.type !== typeFilter) return false;
    if (allowableFilter === "Yes" && !a.is_allowable) return false;
    if (allowableFilter === "No" && a.is_allowable) return false;
    return true;
  });

  // Group by account range (1xxx, 2xxx, etc.)
  const rangeGroups = RANGES.map((range) => {
    const items = filtered.filter(
      (a) => a.account_number.charAt(0) === range.prefix
    );
    return { range, items };
  }).filter((g) => g.items.length > 0);

  function toggleCollapse(prefix: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(prefix)) next.delete(prefix);
      else next.add(prefix);
      return next;
    });
  }

  function unitName(uid: string) {
    return units.find((u) => u.unit_id === uid)?.name ?? "—";
  }

  function openCreate() {
    setEditId(null);
    setForm({
      unit_id: unitFilter !== "All" ? unitFilter : units[0]?.unit_id ?? "",
      account_number: "",
      name: "",
      type: "Expense",
      subtype: "",
      is_allowable: true,
      normal_balance: "Debit",
      is_active: true,
    });
    setShowForm(true);
    setError("");
  }

  function openEdit(acct: ChartOfAccount) {
    setEditId(acct.account_id);
    setForm({
      unit_id: acct.unit_id,
      account_number: acct.account_number,
      name: acct.name,
      type: acct.type,
      subtype: acct.subtype ?? "",
      is_allowable: acct.is_allowable,
      normal_balance: acct.normal_balance,
      is_active: acct.is_active,
    });
    setShowForm(true);
    setError("");
  }

  /** When account number changes, auto-suggest type + allowable. */
  function handleAcctNumChange(value: string) {
    const range = rangeForAccount(value);
    setForm((f) => ({
      ...f,
      account_number: value,
      type: range?.type ?? f.type,
      normal_balance: range ? suggestBalance(range.type) : f.normal_balance,
      is_allowable: value.startsWith("9") ? false : f.is_allowable,
    }));
  }

  async function saveAccount() {
    setSaving(true);
    setError("");

    if (!form.unit_id) {
      setError("Business unit is required.");
      setSaving(false);
      return;
    }
    if (!form.account_number.trim()) {
      setError("Account number is required.");
      setSaving(false);
      return;
    }
    if (!form.name.trim()) {
      setError("Account name is required.");
      setSaving(false);
      return;
    }

    const payload = {
      unit_id: form.unit_id,
      account_number: form.account_number.trim(),
      name: form.name.trim(),
      type: form.type,
      subtype: form.subtype.trim() || null,
      is_allowable: form.is_allowable,
      normal_balance: form.normal_balance,
      is_active: form.is_active,
    };

    if (editId) {
      const { error: err } = await supabase
        .from("chart_of_accounts")
        .update(payload)
        .eq("account_id", editId);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
    } else {
      const { error: err } = await supabase
        .from("chart_of_accounts")
        .insert(payload);
      if (err) {
        setError(err.message);
        setSaving(false);
        return;
      }
    }

    setShowForm(false);
    setEditId(null);
    setSaving(false);
    await loadData();
  }

  async function deleteAccount(id: string) {
    if (!window.confirm("Delete this account?")) return;
    await supabase.from("chart_of_accounts").delete().eq("account_id", id);
    await loadData();
  }

  async function createStandardTemplate() {
    const targetUnit =
      unitFilter !== "All" ? unitFilter : units[0]?.unit_id ?? "";
    if (!targetUnit) {
      setError("Select a business unit first.");
      return;
    }

    const buName = unitName(targetUnit);
    if (
      !window.confirm(
        `Create ${STANDARD_COA.length} standard accounts for "${buName}"?\n\nExisting accounts with the same numbers will be skipped.`
      )
    )
      return;

    setCreatingTemplate(true);
    setError("");

    // Get existing account numbers for this BU
    const { data: existing } = await supabase
      .from("chart_of_accounts")
      .select("account_number")
      .eq("unit_id", targetUnit);

    const existingNums = new Set(
      (existing ?? []).map((a: { account_number: string }) => a.account_number)
    );

    const toInsert = STANDARD_COA.filter(
      (a) => !existingNums.has(a.account_number)
    ).map((a) => ({
      unit_id: targetUnit,
      ...a,
      is_active: true,
    }));

    if (toInsert.length === 0) {
      setError("All standard accounts already exist for this business unit.");
      setCreatingTemplate(false);
      return;
    }

    const { error: err } = await supabase
      .from("chart_of_accounts")
      .insert(toInsert);

    if (err) {
      setError(err.message);
      setCreatingTemplate(false);
      return;
    }

    setCreatingTemplate(false);
    await loadData();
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
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/financials" className="hover:text-gray-300">
          Financials
        </Link>
        <span>/</span>
        <span className="text-gray-300">Chart of Accounts</span>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Chart of Accounts</h1>
          <p className="mt-1 text-sm text-gray-400">
            {filtered.length} account{filtered.length !== 1 ? "s" : ""}
            {allowableFilter === "No" && (
              <span className="ml-2 text-red-400">
                (showing unallowable only)
              </span>
            )}
            {!isGovCon && (
              <span className="ml-2 text-gray-500">(Commercial mode)</span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={createStandardTemplate}
            disabled={creatingTemplate}
            className="rounded-md border border-gray-700 px-3 py-2 text-sm font-medium text-gray-300 hover:bg-gray-800 hover:text-white disabled:opacity-50"
          >
            {creatingTemplate ? "Creating..." : "Standard COA Template"}
          </button>
          <button
            onClick={openCreate}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
          >
            New Account
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="input-field w-auto"
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
        >
          <option value="All">All Business Units</option>
          {units.map((u) => (
            <option key={u.unit_id} value={u.unit_id}>
              {u.name} ({u.mode})
            </option>
          ))}
        </select>
        <select
          className="input-field w-auto"
          value={typeFilter}
          onChange={(e) =>
            setTypeFilter(e.target.value as AccountType | "All")
          }
        >
          <option value="All">All Types</option>
          {ACCOUNT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        {isGovCon && (
          <select
            className="input-field w-auto"
            value={allowableFilter}
            onChange={(e) =>
              setAllowableFilter(e.target.value as "All" | "Yes" | "No")
            }
          >
            <option value="All">Allowable: All</option>
            <option value="Yes">Allowable Only</option>
            <option value="No">Unallowable Only</option>
          </select>
        )}
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">
            {editId ? "Edit Account" : "New Account"}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Business Unit <span className="text-red-400">*</span>
              </label>
              <select
                className="input-field"
                value={form.unit_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, unit_id: e.target.value }))
                }
              >
                <option value="">Select...</option>
                {units.map((u) => (
                  <option key={u.unit_id} value={u.unit_id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Account Number <span className="text-red-400">*</span>
              </label>
              <input
                className="input-field"
                value={form.account_number}
                onChange={(e) => handleAcctNumChange(e.target.value)}
                placeholder="e.g. 5100"
              />
              {form.account_number && (
                <p className="mt-1 text-xs text-gray-500">
                  {rangeForAccount(form.account_number)?.label ?? "Unknown range"}
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Name <span className="text-red-400">*</span>
              </label>
              <input
                className="input-field"
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
                placeholder="e.g. Direct Labor"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Type
              </label>
              <select
                className="input-field"
                value={form.type}
                onChange={(e) => {
                  const newType = e.target.value as AccountType;
                  setForm((f) => ({
                    ...f,
                    type: newType,
                    normal_balance: suggestBalance(newType),
                  }));
                }}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Subtype
              </label>
              <input
                className="input-field"
                value={form.subtype}
                onChange={(e) =>
                  setForm((f) => ({ ...f, subtype: e.target.value }))
                }
                placeholder="e.g. Direct_Labor, Fringe, Cash"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Normal Balance
              </label>
              <select
                className="input-field"
                value={form.normal_balance}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    normal_balance: e.target.value as NormalBalance,
                  }))
                }
              >
                {NORMAL_BALANCES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-6">
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={form.is_allowable}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      is_allowable: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-teal-600 focus:ring-teal-500"
                />
                Allowable
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      is_active: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-teal-600 focus:ring-teal-500"
                />
                Active
              </label>
            </div>
          </div>

          {/* 9xxx auto-suggest warning */}
          {form.account_number.startsWith("9") && (
            <div className="rounded-md border border-red-700/50 bg-red-900/20 px-4 py-2.5 text-xs text-red-300">
              9xxx accounts are classified as Unallowable. These costs cannot
              be billed to government contracts per FAR Part 31.
            </div>
          )}

          {/* Generic unallowable warning for non-9xxx */}
          {!form.is_allowable && !form.account_number.startsWith("9") && (
            <div className="rounded-md border border-amber-700/50 bg-amber-900/20 px-4 py-2.5 text-xs text-amber-300">
              Unallowable costs cannot be billed to government contracts (FAR
              Part 31).
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={saveAccount}
              disabled={saving}
              className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
            >
              {saving ? "Saving..." : editId ? "Save" : "Create"}
            </button>
            <button
              onClick={() => {
                setShowForm(false);
                setError("");
              }}
              className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Grouped by range */}
      {rangeGroups.map(({ range, items }) => {
        const isCollapsed = collapsed.has(range.prefix);
        const is9xxx = range.prefix === "9";

        return (
          <div key={range.prefix}>
            {/* Collapsible range header */}
            <button
              onClick={() => toggleCollapse(range.prefix)}
              className={`flex w-full items-center justify-between rounded-t-lg border px-4 py-2.5 text-left ${
                is9xxx && isGovCon
                  ? "border-red-800/60 bg-red-950/40"
                  : "border-gray-800 bg-gray-900/80"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-xs text-gray-500">
                  {isCollapsed ? "+" : "−"}
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-xs font-semibold ${range.style}`}
                >
                  {range.label}
                </span>
                <span className="text-xs text-gray-500">
                  {items.length} account{items.length !== 1 ? "s" : ""}
                </span>
              </div>
              {is9xxx && isGovCon && (
                <span className="rounded-full bg-red-900/50 px-2 py-0.5 text-xs font-medium text-red-300">
                  FAR 31 Unallowable
                </span>
              )}
            </button>

            {!isCollapsed && (
              <div
                className={`overflow-x-auto rounded-b-lg border border-t-0 ${
                  is9xxx && isGovCon ? "border-red-800/60" : "border-gray-800"
                }`}
              >
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-gray-800 bg-gray-900/50">
                    <tr>
                      <th className="px-4 py-2.5 font-medium text-gray-400">
                        Acct #
                      </th>
                      <th className="px-4 py-2.5 font-medium text-gray-400">
                        Name
                      </th>
                      {unitFilter === "All" && (
                        <th className="px-4 py-2.5 font-medium text-gray-400">
                          BU
                        </th>
                      )}
                      <th className="px-4 py-2.5 font-medium text-gray-400">
                        Subtype
                      </th>
                      {isGovCon && (
                        <th className="px-4 py-2.5 font-medium text-gray-400">
                          DCAA
                        </th>
                      )}
                      <th className="px-4 py-2.5 font-medium text-gray-400">
                        Balance
                      </th>
                      <th className="px-4 py-2.5 font-medium text-gray-400">
                        Status
                      </th>
                      <th className="px-4 py-2.5 w-20" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {items.map((a) => {
                      const isUnallowable9 =
                        a.account_number.startsWith("9") && isGovCon;
                      return (
                        <tr
                          key={a.account_id}
                          className={`transition-colors hover:bg-gray-800/60 ${
                            !a.is_active
                              ? "bg-gray-900/50 opacity-60"
                              : isUnallowable9
                                ? "bg-red-950/20"
                                : "bg-gray-900"
                          }`}
                        >
                          <td className="px-4 py-2.5 font-mono text-sm text-white">
                            {a.account_number}
                          </td>
                          <td className="px-4 py-2.5 text-white">{a.name}</td>
                          {unitFilter === "All" && (
                            <td className="px-4 py-2.5 text-gray-400">
                              {unitName(a.unit_id)}
                            </td>
                          )}
                          <td className="px-4 py-2.5 text-gray-400">
                            {a.subtype ?? "—"}
                          </td>
                          {isGovCon && (
                            <td className="px-4 py-2.5">
                              {a.is_allowable ? (
                                <span className="rounded-full bg-emerald-900/50 px-2 py-0.5 text-xs font-medium text-emerald-300">
                                  Allowable
                                </span>
                              ) : (
                                <span className="rounded-full bg-red-900/50 px-2 py-0.5 text-xs font-medium text-red-300">
                                  Unallowable
                                </span>
                              )}
                            </td>
                          )}
                          <td className="px-4 py-2.5 text-gray-400">
                            {a.normal_balance}
                          </td>
                          <td className="px-4 py-2.5">
                            {a.is_active ? (
                              <span className="text-xs text-emerald-400">
                                Active
                              </span>
                            ) : (
                              <span className="text-xs text-gray-600">
                                Inactive
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 flex gap-2">
                            <button
                              onClick={() => openEdit(a)}
                              className="text-gray-500 hover:text-teal-400 text-xs"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => deleteAccount(a.account_id)}
                              className="text-gray-600 hover:text-red-400 text-xs"
                            >
                              Del
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}

      {filtered.length === 0 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 py-12 text-center text-sm text-gray-500">
          No accounts found. Use "Standard COA Template" to create the full
          GovCon account structure.
        </div>
      )}
    </div>
  );
}
