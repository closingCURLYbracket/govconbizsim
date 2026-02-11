import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/contexts/ToastContext";
import { useAuth } from "@/contexts/AuthContext";
import type { Contact, ContactActivity, ActivityType, ContactType } from "@/types/database";

const ACTIVITY_COLORS: Record<ActivityType, string> = {
  Call: "bg-blue-600",
  Email: "bg-teal-600",
  Meeting: "bg-purple-600",
  Event: "bg-amber-600",
  Note: "bg-gray-600",
};

interface LinkedContract {
  link_id: string;
  contract_id: string;
  role_label: string | null;
  is_primary: boolean;
  contract: { name: string; contract_number: string | null };
}

export default function ContactDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { user } = useAuth();
  const [contact, setContact] = useState<Contact | null>(null);
  const [activities, setActivities] = useState<ContactActivity[]>([]);
  const [linkedContracts, setLinkedContracts] = useState<LinkedContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showActivity, setShowActivity] = useState(false);

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    organization: "",
    title: "",
    contact_type: "Customer",
    notes: "",
  });

  const [actForm, setActForm] = useState({
    activity_type: "Note" as ActivityType,
    subject: "",
    description: "",
    outcome: "",
    follow_up_date: "",
  });

  useEffect(() => {
    if (!id) return;
    async function load() {
      const [cRes, aRes, lRes] = await Promise.all([
        supabase.from("contact").select("*").eq("contact_id", id).single(),
        supabase.from("contact_activity").select("*").eq("contact_id", id).order("activity_date", { ascending: false }),
        supabase.from("contract_contact").select("*, contract:contract!contract_id(name, contract_number)").eq("contact_id", id),
      ]);
      if (cRes.data) {
        const c = cRes.data as Contact;
        setContact(c);
        setForm({
          first_name: c.first_name,
          last_name: c.last_name,
          email: c.email ?? "",
          phone: c.phone ?? "",
          organization: c.organization ?? "",
          title: c.title ?? "",
          contact_type: c.contact_type,
          notes: c.notes ?? "",
        });
      }
      if (aRes.data) setActivities(aRes.data as ContactActivity[]);
      if (lRes.data) {
        setLinkedContracts(
          (lRes.data as unknown as LinkedContract[]).map((x) => ({
            ...x,
            contract: Array.isArray(x.contract) ? x.contract[0] : x.contract,
          }))
        );
      }
      setLoading(false);
    }
    load();
  }, [id]);

  async function saveContact() {
    if (!id) return;
    setSaving(true);
    const { error } = await supabase
      .from("contact")
      .update({
        first_name: form.first_name,
        last_name: form.last_name,
        email: form.email || null,
        phone: form.phone || null,
        organization: form.organization || null,
        title: form.title || null,
        contact_type: form.contact_type,
        notes: form.notes || null,
        updated_at: new Date().toISOString(),
      })
      .eq("contact_id", id);
    setSaving(false);
    if (error) {
      addToast("Failed to save", "error");
      return;
    }
    setContact((c) => (c ? { ...c, ...form, contact_type: form.contact_type as ContactType } : c));
    setEditing(false);
    addToast("Contact updated", "success");
  }

  async function logActivity() {
    if (!id || !actForm.subject) return;
    const actId = `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const row = {
      activity_id: actId,
      contact_id: id,
      activity_type: actForm.activity_type,
      subject: actForm.subject,
      description: actForm.description || null,
      outcome: actForm.outcome || null,
      follow_up_date: actForm.follow_up_date || null,
      activity_date: new Date().toISOString(),
      logged_by: user?.email ?? null,
    };
    const { error } = await supabase.from("contact_activity").insert(row);
    if (error) {
      addToast("Failed to log activity", "error");
      return;
    }
    setActivities((a) => [row as ContactActivity, ...a]);
    setShowActivity(false);
    setActForm({ activity_type: "Note", subject: "", description: "", outcome: "", follow_up_date: "" });
    addToast("Activity logged", "success");
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  if (!contact) {
    return <div className="py-12 text-center text-sm text-gray-500">Contact not found.</div>;
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <button onClick={() => navigate("/crm/contacts")} className="hover:text-gray-300">CRM</button>
        <span>/</span>
        <span className="text-gray-300">{contact.first_name} {contact.last_name}</span>
      </div>

      {/* Contact card */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
        <div className="flex items-start justify-between mb-4">
          <h1 className="text-2xl font-bold text-white">
            {editing ? "Edit Contact" : `${contact.first_name} ${contact.last_name}`}
          </h1>
          {!editing && (
            <button onClick={() => setEditing(true)} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">
              Edit
            </button>
          )}
        </div>

        {editing ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">First Name</label>
                <input className="input-field" value={form.first_name} onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Last Name</label>
                <input className="input-field" value={form.last_name} onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Email</label>
                <input className="input-field" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Phone</label>
                <input className="input-field" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Organization</label>
                <input className="input-field" value={form.organization} onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Title</label>
                <input className="input-field" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Type</label>
                <select className="input-field" value={form.contact_type} onChange={(e) => setForm((f) => ({ ...f, contact_type: e.target.value }))}>
                  <option value="Customer">Customer</option>
                  <option value="Vendor">Vendor</option>
                  <option value="Partner">Partner</option>
                  <option value="Government">Government</option>
                  <option value="Prime">Prime</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Notes</label>
              <textarea className="input-field" rows={3} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
            <div className="flex gap-2">
              <button onClick={saveContact} disabled={saving} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
                {saving ? "Saving..." : "Save"}
              </button>
              <button onClick={() => setEditing(false)} className="rounded-md border border-gray-600 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
            <div><span className="text-gray-500">Email:</span> <span className="text-gray-200 ml-1">{contact.email ?? "—"}</span></div>
            <div><span className="text-gray-500">Phone:</span> <span className="text-gray-200 ml-1">{contact.phone ?? "—"}</span></div>
            <div><span className="text-gray-500">Type:</span> <span className="text-gray-200 ml-1">{contact.contact_type}</span></div>
            <div><span className="text-gray-500">Organization:</span> <span className="text-gray-200 ml-1">{contact.organization ?? "—"}</span></div>
            <div><span className="text-gray-500">Title:</span> <span className="text-gray-200 ml-1">{contact.title ?? "—"}</span></div>
            {contact.notes && (
              <div className="sm:col-span-3"><span className="text-gray-500">Notes:</span> <span className="text-gray-200 ml-1">{contact.notes}</span></div>
            )}
          </div>
        )}
      </div>

      {/* Linked Contracts */}
      {linkedContracts.length > 0 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
          <h2 className="mb-4 text-lg font-semibold text-white">Linked Contracts</h2>
          <div className="space-y-2">
            {linkedContracts.map((lc) => (
              <div
                key={lc.link_id}
                onClick={() => navigate(`/contracts/${lc.contract_id}`)}
                className="flex cursor-pointer items-center justify-between rounded-md border border-gray-800 px-4 py-3 hover:bg-gray-800/60"
              >
                <div>
                  <span className="text-sm font-medium text-white">{lc.contract?.name ?? lc.contract_id}</span>
                  {lc.contract?.contract_number && (
                    <span className="ml-2 text-xs text-gray-500">{lc.contract.contract_number}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {lc.role_label && (
                    <span className="rounded bg-gray-700/50 px-2 py-0.5 text-xs text-gray-400">{lc.role_label}</span>
                  )}
                  {lc.is_primary && (
                    <span className="rounded bg-teal-900/50 px-2 py-0.5 text-xs text-teal-300">Primary</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Activity Timeline */}
      <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">Activity Timeline</h2>
          <button
            onClick={() => setShowActivity(!showActivity)}
            className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
          >
            Log Activity
          </button>
        </div>

        {showActivity && (
          <div className="mb-6 rounded-lg border border-gray-700 bg-gray-800 p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Type</label>
                <select
                  className="input-field"
                  value={actForm.activity_type}
                  onChange={(e) => setActForm((f) => ({ ...f, activity_type: e.target.value as ActivityType }))}
                >
                  <option value="Call">Call</option>
                  <option value="Email">Email</option>
                  <option value="Meeting">Meeting</option>
                  <option value="Event">Event</option>
                  <option value="Note">Note</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Subject</label>
                <input
                  className="input-field"
                  value={actForm.subject}
                  onChange={(e) => setActForm((f) => ({ ...f, subject: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Description</label>
              <textarea
                className="input-field"
                rows={2}
                value={actForm.description}
                onChange={(e) => setActForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Outcome</label>
                <input
                  className="input-field"
                  value={actForm.outcome}
                  onChange={(e) => setActForm((f) => ({ ...f, outcome: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-400">Follow-up Date</label>
                <input
                  type="date"
                  className="input-field"
                  value={actForm.follow_up_date}
                  onChange={(e) => setActForm((f) => ({ ...f, follow_up_date: e.target.value }))}
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={logActivity} disabled={!actForm.subject} className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
                Save Activity
              </button>
              <button onClick={() => setShowActivity(false)} className="rounded-md border border-gray-600 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800">
                Cancel
              </button>
            </div>
          </div>
        )}

        {activities.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-500">No activities logged yet.</div>
        ) : (
          <div className="relative ml-4 border-l-2 border-gray-800 pl-6 space-y-6">
            {activities.map((a) => (
              <div key={a.activity_id} className="relative">
                <div className={`absolute -left-[31px] top-1 h-4 w-4 rounded-full ${ACTIVITY_COLORS[a.activity_type]}`} />
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-medium text-gray-400 uppercase">{a.activity_type}</span>
                  <span className="text-xs text-gray-600">
                    {new Date(a.activity_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                  {a.logged_by && <span className="text-xs text-gray-600">by {a.logged_by}</span>}
                </div>
                <p className="text-sm font-medium text-white">{a.subject}</p>
                {a.description && <p className="mt-0.5 text-sm text-gray-400">{a.description}</p>}
                {a.outcome && <p className="mt-0.5 text-xs text-gray-500">Outcome: {a.outcome}</p>}
                {a.follow_up_date && (
                  <p className="mt-0.5 text-xs text-amber-400">
                    Follow-up: {new Date(a.follow_up_date).toLocaleDateString()}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
