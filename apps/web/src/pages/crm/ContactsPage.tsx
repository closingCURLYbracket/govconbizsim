import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import type { Contact, ContactType } from "@/types/database";

const TYPE_STYLES: Record<ContactType, string> = {
  Customer: "bg-blue-900/50 text-blue-300",
  Vendor: "bg-purple-900/50 text-purple-300",
  Partner: "bg-teal-900/50 text-teal-300",
  Government: "bg-amber-900/50 text-amber-300",
  Prime: "bg-emerald-900/50 text-emerald-300",
  Other: "bg-gray-700/50 text-gray-300",
};

export default function ContactsPage() {
  const navigate = useNavigate();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("");

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("contact")
        .select("*")
        .eq("is_active", true)
        .order("last_name");
      if (data) setContacts(data as Contact[]);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = contacts.filter((c) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      c.first_name.toLowerCase().includes(q) ||
      c.last_name.toLowerCase().includes(q) ||
      (c.email ?? "").toLowerCase().includes(q) ||
      (c.organization ?? "").toLowerCase().includes(q);
    const matchesType = !filterType || c.contact_type === filterType;
    return matchesSearch && matchesType;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">CRM Contacts</h1>
          <p className="mt-1 text-sm text-gray-400">{contacts.length} contacts</p>
        </div>
        <Link
          to="/crm/contacts/new"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500"
        >
          New Contact
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          className="input-field max-w-sm"
          placeholder="Search name, email, organization..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="input-field w-auto"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="">All Types</option>
          <option value="Customer">Customer</option>
          <option value="Vendor">Vendor</option>
          <option value="Partner">Partner</option>
          <option value="Government">Government</option>
          <option value="Prime">Prime</option>
          <option value="Other">Other</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-800 bg-gray-900/50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-400">Name</th>
              <th className="px-4 py-3 font-medium text-gray-400">Organization</th>
              <th className="px-4 py-3 font-medium text-gray-400">Type</th>
              <th className="px-4 py-3 font-medium text-gray-400">Email</th>
              <th className="px-4 py-3 font-medium text-gray-400">Phone</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-sm text-gray-500">
                  No contacts found. Add your first contact to get started.
                </td>
              </tr>
            ) : (
              filtered.map((c) => (
                <tr
                  key={c.contact_id}
                  onClick={() => navigate(`/crm/contacts/${c.contact_id}`)}
                  className="cursor-pointer bg-gray-900 transition-colors hover:bg-gray-800/60"
                >
                  <td className="px-4 py-3 font-medium text-white">
                    {c.first_name} {c.last_name}
                    {c.title && <span className="ml-2 text-xs text-gray-500">{c.title}</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-300">{c.organization ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_STYLES[c.contact_type]}`}>
                      {c.contact_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-300">{c.email ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-300">{c.phone ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
