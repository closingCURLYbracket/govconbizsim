import { useState } from "react";
import { useNavigate } from "react-router";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/contexts/ToastContext";
import type {
  BusinessMode,
  DivisionType,
  LegalStructure,
  DeptFunction,
  CostType,
  EmploymentType,
} from "@/types/database";

const STEPS = ["Welcome", "Company", "Division", "Business Unit", "Department", "Person", "Done"] as const;

const DIV_TYPES: DivisionType[] = ["Professional_Services", "Creative", "Digital", "Commerce", "Experiences", "Media"];
const LEGAL_STRUCTURES: LegalStructure[] = ["DBA", "LLC", "Corp", "S_Corp", "Sole_Prop", "Partnership"];
const DEPT_FUNCTIONS: DeptFunction[] = ["Delivery", "BD", "Finance", "HR", "Admin", "R_and_D", "Operations", "Legal", "IT", "Marketing"];
const EMPLOYMENT_TYPES: EmploymentType[] = ["W2_FT", "W2_PT", "1099", "Intern", "Temp"];

export default function OnboardingWizard() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  // Step 2: Company
  const [company, setCompany] = useState({ name: "", legal_name: "" });
  const [companyId, setCompanyId] = useState("");

  // Step 3: Division
  const [division, setDivision] = useState({ name: "", type: "Professional_Services" as DivisionType });
  const [divisionId, setDivisionId] = useState("");

  // Step 4: Business Unit
  const [bu, setBu] = useState({ name: "", mode: "GovCon" as BusinessMode, legal_structure: "LLC" as LegalStructure });
  const [unitId, setUnitId] = useState("");

  // Step 5: Department
  const [dept, setDept] = useState({ name: "", function: "Delivery" as DeptFunction, cost_type: "Direct" as CostType });
  const [deptId, setDeptId] = useState("");

  // Step 6: Person
  const [person, setPerson] = useState({
    first_name: "",
    last_name: "",
    email: "",
    employment_type: "W2_FT" as EmploymentType,
    title: "Manager",
    salary: "",
  });

  async function saveCompany() {
    if (!company.name.trim()) { addToast("Company name is required", "error"); return; }
    setSaving(true);
    const id = `HC-${Date.now()}`;
    const { error } = await supabase.from("holding_company").insert({
      holding_id: id,
      name: company.name,
      legal_name: company.legal_name || company.name,
      fiscal_year_type: "Calendar",
      default_currency: "USD",
      accounting_basis: "Accrual",
      default_mode: "GovCon",
    });
    setSaving(false);
    if (error) { addToast(error.message, "error"); return; }
    setCompanyId(id);
    setStep(2);
  }

  async function saveDivision() {
    if (!division.name.trim()) { addToast("Division name is required", "error"); return; }
    setSaving(true);
    const id = `DIV-${Date.now()}`;
    const { error } = await supabase.from("division").insert({
      division_id: id,
      holding_id: companyId,
      name: division.name,
      type: division.type,
    });
    setSaving(false);
    if (error) { addToast(error.message, "error"); return; }
    setDivisionId(id);
    setStep(3);
  }

  async function saveBU() {
    if (!bu.name.trim()) { addToast("Business unit name is required", "error"); return; }
    setSaving(true);
    const id = `BU-${Date.now()}`;
    const { error } = await supabase.from("business_unit").insert({
      unit_id: id,
      division_id: divisionId,
      name: bu.name,
      mode: bu.mode,
      legal_structure: bu.legal_structure,
      mode_locked: false,
      govcon_eligible: bu.mode === "GovCon",
      status: "Active",
    });
    setSaving(false);
    if (error) { addToast(error.message, "error"); return; }
    setUnitId(id);
    setStep(4);
  }

  async function saveDepartment() {
    if (!dept.name.trim()) { addToast("Department name is required", "error"); return; }
    setSaving(true);
    const id = `DEPT-${Date.now()}`;
    const { error } = await supabase.from("department").insert({
      department_id: id,
      unit_id: unitId,
      name: dept.name,
      function: dept.function,
      cost_type: dept.cost_type,
    });
    setSaving(false);
    if (error) { addToast(error.message, "error"); return; }
    setDeptId(id);
    setStep(5);
  }

  async function savePerson() {
    if (!person.first_name.trim() || !person.last_name.trim()) {
      addToast("First and last name are required", "error");
      return;
    }
    setSaving(true);
    // Create a role first
    const roleId = `ROLE-${Date.now()}`;
    const { error: roleErr } = await supabase.from("role").insert({
      role_id: roleId,
      department_id: deptId,
      title: person.title || "Staff",
      level: "Manager",
      is_billable: true,
      standard_hours_per_year: 2080,
    });
    if (roleErr) { setSaving(false); addToast(roleErr.message, "error"); return; }

    const personId = `PER-${Date.now()}`;
    const { error } = await supabase.from("person").insert({
      person_id: personId,
      role_id: roleId,
      first_name: person.first_name,
      last_name: person.last_name,
      email: person.email || null,
      employment_type: person.employment_type,
      hire_date: new Date().toISOString().slice(0, 10),
      salary: person.salary ? Number(person.salary) : null,
      status: "Active",
    });
    setSaving(false);
    if (error) { addToast(error.message, "error"); return; }
    setStep(6);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      {/* Progress */}
      <div className="flex items-center gap-1">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-1">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                i < step ? "bg-teal-600 text-white" : i === step ? "bg-teal-500 text-white ring-2 ring-teal-400/50" : "bg-gray-800 text-gray-500"
              }`}
            >
              {i < step ? "✓" : i + 1}
            </div>
            {i < STEPS.length - 1 && (
              <div className={`h-0.5 w-6 ${i < step ? "bg-teal-600" : "bg-gray-800"}`} />
            )}
          </div>
        ))}
      </div>
      <p className="text-sm text-gray-500">Step {step + 1} of {STEPS.length}: {STEPS[step]}</p>

      {/* Step 0: Welcome */}
      {step === 0 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center">
          <h1 className="text-3xl font-bold text-white">Welcome to GovConBizSim</h1>
          <p className="mt-4 text-gray-400">
            Let&apos;s set up your organization. This wizard will walk you through creating your company,
            first division, business unit, department, and initial team member.
          </p>
          <p className="mt-2 text-sm text-gray-500">It only takes a few minutes.</p>
          <button
            onClick={() => setStep(1)}
            className="mt-8 rounded-md bg-teal-600 px-6 py-3 text-sm font-medium text-white hover:bg-teal-500"
          >
            Get Started
          </button>
        </div>
      )}

      {/* Step 1: Company */}
      {step === 1 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-5">
          <h2 className="text-xl font-semibold text-white">Create Your Company</h2>
          <p className="text-sm text-gray-400">This is the top-level holding company in your organization hierarchy.</p>
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Company Name <span className="text-red-400">*</span></label>
              <input className="input-field" value={company.name} onChange={(e) => setCompany((c) => ({ ...c, name: e.target.value }))} placeholder="e.g. Acme Holdings" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Legal Name</label>
              <input className="input-field" value={company.legal_name} onChange={(e) => setCompany((c) => ({ ...c, legal_name: e.target.value }))} placeholder="e.g. Acme Holdings LLC" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setStep(0)} className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200">Back</button>
            <button onClick={saveCompany} disabled={saving} className="rounded-md bg-teal-600 px-6 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
              {saving ? "Saving..." : "Next"}
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Division */}
      {step === 2 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-5">
          <h2 className="text-xl font-semibold text-white">Create Your First Division</h2>
          <p className="text-sm text-gray-400">Divisions group related business units. You can add more later.</p>
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Division Name <span className="text-red-400">*</span></label>
              <input className="input-field" value={division.name} onChange={(e) => setDivision((d) => ({ ...d, name: e.target.value }))} placeholder="e.g. Technology Group" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Type</label>
              <select className="input-field" value={division.type} onChange={(e) => setDivision((d) => ({ ...d, type: e.target.value as DivisionType }))}>
                {DIV_TYPES.map((t) => (<option key={t} value={t}>{t.replace(/_/g, " ")}</option>))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setStep(1)} className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200">Back</button>
            <button onClick={saveDivision} disabled={saving} className="rounded-md bg-teal-600 px-6 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
              {saving ? "Saving..." : "Next"}
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Business Unit + Mode */}
      {step === 3 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-5">
          <h2 className="text-xl font-semibold text-white">Create Your First Business Unit</h2>
          <p className="text-sm text-gray-400">
            Choose <strong>GovCon</strong> for government contracting (DCAA compliance, indirect rates, FAR rules) or <strong>Commercial</strong> for standard business operations. This choice locks after your first transaction.
          </p>
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Unit Name <span className="text-red-400">*</span></label>
              <input className="input-field" value={bu.name} onChange={(e) => setBu((b) => ({ ...b, name: e.target.value }))} placeholder="e.g. Federal Consulting" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Mode <span className="text-red-400">*</span></label>
              <div className="flex gap-3 mt-1">
                {(["GovCon", "Commercial"] as BusinessMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setBu((b) => ({ ...b, mode: m }))}
                    className={`flex-1 rounded-lg border-2 px-4 py-3 text-sm font-medium transition-colors ${
                      bu.mode === m
                        ? "border-teal-500 bg-teal-900/30 text-teal-300"
                        : "border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600"
                    }`}
                  >
                    {m === "GovCon" ? "GovCon" : "Commercial"}
                    <p className="mt-1 text-xs font-normal text-gray-500">
                      {m === "GovCon" ? "DCAA, FAR, indirect rates" : "Standard business ops"}
                    </p>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Legal Structure</label>
              <select className="input-field" value={bu.legal_structure} onChange={(e) => setBu((b) => ({ ...b, legal_structure: e.target.value as LegalStructure }))}>
                {LEGAL_STRUCTURES.map((s) => (<option key={s} value={s}>{s.replace(/_/g, " ")}</option>))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setStep(2)} className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200">Back</button>
            <button onClick={saveBU} disabled={saving} className="rounded-md bg-teal-600 px-6 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
              {saving ? "Saving..." : "Next"}
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Department */}
      {step === 4 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-5">
          <h2 className="text-xl font-semibold text-white">Create Your First Department</h2>
          <p className="text-sm text-gray-400">Departments organize people within a business unit by function.</p>
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Department Name <span className="text-red-400">*</span></label>
              <input className="input-field" value={dept.name} onChange={(e) => setDept((d) => ({ ...d, name: e.target.value }))} placeholder="e.g. Engineering" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Function</label>
              <select className="input-field" value={dept.function} onChange={(e) => setDept((d) => ({ ...d, function: e.target.value as DeptFunction }))}>
                {DEPT_FUNCTIONS.map((f) => (<option key={f} value={f}>{f.replace(/_/g, " ")}</option>))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Cost Type</label>
              <select className="input-field" value={dept.cost_type} onChange={(e) => setDept((d) => ({ ...d, cost_type: e.target.value as CostType }))}>
                <option value="Direct">Direct</option>
                <option value="Indirect">Indirect</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setStep(3)} className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200">Back</button>
            <button onClick={saveDepartment} disabled={saving} className="rounded-md bg-teal-600 px-6 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
              {saving ? "Saving..." : "Next"}
            </button>
          </div>
        </div>
      )}

      {/* Step 5: Person */}
      {step === 5 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-6 space-y-5">
          <h2 className="text-xl font-semibold text-white">Add Your First Team Member</h2>
          <p className="text-sm text-gray-400">Create the initial person in your organization. You can add more from the People page.</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">First Name <span className="text-red-400">*</span></label>
              <input className="input-field" value={person.first_name} onChange={(e) => setPerson((p) => ({ ...p, first_name: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Last Name <span className="text-red-400">*</span></label>
              <input className="input-field" value={person.last_name} onChange={(e) => setPerson((p) => ({ ...p, last_name: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Email</label>
              <input type="email" className="input-field" value={person.email} onChange={(e) => setPerson((p) => ({ ...p, email: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Title</label>
              <input className="input-field" value={person.title} onChange={(e) => setPerson((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Project Manager" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Employment Type</label>
              <select className="input-field" value={person.employment_type} onChange={(e) => setPerson((p) => ({ ...p, employment_type: e.target.value as EmploymentType }))}>
                {EMPLOYMENT_TYPES.map((t) => (<option key={t} value={t}>{t.replace(/_/g, " ")}</option>))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-400">Annual Salary ($)</label>
              <input type="number" className="input-field" value={person.salary} onChange={(e) => setPerson((p) => ({ ...p, salary: e.target.value }))} placeholder="e.g. 120000" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setStep(4)} className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200">Back</button>
            <button onClick={savePerson} disabled={saving} className="rounded-md bg-teal-600 px-6 py-2 text-sm font-medium text-white hover:bg-teal-500 disabled:opacity-50">
              {saving ? "Saving..." : "Finish Setup"}
            </button>
          </div>
        </div>
      )}

      {/* Step 6: Done */}
      {step === 6 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-teal-900/50">
            <svg className="h-8 w-8 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-white">You&apos;re All Set!</h1>
          <p className="mt-3 text-gray-400">
            Your organization is ready. You can now explore the Command Center, add contracts, create timesheets, and more.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <button
              onClick={() => navigate("/dashboard")}
              className="rounded-md bg-teal-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-teal-500"
            >
              Go to Command Center
            </button>
            <button
              onClick={() => navigate("/org")}
              className="rounded-md border border-gray-700 px-6 py-2.5 text-sm font-medium text-gray-300 hover:bg-gray-800"
            >
              View Organization
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
