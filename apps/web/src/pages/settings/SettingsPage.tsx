import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import type { UserPreferences, HoldingCompany, BusinessUnit } from "@/types/database";

export default function SettingsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [tab, setTab] = useState<"prefs" | "company">("prefs");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [holdings, setHoldings] = useState<HoldingCompany[]>([]);
  const [units, setUnits] = useState<BusinessUnit[]>([]);

  const [prefs, setPrefs] = useState({
    theme: "dark",
    default_holding_id: "",
    default_unit_id: "",
    date_format: "MM/DD/YYYY",
    number_format: "1,234.56",
    email_digest: "None",
    notifications_enabled: true,
  });

  // Company settings
  const [company, setCompany] = useState({
    name: "",
    legal_name: "",
    fiscal_year_type: "Calendar",
    default_currency: "USD",
    accounting_basis: "Accrual",
  });

  useEffect(() => {
    async function load() {
      const [hRes, uRes, pRes] = await Promise.all([
        supabase.from("holding_company").select("*").eq("is_active", true),
        supabase.from("business_unit").select("*").eq("is_deleted", false).order("name"),
        user ? supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle() : null,
      ]);
      if (hRes.data) setHoldings(hRes.data);
      if (uRes.data) setUnits(uRes.data);
      if (pRes?.data) {
        const p = pRes.data as UserPreferences;
        setPrefs({
          theme: p.theme || "dark",
          default_holding_id: p.default_holding_id || "",
          default_unit_id: p.default_unit_id || "",
          date_format: p.date_format || "MM/DD/YYYY",
          number_format: p.number_format || "1,234.56",
          email_digest: p.email_digest || "None",
          notifications_enabled: p.notifications_enabled,
        });
      }
      // Load holding company for company tab
      if (hRes.data && hRes.data.length > 0) {
        const h = hRes.data[0];
        setCompany({
          name: h.name,
          legal_name: h.legal_name,
          fiscal_year_type: h.fiscal_year_type,
          default_currency: h.default_currency,
          accounting_basis: h.accounting_basis,
        });
      }
      setLoading(false);
    }
    load();
  }, [user]);

  async function savePrefs() {
    if (!user) return;
    setSaving(true);
    const row = {
      pref_id: `PREF-${user.id.slice(0, 8)}`,
      user_id: user.id,
      ...prefs,
      default_holding_id: prefs.default_holding_id || null,
      default_unit_id: prefs.default_unit_id || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("user_preferences").upsert(row, { onConflict: "user_id" });
    setSaving(false);
    if (error) addToast("Failed to save preferences", "error");
    else addToast("Preferences saved", "success");
  }

  async function saveCompany() {
    if (holdings.length === 0) return;
    setSaving(true);
    const { error } = await supabase
      .from("holding_company")
      .update({
        name: company.name,
        legal_name: company.legal_name,
        fiscal_year_type: company.fiscal_year_type,
        default_currency: company.default_currency,
        accounting_basis: company.accounting_basis,
      })
      .eq("holding_id", holdings[0].holding_id);
    setSaving(false);
    if (error) addToast("Failed to save company settings", "error");
    else addToast("Company settings saved", "success");
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  const tabs = [
    { key: "prefs" as const, label: "Preferences" },
    { key: "company" as const, label: "Company Settings" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Settings</h1>

      <div className="flex gap-1 border-b border-gray-800">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.key
                ? "border-b-2 border-teal-500 text-teal-400"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "prefs" && (
        <div className="max-w-2xl space-y-5 rounded-lg border border-gray-800 bg-gray-900 p-6">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Theme</label>
            <select
              className="input-field"
              value={prefs.theme}
              onChange={(e) => setPrefs((p) => ({ ...p, theme: e.target.value }))}
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Default Holding Company</label>
            <select
              className="input-field"
              value={prefs.default_holding_id}
              onChange={(e) => setPrefs((p) => ({ ...p, default_holding_id: e.target.value }))}
            >
              <option value="">None</option>
              {holdings.map((h) => (
                <option key={h.holding_id} value={h.holding_id}>{h.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Default Business Unit</label>
            <select
              className="input-field"
              value={prefs.default_unit_id}
              onChange={(e) => setPrefs((p) => ({ ...p, default_unit_id: e.target.value }))}
            >
              <option value="">None</option>
              {units.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>{u.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Date Format</label>
            <select
              className="input-field"
              value={prefs.date_format}
              onChange={(e) => setPrefs((p) => ({ ...p, date_format: e.target.value }))}
            >
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Number Format</label>
            <select
              className="input-field"
              value={prefs.number_format}
              onChange={(e) => setPrefs((p) => ({ ...p, number_format: e.target.value }))}
            >
              <option value="1,234.56">1,234.56</option>
              <option value="1.234,56">1.234,56</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Email Digest</label>
            <select
              className="input-field"
              value={prefs.email_digest}
              onChange={(e) => setPrefs((p) => ({ ...p, email_digest: e.target.value }))}
            >
              <option value="None">None</option>
              <option value="Daily">Daily</option>
              <option value="Weekly">Weekly</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="notif-toggle"
              checked={prefs.notifications_enabled}
              onChange={(e) => setPrefs((p) => ({ ...p, notifications_enabled: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-teal-600 focus:ring-teal-500"
            />
            <label htmlFor="notif-toggle" className="text-sm text-gray-300">Enable notifications</label>
          </div>

          <button
            onClick={savePrefs}
            disabled={saving}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      )}

      {tab === "company" && (
        <div className="max-w-2xl space-y-5 rounded-lg border border-gray-800 bg-gray-900 p-6">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Company Name</label>
            <input
              className="input-field"
              value={company.name}
              onChange={(e) => setCompany((c) => ({ ...c, name: e.target.value }))}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Legal Name</label>
            <input
              className="input-field"
              value={company.legal_name}
              onChange={(e) => setCompany((c) => ({ ...c, legal_name: e.target.value }))}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Fiscal Year Type</label>
            <select
              className="input-field"
              value={company.fiscal_year_type}
              onChange={(e) => setCompany((c) => ({ ...c, fiscal_year_type: e.target.value }))}
            >
              <option value="Calendar">Calendar (Jan-Dec)</option>
              <option value="Federal">Federal (Oct-Sep)</option>
              <option value="Custom">Custom</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Default Currency</label>
            <select
              className="input-field"
              value={company.default_currency}
              onChange={(e) => setCompany((c) => ({ ...c, default_currency: e.target.value }))}
            >
              <option value="USD">USD</option>
              <option value="CAD">CAD</option>
              <option value="GBP">GBP</option>
              <option value="EUR">EUR</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-400">Accounting Basis</label>
            <select
              className="input-field"
              value={company.accounting_basis}
              onChange={(e) => setCompany((c) => ({ ...c, accounting_basis: e.target.value }))}
            >
              <option value="Accrual">Accrual</option>
              <option value="Cash">Cash</option>
            </select>
          </div>

          <button
            onClick={saveCompany}
            disabled={saving}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Company Settings"}
          </button>
        </div>
      )}
    </div>
  );
}
