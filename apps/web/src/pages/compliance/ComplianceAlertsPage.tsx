import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Link } from "react-router";

type Severity = "Critical" | "High" | "Medium" | "Low";
type Category =
  | "Missing Timesheets"
  | "Unapproved Timesheets"
  | "Rate Variance"
  | "Funding Threshold"
  | "Expiring Contracts"
  | "Missing Receipts";

interface Alert {
  id: string;
  severity: Severity;
  category: Category;
  title: string;
  description: string;
  link: string;
}

function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  });
}

function toMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getSeverityStyles(severity: Severity): string {
  switch (severity) {
    case "Critical":
      return "bg-red-900/50 text-red-300 border-red-800";
    case "High":
      return "bg-orange-900/50 text-orange-300 border-orange-800";
    case "Medium":
      return "bg-amber-900/50 text-amber-300 border-amber-800";
    case "Low":
      return "bg-blue-900/50 text-blue-300 border-blue-800";
  }
}

function getSeverityBadgeStyles(severity: Severity): string {
  switch (severity) {
    case "Critical":
      return "bg-red-900/50 text-red-300";
    case "High":
      return "bg-orange-900/50 text-orange-300";
    case "Medium":
      return "bg-amber-900/50 text-amber-300";
    case "Low":
      return "bg-blue-900/50 text-blue-300";
  }
}

