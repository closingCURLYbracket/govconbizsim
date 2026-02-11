import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import { AuthProvider } from "@/contexts/AuthContext";
import { ImpersonationProvider } from "@/contexts/ImpersonationContext";
import { ToastProvider } from "@/contexts/ToastContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import AppShell from "@/components/AppShell";
import LoginPage from "@/pages/LoginPage";
import DashboardPage from "@/pages/DashboardPage";
import OrganizationPage from "@/pages/org/OrganizationPage";
import DivisionDetailPage from "@/pages/org/DivisionDetailPage";
import BusinessUnitDetailPage from "@/pages/org/BusinessUnitDetailPage";
import NewDivisionPage from "@/pages/org/NewDivisionPage";
import NewBusinessUnitPage from "@/pages/org/NewBusinessUnitPage";
import PeoplePage from "@/pages/people/PeoplePage";
import PersonDetailPage from "@/pages/people/PersonDetailPage";
import NewPersonPage from "@/pages/people/NewPersonPage";
import LeaveBalancesPage from "@/pages/people/LeaveBalancesPage";
import AccrualPlansPage from "@/pages/people/AccrualPlansPage";
import HolidaySchedulePage from "@/pages/people/HolidaySchedulePage";
import ContractsPage from "@/pages/contracts/ContractsPage";
import ContractDetailPage from "@/pages/contracts/ContractDetailPage";
import NewContractPage from "@/pages/contracts/NewContractPage";
import ProjectDetailPage from "@/pages/contracts/ProjectDetailPage";
import NewProjectPage from "@/pages/contracts/NewProjectPage";
import FinancialsPage from "@/pages/financials/FinancialsPage";
import AccountsPage from "@/pages/financials/AccountsPage";
import MasterCOAPage from "@/pages/financials/MasterCOAPage";
import LaborDistributionPage from "@/pages/financials/LaborDistributionPage";
import LaborCostsPage from "@/pages/financials/LaborCostsPage";
import BacklogPage from "@/pages/financials/BacklogPage";
import BillingPage from "@/pages/financials/BillingPage";
import BillingSchedulePage from "@/pages/financials/BillingSchedulePage";
import CashFlowPage from "@/pages/financials/CashFlowPage";
import AllocationsPage from "@/pages/financials/AllocationsPage";
import RevenuePage from "@/pages/financials/RevenuePage";
import TimesheetsPage from "@/pages/timesheets/TimesheetsPage";
import TimesheetDetailPage from "@/pages/timesheets/TimesheetDetailPage";
import TimesheetNewPage from "@/pages/timesheets/TimesheetNewPage";
import ExpensesPage from "@/pages/expenses/ExpensesPage";
/* Reports */
import UtilizationPage from "@/pages/reports/UtilizationPage";
import FinancialStatementsPage from "@/pages/reports/FinancialStatementsPage";
import ContractReportsPage from "@/pages/reports/ContractReportsPage";
import LaborReportsPage from "@/pages/reports/LaborReportsPage";
import GovConReportsHubPage from "@/pages/reports/GovConReportsHubPage";
import CommercialReportsHubPage from "@/pages/reports/CommercialReportsHubPage";
import TrialBalancePage from "@/pages/reports/TrialBalancePage";
import IndirectRateReportsPage from "@/pages/reports/IndirectRateReportsPage";
import ReceivablesPage from "@/pages/reports/ReceivablesPage";
import ProjectFinancialsPage from "@/pages/reports/ProjectFinancialsPage";
import TimesheetSummaryPage from "@/pages/reports/TimesheetSummaryPage";
import WorkforceReportsPage from "@/pages/reports/WorkforceReportsPage";
import ExpenseDetailsPage from "@/pages/reports/ExpenseDetailsPage";
import VendorSummaryPage from "@/pages/reports/VendorSummaryPage";
import ComplianceReadinessPage from "@/pages/reports/ComplianceReadinessPage";
import BudgetVariancePage from "@/pages/reports/BudgetVariancePage";
import CommercialRevenueReportsPage from "@/pages/reports/CommercialRevenueReportsPage";
import CommercialCashReportsPage from "@/pages/reports/CommercialCashReportsPage";
import CommercialProjectReportsPage from "@/pages/reports/CommercialProjectReportsPage";
import CommercialPeopleReportsPage from "@/pages/reports/CommercialPeopleReportsPage";
import CommercialSalesReportsPage from "@/pages/reports/CommercialSalesReportsPage";
import CommercialOpsReportsPage from "@/pages/reports/CommercialOpsReportsPage";
/* Planning */
import KpiDashboardPage from "@/pages/planning/KpiDashboardPage";
import MilestoneTrackingPage from "@/pages/planning/MilestoneTrackingPage";
import ScenarioStudioPage from "@/pages/planning/ScenarioStudioPage";
/* Compliance */
import ComplianceAlertsPage from "@/pages/compliance/ComplianceAlertsPage";
import FloorCheckPage from "@/pages/compliance/FloorCheckPage";
import ICSPrepPage from "@/pages/compliance/ICSPrepPage";
/* Admin */
import PeriodsPage from "@/pages/admin/PeriodsPage";
import PeriodClosePage from "@/pages/admin/PeriodClosePage";
import AuditLogPage from "@/pages/admin/AuditLogPage";
import RunAccrualsPage from "@/pages/admin/RunAccrualsPage";
/* Phase 6 */
import SettingsPage from "@/pages/settings/SettingsPage";
import NotificationsPage from "@/pages/notifications/NotificationsPage";
import UserManagementPage from "@/pages/admin/UserManagementPage";
import RolePermissionsPage from "@/pages/admin/RolePermissionsPage";
import ContactsPage from "@/pages/crm/ContactsPage";
import NewContactPage from "@/pages/crm/NewContactPage";
import ContactDetailPage from "@/pages/crm/ContactDetailPage";
import OnboardingWizard from "@/pages/setup/OnboardingWizard";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ImpersonationProvider>
          <ToastProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/org" element={<OrganizationPage />} />
                <Route path="/org/divisions/new" element={<NewDivisionPage />} />
                <Route path="/org/divisions/:id" element={<DivisionDetailPage />} />
                <Route path="/org/divisions/:id/units/new" element={<NewBusinessUnitPage />} />
                <Route path="/org/units/:id" element={<BusinessUnitDetailPage />} />
                <Route path="/people" element={<PeoplePage />} />
                <Route path="/people/new" element={<NewPersonPage />} />
                <Route path="/people/leave-balances" element={<LeaveBalancesPage />} />
                <Route path="/people/accrual-plans" element={<AccrualPlansPage />} />
                <Route path="/people/holidays" element={<HolidaySchedulePage />} />
                <Route path="/people/:id" element={<PersonDetailPage />} />
                <Route path="/contracts" element={<ContractsPage />} />
                <Route path="/contracts/new" element={<NewContractPage />} />
                <Route path="/contracts/:id" element={<ContractDetailPage />} />
                <Route path="/contracts/:contractId/projects/new" element={<NewProjectPage />} />
                <Route path="/contracts/:contractId/projects/:id" element={<ProjectDetailPage />} />
                <Route path="/financials" element={<FinancialsPage />} />
                <Route path="/financials/accounts" element={<AccountsPage />} />
                <Route path="/financials/accounts/master" element={<MasterCOAPage />} />
                <Route path="/financials/labor-distribution" element={<LaborDistributionPage />} />
                <Route path="/financials/labor-costs" element={<LaborCostsPage />} />
                <Route path="/financials/backlog" element={<BacklogPage />} />
                <Route path="/financials/billing" element={<BillingPage />} />
                <Route path="/financials/billing-schedule" element={<BillingSchedulePage />} />
                <Route path="/financials/cash-flow" element={<CashFlowPage />} />
                <Route path="/financials/allocations" element={<AllocationsPage />} />
                <Route path="/financials/revenue" element={<RevenuePage />} />
                <Route path="/timesheets" element={<TimesheetsPage />} />
                <Route path="/timesheets/new" element={<TimesheetNewPage />} />
                <Route path="/timesheets/:id" element={<TimesheetDetailPage />} />
                <Route path="/expenses" element={<ExpensesPage />} />
                {/* Report Hubs */}
                <Route path="/reports/govcon" element={<GovConReportsHubPage />} />
                <Route path="/reports/commercial" element={<CommercialReportsHubPage />} />
                {/* GovCon Reports */}
                <Route path="/reports/utilization" element={<UtilizationPage />} />
                <Route path="/reports/statements" element={<FinancialStatementsPage />} />
                <Route path="/reports/contracts" element={<ContractReportsPage />} />
                <Route path="/reports/labor" element={<LaborReportsPage />} />
                <Route path="/reports/trial-balance" element={<TrialBalancePage />} />
                <Route path="/reports/indirect-rates" element={<IndirectRateReportsPage />} />
                <Route path="/reports/receivables" element={<ReceivablesPage />} />
                <Route path="/reports/project-financials" element={<ProjectFinancialsPage />} />
                <Route path="/reports/timesheet-summary" element={<TimesheetSummaryPage />} />
                <Route path="/reports/workforce" element={<WorkforceReportsPage />} />
                <Route path="/reports/expense-details" element={<ExpenseDetailsPage />} />
                <Route path="/reports/vendor-summary" element={<VendorSummaryPage />} />
                <Route path="/reports/compliance-readiness" element={<ComplianceReadinessPage />} />
                <Route path="/reports/budget-variance" element={<BudgetVariancePage />} />
                {/* Commercial Reports */}
                <Route path="/reports/commercial/revenue" element={<CommercialRevenueReportsPage />} />
                <Route path="/reports/commercial/cash" element={<CommercialCashReportsPage />} />
                <Route path="/reports/commercial/projects" element={<CommercialProjectReportsPage />} />
                <Route path="/reports/commercial/people" element={<CommercialPeopleReportsPage />} />
                <Route path="/reports/commercial/sales" element={<CommercialSalesReportsPage />} />
                <Route path="/reports/commercial/ops" element={<CommercialOpsReportsPage />} />
                {/* Planning */}
                <Route path="/planning/kpis" element={<KpiDashboardPage />} />
                <Route path="/planning/milestones" element={<MilestoneTrackingPage />} />
                <Route path="/planning/scenarios" element={<ScenarioStudioPage />} />
                {/* Compliance */}
                <Route path="/compliance/alerts" element={<ComplianceAlertsPage />} />
                <Route path="/compliance/floor-check" element={<FloorCheckPage />} />
                <Route path="/compliance/ics" element={<ICSPrepPage />} />
                {/* Admin */}
                <Route path="/admin/periods" element={<PeriodsPage />} />
                <Route path="/admin/period-close" element={<PeriodClosePage />} />
                <Route path="/admin/audit-log" element={<AuditLogPage />} />
                <Route path="/admin/run-accruals" element={<RunAccrualsPage />} />
                <Route path="/admin/users" element={<UserManagementPage />} />
                <Route path="/admin/roles" element={<RolePermissionsPage />} />
                {/* Phase 6 */}
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/crm/contacts" element={<ContactsPage />} />
                <Route path="/crm/contacts/new" element={<NewContactPage />} />
                <Route path="/crm/contacts/:id" element={<ContactDetailPage />} />
                <Route path="/setup" element={<OnboardingWizard />} />
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
              </Route>
            </Route>
          </Routes>
          </ToastProvider>
        </ImpersonationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
