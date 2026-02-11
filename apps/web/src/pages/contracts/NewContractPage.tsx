import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  ContractType,
  VehicleType,
  ContractStatus,
  RevenueMethod,
} from "@/types/database";

const CONTRACT_TYPES: ContractType[] = [
  "FFP", "T_and_M", "Cost_Plus", "CPFF", "CPAF", "CPIF",
  "IDIQ", "BPA", "GSA",
  "Fixed_Price", "Hourly", "Retainer", "Subscription", "Milestone",
];
const VEHICLE_TYPES: VehicleType[] = [
  "Prime", "Subcontract", "IDIQ", "GWAC", "BPA", "GSA_Schedule", "Commercial",
];
const CONTRACT_STATUSES: ContractStatus[] = [
  "Pursuit", "Proposal", "Submitted", "Awarded",
  "Active", "Closeout", "Completed", "Lost",
];
const REVENUE_METHODS: RevenueMethod[] = [
  "POC", "Completed_Contract", "Milestone", "Time_and_Materials",
];

export default function NewContractPage() {
  const navigate = useNavigate();
  const [units, setUnits] = useState<{ unit_id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    contract_number: "",
    customer_name: "",
    contract_type: "FFP" as ContractType,
    vehicle_type: "" as string,
    status: "Pursuit" as ContractStatus,
    revenue_method: "" as string,
    unit_id: "",
    start_date: "",
    end_date: "",
    total_value: "",
    ceiling_value: "",
    funded_value: "",
    win_probability: "",
    margin_target: "",
    fixed_fee: "",
    payment_terms: "",
  });

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("business_unit")
        .select("unit_id, name")
        .eq("is_deleted", false)
        .order("name");
      if (data) setUnits(data);
    }
    load();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    if (!form.name || !form.unit_id) {
      setError("Contract name and business unit are required.");
      setSaving(false);
      return;
    }

    const ceiling = form.ceiling_value ? Number(form.ceiling_value) : null;
    const funded = form.funded_value ? Number(form.funded_value) : null;

    const { data, error: err } = await supabase
      .from("contract")
      .insert({
        name: form.name,
        contract_number: form.contract_number || null,
        customer_name: form.customer_name || null,
        contract_type: form.contract_type,
        vehicle_type: (form.vehicle_type as VehicleType) || null,
        status: form.status,
        revenue_method: (form.revenue_method as RevenueMethod) || null,
        unit_id: form.unit_id,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        total_value: form.total_value ? Number(form.total_value) : null,
        ceiling_value: ceiling,
        funded_value: funded,
        unfunded_value:
          ceiling != null && funded != null ? ceiling - funded : null,
        win_probability: form.win_probability
          ? Number(form.win_probability)
          : null,
        margin_target: form.margin_target
          ? Number(form.margin_target)
          : null,
        fixed_fee: form.fixed_fee
          ? Number(form.fixed_fee)
          : null,
        payment_terms: form.payment_terms || null,
      })
      .select("contract_id")
      .single();

    if (err) {
      setError(err.message);
      setSaving(false);
      return;
    }

    navigate(`/contracts/${data.contract_id}`);
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/contracts" className="hover:text-gray-300">
          Contracts
        </Link>
        <span>/</span>
        <span className="text-gray-300">New Contract</span>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <form
        onSubmit={submit}
        className="rounded-lg border border-gray-800 bg-gray-900 p-6"
      >
        <h2 className="mb-5 text-lg font-semibold text-white">
          New Contract
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Contract Name" required>
            <input
              className="input-field"
              value={form.name}
              onChange={(e) =>
                setForm((f) => ({ ...f, name: e.target.value }))
              }
              required
            />
          </Field>
          <Field label="Contract Number">
            <input
              className="input-field"
              value={form.contract_number}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  contract_number: e.target.value,
                }))
              }
              placeholder="e.g. FA8721-24-C-0001"
            />
          </Field>
          <Field label="Customer">
            <input
              className="input-field"
              value={form.customer_name}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  customer_name: e.target.value,
                }))
              }
            />
          </Field>
          <Field label="Business Unit" required>
            <select
              className="input-field"
              value={form.unit_id}
              onChange={(e) =>
                setForm((f) => ({ ...f, unit_id: e.target.value }))
              }
              required
            >
              <option value="">Select...</option>
              {units.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Contract Type" required>
            <select
              className="input-field"
              value={form.contract_type}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  contract_type: e.target.value as ContractType,
                }))
              }
            >
              {CONTRACT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Vehicle Type">
            <select
              className="input-field"
              value={form.vehicle_type}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  vehicle_type: e.target.value,
                }))
              }
            >
              <option value="">None</option>
              {VEHICLE_TYPES.map((v) => (
                <option key={v} value={v}>
                  {v.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select
              className="input-field"
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  status: e.target.value as ContractStatus,
                }))
              }
            >
              {CONTRACT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Revenue Method">
            <select
              className="input-field"
              value={form.revenue_method}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  revenue_method: e.target.value,
                }))
              }
            >
              <option value="">None</option>
              {REVENUE_METHODS.map((r) => (
                <option key={r} value={r}>
                  {r.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Payment Terms">
            <input
              className="input-field"
              value={form.payment_terms}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  payment_terms: e.target.value,
                }))
              }
              placeholder="e.g. Net 30"
            />
          </Field>
          <Field label="Start Date">
            <input
              type="date"
              className="input-field"
              value={form.start_date}
              onChange={(e) =>
                setForm((f) => ({ ...f, start_date: e.target.value }))
              }
            />
          </Field>
          <Field label="End Date">
            <input
              type="date"
              className="input-field"
              value={form.end_date}
              onChange={(e) =>
                setForm((f) => ({ ...f, end_date: e.target.value }))
              }
            />
          </Field>
          <Field label="Total Value ($)">
            <input
              type="number"
              className="input-field"
              value={form.total_value}
              onChange={(e) =>
                setForm((f) => ({ ...f, total_value: e.target.value }))
              }
            />
          </Field>
          <Field label="Ceiling Value ($)">
            <input
              type="number"
              className="input-field"
              value={form.ceiling_value}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  ceiling_value: e.target.value,
                }))
              }
            />
          </Field>
          <Field label="Funded Value ($)">
            <input
              type="number"
              className="input-field"
              value={form.funded_value}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  funded_value: e.target.value,
                }))
              }
            />
          </Field>
          <Field label="Win Probability (%)">
            <input
              type="number"
              min="0"
              max="100"
              className="input-field"
              value={form.win_probability}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  win_probability: e.target.value,
                }))
              }
            />
          </Field>
          <Field label="Margin Target (%)">
            <input
              type="number"
              className="input-field"
              value={form.margin_target}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  margin_target: e.target.value,
                }))
              }
            />
          </Field>
          {(form.contract_type === "CPFF" || form.contract_type === "Cost_Plus") && (
            <Field label="Fixed Fee ($)">
              <input
                type="number"
                className="input-field"
                value={form.fixed_fee}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    fixed_fee: e.target.value,
                  }))
                }
              />
            </Field>
          )}
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Contract"}
          </button>
          <Link
            to="/contracts"
            className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-400">
        {label}
        {required && <span className="ml-1 text-red-400">*</span>}
      </label>
      {children}
    </div>
  );
}