export default function ComplianceAlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<Severity | "All">("All");
  const [categoryFilter, setCategoryFilter] = useState<Category | "All">("All");

  useEffect(() => {
    loadAlerts();
  }, []);

  async function loadAlerts() {
    setLoading(true);
    const generatedAlerts: Alert[] = [];

    try {
      // 1. Missing Timesheets
      const monday = toMonday(new Date());
      const mondayStr = monday.toISOString().split("T")[0];

      const { data: activePeople } = await supabase
        .from("person")
        .select("id, first_name, last_name")
        .eq("status", "Active");

      const { data: timesheets } = await supabase
        .from("timesheet")
        .select("person_id")
        .eq("week_starting", mondayStr);

      const timesheetPersonIds = new Set(
        timesheets?.map((t) => t.person_id) || []
      );

      activePeople?.forEach((person) => {
        if (!timesheetPersonIds.has(person.id)) {
          generatedAlerts.push({
            id: `missing-timesheet-${person.id}`,
            severity: "High",
            category: "Missing Timesheets",
            title: `Missing timesheet for ${person.first_name} ${person.last_name}`,
            description: `No timesheet submitted for week starting ${mondayStr}`,
            link: `/people/${person.id}`,
          });
        }
      });

      // 2. Unapproved Timesheets
      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
      const threeDaysAgoStr = threeDaysAgo.toISOString();

      const { data: unapprovedTimesheets } = await supabase
        .from("timesheet")
        .select("id, person_id, week_starting, created_at, person(first_name, last_name)")
        .eq("status", "Submitted")
        .lt("created_at", threeDaysAgoStr);

      unapprovedTimesheets?.forEach((ts: any) => {
        generatedAlerts.push({
          id: `unapproved-timesheet-${ts.id}`,
          severity: "Medium",
          category: "Unapproved Timesheets",
          title: `Unapproved timesheet for ${ts.person?.first_name} ${ts.person?.last_name}`,
          description: `Timesheet for week ${ts.week_starting} submitted over 3 days ago`,
          link: `/timesheets/${ts.id}`,
        });
      });

      // 3. Rate Variance
      const { data: icsPools } = await supabase
        .from("ics_pool")
        .select("id, name, provisional_rate, claimed_rate")
        .not("provisional_rate", "is", null)
        .not("claimed_rate", "is", null);

      icsPools?.forEach((pool) => {
        const variance = Math.abs(pool.provisional_rate - pool.claimed_rate);
        if (variance > 0.05) {
          generatedAlerts.push({
            id: `rate-variance-${pool.id}`,
            severity: "Critical",
            category: "Rate Variance",
            title: `Rate variance detected in ${pool.name}`,
            description: `Provisional rate (${(pool.provisional_rate * 100).toFixed(1)}%) differs from claimed rate (${(pool.claimed_rate * 100).toFixed(1)}%) by ${(variance * 100).toFixed(1)}%`,
            link: `/ics/${pool.id}`,
          });
        }
      });

      // 4. Funding Threshold
      const { data: contracts } = await supabase
        .from("contract")
        .select("id, contract_number, total_value, funded_value")
        .not("total_value", "is", null)
        .not("funded_value", "is", null)
        .gt("total_value", 0);

      contracts?.forEach((contract) => {
        const ratio = contract.funded_value / contract.total_value;
        if (ratio < 0.2) {
          generatedAlerts.push({
            id: `funding-threshold-${contract.id}`,
            severity: "Critical",
            category: "Funding Threshold",
            title: `Low funding on contract ${contract.contract_number}`,
            description: `Only ${(ratio * 100).toFixed(0)}% funding remaining (${usd(contract.funded_value)} of ${usd(contract.total_value)})`,
            link: `/contracts/${contract.id}`,
          });
        }
      });

      // 5. Expiring Contracts
      const ninetyDaysFromNow = new Date();
      ninetyDaysFromNow.setDate(ninetyDaysFromNow.getDate() + 90);
      const ninetyDaysStr = ninetyDaysFromNow.toISOString().split("T")[0];

      const { data: expiringContracts } = await supabase
        .from("contract")
        .select("id, contract_number, end_date")
        .eq("status", "Active")
        .not("end_date", "is", null)
        .lte("end_date", ninetyDaysStr);

      expiringContracts?.forEach((contract) => {
        const daysUntil = Math.ceil(
          (new Date(contract.end_date).getTime() - new Date().getTime()) /
            (1000 * 60 * 60 * 24)
        );
        const severity: Severity =
          daysUntil <= 30 ? "Critical" : daysUntil <= 60 ? "High" : "Medium";

        generatedAlerts.push({
          id: `expiring-contract-${contract.id}`,
          severity,
          category: "Expiring Contracts",
          title: `Contract ${contract.contract_number} expiring soon`,
          description: `Contract ends in ${daysUntil} days on ${contract.end_date}`,
          link: `/contracts/${contract.id}`,
        });
      });

      // 6. Missing Receipts
      const { data: expenseLines } = await supabase
        .from("expense_line")
        .select("id, amount, description, expense_report_id")
        .eq("receipt_attached", false)
        .gt("amount", 75);

      expenseLines?.forEach((line) => {
        generatedAlerts.push({
          id: `missing-receipt-${line.id}`,
          severity: "Medium",
          category: "Missing Receipts",
          title: `Missing receipt for ${usd(line.amount)} expense`,
          description: `${line.description || "Expense"} requires receipt attachment`,
          link: `/expenses/${line.expense_report_id}`,
        });
      });

      // Sort by severity (Critical first)
      const severityOrder: Record<Severity, number> = {
        Critical: 0,
        High: 1,
        Medium: 2,
        Low: 3,
      };
      generatedAlerts.sort(
        (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
      );

      setAlerts(generatedAlerts);
    } catch (error) {
      console.error("Error loading alerts:", error);
    } finally {
      setLoading(false);
    }
  }

  const filteredAlerts = alerts.filter((alert) => {
    if (severityFilter !== "All" && alert.severity !== severityFilter)
      return false;
    if (categoryFilter !== "All" && alert.category !== categoryFilter)
      return false;
    return true;
  });

  const criticalCount = alerts.filter((a) => a.severity === "Critical").length;
  const highCount = alerts.filter((a) => a.severity === "High").length;

  const categories: (Category | "All")[] = [
    "All",
    "Missing Timesheets",
    "Unapproved Timesheets",
    "Rate Variance",
    "Funding Threshold",
    "Expiring Contracts",
    "Missing Receipts",
  ];

  const severities: (Severity | "All")[] = ["All", "Critical", "High", "Medium", "Low"];

  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Breadcrumb */}
        <div className="mb-6 text-sm text-gray-400">
          <Link to="/compliance" className="hover:text-teal-400">
            Compliance
          </Link>
          <span className="mx-2">/</span>
          <span className="text-gray-200">Alerts</span>
        </div>

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">
            Compliance Alerts
          </h1>
          <p className="text-gray-400">
            Real-time compliance monitoring and alerts
          </p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
            <div className="text-2xl font-bold text-white mb-1">
              {alerts.length}
            </div>
            <div className="text-sm text-gray-400">Total Alerts</div>
          </div>
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
            <div className="text-2xl font-bold text-red-400 mb-1">
              {criticalCount}
            </div>
            <div className="text-sm text-gray-400">Critical</div>
          </div>
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
            <div className="text-2xl font-bold text-orange-400 mb-1">
              {highCount}
            </div>
            <div className="text-sm text-gray-400">High</div>
          </div>
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
            <div className="text-2xl font-bold text-gray-400 mb-1">0</div>
            <div className="text-sm text-gray-400">Resolved</div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Severity
              </label>
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as Severity | "All")}
                className="input-field w-full"
              >
                {severities.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as Category | "All")}
                className="input-field w-full"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="text-center py-12">
            <div className="text-gray-400">Loading alerts...</div>
          </div>
        )}

        {/* Empty State */}
        {!loading && filteredAlerts.length === 0 && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-12 text-center">
            <div className="text-gray-400 mb-2">No alerts found</div>
            <div className="text-sm text-gray-500">
              {severityFilter !== "All" || categoryFilter !== "All"
                ? "Try adjusting your filters"
                : "All compliance checks passed"}
            </div>
          </div>
        )}

        {/* Alert Cards */}
        {!loading && filteredAlerts.length > 0 && (
          <div className="space-y-4">
            {filteredAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`border rounded-lg p-6 ${getSeverityStyles(alert.severity)}`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${getSeverityBadgeStyles(alert.severity)}`}
                      >
                        {alert.severity}
                      </span>
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-gray-800 text-gray-300">
                        {alert.category}
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold mb-2">
                      {alert.title}
                    </h3>
                    <p className="text-sm opacity-90">{alert.description}</p>
                  </div>
                  <Link
                    to={alert.link}
                    className="ml-4 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    View
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
