import { Link } from "react-router";

interface ReportCard {
  id: string;
  name: string;
  description: string;
  to: string;
}

interface ReportCategory {
  title: string;
  reports: ReportCard[];
}

const categories: ReportCategory[] = [
  {
    title: "Financial Statements",
    reports: [
      {
        id: "R101",
        name: "Balance Sheet",
        description: "Assets, liabilities, and equity at a point in time",
        to: "/reports/statements",
      },
      {
        id: "R102",
        name: "Income Statement",
        description: "Revenue, expenses, and net income for the period",
        to: "/reports/statements",
      },
      {
        id: "R103",
        name: "Cash Flow Statement",
        description: "Operating, investing, and financing cash flows",
        to: "/reports/statements",
      },
    ],
  },
  {
    title: "Revenue & Profitability",
    reports: [
      {
        id: "R104",
        name: "Revenue by Client",
        description: "Revenue breakdown across all clients",
        to: "/reports/commercial/revenue",
      },
      {
        id: "R105",
        name: "Revenue by Service Line",
        description: "Revenue segmented by service line or offering",
        to: "/reports/commercial/revenue?tab=service-line",
      },
      {
        id: "R106",
        name: "Gross Margin Analysis",
        description: "Margin performance across clients and service lines",
        to: "/reports/commercial/revenue?tab=margin",
      },
    ],
  },
  {
    title: "Cash Management",
    reports: [
      {
        id: "R107",
        name: "AR Aging",
        description: "Accounts receivable balances by aging bucket",
        to: "/reports/commercial/cash",
      },
      {
        id: "R108",
        name: "AP Aging",
        description: "Accounts payable balances by aging bucket",
        to: "/reports/commercial/cash?tab=ap",
      },
      {
        id: "R109",
        name: "Cash Flow Forecast",
        description: "Projected cash inflows and outflows over time",
        to: "/reports/commercial/cash?tab=forecast",
      },
    ],
  },
  {
    title: "Project Performance",
    reports: [
      {
        id: "R110",
        name: "Project Profitability",
        description: "Profit and loss by project with budget variance",
        to: "/reports/commercial/projects",
      },
      {
        id: "R111",
        name: "WIP & Unbilled",
        description: "Work in progress and unbilled revenue balances",
        to: "/reports/commercial/projects?tab=wip",
      },
      {
        id: "R112",
        name: "Resource Allocation",
        description: "Staff assignments and capacity across projects",
        to: "/reports/commercial/projects?tab=resources",
      },
    ],
  },
  {
    title: "People & Utilization",
    reports: [
      {
        id: "R113",
        name: "Utilization Report",
        description: "Billable vs. non-billable hours and utilization rates",
        to: "/reports/commercial/people",
      },
      {
        id: "R114",
        name: "Headcount & Attrition",
        description: "Employee count trends and turnover analysis",
        to: "/reports/commercial/people?tab=headcount",
      },
      {
        id: "R115",
        name: "Compensation Analysis",
        description: "Salary bands, averages, and compensation distribution",
        to: "/reports/commercial/people?tab=compensation",
      },
    ],
  },
  {
    title: "Sales & Pipeline",
    reports: [
      {
        id: "R116",
        name: "Pipeline Report",
        description: "Active opportunities by stage and expected value",
        to: "/reports/commercial/sales",
      },
      {
        id: "R117",
        name: "Win/Loss Analysis",
        description: "Win rates, loss reasons, and competitive trends",
        to: "/reports/commercial/sales?tab=win-loss",
      },
      {
        id: "R118",
        name: "Client Concentration",
        description: "Revenue dependency and diversification metrics",
        to: "/reports/commercial/sales?tab=concentration",
      },
    ],
  },
  {
    title: "Operations",
    reports: [
      {
        id: "R119",
        name: "Expense Analysis",
        description: "Expense trends by category, department, and period",
        to: "/reports/commercial/ops",
      },
      {
        id: "R120",
        name: "Vendor Spend",
        description: "Spend by vendor with contract and payment details",
        to: "/reports/commercial/ops?tab=vendors",
      },
      {
        id: "R121",
        name: "SLA/KPI Tracker",
        description: "Service level and key performance indicator tracking",
        to: "/reports/commercial/ops?tab=kpis",
      },
    ],
  },
];

export default function CommercialReportsHubPage() {
  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-white">Commercial Reports</h1>
          <p className="text-gray-400 mt-1">
            21 commercial business reports organized by category
          </p>
        </div>

        {/* Sub-nav tabs */}
        <div className="flex gap-2 border-b border-gray-800">
          <Link
            to="/reports/govcon"
            className="px-4 py-2 font-medium text-gray-400 hover:text-gray-200 transition-colors"
          >
            GovCon
          </Link>
          <button
            className="px-4 py-2 font-medium text-teal-400 border-b-2 border-teal-400 transition-colors"
            disabled
          >
            Commercial
          </button>
        </div>

        {/* Category groups */}
        {categories.map((category) => (
          <div key={category.title}>
            <h2 className="text-lg font-semibold text-white mb-3">
              {category.title}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {category.reports.map((report) => (
                <Link
                  key={report.id}
                  to={report.to}
                  className="rounded-lg border border-gray-800 bg-gray-900 p-4 hover:border-teal-600/50 transition"
                >
                  <span className="text-teal-400 text-xs font-mono">
                    {report.id}
                  </span>
                  <h3 className="text-white text-sm font-medium mt-1">
                    {report.name}
                  </h3>
                  <p className="text-gray-500 text-xs mt-1">
                    {report.description}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
