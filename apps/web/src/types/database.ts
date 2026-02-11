export type FiscalYearType = "Calendar" | "Federal" | "Custom";
export type BusinessMode = "GovCon" | "Commercial";
export type AccountingBasis = "Accrual" | "Cash";
export type CurrencyCode = "USD" | "CAD" | "GBP" | "EUR" | "AUD";
export type DivisionType =
  | "Professional_Services"
  | "Creative"
  | "Digital"
  | "Commerce"
  | "Experiences"
  | "Media";
export type GovconModeOverride = "ON" | "OFF";
export type UnitStatus = "Active" | "Dormant" | "Dissolved" | "Pending";
export type LegalStructure =
  | "DBA"
  | "LLC"
  | "Corp"
  | "S_Corp"
  | "Sole_Prop"
  | "Partnership";
export type SetAsideType =
  | "8a"
  | "SDVOSB"
  | "VOSB"
  | "HUBZone"
  | "WOSB"
  | "EDWOSB"
  | "Small_Business"
  | "None";

export interface HoldingCompany {
  holding_id: string;
  name: string;
  legal_name: string;
  ein: string | null;
  duns_number: string | null;
  cage_code: string | null;
  sam_uei: string | null;
  fiscal_year_type: FiscalYearType;
  default_currency: CurrencyCode;
  accounting_basis: AccountingBasis;
  default_mode: BusinessMode;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Division {
  division_id: string;
  holding_id: string;
  name: string;
  type: DivisionType;
  govcon_mode_override: GovconModeOverride | null;
  is_active: boolean;
  created_at: string;
}

export interface DivisionWithUnits extends Division {
  business_unit: { count: number }[];
}

export interface BusinessUnit {
  unit_id: string;
  division_id: string;
  name: string;
  dba_name: string | null;
  legal_structure: LegalStructure | null;
  mode: BusinessMode;
  mode_locked: boolean;
  naics_codes: string | null;
  set_aside_status: SetAsideType | null;
  govcon_eligible: boolean;
  status: UnitStatus;
  is_deleted: boolean;
  created_at: string;
}

/* ── People-related types ── */

export type EmploymentType = "W2_FT" | "W2_PT" | "1099" | "Intern" | "Temp";
export type PersonStatus = "Active" | "On_Leave" | "Terminated" | "Pending";
export type ClearanceLevel =
  | "None"
  | "Confidential"
  | "Secret"
  | "TS"
  | "TS_SCI";
export type RoleLevel =
  | "Staff"
  | "Senior"
  | "Lead"
  | "Manager"
  | "Director"
  | "VP"
  | "Exec";
export type DeptFunction =
  | "Delivery"
  | "BD"
  | "Finance"
  | "HR"
  | "Admin"
  | "R_and_D"
  | "Operations"
  | "Legal"
  | "IT"
  | "Marketing";
export type CostType = "Direct" | "Indirect";

export interface Department {
  department_id: string;
  unit_id: string;
  name: string;
  function: DeptFunction;
  cost_type: CostType;
  headcount_cap: number | null;
  manager_person_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Role {
  role_id: string;
  department_id: string;
  lcat_id: string | null;
  title: string;
  level: RoleLevel;
  is_billable: boolean;
  target_utilization: number | null;
  standard_hours_per_year: number;
  salary_band_min: number | null;
  salary_band_max: number | null;
  is_active: boolean;
}

export interface Person {
  person_id: string;
  role_id: string;
  employee_number: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
  hire_date: string;
  termination_date: string | null;
  salary: number | null;
  employment_type: EmploymentType;
  default_department_id: string | null;
  manager_id: string | null;
  clearance_level: ClearanceLevel;
  status: PersonStatus;
  is_deleted: boolean;
  created_at: string;
}

export interface RoleWithDepartment extends Role {
  department: { name: string; function: DeptFunction };
}

export interface PersonWithDetails extends Person {
  role: RoleWithDepartment;
  manager: { first_name: string; last_name: string } | null;
}

/* ── Contract & Project types ── */

export type ContractType =
  | "FFP"
  | "T_and_M"
  | "Cost_Plus"
  | "CPFF"
  | "CPAF"
  | "CPIF"
  | "IDIQ"
  | "BPA"
  | "GSA"
  | "Fixed_Price"
  | "Hourly"
  | "Retainer"
  | "Subscription"
  | "Milestone";
export type VehicleType =
  | "Prime"
  | "Subcontract"
  | "IDIQ"
  | "GWAC"
  | "BPA"
  | "GSA_Schedule"
  | "Commercial";
export type ContractStatus =
  | "Pursuit"
  | "Proposal"
  | "Submitted"
  | "Awarded"
  | "Active"
  | "Closeout"
  | "Completed"
  | "Lost";
export type RevenueMethod =
  | "POC"
  | "Completed_Contract"
  | "Milestone"
  | "Time_and_Materials";
export type ProjectType = "Billable" | "Internal" | "R_and_D" | "B_and_P";

export interface Contract {
  contract_id: string;
  unit_id: string;
  name: string;
  contract_number: string | null;
  contract_type: ContractType;
  vehicle_type: VehicleType | null;
  customer_name: string | null;
  start_date: string | null;
  end_date: string | null;
  total_value: number | null;
  ceiling_value: number | null;
  funded_value: number | null;
  unfunded_value: number | null;
  backlog_value: number | null;
  revenue_method: RevenueMethod | null;
  percent_complete: number | null;
  payment_terms: string | null;
  status: ContractStatus;
  win_probability: number | null;
  margin_target: number | null;
  fixed_fee: number | null;
  is_deleted: boolean;
}

export interface ContractWithUnit extends Contract {
  business_unit: { name: string };
  project: { count: number }[];
}

export interface Project {
  project_id: string;
  contract_id: string | null;
  unit_id: string;
  wbs_code: string | null;
  name: string;
  project_type: ProjectType;
  budget: number | null;
  actual_cost: number;
  percent_complete: number | null;
  bac: number | null;
  bcws: number | null;
  bcwp: number | null;
  acwp: number | null;
  status: string;
}

/* ── Timesheet & Time Entry types ── */

export type TimesheetStatus =
  | "Draft"
  | "Submitted"
  | "Certified"
  | "Approved"
  | "Rejected"
  | "Locked";
export type EntryType =
  | "Regular"
  | "Overtime"
  | "Leave"
  | "Holiday"
  | "Uncompensated_OT"
  | "Training";
export type LeaveType =
  | "Vacation"
  | "Sick"
  | "Personal"
  | "FMLA"
  | "Bereavement"
  | "Jury_Duty"
  | "Military";
export type TimeEntryCostType = "Direct" | "Indirect" | "B_and_P" | "IR_and_D";

export interface Timesheet {
  timesheet_id: string;
  person_id: string;
  period_id: string | null;
  week_start_date: string;
  week_end_date: string;
  status: TimesheetStatus;
  total_hours: number;
  billable_hours: number;
  employee_certified_at: string | null;
  employee_certification_method: string | null;
  supervisor_approved_at: string | null;
}

export interface TimeEntry {
  entry_id: string;
  timesheet_id: string;
  date: string;
  hours: number;
  contract_id: string | null;
  project_id: string | null;
  lcat_id: string | null;
  entry_type: EntryType;
  leave_type: LeaveType | null;
  billable_flag: boolean;
  cost_type: TimeEntryCostType;
}

/* ── Financial Engine types ── */

export type RateType =
  | "Fringe"
  | "Overhead"
  | "G_and_A"
  | "Material_Handling"
  | "B_and_P"
  | "IR_and_D";
export type BaseType =
  | "Direct_Labor"
  | "Total_Cost"
  | "Value_Added"
  | "Direct_Material";
export type SubmissionStatus = "Draft" | "Provisional" | "Final" | "Audited";
export type InclusionType = "Base" | "Pool";
export type InclusionRule = "Include" | "Exclude";
export type AccountType = "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
export type NormalBalance = "Debit" | "Credit";
export type PayPeriodType = "Weekly" | "Bi_Weekly" | "Semi_Monthly" | "Monthly";
export type CostPool =
  | "Direct_Labor"
  | "Fringe"
  | "OH"
  | "G_and_A"
  | "B_and_P"
  | "IR_and_D"
  | "Unallowable";

export interface IcsPool {
  pool_id: string;
  unit_id: string;
  fiscal_year: number;
  pool_type: RateType;
  base_description: string | null;
  base_amount: number;
  pool_amount: number;
  provisional_rate: number | null;
  claimed_rate: number | null;
  final_rate: number | null;
  submission_status: SubmissionStatus;
}

export interface IndirectRate {
  rate_id: string;
  unit_id: string;
  period_id: string;
  rate_type: RateType;
  base_type: BaseType;
  provisional_rate: number | null;
  target_rate: number | null;
  actual_rate: number | null;
  final_rate: number | null;
  submission_status: SubmissionStatus;
}

export interface ChartOfAccount {
  account_id: string;
  unit_id: string;
  account_number: string;
  name: string;
  type: AccountType;
  subtype: string | null;
  is_allowable: boolean;
  normal_balance: NormalBalance;
  is_active: boolean;
}

/* ── Phase 3 types ── */

export type PeriodType = "Month" | "Quarter" | "Year";
export type PeriodStatus = "Forecast" | "Open" | "Closed" | "Reopened";
export type BillingStatus = "Draft" | "Approved" | "Submitted" | "Paid" | "Partial" | "Rejected";
export type ApprovalStatus = "Pending" | "Approved" | "Rejected" | "Escalated" | "Delegated";
export type ExpenseCategory = "Travel_Air" | "Travel_Ground" | "Lodging" | "Meals" | "Per_Diem" | "Conference" | "Other";
export type AllocMethod = "Percentage" | "Headcount" | "Square_Footage" | "Revenue" | "Equal";

export interface Period {
  period_id: string;
  holding_id: string;
  period_type: PeriodType;
  fiscal_year: number;
  fiscal_period: number;
  start_date: string;
  end_date: string;
  status: PeriodStatus;
  is_baseline: boolean;
}

export interface BillingEvent {
  billing_id: string;
  contract_id: string;
  invoice_number: string | null;
  period_id: string | null;
  amount: number;
  status: BillingStatus;
  date_submitted: string | null;
  date_paid: string | null;
}

export interface ExpenseReport {
  report_id: string;
  person_id: string;
  period_id: string | null;
  project_id: string | null;
  total_amount: number;
  status: ApprovalStatus;
  submitted_at: string | null;
  approved_by: string | null;
  paid_date: string | null;
}

export interface ExpenseLine {
  line_id: string;
  report_id: string;
  expense_date: string;
  category: ExpenseCategory;
  description: string | null;
  amount: number;
  receipt_attached: boolean;
  per_diem_compliant: boolean | null;
  allowable_flag: boolean;
  reimbursable_flag: boolean;
}

export interface CashFlowForecast {
  forecast_id: string;
  unit_id: string;
  period_id: string;
  beginning_cash: number;
  projected_inflows: number;
  projected_outflows: number;
  net_cash_flow: number;
  ending_cash: number;
  unbilled_ar: number;
  outstanding_ar: number;
  months_runway: number | null;
}

export interface AllocationRule {
  rule_id: string;
  unit_id: string;
  name: string;
  pool_type: RateType;
  base_type: BaseType;
  method: AllocMethod;
  rate: number | null;
  effective_date: string;
  is_active: boolean;
}

export interface LaborCategory {
  lcat_id: string;
  unit_id: string;
  title: string;
  min_years_experience: number | null;
  education_requirement: string | null;
  clearance_required: ClearanceLevel | null;
  base_salary_low: number | null;
  base_salary_high: number | null;
  bill_rate_low: number | null;
  bill_rate_high: number | null;
}

export interface LaborDistribution {
  distribution_id: string;
  period_id: string;
  person_id: string;
  contract_id: string | null;
  cost_pool: CostPool;
  hours: number;
  labor_dollars: number;
  loaded_dollars: number | null;
  payroll_batch_id: string | null;
  reconciled_to_payroll: boolean;
  posted_to_gl: boolean;
}

/* ── Phase 4 types ── */

export type AlertSeverity = "Low" | "Medium" | "High" | "Critical";
export type AlertCategory = "Timesheet" | "Rate_Variance" | "Funding" | "Contract" | "Compliance" | "Billing";

export interface ComplianceAlert {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  description: string;
  entity_type: string;
  entity_id: string;
  resolved: boolean;
  created_at: string;
}

export interface AuditLog {
  log_id: string;
  table_name: string;
  record_id: string;
  action: "INSERT" | "UPDATE" | "DELETE";
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  changed_by: string | null;
  changed_at: string;
}

export interface FloorCheck {
  check_id: string;
  unit_id: string;
  check_date: string;
  performed_by: string;
  person_id: string;
  present: boolean;
  charge_code_verified: boolean;
  notes: string | null;
}

export interface BillingSchedule {
  schedule_id: string;
  contract_id: string;
  milestone_name: string;
  planned_date: string;
  actual_date: string | null;
  amount: number;
  invoiced: boolean;
  billing_id: string | null;
}

export type AccrualFrequency = "Per_Pay_Period" | "Monthly" | "Annual";

export interface AccrualPlan {
  plan_id: string;
  unit_id: string;
  plan_name: string;
  leave_type: LeaveType;
  tenure_start_months: number;
  tenure_end_months: number | null;
  accrual_rate_hours: number;
  accrual_frequency: AccrualFrequency;
  max_balance_hours: number | null;
  carryover_max_hours: number | null;
  is_active: boolean;
}

export interface HolidaySchedule {
  holiday_id: string;
  unit_id: string;
  fiscal_year: number;
  holiday_name: string;
  holiday_date: string;
  hours: number;
  is_paid: boolean;
  is_active: boolean;
}

export interface LeaveBalance {
  balance_id: string;
  person_id: string;
  leave_type: LeaveType;
  fiscal_year: number;
  beginning_balance: number;
  accrued_ytd: number;
  used_ytd: number;
  adjusted_hours: number;
  current_balance: number;
  last_accrual_date: string | null;
}

export interface LeaveAdjustment {
  adjustment_id: string;
  balance_id: string;
  person_id: string;
  leave_type: LeaveType;
  fiscal_year: number;
  adjustment_hours: number;
  reason: string | null;
  adjusted_by: string | null;
  adjusted_at: string;
}

/* ── Phase 5 types ── */

export type KpiCategory = "Financial" | "Operational" | "Growth" | "Compliance" | "HR";
export type MilestoneStatus = "Not_Started" | "In_Progress" | "Completed" | "At_Risk" | "Missed";
export type SnapshotType = "Monthly" | "Quarterly" | "Annual" | "Ad_Hoc";
export type ScenarioStatus = "Draft" | "Active" | "Archived";

export interface KpiTarget {
  kpi_id: string;
  unit_id: string;
  period_id: string | null;
  category: KpiCategory;
  name: string;
  target_value: number;
  actual_value: number | null;
  threshold_green: number;
  threshold_amber: number;
  higher_is_better: boolean;
  notes: string | null;
}

export interface Milestone {
  milestone_id: string;
  unit_id: string;
  contract_id: string | null;
  name: string;
  category: string;
  target_date: string;
  actual_date: string | null;
  status: MilestoneStatus;
  owner_person_id: string | null;
  notes: string | null;
}

export interface Snapshot {
  snapshot_id: string;
  unit_id: string;
  snapshot_type: SnapshotType;
  label: string;
  captured_at: string;
  data_json: Record<string, unknown>;
}

export interface Scenario {
  scenario_id: string;
  unit_id: string;
  name: string;
  description: string | null;
  status: ScenarioStatus;
  base_snapshot_id: string | null;
  assumptions_json: Record<string, unknown> | null;
  created_at: string;
}

/* ── Phase 6 types ── */

export type NotificationType =
  | "timesheet_due"
  | "approval_needed"
  | "contract_expiring"
  | "period_closing"
  | "compliance_alert"
  | "billing_due"
  | "system"
  | "general";
export type NotificationPriority = "low" | "normal" | "high" | "urgent";
export type ContactType = "Customer" | "Vendor" | "Partner" | "Government" | "Prime" | "Other";
export type ActivityType = "Call" | "Email" | "Meeting" | "Event" | "Note";
export type ContactRoleLabel = "COR" | "KO" | "PM" | "Technical_POC" | "COTR" | "End_User" | "Other";

export interface UserPreferences {
  pref_id: string;
  user_id: string;
  theme: string;
  default_holding_id: string | null;
  default_unit_id: string | null;
  date_format: string;
  number_format: string;
  email_digest: string;
  notifications_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface SystemRole {
  role_id: string;
  name: string;
  description: string | null;
  is_system: boolean;
  is_active: boolean;
  can_manage_users: boolean;
  can_manage_settings: boolean;
  can_view_all_data: boolean;
  can_edit_all_data: boolean;
  can_approve_timesheets: boolean;
  can_approve_expenses: boolean;
  can_manage_contracts: boolean;
  can_manage_billing: boolean;
  can_run_reports: boolean;
  can_close_periods: boolean;
  created_at: string;
}

export interface UserSystemRole {
  assignment_id: string;
  user_id: string;
  role_id: string;
  unit_id: string | null;
  assigned_by: string | null;
  assigned_at: string;
}

export interface Notification {
  notification_id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string | null;
  entity_type: string | null;
  entity_id: string | null;
  link: string | null;
  is_read: boolean;
  priority: NotificationPriority;
  created_at: string;
}

export interface Contact {
  contact_id: string;
  unit_id: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  organization: string | null;
  title: string | null;
  contact_type: ContactType;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ContractContact {
  link_id: string;
  contract_id: string;
  contact_id: string;
  role_label: ContactRoleLabel | null;
  is_primary: boolean;
  created_at: string;
}

export interface ContactActivity {
  activity_id: string;
  contact_id: string;
  activity_type: ActivityType;
  subject: string;
  description: string | null;
  outcome: string | null;
  follow_up_date: string | null;
  activity_date: string;
  logged_by: string | null;
  contract_id: string | null;
  created_at: string;
}
