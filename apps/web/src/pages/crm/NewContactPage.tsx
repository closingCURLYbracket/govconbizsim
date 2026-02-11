import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/contexts/ToastContext";
import type { BusinessUnit } from "@/types/database";

export default function NewContactPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [units, setUnits] = useState<BusinessUnit[]>([]);

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    organization: "",
    title: "",
    contact_type: "Customer",
    unit_id: "",
    notes: "",
  });

  useEffect(() => {
    supabase
      .from("business_unit")
      .select("*")
      .eq("is_deleted", false)
      .order("name")
      .then(({ data }) => {
        if (data) setUnits(data);
      });
  }, []);

  async function handleSave() {
    if (!form.first_name || !form.last_name) return;
    setSaving(true);
    const contactId = `CON-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const { error } = await supabase.from("contact").insert({
      contact_id: contactId,
      first_name: form.first_name,
      last_name: form.last_name,
      email: form.email || null,
      phone: form.phone || null,
      organization: form.organization || null,
      title: form.title || null,
      contact_type: form.contact_type,
      unit_id: form.unit_id || null,
      notes: form.notes || null,
    });
    setSaving(false);
    if (error) {
      addToast("Failed to create contact", "error");
      return;
    }
    addToast("Contact created", "success");
    navigate(`/crm/contacts/${contactId}`);
  }

  function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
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

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <button onClick={() => navigate("/crm/contacts")} className="hover:text-gray-300">
          CRM
        </button>
        <span>/</span>
        <span className="text-gray-300">New Contact</span>
      </div>

      <h1 className="text-2xl font-bold text-white">New Contact</h1>

      <div className="max-w-2xl rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-5">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="First Name" required>
            <input
              className="input-field"
              value={form.first_name}
              onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))}
            />
          </Field>
          <Field label="Last Name" required>
            <input
              className="input-field"
              value={form.last_name}
              onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Email">
            <input
              type="email"
              className="input-field"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </Field>
          <Field label="Phone">
            <input
              className="input-field"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Organization">
            <input
              className="input-field"
              value={form.organization}
              onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
            />
          </Field>
          <Field label="Title">
            <input
              className="input-field"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Contact Type" required>
            <select
              className="input-field"
              value={form.contact_type}
              onChange={(e) => setForm((f) => ({ ...f, contact_type: e.target.value }))}
            >
              <option value="Customer">Customer</option>
              <option value="Vendor">Vendor</option>
              <option value="Partner">Partner</option>
              <option value="Government">Government</option>
              <option value="Prime">Prime</option>
              <option value="Other">Other</option>
            </select>
          </Field>
          <Field label="Business Unit">
            <select
              className="input-field"
              value={form.unit_id}
              onChange={(e) => setForm((f) => ({ ...f, unit_id: e.target.value }))}
            >
              <option value="">None</option>
              {units.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>{u.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Notes">
          <textarea
            className="input-field"
            rows={3}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          />
        </Field>

        <div className="flex gap-3">
          <button
            onClick={handleSave}
            disabled={saving || !form.first_name || !form.last_name}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Contact"}
          </button>
          <button
            onClick={() => navigate("/crm/contacts")}
            className="rounded-md border border-gray-600 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
