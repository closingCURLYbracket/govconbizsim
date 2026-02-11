-- ============================================================================
-- GovConBizSim Database Schema v1.0
-- Business forecasting tool for Government Contracting & Commercial operations
-- ============================================================================

-- ============================================================================
-- LOOKUP TYPES (ENUMs)
-- ============================================================================

CREATE TYPE fiscal_year_type AS ENUM ('Calendar', 'Federal', 'Custom');
CREATE TYPE legal_structure AS ENUM ('DBA', 'LLC', 'Corp', 'S_Corp', 'Sole_Prop', 'Partnership');
CREATE TYPE unit_status AS ENUM ('Active', 'Dormant', 'Dissolved', 'Pending');
CREATE TYPE business_mode AS ENUM ('GovCon', 'Commercial');
CREATE TYPE division_type AS ENUM ('Professional_Services', 'Creative', 'Digital', 'Commerce', 'Experiences', 'Media');
CREATE TYPE dept_function AS ENUM ('Delivery', 'BD', 'Finance', 'HR', 'Admin', 'R_and_D', 'Operations', 'Legal', 'IT', 'Marketing');
CREATE TYPE cost_type AS ENUM ('Direct', 'Indirect');
CREATE TYPE role_level AS ENUM ('Staff', 'Senior', 'Lead', 'Manager', 'Director', 'VP', 'Exec');
CREATE TYPE employment_type AS ENUM ('W2_FT', 'W2_PT', '1099', 'Intern', 'Temp');
CREATE TYPE person_status AS ENUM ('Active', 'On_Leave', 'Terminated', 'Pending');
CREATE TYPE clearance_level AS ENUM ('None', 'Confidential', 'Secret', 'TS', 'TS_SCI');
CREATE TYPE clearance_status AS ENUM ('Active', 'Expired', 'In_Process', 'Denied', 'Revoked');
CREATE TYPE set_aside_type AS ENUM ('8a', 'SDVOSB', 'VOSB', 'HUBZone', 'WOSB', 'EDWOSB', 'Small_Business', 'None');
CREATE TYPE currency_code AS ENUM ('USD', 'CAD', 'GBP', 'EUR', 'AUD');
CREATE TYPE accounting_basis AS ENUM ('Accrual', 'Cash');
CREATE TYPE govcon_mode_override AS ENUM ('ON', 'OFF');

-- ============================================================================
-- CORE TABLES
-- ============================================================================

