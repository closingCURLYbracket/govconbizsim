-- Phase 6: Polish, Launch & CRM tables

CREATE TABLE IF NOT EXISTS user_preferences (
    pref_id          TEXT PRIMARY KEY,
    user_id          TEXT NOT NULL UNIQUE,
    theme            VARCHAR(20) DEFAULT 'dark',
    default_holding_id TEXT REFERENCES holding_company(holding_id),
    default_unit_id  TEXT REFERENCES business_unit(unit_id),
    date_format      VARCHAR(20) DEFAULT 'MM/DD/YYYY',
    number_format    VARCHAR(20) DEFAULT '1,234.56',
    email_digest     VARCHAR(20) DEFAULT 'None',
    notifications_enabled BOOLEAN DEFAULT TRUE,
    created_at       TIMESTAMPTZ DEFAULT now(),
    updated_at       TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS system_role (
    role_id          TEXT PRIMARY KEY,
    name             VARCHAR(100) NOT NULL UNIQUE,
    description      TEXT,
    is_system        BOOLEAN DEFAULT FALSE,
    is_active        BOOLEAN DEFAULT TRUE,
    can_manage_users      BOOLEAN DEFAULT FALSE,
    can_manage_settings   BOOLEAN DEFAULT FALSE,
    can_view_all_data     BOOLEAN DEFAULT FALSE,
    can_edit_all_data     BOOLEAN DEFAULT FALSE,
    can_approve_timesheets BOOLEAN DEFAULT FALSE,
    can_approve_expenses  BOOLEAN DEFAULT FALSE,
    can_manage_contracts  BOOLEAN DEFAULT FALSE,
    can_manage_billing    BOOLEAN DEFAULT FALSE,
    can_run_reports       BOOLEAN DEFAULT FALSE,
    can_close_periods     BOOLEAN DEFAULT FALSE,
    created_at       TIMESTAMPTZ DEFAULT now()
);

-- Seed default roles
INSERT INTO system_role (role_id, name, description, is_system, can_manage_users, can_manage_settings, can_view_all_data, can_edit_all_data, can_approve_timesheets, can_approve_expenses, can_manage_contracts, can_manage_billing, can_run_reports, can_close_periods)
VALUES
  ('ROLE-ADMIN', 'Admin', 'Full system access', TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE),
  ('ROLE-FINANCE', 'Finance', 'Financial data access and billing', TRUE, FALSE, FALSE, TRUE, FALSE, FALSE, TRUE, FALSE, TRUE, TRUE, TRUE),
  ('ROLE-PM', 'Project Manager', 'Contract and project management', TRUE, FALSE, FALSE, FALSE, FALSE, TRUE, FALSE, TRUE, FALSE, TRUE, FALSE),
  ('ROLE-SUPERVISOR', 'Supervisor', 'Approve timesheets and expenses', TRUE, FALSE, FALSE, FALSE, FALSE, TRUE, TRUE, FALSE, FALSE, TRUE, FALSE),
  ('ROLE-USER', 'User', 'Standard employee access', TRUE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE),
  ('ROLE-READONLY', 'ReadOnly', 'View-only access', TRUE, FALSE, FALSE, TRUE, FALSE, FALSE, FALSE, FALSE, FALSE, TRUE, FALSE)
ON CONFLICT (role_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS user_system_role (
    assignment_id TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL,
    role_id       TEXT NOT NULL REFERENCES system_role(role_id),
    unit_id       TEXT REFERENCES business_unit(unit_id),
    assigned_by   TEXT,
    assigned_at   TIMESTAMPTZ DEFAULT now(),
    UNIQUE(user_id, role_id)
);

CREATE TABLE IF NOT EXISTS notification (
    notification_id TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL,
    type            VARCHAR(50) NOT NULL,
    title           VARCHAR(255) NOT NULL,
    message         TEXT,
    entity_type     VARCHAR(100),
    entity_id       TEXT,
    link            VARCHAR(500),
    is_read         BOOLEAN DEFAULT FALSE,
    priority        VARCHAR(20) DEFAULT 'normal',
    created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_user ON notification(user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS contact (
    contact_id     TEXT PRIMARY KEY,
    unit_id        TEXT REFERENCES business_unit(unit_id),
    first_name     VARCHAR(100) NOT NULL,
    last_name      VARCHAR(100) NOT NULL,
    email          VARCHAR(255),
    phone          VARCHAR(50),
    organization   VARCHAR(255),
    title          VARCHAR(255),
    contact_type   VARCHAR(50) NOT NULL,
    notes          TEXT,
    is_active      BOOLEAN DEFAULT TRUE,
    created_at     TIMESTAMPTZ DEFAULT now(),
    updated_at     TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS contract_contact (
    link_id       TEXT PRIMARY KEY,
    contract_id   TEXT NOT NULL REFERENCES contract(contract_id),
    contact_id    TEXT NOT NULL REFERENCES contact(contact_id),
    role_label    VARCHAR(100),
    is_primary    BOOLEAN DEFAULT FALSE,
    created_at    TIMESTAMPTZ DEFAULT now(),
    UNIQUE(contract_id, contact_id)
);

CREATE TABLE IF NOT EXISTS opportunity_contact (
    link_id       TEXT PRIMARY KEY,
    contract_id   TEXT NOT NULL REFERENCES contract(contract_id),
    contact_id    TEXT NOT NULL REFERENCES contact(contact_id),
    role_label    VARCHAR(100),
    created_at    TIMESTAMPTZ DEFAULT now(),
    UNIQUE(contract_id, contact_id)
);

CREATE TABLE IF NOT EXISTS contact_activity (
    activity_id    TEXT PRIMARY KEY,
    contact_id     TEXT NOT NULL REFERENCES contact(contact_id),
    activity_type  VARCHAR(50) NOT NULL,
    subject        VARCHAR(255) NOT NULL,
    description    TEXT,
    outcome        TEXT,
    follow_up_date DATE,
    activity_date  TIMESTAMPTZ NOT NULL DEFAULT now(),
    logged_by      TEXT,
    contract_id    TEXT REFERENCES contract(contract_id),
    created_at     TIMESTAMPTZ DEFAULT now()
);
