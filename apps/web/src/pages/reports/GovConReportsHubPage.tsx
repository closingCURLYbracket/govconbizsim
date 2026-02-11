import { Link } from "react-router";

interface Report {
  id: string;
  name: string;
  description: string;
  path: string;
}

interface ReportCategory {
  title: string;
  reports: Report[];
}

const categories: ReportCategory[] = [
  {
    title: "Financial Statements",
    reports: [
      {
        id: "R001",
        name: "Balance Sheet",
        description: "Assets, liabilities, and equity at a point in time",
        path: "/reports/statements?tab=balance-sheet",
      },
      {
        id: "R002",
        name: "Income Statement / P&L",
        description: "Revenue, expenses, and net income for the period",
        path: "/reports/statements?tab=income",
      },
      {
        id: "R003",
        name: "Statement of Cash Flows",
        description: "Operating, investing, and financing cash activity",
        path: "/reports/statements?tab=cash-flows",
      },
      {
        id: "R004",
        name: "Trial Balance",
        description: "All account balances with debit and credit totals",
        path: "/reports/trial-balance",
      },
      {
        id: "R005",
        name: "Accrual to Cash Reconciliation",
        description: "Bridge from accrual-basis to cash-basis financials",
        path: "/reports/trial-balance?tab=accrual-to-cash",
      },
    ],
  },
  {
    title: "Indirect Rates & Compliance",
    reports: [
      {
        id: "R006",
        name: "Incurred Cost Submission",
        description: "Annual ICS package for DCAA audit submission",
        path: "/compliance/ics",
      },
      {
        id: "R007",
        name: "ICE Schedules",
        description: "Indirect Cost Estimate schedules by pool and base",
        path: "/reports/indirect-rates",
      },
      {
        id: "R008",
        name: "Rate Variance Analysis",
        description: "Provisional vs. actual indirect rate comparison",
        path: "/reports/indirect-rates?tab=variance",
      },
      {
        id: "R009",
        name: "Unallowable Cost Report",
        description: "Costs flagged as unallowable per FAR 31.205",
        path: "/reports/indirect-rates?tab=allowability",
      },
    ],
  },
  {
    title: "Cash & Receivables",
    reports: [
      {
        id: "R010",
        name: "Cash Flow Forecast",
        description: "Projected cash inflows and outflows over upcoming periods",
        path: "/financials/cash-flow",
      },
      {
        id: "R011",
        name: "AR Aging & Unbilled",
        description: "Accounts receivable aging buckets and unbilled revenue",
        path: "/reports/receivables",
      },
      {
        id: "R012",
        name: "AP Aging",
        description: "Accounts payable aging by vendor and due date",
        path: "/reports/receivables?tab=ap",
      },
    ],
  },
  {
    title: "Contracts & Revenue",
    reports: [
      {
        id: "R013",
        name: "Contract Backlog",
        description: "Funded and unfunded backlog across all active contracts",
        path: "/financials/backlog",
      },
      {
        id: "R014",
        name: "Revenue & Funding Status",
        description: "Revenue recognized vs. funding available by contract",
        path: "/reports/project-financials",
      },
      {
        id: "R015",
        name: "Project P&L",
        description: "Profit and loss detail at the project or task-order level",
        path: "/reports/project-financials?tab=pnl",
      },
      {
        id: "R016",
        name: "Earned Value (EVM)",
        description: "BCWS, BCWP, ACWP, and schedule/cost variances",
        path: "/reports/project-financials?tab=evm",
      },
      {
        id: "R017",
        name: "Contract Status Summary",
        description: "Overview of all contracts by status, type, and value",
        path: "/reports/contracts",
      },
    ],
  },
  {
    title: "Labor & Workforce",
    reports: [
      {
        id: "R018",
        name: "Utilization Report",
        description: "Direct vs. indirect labor hours and utilization rates",
        path: "/reports/utilization",
      },
      {
        id: "R019",
        name: "Timesheet Summary",
        description: "Timesheet hours aggregated by employee and charge code",
        path: "/reports/timesheet-summary",
      },
      {
        id: "R020",
        name: "Wrap Rate Calculator",
        description: "Fully-burdened labor rates including all indirect pools",
        path: "/financials?tab=wrap-rate",
      },
      {
        id: "R021",
        name: "Workforce Capacity",
        description: "Headcount, open positions, and capacity planning",
        path: "/reports/workforce",
      },
    ],
  },
  {
    title: "Cost Reports",
    reports: [
      {
        id: "R022",
        name: "Cost Summary by Pool",
        description: "Cost accumulation across fringe, overhead, and G&A pools",
        path: "/reports/project-financials?tab=cost-summary",
      },
      {
        id: "R023",
        name: "Expense & ODC Detail",
        description: "Other direct costs and expense line-item detail",
        path: "/reports/expense-details",
      },
      {
        id: "R024",
        name: "Vendor & Subcontractor",
        description: "Subcontractor costs, pass-throughs, and vendor spend",
        path: "/reports/vendor-summary",
      },
    ],
  },
  {
    title: "Pipeline & Planning",
    reports: [
      {
        id: "R025",
        name: "Pipeline / Opportunity",
        description: "Pursuit pipeline with win probability and weighted values",
        path: "/reports/contracts?tab=Pipeline",
      },
      {
        id: "R026",
        name: "Budget vs Actual",
        description: "Budget-to-actual variance analysis by cost element",
        path: "/reports/budget-variance",
      },
      {
        id: "R027",
        name: "KPI Dashboard",
        description: "Key performance indicators for financial and operational health",
        path: "/planning/kpis",
      },
    ],
  },
  {
    title: "Compliance & Audit",
    reports: [
      {
        id: "R028",
        name: "Compliance Readiness",
        description: "Checklist and status of DCAA and DCMA compliance items",
        path: "/reports/compliance-readiness",
      },
      {
        id: "R029",
        name: "DCAA Floor Checks",
        description: "Simulated floor-check results and labor verification",
        path: "/compliance/floor-check",
      },
      {
        id: "R030",
        name: "Audit Trail",
        description: "Full change log of transactions and system events",
        path: "/admin/audit-log",
      },
    ],
  },
];

export default function GovConReportsHubPage() {
  return (
    <div className="min-h-screen bg-gray-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-white">GovCon Reports</h1>
          <p className="text-gray-400 mt-1">
            30 government contracting reports organized by category
          </p>
        </div>

        {/* Sub-nav tabs */}
        <div className="flex gap-2 border-b border-gray-800">
          <button className="px-4 py-2 font-medium text-teal-400 border-b-2 border-teal-400 transition-colors">
            GovCon
          </button>
          <Link
            to="/reports/commercial"
            className="px-4 py-2 font-medium text-gray-400 hover:text-gray-200 transition-colors"
          >
            Commercial
          </Link>
        </div>

        {/* Report categories */}
        <div className="space-y-8">
          {categories.map((category) => (
            <div key={category.title}>
              <h2 className="text-lg font-semibold text-white mb-4">
                {category.title}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {category.reports.map((report) => (
                  <Link
                    key={report.id}
                    to={report.path}
                    className="rounded-lg border border-gray-800 bg-gray-900 p-4 hover:border-teal-600/50 transition"
                  >
                    <span className="text-xs text-teal-400">{report.id}</span>
                    <h3 className="text-sm font-medium text-white mt-1">
                      {report.name}
                    </h3>
                    <p className="text-xs text-gray-500 mt-1">
                      {report.description}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
