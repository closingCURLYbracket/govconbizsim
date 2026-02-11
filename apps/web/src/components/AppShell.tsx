import { useEffect, useState, useRef, useCallback } from "react";
import { Outlet, useNavigate } from "react-router";
import Sidebar from "./Sidebar";
import NotificationBell from "./NotificationBell";
import Footer from "./Footer";
import KeyboardShortcutsModal from "./KeyboardShortcutsModal";
import {
  useImpersonation,
  type ImpersonatedPerson,
} from "@/contexts/ImpersonationContext";
import { supabase } from "@/lib/supabase";

interface PersonOption {
  person_id: string;
  first_name: string;
  last_name: string;
  email: string | null;
}

interface SearchResult {
  type: "contract" | "person" | "project";
  id: string;
  label: string;
  sub: string;
  url: string;
}

export default function AppShell() {
  const { impersonatedPerson, impersonate, clearImpersonation } =
    useImpersonation();
  const navigate = useNavigate();
  const [people, setPeople] = useState<PersonOption[]>([]);

  // Keyboard shortcuts modal
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Global search
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("person")
        .select("person_id, first_name, last_name, email")
        .eq("is_deleted", false)
        .order("last_name");
      if (data) setPeople(data);
    }
    load();
  }, []);

  // Ctrl+K / Cmd+K handler
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchRef.current?.focus(), 50);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setSearchQuery("");
        setSearchResults([]);
        setShortcutsOpen(false);
      }
      if (e.key === "?" && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const doSearch = useCallback(async (q: string) => {
    if (q.length < 2) { setSearchResults([]); return; }
    setSearching(true);

    const [cRes, pRes, prRes] = await Promise.all([
      supabase.from("contract").select("contract_id, name, contract_number, customer_name").eq("is_deleted", false).ilike("name", `%${q}%`).limit(5),
      supabase.from("person").select("person_id, first_name, last_name, employee_number").eq("is_deleted", false).or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%`).limit(5),
      supabase.from("project").select("project_id, name, contract_id").ilike("name", `%${q}%`).limit(5),
    ]);

    const results: SearchResult[] = [];
    (cRes.data ?? []).forEach((c) => results.push({ type: "contract", id: c.contract_id, label: c.name, sub: c.contract_number ?? c.customer_name ?? "", url: `/contracts/${c.contract_id}` }));
    (pRes.data ?? []).forEach((p) => results.push({ type: "person", id: p.person_id, label: `${p.first_name} ${p.last_name}`, sub: p.employee_number ?? "", url: `/people/${p.person_id}` }));
    (prRes.data ?? []).forEach((p) => results.push({ type: "project", id: p.project_id, label: p.name, sub: "", url: p.contract_id ? `/contracts/${p.contract_id}/projects/${p.project_id}` : "#" }));

    setSearchResults(results);
    setSearching(false);
  }, []);

  function onSearchChange(val: string) {
    setSearchQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(val), 250);
  }

  function selectResult(r: SearchResult) {
    setSearchOpen(false);
    setSearchQuery("");
    setSearchResults([]);
    navigate(r.url);
  }

  async function handleImpersonate(personId: string) {
    const person = people.find((p) => p.person_id === personId);
    if (person) {
      // Look up BU via role → department → business_unit
      const { data } = await supabase
        .from("person")
        .select("role:role!role_id(department:department!department_id(unit_id, business_unit:business_unit!unit_id(name)))")
        .eq("person_id", personId)
        .single();
      const role = data?.role as unknown as { department: { unit_id: string; business_unit: { name: string } } } | null;
      impersonate({
        ...person,
        unit_id: role?.department?.unit_id ?? null,
        unit_name: role?.department?.business_unit?.name ?? null,
      } as ImpersonatedPerson);
    }
  }

  const typeIcon: Record<string, string> = {
    contract: "C",
    person: "P",
    project: "J",
  };
  const typeColor: Record<string, string> = {
    contract: "bg-blue-600",
    person: "bg-emerald-600",
    project: "bg-amber-600",
  };

  return (
    <div className="flex h-screen bg-gray-950">
      <Sidebar />
      <main className="flex flex-1 flex-col overflow-y-auto">
        {/* Header bar */}
        <div className={`flex items-center justify-between border-b border-gray-800 px-6 py-2 ${impersonatedPerson ? "bg-amber-700/80" : ""}`}>
          {/* Search trigger */}
          <button
            onClick={() => { setSearchOpen(true); setTimeout(() => searchRef.current?.focus(), 50); }}
            className="flex items-center gap-2 rounded-md border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs text-gray-500 hover:border-gray-600 hover:text-gray-400"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
            </svg>
            Search...
            <kbd className="ml-4 rounded bg-gray-800 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">Ctrl+K</kbd>
          </button>

          {/* Right side: notification bell + impersonation */}
          <div className="flex items-center gap-3">
          <NotificationBell />
          {impersonatedPerson ? (
            <div className="flex items-center gap-3">
              <span className="text-sm text-amber-100">
                Viewing as: <strong>{impersonatedPerson.first_name} {impersonatedPerson.last_name}</strong>
                {impersonatedPerson.unit_name && <span className="ml-1 text-amber-200/70">— {impersonatedPerson.unit_name}</span>}
              </span>
              <button
                onClick={clearImpersonation}
                className="rounded bg-amber-900/60 px-3 py-1 text-xs font-medium text-amber-100 hover:bg-amber-900"
              >
                Exit
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label className="text-xs text-gray-500">Impersonate:</label>
              <select
                className="rounded border border-gray-700 bg-gray-900 px-2 py-1 text-xs text-gray-300 focus:border-teal-500 focus:outline-none"
                value=""
                onChange={(e) => handleImpersonate(e.target.value)}
              >
                <option value="">Select person...</option>
                {people.map((p) => (
                  <option key={p.person_id} value={p.person_id}>
                    {p.first_name} {p.last_name}
                  </option>
                ))}
              </select>
            </div>
          )}
          </div>
        </div>

        <div className="flex-1 p-8">
          <Outlet />
        </div>
        <Footer />
      </main>

      {/* Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[20vh]">
          <div className="fixed inset-0 bg-black/60" onClick={() => { setSearchOpen(false); setSearchQuery(""); setSearchResults([]); }} />
          <div className="relative w-full max-w-lg rounded-lg border border-gray-700 bg-gray-900 shadow-2xl">
            <div className="flex items-center gap-3 border-b border-gray-800 px-4 py-3">
              <svg className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
              </svg>
              <input
                ref={searchRef}
                type="text"
                className="flex-1 bg-transparent text-sm text-white placeholder-gray-500 outline-none"
                placeholder="Search contracts, people, projects..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
              />
              {searching && <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-600 border-t-teal-500" />}
            </div>
            {searchResults.length > 0 && (
              <div className="max-h-72 overflow-y-auto py-2">
                {searchResults.map((r) => (
                  <button
                    key={`${r.type}-${r.id}`}
                    onClick={() => selectResult(r)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-gray-800"
                  >
                    <span className={`flex h-6 w-6 items-center justify-center rounded text-xs font-bold text-white ${typeColor[r.type]}`}>
                      {typeIcon[r.type]}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm text-white">{r.label}</p>
                      {r.sub && <p className="truncate text-xs text-gray-500">{r.sub}</p>}
                    </div>
                    <span className="text-xs text-gray-600 capitalize">{r.type}</span>
                  </button>
                ))}
              </div>
            )}
            {searchQuery.length >= 2 && !searching && searchResults.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-gray-500">No results found.</div>
            )}
            {searchQuery.length < 2 && (
              <div className="px-4 py-6 text-center text-xs text-gray-600">Type at least 2 characters to search</div>
            )}
          </div>
        </div>
      )}
      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