-- HOLDING_COMPANY: Top-level organizational entity.
-- Represents the parent company that owns all divisions and business units.
-- Defines global defaults for fiscal year, currency, accounting basis, and mode.
CREATE TABLE holding_company (
    holding_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name               VARCHAR(255) NOT NULL,
    legal_name         VARCHAR(255) NOT NULL,
    ein                VARCHAR(20),           -- SENSITIVE: Employer Identification Number
    duns_number        VARCHAR(13),
    cage_code          VARCHAR(5),
    sam_uei            VARCHAR(12),           -- SAM.gov Unique Entity Identifier
    fiscal_year_type   fiscal_year_type NOT NULL DEFAULT 'Calendar',
    default_currency   currency_code NOT NULL DEFAULT 'USD',
    accounting_basis   accounting_basis NOT NULL DEFAULT 'Accrual',
    default_mode       business_mode NOT NULL DEFAULT 'GovCon',
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- DIVISION: Organizational grouping under a holding company.
-- Divisions group related business units by functional area (e.g., Professional Services, Creative).
-- Can optionally override the parent holding company's GovCon mode setting.
CREATE TABLE division (
    division_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    holding_id             UUID NOT NULL REFERENCES holding_company(holding_id),
    name                   VARCHAR(255) NOT NULL,
    type                   division_type NOT NULL,
    govcon_mode_override   govcon_mode_override,  -- NULL = inherit from holding company
    is_active              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_division_holding ON division(holding_id);

-- BUSINESS_UNIT: The primary operating entity where transactions occur.
-- Each unit selects GovCon or Commercial mode. CRITICAL: mode is LOCKED after the first
-- transaction is recorded — this is an immutable business rule enforced at the application layer.
-- Business units carry their own legal structure, NAICS codes, and set-aside eligibility.
CREATE TABLE business_unit (
    unit_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    division_id        UUID NOT NULL REFERENCES division(division_id),
    name               VARCHAR(255) NOT NULL,
    dba_name           VARCHAR(255),
    legal_structure    legal_structure,
    mode               business_mode NOT NULL,
    mode_locked        BOOLEAN NOT NULL DEFAULT FALSE,  -- TRUE after first transaction
    naics_codes        TEXT,                             -- Comma-separated NAICS codes
    set_aside_status   set_aside_type,
    govcon_eligible    BOOLEAN NOT NULL DEFAULT FALSE,
    status             unit_status NOT NULL DEFAULT 'Active',
    is_deleted         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_business_unit_division ON business_unit(division_id);
CREATE INDEX idx_business_unit_mode ON business_unit(mode);

-- DEPARTMENT: Functional grouping within a business unit.
-- Departments are classified as Direct (billable delivery) or Indirect (overhead/support).
-- This cost_type classification drives indirect rate calculations and cost pool assignments.
CREATE TABLE department (
    department_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id            UUID NOT NULL REFERENCES business_unit(unit_id),
    name               VARCHAR(255) NOT NULL,
    function           dept_function NOT NULL,
    cost_type          cost_type NOT NULL,
    headcount_cap      INTEGER,
    manager_person_id  UUID,                  -- FK to person added after person table exists
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_department_unit ON department(unit_id);

-- ROLE: Position definition within a department.
-- Links to labor categories (LCATs) for GovCon billing. Defines billability, utilization
-- targets, standard hours (default 2080/year), and salary bands for workforce planning.
CREATE TABLE role (
    role_id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id          UUID NOT NULL REFERENCES department(department_id),
    lcat_id                UUID,              -- FK to labor_category (defined later)
    title                  VARCHAR(255) NOT NULL,
    level                  role_level NOT NULL,
    is_billable            BOOLEAN NOT NULL DEFAULT TRUE,
    target_utilization     NUMERIC(5,2),      -- e.g., 0.85 for 85%
    standard_hours_per_year INTEGER NOT NULL DEFAULT 2080,
    salary_band_min        NUMERIC(12,2),
    salary_band_max        NUMERIC(12,2),
    is_active              BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_role_department ON role(department_id);

-- PERSON: Individual employee or contractor.
-- Central entity linking to timesheets, expense reports, clearances, and labor distribution.
-- Self-referencing manager_id supports org chart hierarchy.
-- Clearance level stored here for quick access; detailed clearance history in person_clearance.
CREATE TABLE person (
    person_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id                UUID NOT NULL REFERENCES role(role_id),
    employee_number        VARCHAR(50) UNIQUE,
    first_name             VARCHAR(100) NOT NULL,
    last_name              VARCHAR(100) NOT NULL,
    email                  VARCHAR(255) UNIQUE,
    hire_date              DATE NOT NULL,
    termination_date       DATE,
    salary                 NUMERIC(12,2),      -- SENSITIVE
    employment_type        employment_type NOT NULL,
    default_department_id  UUID REFERENCES department(department_id),
    manager_id             UUID REFERENCES person(person_id),  -- Self-referencing
    clearance_level        clearance_level NOT NULL DEFAULT 'None',
    status                 person_status NOT NULL DEFAULT 'Active',
    is_deleted             BOOLEAN NOT NULL DEFAULT FALSE,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_person_role ON person(role_id);
CREATE INDEX idx_person_department ON person(default_department_id);
CREATE INDEX idx_person_manager ON person(manager_id);
CREATE INDEX idx_person_status ON person(status);

-- PERSON_CLEARANCE: Detailed security clearance records for personnel.
-- Tracks investigation type, adjudication dates, and expiration for compliance reporting.
-- A person may have multiple clearance records over time.
CREATE TABLE person_clearance (
    clearance_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id           UUID NOT NULL REFERENCES person(person_id),
    level               clearance_level NOT NULL,
    investigation_type  VARCHAR(20) NOT NULL,  -- NACLC, T3, T5, T5R
    adjudication_date   DATE,
    expiration_date     DATE,
    status              clearance_status NOT NULL DEFAULT 'In_Process'
);

CREATE INDEX idx_person_clearance_person ON person_clearance(person_id);

-- ============================================================================
-- ADDITIONAL LOOKUP TYPES (ENUMs)
-- ============================================================================

CREATE TYPE account_type AS ENUM ('Asset', 'Liability', 'Equity', 'Revenue', 'Expense');
CREATE TYPE normal_balance AS ENUM ('Debit', 'Credit');
CREATE TYPE period_type AS ENUM ('Month', 'Quarter', 'Year');
CREATE TYPE period_status AS ENUM ('Forecast', 'Open', 'Closed', 'Reopened');
CREATE TYPE contract_type AS ENUM (
    -- GovCon types
    'FFP', 'T_and_M', 'Cost_Plus', 'CPFF', 'CPAF', 'CPIF', 'IDIQ', 'BPA', 'GSA',
    -- Commercial types
    'Fixed_Price', 'Hourly', 'Retainer', 'Subscription', 'Milestone'
);
CREATE TYPE vehicle_type AS ENUM ('Prime', 'Subcontract', 'IDIQ', 'GWAC', 'BPA', 'GSA_Schedule', 'Commercial');
CREATE TYPE contract_status AS ENUM ('Pursuit', 'Proposal', 'Submitted', 'Awarded', 'Active', 'Closeout', 'Completed', 'Lost');
CREATE TYPE funding_type AS ENUM ('Incremental', 'Fully_Funded', 'No_Year', 'Multi_Year');
CREATE TYPE revenue_method AS ENUM ('POC', 'Completed_Contract', 'Milestone', 'Time_and_Materials');
CREATE TYPE project_type AS ENUM ('Billable', 'Internal', 'R_and_D', 'B_and_P');
CREATE TYPE timesheet_status AS ENUM ('Draft', 'Submitted', 'Certified', 'Approved', 'Rejected', 'Locked');
CREATE TYPE entry_type AS ENUM ('Regular', 'Overtime', 'Leave', 'Holiday', 'Uncompensated_OT', 'Training');
CREATE TYPE leave_type AS ENUM ('Vacation', 'Sick', 'Personal', 'FMLA', 'Bereavement', 'Jury_Duty', 'Military');
CREATE TYPE cost_pool AS ENUM ('Direct_Labor', 'Fringe', 'OH', 'G_and_A', 'B_and_P', 'IR_and_D', 'Unallowable');
CREATE TYPE time_entry_cost_type AS ENUM ('Direct', 'Indirect', 'B_and_P', 'IR_and_D');
CREATE TYPE rate_type AS ENUM ('Fringe', 'Overhead', 'G_and_A', 'Material_Handling', 'B_and_P', 'IR_and_D');
CREATE TYPE base_type AS ENUM ('Direct_Labor', 'Total_Cost', 'Value_Added', 'Direct_Material');
CREATE TYPE mod_type AS ENUM ('Funding', 'Ceiling_Increase', 'Period_Extension', 'Scope_Change', 'Administrative');
CREATE TYPE billing_status AS ENUM ('Draft', 'Approved', 'Submitted', 'Paid', 'Partial', 'Rejected');
CREATE TYPE po_status AS ENUM ('Draft', 'Approved', 'Partial', 'Received', 'Closed', 'Cancelled');
CREATE TYPE expense_category AS ENUM ('Travel_Air', 'Travel_Ground', 'Lodging', 'Meals', 'Per_Diem', 'Conference', 'Other');
CREATE TYPE vendor_type AS ENUM ('Supplier', 'Subcontractor', 'Consultant');
CREATE TYPE sub_cost_type AS ENUM ('Pass_Through', 'Fee_Bearing');
CREATE TYPE cost_element_type AS ENUM ('Labor', 'ODC', 'Travel', 'Material', 'Sub');
CREATE TYPE inclusion_type AS ENUM ('Base', 'Pool');
CREATE TYPE inclusion_rule AS ENUM ('Include', 'Exclude');
CREATE TYPE alloc_method AS ENUM ('Percentage', 'Headcount', 'Square_Footage', 'Revenue', 'Equal');
CREATE TYPE reconciliation_status AS ENUM ('Pending', 'Reconciled', 'Discrepancy');
CREATE TYPE submission_status AS ENUM ('Draft', 'Provisional', 'Final', 'Audited');
CREATE TYPE rd_project_type AS ENUM ('IR_and_D', 'B_and_P', 'Pure_R_and_D', 'Product_Dev');
CREATE TYPE rd_stage AS ENUM ('Concept', 'Research', 'Prototype', 'Pilot', 'Production', 'Abandoned');
CREATE TYPE rd_accounting AS ENUM ('Capitalize', 'Expense');
CREATE TYPE ip_type AS ENUM ('Patent', 'Trade_Secret', 'Copyright', 'Trademark');
CREATE TYPE kpi_category AS ENUM ('Financial', 'Operational', 'Growth', 'Compliance', 'HR');
CREATE TYPE snapshot_type AS ENUM ('Period_Close', 'Baseline', 'What_If', 'EVM_Baseline');
CREATE TYPE milestone_status AS ENUM ('Pending', 'Achieved', 'Missed', 'Deferred', 'Cancelled');
CREATE TYPE risk_type AS ENUM ('Compliance', 'Financial', 'Operational', 'Legal', 'Cyber', 'Reputational');
CREATE TYPE risk_severity AS ENUM ('Low', 'Medium', 'High', 'Critical');
CREATE TYPE compliance_check_type AS ENUM ('Timekeeping', 'Indirect_Rate', 'Billing', 'Purchasing');
CREATE TYPE compliance_status AS ENUM ('Compliant', 'Non_Compliant', 'Needs_Review', 'N_A');
CREATE TYPE approval_status AS ENUM ('Pending', 'Approved', 'Rejected', 'Escalated', 'Delegated');
CREATE TYPE approver_type AS ENUM ('Self', 'Direct_Manager', 'Role', 'Specific_Person', 'Department_Head');
CREATE TYPE approval_entity_type AS ENUM ('Timesheet', 'Expense', 'PO', 'Contract_Mod');
CREATE TYPE intercompany_txn_type AS ENUM ('Service', 'Product', 'Allocation', 'Loan');
CREATE TYPE intercompany_status AS ENUM ('Recorded', 'Confirmed', 'Eliminated');
CREATE TYPE consolidation_rule_type AS ENUM ('Elimination', 'Allocation', 'Reclassification');
CREATE TYPE audit_action AS ENUM ('Create', 'Update', 'Delete', 'Move', 'Approve', 'Reject');
CREATE TYPE scenario_status AS ENUM ('Draft', 'Active', 'Archived');
CREATE TYPE utilization_source AS ENUM ('Pipeline', 'Manual', 'Scenario');

-- ============================================================================
-- LABOR & FINANCIAL FOUNDATION TABLES
-- ============================================================================

-- LABOR_CATEGORY (LCAT): GovCon labor category definitions.
-- LCATs define the qualifications and billing rates for contract positions.
-- Referenced by roles and contract labor mappings to link people to billable positions.
CREATE TABLE labor_category (
    lcat_id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id                UUID NOT NULL REFERENCES business_unit(unit_id),
    title                  VARCHAR(255) NOT NULL,
    min_years_experience   INTEGER,
    education_requirement  VARCHAR(100),
    clearance_required     clearance_level,
    base_salary_low        NUMERIC(12,2),
    base_salary_high       NUMERIC(12,2),
    bill_rate_low          NUMERIC(10,2),
    bill_rate_high         NUMERIC(10,2)
);

CREATE INDEX idx_labor_category_unit ON labor_category(unit_id);

-- CHART_OF_ACCOUNTS: General ledger account structure per business unit.
-- is_allowable flag tracks FAR Part 31 compliance for GovCon cost allowability.
CREATE TABLE chart_of_accounts (
    account_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id          UUID NOT NULL REFERENCES business_unit(unit_id),
    account_number   VARCHAR(20) NOT NULL,
    name             VARCHAR(255) NOT NULL,
    type             account_type NOT NULL,
    subtype          VARCHAR(100),
    is_allowable     BOOLEAN NOT NULL DEFAULT TRUE,  -- FAR 31 compliant
    normal_balance   normal_balance NOT NULL,
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (unit_id, account_number)
);

CREATE INDEX idx_coa_unit ON chart_of_accounts(unit_id);

-- PERIOD: Fiscal period definitions for the entire holding company.
-- Periods drive all time-based reporting: financials, utilization, billing, etc.
-- is_baseline marks the period snapshot used for EVM and variance analysis.
CREATE TABLE period (
    period_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    holding_id     UUID NOT NULL REFERENCES holding_company(holding_id),
    period_type    period_type NOT NULL,
    fiscal_year    INTEGER NOT NULL,
    fiscal_period  INTEGER NOT NULL CHECK (fiscal_period BETWEEN 1 AND 12),
    start_date     DATE NOT NULL,
    end_date       DATE NOT NULL,
    status         period_status NOT NULL DEFAULT 'Forecast',
    is_baseline    BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (holding_id, fiscal_year, fiscal_period, period_type)
);

CREATE INDEX idx_period_holding ON period(holding_id);
CREATE INDEX idx_period_dates ON period(start_date, end_date);

-- FINANCIALS: General ledger balances by account, period, and business unit.
-- Tracks budget, actual, and forecast amounts. ending_balance is calculated as
-- beginning_balance + actual_amount (or derived per account type).
CREATE TABLE financials (
    financial_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id         UUID NOT NULL REFERENCES chart_of_accounts(account_id),
    period_id          UUID NOT NULL REFERENCES period(period_id),
    unit_id            UUID NOT NULL REFERENCES business_unit(unit_id),
    beginning_balance  NUMERIC(14,2) NOT NULL DEFAULT 0,
    budget_amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
    actual_amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
    forecast_amount    NUMERIC(14,2) NOT NULL DEFAULT 0,
    ending_balance     NUMERIC(14,2) NOT NULL DEFAULT 0,  -- Calculated
    is_locked          BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_financials_account ON financials(account_id);
CREATE INDEX idx_financials_period ON financials(period_id);
CREATE INDEX idx_financials_unit ON financials(unit_id);

-- CASH_FLOW_FORECAST: Projected cash position per business unit per period.
-- net_cash_flow and ending_cash are calculated fields.
-- months_runway is a key liquidity metric for business health monitoring.
CREATE TABLE cash_flow_forecast (
    forecast_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id            UUID NOT NULL REFERENCES business_unit(unit_id),
    period_id          UUID NOT NULL REFERENCES period(period_id),
    beginning_cash     NUMERIC(14,2) NOT NULL DEFAULT 0,
    projected_inflows  NUMERIC(14,2) NOT NULL DEFAULT 0,
    projected_outflows NUMERIC(14,2) NOT NULL DEFAULT 0,
    net_cash_flow      NUMERIC(14,2) NOT NULL DEFAULT 0,   -- Calculated
    ending_cash        NUMERIC(14,2) NOT NULL DEFAULT 0,   -- Calculated
    unbilled_ar        NUMERIC(14,2) NOT NULL DEFAULT 0,
    outstanding_ar     NUMERIC(14,2) NOT NULL DEFAULT 0,
    months_runway      NUMERIC(5,1)
);

CREATE INDEX idx_cash_flow_unit ON cash_flow_forecast(unit_id);
CREATE INDEX idx_cash_flow_period ON cash_flow_forecast(period_id);

-- ============================================================================
-- CONTRACT & PROJECT TABLES
-- ============================================================================

-- CONTRACT: Revenue-generating agreements (GovCon or Commercial).
-- contract_type values depend on the business unit's mode (GovCon vs Commercial).
-- Tracks full contract lifecycle from Pursuit through Completed/Lost.
-- unfunded_value = ceiling_value - funded_value; backlog_value = funded_value - revenue recognized.
CREATE TABLE contract (
    contract_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id          UUID NOT NULL REFERENCES business_unit(unit_id),
    name             VARCHAR(255) NOT NULL,
    contract_number  VARCHAR(100),
    contract_type    contract_type NOT NULL,
    vehicle_type     vehicle_type,
    customer_name    VARCHAR(255),
    start_date       DATE,
    end_date         DATE,
    total_value      NUMERIC(14,2),
    ceiling_value    NUMERIC(14,2),
    funded_value     NUMERIC(14,2),
    unfunded_value   NUMERIC(14,2),  -- Calculated: ceiling - funded
    backlog_value    NUMERIC(14,2),  -- Calculated: funded - revenue recognized
    revenue_method   revenue_method,
    percent_complete NUMERIC(5,2),
    payment_terms    VARCHAR(100),
    status           contract_status NOT NULL DEFAULT 'Pursuit',
    win_probability  NUMERIC(5,2),
    margin_target    NUMERIC(5,2),
    is_deleted       BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_contract_unit ON contract(unit_id);
CREATE INDEX idx_contract_status ON contract(status);

-- PROJECT: Work breakdown structure under a contract.
-- Includes EVM (Earned Value Management) fields: BAC, BCWS (Planned Value),
-- BCWP (Earned Value), ACWP (Actual Cost) for GovCon performance measurement.
CREATE TABLE project (
    project_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id      UUID REFERENCES contract(contract_id),
    unit_id          UUID NOT NULL REFERENCES business_unit(unit_id),
    wbs_code         VARCHAR(50),
    name             VARCHAR(255) NOT NULL,
    project_type     project_type NOT NULL DEFAULT 'Billable',
    budget           NUMERIC(14,2),
    actual_cost      NUMERIC(14,2) NOT NULL DEFAULT 0,
    percent_complete NUMERIC(5,2),
    bac              NUMERIC(14,2),   -- Budget at Completion (EVM)
    bcws             NUMERIC(14,2),   -- Budgeted Cost of Work Scheduled (Planned Value)
    bcwp             NUMERIC(14,2),   -- Budgeted Cost of Work Performed (Earned Value)
    acwp             NUMERIC(14,2),   -- Actual Cost of Work Performed
    status           VARCHAR(50) NOT NULL DEFAULT 'Active'
);

CREATE INDEX idx_project_contract ON project(contract_id);
CREATE INDEX idx_project_unit ON project(unit_id);

-- CONTRACT_MOD: Contract modifications (funding, scope, ceiling changes).
-- Tracks the modification history that changes contract terms over time.
CREATE TABLE contract_mod (
    mod_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id     UUID NOT NULL REFERENCES contract(contract_id),
    mod_number      VARCHAR(50) NOT NULL,
    mod_type        mod_type NOT NULL,
    effective_date  DATE NOT NULL,
    funding_amount  NUMERIC(14,2),
    ceiling_change  NUMERIC(14,2),
    new_end_date    DATE,
    status          approval_status NOT NULL DEFAULT 'Pending'
);

CREATE INDEX idx_contract_mod_contract ON contract_mod(contract_id);

-- TASK_ORDER: Individual task orders under an IDIQ contract.
-- Parent contract must be IDIQ type. Each task order has its own value and period.
CREATE TABLE task_order (
    task_order_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id        UUID NOT NULL REFERENCES contract(contract_id),
    task_order_number  VARCHAR(50) NOT NULL,
    name               VARCHAR(255) NOT NULL,
    value              NUMERIC(14,2),
    funded_value       NUMERIC(14,2),
    start_date         DATE,
    end_date           DATE,
    status             contract_status NOT NULL DEFAULT 'Active'
);

CREATE INDEX idx_task_order_contract ON task_order(contract_id);

-- CONTRACT_LABOR: Labor category staffing plan for a contract.
-- Maps LCATs to contracts with FTE counts, bill rates, and hour estimates.
-- assigned_person_id links the actual person filling the position.
CREATE TABLE contract_labor (
    contract_labor_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id        UUID NOT NULL REFERENCES contract(contract_id),
    lcat_id            UUID NOT NULL REFERENCES labor_category(lcat_id),
    quantity           NUMERIC(5,2),      -- FTEs
    bill_rate          NUMERIC(10,2),     -- Hourly
    hours_estimated    INTEGER,
    hours_actual       INTEGER NOT NULL DEFAULT 0,
    assigned_person_id UUID REFERENCES person(person_id)
);

CREATE INDEX idx_contract_labor_contract ON contract_labor(contract_id);
CREATE INDEX idx_contract_labor_lcat ON contract_labor(lcat_id);

-- BILLING_EVENT: Invoice tracking for contract billing.
-- Lifecycle: Draft → Approved → Submitted → Paid/Partial/Rejected.
CREATE TABLE billing_event (
    billing_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id     UUID NOT NULL REFERENCES contract(contract_id),
    invoice_number  VARCHAR(100),
    period_id       UUID REFERENCES period(period_id),
    amount          NUMERIC(14,2) NOT NULL,
    status          billing_status NOT NULL DEFAULT 'Draft',
    date_submitted  DATE,
    date_paid       DATE
);

CREATE INDEX idx_billing_contract ON billing_event(contract_id);
CREATE INDEX idx_billing_period ON billing_event(period_id);

-- PROJECT_LEDGER: Detailed cost ledger entries by project and period.
-- Tracks cost elements (Labor, ODC, Travel, Material, Sub) with billability
-- and FAR allowability flags for GovCon cost segregation.
CREATE TABLE project_ledger (
    ledger_entry_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id       UUID NOT NULL REFERENCES project(project_id),
    period_id        UUID NOT NULL REFERENCES period(period_id),
    cost_element     cost_element_type NOT NULL,
    amount           NUMERIC(14,2) NOT NULL,
    source           VARCHAR(100),
    is_billable      BOOLEAN NOT NULL DEFAULT TRUE,
    is_allowable     BOOLEAN NOT NULL DEFAULT TRUE,
    posted_to_gl     BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_project_ledger_project ON project_ledger(project_id);
CREATE INDEX idx_project_ledger_period ON project_ledger(period_id);

-- ============================================================================
-- TIMEKEEPING TABLES (DCAA-Compliant)
-- ============================================================================

-- TIMESHEET: Weekly timesheet header with DCAA certification tracking.
-- DCAA requires both employee certification and supervisor approval with timestamps.
-- employee_certified_at and supervisor_approved_at are mandatory for audit readiness.
CREATE TABLE timesheet (
    timesheet_id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id                      UUID NOT NULL REFERENCES person(person_id),
    period_id                      UUID REFERENCES period(period_id),
    week_start_date                DATE NOT NULL,
    week_end_date                  DATE NOT NULL,
    status                         timesheet_status NOT NULL DEFAULT 'Draft',
    total_hours                    NUMERIC(5,2) NOT NULL DEFAULT 0,
    billable_hours                 NUMERIC(5,2) NOT NULL DEFAULT 0,
    employee_certified_at          TIMESTAMPTZ,  -- DCAA requirement
    employee_certification_method  VARCHAR(50),
    supervisor_approved_at         TIMESTAMPTZ   -- DCAA requirement
);

CREATE INDEX idx_timesheet_person ON timesheet(person_id);
CREATE INDEX idx_timesheet_period ON timesheet(period_id);
CREATE INDEX idx_timesheet_dates ON timesheet(week_start_date, week_end_date);

-- TIME_ENTRY: Individual daily time entries within a timesheet.
-- Each entry is charged to a contract/project with cost type classification.
-- Hours constrained to 0-24 per day. cost_type determines pool assignment.
CREATE TABLE time_entry (
    entry_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timesheet_id   UUID NOT NULL REFERENCES timesheet(timesheet_id),
    date           DATE NOT NULL,
    hours          NUMERIC(4,2) NOT NULL CHECK (hours >= 0 AND hours <= 24),
    contract_id    UUID REFERENCES contract(contract_id),
    project_id     UUID REFERENCES project(project_id),
    lcat_id        UUID REFERENCES labor_category(lcat_id),
    entry_type     entry_type NOT NULL DEFAULT 'Regular',
    leave_type     leave_type,
    billable_flag  BOOLEAN NOT NULL DEFAULT FALSE,
    cost_type      time_entry_cost_type NOT NULL DEFAULT 'Direct'
);

CREATE INDEX idx_time_entry_timesheet ON time_entry(timesheet_id);
CREATE INDEX idx_time_entry_contract ON time_entry(contract_id);
CREATE INDEX idx_time_entry_date ON time_entry(date);

-- ============================================================================
-- PAYROLL & LABOR DISTRIBUTION
-- ============================================================================

-- PAYROLL_RUN: Payroll batch processing records per business unit.
-- Links to labor distribution for reconciliation between timekeeping and payroll.
CREATE TABLE payroll_run (
    payroll_batch_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id                UUID NOT NULL REFERENCES business_unit(unit_id),
    period_id              UUID NOT NULL REFERENCES period(period_id),
    pay_date               DATE NOT NULL,
    total_gross            NUMERIC(14,2) NOT NULL,
    total_net              NUMERIC(14,2) NOT NULL,
    employee_count         INTEGER NOT NULL,
    source_system          VARCHAR(100),
    reconciliation_status  reconciliation_status NOT NULL DEFAULT 'Pending'
);

CREATE INDEX idx_payroll_unit ON payroll_run(unit_id);
CREATE INDEX idx_payroll_period ON payroll_run(period_id);

-- LABOR_DISTRIBUTION: Distributes labor costs to contracts and cost pools.
-- Bridges timekeeping and payroll: hours from timesheets, dollars from payroll.
-- loaded_dollars includes wrap rate (base labor + fringe + overhead).
CREATE TABLE labor_distribution (
    distribution_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id             UUID NOT NULL REFERENCES period(period_id),
    person_id             UUID NOT NULL REFERENCES person(person_id),
    contract_id           UUID REFERENCES contract(contract_id),
    cost_pool             cost_pool NOT NULL,
    hours                 NUMERIC(6,2) NOT NULL,
    labor_dollars         NUMERIC(12,2) NOT NULL,
    loaded_dollars        NUMERIC(12,2),   -- With wrap rate applied
    payroll_batch_id      UUID REFERENCES payroll_run(payroll_batch_id),
    reconciled_to_payroll BOOLEAN NOT NULL DEFAULT FALSE,
    posted_to_gl          BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_labor_dist_period ON labor_distribution(period_id);
CREATE INDEX idx_labor_dist_person ON labor_distribution(person_id);
CREATE INDEX idx_labor_dist_contract ON labor_distribution(contract_id);

-- ============================================================================
-- INDIRECT RATE STRUCTURE (GovCon)
-- ============================================================================

-- INDIRECT_RATES: Indirect cost rate tracking per business unit and period.
-- GovCon requires provisional, target, actual, and final rates for each rate type
-- (Fringe, Overhead, G&A, Material Handling). Rates are submitted to DCAA for audit.
CREATE TABLE indirect_rates (
    rate_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id            UUID NOT NULL REFERENCES business_unit(unit_id),
    period_id          UUID NOT NULL REFERENCES period(period_id),
    rate_type          rate_type NOT NULL,
    base_type          base_type NOT NULL,
    provisional_rate   NUMERIC(8,4),
    target_rate        NUMERIC(8,4),
    actual_rate        NUMERIC(8,4),
    final_rate         NUMERIC(8,4),
    submission_status  submission_status NOT NULL DEFAULT 'Draft'
);

CREATE INDEX idx_indirect_rates_unit ON indirect_rates(unit_id);
CREATE INDEX idx_indirect_rates_period ON indirect_rates(period_id);

-- ICS_POOL: Incurred Cost Submission pool definitions.
-- Defines the cost pools and bases used for indirect rate calculations.
-- Feeds into the annual Incurred Cost Submission required by DCAA.
CREATE TABLE ics_pool (
    pool_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id            UUID NOT NULL REFERENCES business_unit(unit_id),
    fiscal_year        INTEGER NOT NULL,
    pool_type          rate_type NOT NULL,
    base_description   VARCHAR(255),
    base_amount        NUMERIC(14,2) NOT NULL DEFAULT 0,
    pool_amount        NUMERIC(14,2) NOT NULL DEFAULT 0,
    provisional_rate   NUMERIC(8,4),
    claimed_rate       NUMERIC(8,4),
    final_rate         NUMERIC(8,4),
    submission_status  submission_status NOT NULL DEFAULT 'Draft'
);

CREATE INDEX idx_ics_pool_unit ON ics_pool(unit_id);

-- POOL_BASE_DEFINITION: Maps GL accounts to cost pools as either base or pool components.
-- Determines which accounts are included/excluded from each indirect rate calculation.
CREATE TABLE pool_base_definition (
    definition_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pool_id         UUID NOT NULL REFERENCES ics_pool(pool_id),
    account_id      UUID NOT NULL REFERENCES chart_of_accounts(account_id),
    inclusion_type  inclusion_type NOT NULL,
    inclusion_rule  inclusion_rule NOT NULL DEFAULT 'Include',
    allocation_pct  NUMERIC(5,2)
);

CREATE INDEX idx_pool_base_pool ON pool_base_definition(pool_id);

-- ALLOCATION_RULE: Rules for distributing indirect costs across business units.
-- Supports multiple allocation methods (percentage, headcount, revenue-based, etc.).
CREATE TABLE allocation_rule (
    rule_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id        UUID NOT NULL REFERENCES business_unit(unit_id),
    name           VARCHAR(255) NOT NULL,
    pool_type      rate_type NOT NULL,
    base_type      base_type NOT NULL,
    method         alloc_method NOT NULL,
    rate           NUMERIC(8,4),
    effective_date DATE NOT NULL,
    is_active      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_allocation_rule_unit ON allocation_rule(unit_id);

-- ============================================================================
-- VENDOR & PROCUREMENT
-- ============================================================================

-- VENDOR: External suppliers, subcontractors, and consultants.
-- Tracks 1099 eligibility and small business set-aside status for GovCon subcontracting plans.
CREATE TABLE vendor (
    vendor_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id          UUID NOT NULL REFERENCES business_unit(unit_id),
    name             VARCHAR(255) NOT NULL,
    vendor_type      vendor_type NOT NULL,
    tax_id           VARCHAR(20),
    payment_terms    VARCHAR(100),
    is_1099_eligible BOOLEAN NOT NULL DEFAULT FALSE,
    set_aside_status set_aside_type,
    is_active        BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_vendor_unit ON vendor(unit_id);

-- SUBCONTRACTOR: Subcontract relationships under a prime contract.
-- cost_type distinguishes Pass_Through (no fee) from Fee_Bearing subcontracts,
-- which affects G&A base calculations in GovCon indirect rate structures.
CREATE TABLE subcontractor (
    sub_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id   UUID NOT NULL REFERENCES contract(contract_id),
    vendor_id     UUID NOT NULL REFERENCES vendor(vendor_id),
    value         NUMERIC(14,2),
    cost_type     sub_cost_type NOT NULL,
    status        contract_status NOT NULL DEFAULT 'Active'
);

CREATE INDEX idx_sub_contract ON subcontractor(contract_id);
CREATE INDEX idx_sub_vendor ON subcontractor(vendor_id);

-- PURCHASE_ORDER: Procurement commitments against a project.
-- encumbered_amount = committed - expended (calculated).
-- Tracks cost allowability for GovCon purchasing compliance.
CREATE TABLE purchase_order (
    po_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id            UUID NOT NULL REFERENCES business_unit(unit_id),
    vendor_id          UUID NOT NULL REFERENCES vendor(vendor_id),
    project_id         UUID REFERENCES project(project_id),
    po_number          VARCHAR(100) NOT NULL,
    committed_amount   NUMERIC(14,2) NOT NULL,
    expended_amount    NUMERIC(14,2) NOT NULL DEFAULT 0,
    encumbered_amount  NUMERIC(14,2) NOT NULL DEFAULT 0,  -- Calculated
    status             po_status NOT NULL DEFAULT 'Draft',
    cost_type          cost_type,
    allowable_flag     BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_po_unit ON purchase_order(unit_id);
CREATE INDEX idx_po_vendor ON purchase_order(vendor_id);
CREATE INDEX idx_po_project ON purchase_order(project_id);

-- ============================================================================
-- EXPENSE MANAGEMENT
-- ============================================================================

-- EXPENSE_REPORT: Employee expense report headers.
-- Links expenses to a person, period, and optionally a project for cost charging.
CREATE TABLE expense_report (
    report_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id    UUID NOT NULL REFERENCES person(person_id),
    period_id    UUID REFERENCES period(period_id),
    project_id   UUID REFERENCES project(project_id),
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    status       approval_status NOT NULL DEFAULT 'Pending',
    submitted_at TIMESTAMPTZ,
    approved_by  UUID REFERENCES person(person_id),
    paid_date    DATE
);

CREATE INDEX idx_expense_report_person ON expense_report(person_id);
CREATE INDEX idx_expense_report_period ON expense_report(period_id);

-- EXPENSE_LINE: Individual line items on an expense report.
-- per_diem_compliant flag for GovCon travel (JTR/FTR compliance).
-- allowable_flag for FAR Part 31 cost allowability determination.
CREATE TABLE expense_line (
    line_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id          UUID NOT NULL REFERENCES expense_report(report_id),
    expense_date       DATE NOT NULL,
    category           expense_category NOT NULL,
    description        VARCHAR(500),
    amount             NUMERIC(12,2) NOT NULL,
    receipt_attached   BOOLEAN NOT NULL DEFAULT FALSE,
    per_diem_compliant BOOLEAN,         -- GovCon travel compliance
    allowable_flag     BOOLEAN NOT NULL DEFAULT TRUE,
    reimbursable_flag  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_expense_line_report ON expense_line(report_id);

-- ============================================================================
-- UTILIZATION TRACKING
-- ============================================================================

-- ACTUAL_UTILIZATION: Realized utilization metrics per person per period.
-- variance_to_target is calculated (utilization_pct - target_utilization).
CREATE TABLE actual_utilization (
    record_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id          UUID NOT NULL REFERENCES person(person_id),
    period_id          UUID NOT NULL REFERENCES period(period_id),
    total_hours        NUMERIC(6,2) NOT NULL DEFAULT 0,
    billable_hours     NUMERIC(6,2) NOT NULL DEFAULT 0,
    utilization_pct    NUMERIC(5,2),
    target_utilization NUMERIC(5,2),
    variance_to_target NUMERIC(5,2)   -- Calculated
);

CREATE INDEX idx_actual_util_person ON actual_utilization(person_id);
CREATE INDEX idx_actual_util_period ON actual_utilization(period_id);

-- FORECAST_UTILIZATION: Projected utilization for workforce planning.
-- Can be sourced from pipeline analysis, manual entry, or scenario modeling.
CREATE TABLE forecast_utilization (
    record_id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id                UUID NOT NULL REFERENCES person(person_id),
    period_id                UUID NOT NULL REFERENCES period(period_id),
    scenario_id              UUID,    -- FK to scenario added after scenario table
    projected_billable_hours NUMERIC(6,2),
    projected_utilization_pct NUMERIC(5,2),
    source                   utilization_source NOT NULL DEFAULT 'Manual',
    confidence_level         NUMERIC(5,2)
);

CREATE INDEX idx_forecast_util_person ON forecast_utilization(person_id);
CREATE INDEX idx_forecast_util_period ON forecast_utilization(period_id);

-- ============================================================================
-- R&D AND INTELLECTUAL PROPERTY
-- ============================================================================

-- RD_PROJECT: Research & development project tracking.
-- project_type determines cost pool assignment: IR&D and B&P are indirect cost pools
-- in GovCon; Pure_R&D and Product_Dev may be capitalized or expensed.
CREATE TABLE rd_project (
    rd_project_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id              UUID NOT NULL REFERENCES business_unit(unit_id),
    name                 VARCHAR(255) NOT NULL,
    project_type         rd_project_type NOT NULL,
    stage                rd_stage NOT NULL DEFAULT 'Concept',
    budget               NUMERIC(14,2),
    actual_spend         NUMERIC(14,2) NOT NULL DEFAULT 0,
    accounting_treatment rd_accounting NOT NULL DEFAULT 'Expense',
    funding_source       VARCHAR(255),
    tax_credit_eligible  BOOLEAN NOT NULL DEFAULT FALSE,
    status               VARCHAR(50) NOT NULL DEFAULT 'Active'
);

CREATE INDEX idx_rd_project_unit ON rd_project(unit_id);

-- IP_ASSET: Intellectual property assets arising from R&D projects.
-- Tracks patents, trade secrets, copyrights, and trademarks with filing status.
CREATE TABLE ip_asset (
    ip_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rd_project_id   UUID NOT NULL REFERENCES rd_project(rd_project_id),
    unit_id         UUID NOT NULL REFERENCES business_unit(unit_id),
    name            VARCHAR(255) NOT NULL,
    ip_type         ip_type NOT NULL,
    filing_date     DATE,
    status          VARCHAR(50) NOT NULL DEFAULT 'Pending',
    estimated_value NUMERIC(14,2)
);

CREATE INDEX idx_ip_asset_rd ON ip_asset(rd_project_id);
CREATE INDEX idx_ip_asset_unit ON ip_asset(unit_id);

-- ============================================================================
-- KPI, MILESTONES & SCENARIO PLANNING
-- ============================================================================

-- KPI_TARGET: Key performance indicator targets and actuals.
-- Tracks metrics at both holding company and business unit level.
-- benchmark_value allows comparison against industry standards.
CREATE TABLE kpi_target (
    target_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id         UUID REFERENCES business_unit(unit_id),
    holding_id      UUID REFERENCES holding_company(holding_id),
    period_id       UUID NOT NULL REFERENCES period(period_id),
    kpi_name        VARCHAR(255) NOT NULL,
    kpi_category    kpi_category NOT NULL,
    target_value    NUMERIC(14,4),
    actual_value    NUMERIC(14,4),
    benchmark_value NUMERIC(14,4),
    unit_of_measure VARCHAR(50)
);

CREATE INDEX idx_kpi_unit ON kpi_target(unit_id);
CREATE INDEX idx_kpi_period ON kpi_target(period_id);

-- MILESTONE: Business milestone tracking at holding or unit level.
-- Tracks target vs actual dates with status progression.
CREATE TABLE milestone (
    milestone_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id       UUID REFERENCES business_unit(unit_id),
    holding_id    UUID REFERENCES holding_company(holding_id),
    name          VARCHAR(255) NOT NULL,
    category      VARCHAR(100),
    target_date   DATE NOT NULL,
    actual_date   DATE,
    status        milestone_status NOT NULL DEFAULT 'Pending'
);

CREATE INDEX idx_milestone_unit ON milestone(unit_id);
CREATE INDEX idx_milestone_holding ON milestone(holding_id);

-- SNAPSHOT: Point-in-time capture of full system state.
-- data_json stores a complete serialized state for scenario comparison and audit.
-- Used for period close baselines, EVM baselines, and what-if analysis.
CREATE TABLE snapshot (
    snapshot_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    holding_id     UUID NOT NULL REFERENCES holding_company(holding_id),
    snapshot_date  DATE NOT NULL,
    snapshot_type  snapshot_type NOT NULL,
    name           VARCHAR(255) NOT NULL,
    description    TEXT,
    data_json      JSONB NOT NULL
);

CREATE INDEX idx_snapshot_holding ON snapshot(holding_id);

-- SCENARIO: What-if scenario definitions for business planning.
-- Each scenario branches from a base snapshot and can project alternate outcomes.
CREATE TABLE scenario (
    scenario_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    holding_id       UUID NOT NULL REFERENCES holding_company(holding_id),
    name             VARCHAR(255) NOT NULL,
    description      TEXT,
    base_snapshot_id UUID REFERENCES snapshot(snapshot_id),
    status           scenario_status NOT NULL DEFAULT 'Draft',
    created_by       VARCHAR(255),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_scenario_holding ON scenario(holding_id);
CREATE INDEX idx_scenario_snapshot ON scenario(base_snapshot_id);

-- ============================================================================
-- RISK & COMPLIANCE
-- ============================================================================

-- RISK_EVENT: Risk tracking with polymorphic entity reference.
-- entity_type + entity_id allow risks to be attached to any entity (contract, project, etc.).
CREATE TABLE risk_event (
    risk_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type      VARCHAR(100) NOT NULL,
    entity_id        UUID NOT NULL,
    risk_type        risk_type NOT NULL,
    description      TEXT,
    severity         risk_severity NOT NULL DEFAULT 'Medium',
    likelihood       NUMERIC(3,2),    -- 0.00 to 1.00
    status           VARCHAR(50) NOT NULL DEFAULT 'Open',
    owner_person_id  UUID REFERENCES person(person_id)
);

CREATE INDEX idx_risk_entity ON risk_event(entity_type, entity_id);
CREATE INDEX idx_risk_owner ON risk_event(owner_person_id);

-- COMPLIANCE_CHECK: Compliance audit records with polymorphic entity reference.
-- Tracks DCAA audit readiness and FAR Part 31 compliance across entity types.
CREATE TABLE compliance_check (
    check_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type          VARCHAR(100) NOT NULL,
    entity_id            UUID NOT NULL,
    check_type           compliance_check_type NOT NULL,
    status               compliance_status NOT NULL DEFAULT 'Needs_Review',
    last_reviewed_at     TIMESTAMPTZ,
    reviewed_by          VARCHAR(255),
    findings             TEXT,
    dcaa_audit_ready     BOOLEAN NOT NULL DEFAULT FALSE,
    far_part_31_compliant BOOLEAN NOT NULL DEFAULT FALSE,
    next_review_date     DATE
);

CREATE INDEX idx_compliance_entity ON compliance_check(entity_type, entity_id);

-- ============================================================================
-- APPROVAL WORKFLOW
-- ============================================================================

-- APPROVAL_WORKFLOW: Configurable approval chains per entity type and business unit.
-- Supports Timesheet, Expense, PO, and Contract Mod approval flows.
CREATE TABLE approval_workflow (
    workflow_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type   approval_entity_type NOT NULL,
    workflow_name VARCHAR(255) NOT NULL,
    unit_id       UUID REFERENCES business_unit(unit_id),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_approval_workflow_unit ON approval_workflow(unit_id);

-- APPROVAL_STEP: Ordered steps within an approval workflow.
-- Supports threshold-based routing (e.g., POs over $10K need VP approval).
-- timeout_days defines auto-escalation window.
CREATE TABLE approval_step (
    step_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id    UUID NOT NULL REFERENCES approval_workflow(workflow_id),
    step_order     INTEGER NOT NULL,
    step_name      VARCHAR(255) NOT NULL,
    approver_type  approver_type NOT NULL,
    approver_role  VARCHAR(100),
    threshold_min  NUMERIC(14,2),
    threshold_max  NUMERIC(14,2),
    timeout_days   INTEGER
);

CREATE INDEX idx_approval_step_workflow ON approval_step(workflow_id);

-- APPROVAL_INSTANCE: Actual approval action records.
-- Polymorphic entity reference allows tracking approvals across all entity types.
CREATE TABLE approval_instance (
    instance_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id   UUID NOT NULL REFERENCES approval_workflow(workflow_id),
    entity_type   VARCHAR(100) NOT NULL,
    entity_id     UUID NOT NULL,
    step_id       UUID REFERENCES approval_step(step_id),
    status        approval_status NOT NULL DEFAULT 'Pending',
    requested_by  UUID REFERENCES person(person_id),
    approver_id   UUID REFERENCES person(person_id),
    approved_at   TIMESTAMPTZ,
    comments      TEXT
);

CREATE INDEX idx_approval_inst_workflow ON approval_instance(workflow_id);
CREATE INDEX idx_approval_inst_entity ON approval_instance(entity_type, entity_id);

-- APPROVAL_DELEGATION: Temporary delegation of approval authority.
-- workflow_id = NULL means delegation applies to all workflows.
CREATE TABLE approval_delegation (
    delegation_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    delegator_id   UUID NOT NULL REFERENCES person(person_id),
    delegate_id    UUID NOT NULL REFERENCES person(person_id),
    workflow_id    UUID REFERENCES approval_workflow(workflow_id),  -- NULL = all workflows
    start_date     DATE NOT NULL,
    end_date       DATE NOT NULL,
    reason         VARCHAR(500),
    is_active      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_delegation_delegator ON approval_delegation(delegator_id);
CREATE INDEX idx_delegation_delegate ON approval_delegation(delegate_id);

-- ============================================================================
-- INTERCOMPANY & CONSOLIDATION
-- ============================================================================

-- INTERCOMPANY_TXN: Transactions between business units within the holding company.
-- Must be eliminated during financial consolidation. Status tracks the
-- elimination lifecycle: Recorded → Confirmed → Eliminated.
CREATE TABLE intercompany_txn (
    transaction_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id         UUID NOT NULL REFERENCES period(period_id),
    from_unit_id      UUID NOT NULL REFERENCES business_unit(unit_id),
    to_unit_id        UUID NOT NULL REFERENCES business_unit(unit_id),
    amount            NUMERIC(14,2) NOT NULL,
    transaction_type  intercompany_txn_type NOT NULL,
    description       VARCHAR(500),
    status            intercompany_status NOT NULL DEFAULT 'Recorded'
);

CREATE INDEX idx_interco_period ON intercompany_txn(period_id);
CREATE INDEX idx_interco_from ON intercompany_txn(from_unit_id);
CREATE INDEX idx_interco_to ON intercompany_txn(to_unit_id);

-- CONSOLIDATION_RULE: Rules for consolidating financials across business units.
-- Handles intercompany eliminations, cost allocations, and account reclassifications.
CREATE TABLE consolidation_rule (
    rule_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    holding_id         UUID NOT NULL REFERENCES holding_company(holding_id),
    rule_type          consolidation_rule_type NOT NULL,
    description        TEXT,
    source_account_id  UUID REFERENCES chart_of_accounts(account_id),
    target_account_id  UUID REFERENCES chart_of_accounts(account_id),
    is_active          BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_consol_rule_holding ON consolidation_rule(holding_id);

-- SHARED_SVC_ALLOC: Shared service cost allocations across business units per period.
-- Distributes common costs (IT, HR, facilities) using the specified allocation method.
CREATE TABLE shared_svc_alloc (
    allocation_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id          UUID NOT NULL REFERENCES period(period_id),
    cost_pool          cost_pool NOT NULL,
    total_amount       NUMERIC(14,2) NOT NULL,
    allocation_method  alloc_method NOT NULL,
    posted_flag        BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_shared_svc_period ON shared_svc_alloc(period_id);

-- ============================================================================
-- AUDIT & REFERENCE TABLES
-- ============================================================================

-- AUDIT_LOG: Immutable change tracking across all entities.
-- Polymorphic entity reference. Captures old/new values for every field change.
-- Essential for DCAA audit trail requirements.
CREATE TABLE audit_log (
    log_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type  VARCHAR(100) NOT NULL,
    entity_id    UUID NOT NULL,
    action       audit_action NOT NULL,
    field_name   VARCHAR(255),
    old_value    TEXT,
    new_value    TEXT,
    changed_by   VARCHAR(255) NOT NULL,
    changed_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    reason       TEXT
);

CREATE INDEX idx_audit_entity ON audit_log(entity_type, entity_id);
CREATE INDEX idx_audit_changed_at ON audit_log(changed_at);

-- CURRENCY_RATE: Exchange rates for multi-currency support.
-- All rates convert to USD (the base currency). Used for consolidation
-- of international business unit financials.
CREATE TABLE currency_rate (
    rate_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    from_currency  currency_code NOT NULL,
    to_currency    currency_code NOT NULL DEFAULT 'USD',
    rate           NUMERIC(12,6) NOT NULL,
    effective_date DATE NOT NULL,
    source         VARCHAR(100)
);

CREATE INDEX idx_currency_rate_date ON currency_rate(effective_date);
CREATE INDEX idx_currency_rate_pair ON currency_rate(from_currency, to_currency);

-- COST_ELEMENT: Reference table for cost element classifications.
-- Maps cost codes to Direct/Indirect type and pool assignments for reporting.
CREATE TABLE cost_element (
    element_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(20) NOT NULL UNIQUE,
    name        VARCHAR(255) NOT NULL,
    type        cost_type NOT NULL,
    pool_type   rate_type,
    sort_order  INTEGER
);

-- ============================================================================
-- DEFERRED FOREIGN KEYS
-- These constraints reference tables that couldn't be added inline
-- due to creation order dependencies.
-- ============================================================================

-- Department manager references person
ALTER TABLE department
    ADD CONSTRAINT fk_department_manager
    FOREIGN KEY (manager_person_id) REFERENCES person(person_id);

-- Role LCAT reference
ALTER TABLE role
    ADD CONSTRAINT fk_role_lcat
    FOREIGN KEY (lcat_id) REFERENCES labor_category(lcat_id);

-- Forecast utilization scenario reference
ALTER TABLE forecast_utilization
    ADD CONSTRAINT fk_forecast_util_scenario
    FOREIGN KEY (scenario_id) REFERENCES scenario(scenario_id);
