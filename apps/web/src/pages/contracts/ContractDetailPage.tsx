import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import type {
  ContractWithUnit,
  Project,
  ContractType,
  VehicleType,
  ContractStatus,
  RevenueMethod,
  ContractContact,
  Contact,
  ContactRoleLabel,
} from "@/types/database";
import { useToast } from "@/contexts/ToastContext";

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

const STATUS_STYLES: Record<ContractStatus, string> = {
  Active: "bg-emerald-900/50 text-emerald-300",
  Awarded: "bg-blue-900/50 text-blue-300",
  Proposal: "bg-amber-900/50 text-amber-300",
  Pursuit: "bg-gray-700/50 text-gray-300",
  Submitted: "bg-teal-900/50 text-teal-300",
  Closeout: "bg-orange-900/50 text-orange-300",
  Completed: "bg-emerald-900/50 text-emerald-400",
  Lost: "bg-red-900/50 text-red-300",
};

function usd(value: number | null): string {
  if (value == null) return "—";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

interface LinkedContact extends Contact {
  link_id: string;
  role_label: ContactRoleLabel | null;
  is_primary: boolean;
}

const ROLE_LABELS: ContactRoleLabel[] = ["COR", "KO", "PM", "Technical_POC", "COTR", "End_User", "Other"];

export default function ContractDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [contract, setContract] = useState<ContractWithUnit | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [units, setUnits] = useState<{ unit_id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Contacts
  const [linkedContacts, setLinkedContacts] = useState<LinkedContact[]>([]);
  const [showAddContact, setShowAddContact] = useState(false);
  const [allContacts, setAllContacts] = useState<Contact[]>([]);
  const [addContactId, setAddContactId] = useState("");
  const [addRole, setAddRole] = useState<ContactRoleLabel>("Other");
  const [addPrimary, setAddPrimary] = useState(false);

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
    percent_complete: "",
    payment_terms: "",
  });

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    setLoading(true);
    const [contractRes, projectRes, unitRes, contactsRes] = await Promise.all([
      supabase
        .from("contract")
        .select("*, business_unit(name), project(count)")
        .eq("contract_id", id)
        .single(),
      supabase
        .from("project")
        .select("*")
        .eq("contract_id", id)
        .order("name"),
      supabase
        .from("business_unit")
        .select("unit_id, name")
        .eq("is_deleted", false)
        .order("name"),
      supabase
        .from("contract_contact")
        .select("*, contact:contact!contact_id(*)")
        .eq("contract_id", id),
    ]);

    if (contractRes.data) {
      const c = contractRes.data as ContractWithUnit;
      setContract(c);
      setForm({
        name: c.name,
        contract_number: c.contract_number ?? "",
        customer_name: c.customer_name ?? "",
        contract_type: c.contract_type,
        vehicle_type: c.vehicle_type ?? "",
        status: c.status,
        revenue_method: c.revenue_method ?? "",
        unit_id: c.unit_id,
        start_date: c.start_date ?? "",
        end_date: c.end_date ?? "",
        total_value: c.total_value != null ? String(c.total_value) : "",
        ceiling_value: c.ceiling_value != null ? String(c.ceiling_value) : "",
        funded_value: c.funded_value != null ? String(c.funded_value) : "",
        win_probability:
          c.win_probability != null ? String(c.win_probability) : "",
        margin_target:
          c.margin_target != null ? String(c.margin_target) : "",
        fixed_fee:
          c.fixed_fee != null ? String(c.fixed_fee) : "",
        percent_complete:
          c.percent_complete != null ? String(c.percent_complete) : "",
        payment_terms: c.payment_terms ?? "",
      });
    }
    if (projectRes.data) setProjects(projectRes.data as Project[]);
    if (unitRes.data) setUnits(unitRes.data);
    if (contactsRes.data) {
      setLinkedContacts(
        (contactsRes.data as unknown as Array<ContractContact & { contact: Contact }>).map((cc) => ({
          ...cc.contact,
          link_id: cc.link_id,
          role_label: cc.role_label as ContactRoleLabel | null,
          is_primary: cc.is_primary,
        }))
      );
    }
    setLoading(false);
  }

  async function loadAllContacts() {
    const { data } = await supabase
      .from("contact")
      .select("*")
      .eq("is_active", true)
      .order("last_name");
    if (data) setAllContacts(data as Contact[]);
  }

  async function addContactLink() {
    if (!addContactId) return;
    const { error: err } = await supabase.from("contract_contact").insert({
      link_id: `CCL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      contract_id: id,
      contact_id: addContactId,
      role_label: addRole,
      is_primary: addPrimary,
    });
    if (err) {
      addToast(err.message, "error");
    } else {
      addToast("Contact linked", "success");
      setShowAddContact(false);
      setAddContactId("");
      setAddRole("Other");
      setAddPrimary(false);
      loadData();
    }
  }

  async function removeContactLink(linkId: string) {
    const confirmed = window.confirm("Remove this contact from the contract?");
    if (!confirmed) return;
    await supabase.from("contract_contact").delete().eq("link_id", linkId);
    addToast("Contact removed", "info");
    loadData();
  }

  async function save() {
    setSaving(true);
    setError("");

    const ceiling = form.ceiling_value ? Number(form.ceiling_value) : null;
    const funded = form.funded_value ? Number(form.funded_value) : null;

    const { error: err } = await supabase
      .from("contract")
      .update({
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
        percent_complete: form.percent_complete
          ? Number(form.percent_complete)
          : null,
        payment_terms: form.payment_terms || null,
      })
      .eq("contract_id", id);

    if (err) {
      setError(err.message);
    } else {
      setEditing(false);
      await loadData();
    }
    setSaving(false);
  }

  async function softDelete() {
    const confirmed = window.confirm(
      `Delete contract "${contract?.name}"? This will mark it as deleted.`
    );
    if (!confirmed) return;
    await supabase
      .from("contract")
      .update({ is_deleted: true })
      .eq("contract_id", id);
    navigate("/contracts");
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="py-20 text-center text-gray-500">
        Contract not found.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/contracts" className="hover:text-gray-300">
          Contracts
        </Link>
        <span>/</span>
        <span className="text-gray-300">{contract.name}</span>
      </div>

      {error && (
        <div className="rounded-md border border-red-700 bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Main card */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
        {editing ? (
          /* ── Edit Mode ── */
          <div className="space-y-5">
            <h2 className="text-lg font-semibold text-white">Edit Contract</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Contract Name" required>
                <input
                  className="input-field"
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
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
              <Field label="Status" required>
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
              <Field label="Business Unit" required>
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
              <Field label="Percent Complete (%)">
                <input
                  type="number"
                  min="0"
                  max="100"
                  className="input-field"
                  value={form.percent_complete}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      percent_complete: e.target.value,
                    }))
                  }
                />
              </Field>
            </div>

            <div className="flex gap-2">
              <button
                onClick={save}
                disabled={saving}
                className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
              <button
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
                className="rounded-md px-4 py-2 text-sm font-medium text-gray-400 hover:text-gray-200"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          /* ── View Mode ── */
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">
                  {contract.name}
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                  {contract.contract_number ?? "No contract #"}
                </p>
                <div className="mt-2 flex gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[contract.status]}`}
                  >
                    {contract.status}
                  </span>
                  <span className="rounded-full bg-gray-700/50 px-2 py-0.5 text-xs font-medium text-gray-300">
                    {contract.contract_type.replace(/_/g, " ")}
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setEditing(true)}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-gray-400 hover:bg-gray-800 hover:text-gray-200"
                >
                  Edit
                </button>
                <button
                  onClick={softDelete}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-red-400 hover:bg-red-900/30 hover:text-red-300"
                >
                  Delete
                </button>
              </div>
            </div>

            {/* Details grid */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              <Detail
                label="Customer"
                value={contract.customer_name ?? "—"}
              />
              <Detail
                label="Vehicle"
                value={
                  contract.vehicle_type?.replace(/_/g, " ") ?? "—"
                }
              />
              <Detail
                label="Business Unit"
                value={contract.business_unit?.name ?? "—"}
              />
              <Detail
                label="Revenue Method"
                value={
                  contract.revenue_method?.replace(/_/g, " ") ?? "—"
                }
              />
              <Detail
                label="Start Date"
                value={contract.start_date ?? "—"}
              />
              <Detail
                label="End Date"
                value={contract.end_date ?? "—"}
              />
              <Detail
                label="Win Probability"
                value={
                  contract.win_probability != null
                    ? `${contract.win_probability}%`
                    : "—"
                }
              />
              <Detail
                label="Margin Target"
                value={
                  contract.margin_target != null
                    ? `${contract.margin_target}%`
                    : "—"
                }
              />
              {(contract.contract_type === "CPFF" || contract.contract_type === "Cost_Plus") && (
                <Detail
                  label="Fixed Fee"
                  value={contract.fixed_fee != null ? usd(contract.fixed_fee) : "—"}
                />
              )}
              <Detail
                label="Percent Complete"
                value={
                  contract.percent_complete != null
                    ? `${contract.percent_complete}%`
                    : "—"
                }
              />
              <Detail
                label="Payment Terms"
                value={contract.payment_terms ?? "—"}
              />
            </div>

            {/* Financial metrics */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <MetricCard
                label="Total Value"
                value={usd(contract.total_value)}
              />
              <MetricCard
                label="Ceiling"
                value={usd(contract.ceiling_value)}
              />
              <MetricCard
                label="Funded"
                value={usd(contract.funded_value)}
                color="text-emerald-400"
              />
              <MetricCard
                label="Unfunded"
                value={usd(contract.unfunded_value)}
                color="text-amber-400"
              />
              <MetricCard
                label="Backlog"
                value={usd(contract.backlog_value)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Projects section */}
      {!editing && (
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">Projects</h3>
            <Link
              to={`/contracts/${id}/projects/new`}
              className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-500"
            >
              New Project
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto rounded-lg border border-gray-800">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-800 bg-gray-900/50">
                <tr>
                  <th className="px-4 py-3 font-medium text-gray-400">
                    Name
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400">
                    WBS
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400">
                    Type
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-right">
                    Budget
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400 text-right">
                    Actual Cost
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400">
                    % Complete
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-400">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {projects.map((p) => (
                  <tr
                    key={p.project_id}
                    className="bg-gray-900 transition-colors hover:bg-gray-800/60"
                  >
                    <td className="px-4 py-3 font-medium">
                      <Link
                        to={`/contracts/${id}/projects/${p.project_id}`}
                        className="text-white hover:text-teal-400"
                      >
                        {p.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-gray-400">
                      {p.wbs_code ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-400">
                      {p.project_type.replace(/_/g, " ")}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-300">
                      {usd(p.budget)}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-300">
                      {usd(p.actual_cost)}
                    </td>
                    <td className="px-4 py-3 text-gray-400">
                      {p.percent_complete != null
                        ? `${p.percent_complete}%`
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          p.status === "Active"
                            ? "bg-emerald-900/50 text-emerald-300"
                            : "bg-gray-700/50 text-gray-300"
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {projects.length === 0 && (
              <div className="py-8 text-center text-sm text-gray-500">
                No projects under this contract.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Contacts section */}
      {!editing && (
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">Contacts</h3>
            <button
              onClick={() => { setShowAddContact(true); loadAllContacts(); }}
              className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-500"
            >
              Link Contact
            </button>
          </div>

          {showAddContact && (
            <div className="mt-3 rounded-lg border border-gray-800 bg-gray-900 p-4">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="mb-1 block text-xs text-gray-400">Contact</label>
                  <select className="input-field" value={addContactId} onChange={(e) => setAddContactId(e.target.value)}>
                    <option value="">Select contact...</option>
                    {allContacts
                      .filter((c) => !linkedContacts.some((lc) => lc.contact_id === c.contact_id))
                      .map((c) => (
                        <option key={c.contact_id} value={c.contact_id}>
                          {c.first_name} {c.last_name} — {c.organization ?? ""}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-gray-400">Role</label>
                  <select className="input-field" value={addRole} onChange={(e) => setAddRole(e.target.value as ContactRoleLabel)}>
                    {ROLE_LABELS.map((r) => (
                      <option key={r} value={r}>{r.replace(/_/g, " ")}</option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-1.5 text-xs text-gray-400 pb-2">
                  <input type="checkbox" checked={addPrimary} onChange={(e) => setAddPrimary(e.target.checked)} className="accent-teal-500" />
                  Primary
                </label>
                <button onClick={addContactLink} className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-500">
                  Add
                </button>
                <button onClick={() => setShowAddContact(false)} className="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-200">
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="mt-3 overflow-x-auto rounded-lg border border-gray-800">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-800 bg-gray-900/50">
                <tr>
                  <th className="px-4 py-3 font-medium text-gray-400">Name</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Organization</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Role</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Email</th>
                  <th className="px-4 py-3 font-medium text-gray-400">Phone</th>
                  <th className="px-4 py-3 font-medium text-gray-400" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {linkedContacts.map((lc) => (
                  <tr key={lc.link_id} className="bg-gray-900 transition-colors hover:bg-gray-800/60">
                    <td className="px-4 py-3 font-medium">
                      <Link to={`/crm/contacts/${lc.contact_id}`} className="text-white hover:text-teal-400">
                        {lc.first_name} {lc.last_name}
                      </Link>
                      {lc.is_primary && (
                        <span className="ml-2 rounded bg-teal-900/50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-300">PRIMARY</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-400">{lc.organization ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-400">{lc.role_label?.replace(/_/g, " ") ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-400">{lc.email ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-400">{lc.phone ?? "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => removeContactLink(lc.link_id)} className="text-xs text-red-400 hover:text-red-300">
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {linkedContacts.length === 0 && (
              <div className="py-8 text-center text-sm text-gray-500">
                No contacts linked to this contract.
              </div>
            )}
          </div>
        </div>
      )}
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

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-0.5 text-sm text-gray-300">{value}</p>
    </div>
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
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${color ?? "text-white"}`}>
        {value}
      </p>
    </div>
  );
}
