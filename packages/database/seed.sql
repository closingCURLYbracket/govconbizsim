-- ============================================================================
-- GovConBizSim Seed Data v1.0
-- Pre-configured SLM Holdings organization structure
-- Source: docs/GovConBizSim_Schema_v1.xlsx → SLM_ORG_STRUCTURE sheet
-- ============================================================================

BEGIN;

-- ============================================================================
-- HOLDING COMPANY
-- ============================================================================

INSERT INTO holding_company (
    holding_id, name, legal_name, fiscal_year_type, default_currency,
    accounting_basis, default_mode, is_active
) VALUES (
    '10000000-0000-0000-0000-000000000001',
    'SLM Holdings',
    'SLM Holdings LLC',
    'Calendar',
    'USD',
    'Accrual',
    'GovCon',
    TRUE
);

-- ============================================================================
-- DIVISIONS (5)
-- ============================================================================

INSERT INTO division (division_id, holding_id, name, type, govcon_mode_override, is_active) VALUES
    -- VISTAGAN Group: GovCon division (inherits default_mode from holding)
    ('20000000-0000-0000-0000-000000000001',
     '10000000-0000-0000-0000-000000000001',
     'VISTAGAN Group', 'Professional_Services', NULL, TRUE),

    -- AYEYE Creative: Commercial division (overrides holding default)
    ('20000000-0000-0000-0000-000000000002',
     '10000000-0000-0000-0000-000000000001',
     'AYEYE Creative', 'Creative', 'OFF', TRUE),

    -- AYEYE Digital: Commercial division
    ('20000000-0000-0000-0000-000000000003',
     '10000000-0000-0000-0000-000000000001',
     'AYEYE Digital', 'Digital', 'OFF', TRUE),

    -- AYEYE Commerce: Commercial division
    ('20000000-0000-0000-0000-000000000004',
     '10000000-0000-0000-0000-000000000001',
     'AYEYE Commerce', 'Commerce', 'OFF', TRUE),

    -- AYEYE Experiences: Commercial division
    ('20000000-0000-0000-0000-000000000005',
     '10000000-0000-0000-0000-000000000001',
     'AYEYE Experiences', 'Experiences', 'OFF', TRUE);

-- ============================================================================
-- BUSINESS UNITS (19)
-- ============================================================================

-- VISTAGAN Group → 2 GovCon units
INSERT INTO business_unit (unit_id, division_id, name, dba_name, mode, mode_locked, govcon_eligible, status) VALUES
    ('30000000-0000-0000-0000-000000000001',
     '20000000-0000-0000-0000-000000000001',
     'VISTAGAN', 'VISTAGAN Consulting', 'GovCon', FALSE, TRUE, 'Active'),

    ('30000000-0000-0000-0000-000000000002',
     '20000000-0000-0000-0000-000000000001',
     'BlackWebAI', 'BlackWebAI - AI Transformation', 'GovCon', FALSE, TRUE, 'Active');

-- AYEYE Creative → 5 Commercial units
INSERT INTO business_unit (unit_id, division_id, name, dba_name, mode, mode_locked, govcon_eligible, status) VALUES
    ('30000000-0000-0000-0000-000000000003',
     '20000000-0000-0000-0000-000000000002',
     'AYEYE Studios', 'AYEYE Studios - Record Label', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000004',
     '20000000-0000-0000-0000-000000000002',
     'AYEYE Films', 'AYEYE Films - Production', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000005',
     '20000000-0000-0000-0000-000000000002',
     'AYEYE Music', 'AYEYE Music', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000006',
     '20000000-0000-0000-0000-000000000002',
     'AYEYE Books', 'AYEYE Books - Publishing', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000007',
     '20000000-0000-0000-0000-000000000002',
     'AYEYE Artestries', 'AYEYE Artestries - AI Art', 'Commercial', FALSE, FALSE, 'Active');

-- AYEYE Digital → 5 Commercial units
INSERT INTO business_unit (unit_id, division_id, name, dba_name, mode, mode_locked, govcon_eligible, status) VALUES
    ('30000000-0000-0000-0000-000000000008',
     '20000000-0000-0000-0000-000000000003',
     'AYEYE DashApps', 'AYEYE DashApps - Software', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000009',
     '20000000-0000-0000-0000-000000000003',
     'AYEYE Inventions', 'AYEYE Inventions - Product Dev', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000010',
     '20000000-0000-0000-0000-000000000003',
     'TOSOTT', 'TOSOTT - Podcast', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000011',
     '20000000-0000-0000-0000-000000000003',
     'TokAIoTNews', 'TokAIoTNews - News', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000012',
     '20000000-0000-0000-0000-000000000003',
     'Back Office Buddy', 'Back Office Buddy - Newsletter', 'Commercial', FALSE, FALSE, 'Active');

-- AYEYE Commerce → 5 Commercial units
INSERT INTO business_unit (unit_id, division_id, name, dba_name, mode, mode_locked, govcon_eligible, status) VALUES
    ('30000000-0000-0000-0000-000000000013',
     '20000000-0000-0000-0000-000000000004',
     'POPELEO Merch', 'POPELEO Merch - E-commerce', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000014',
     '20000000-0000-0000-0000-000000000004',
     'Nook & Need', 'Nook & Need - Home Goods', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000015',
     '20000000-0000-0000-0000-000000000004',
     'bmoreAI', 'bmoreAI - Dropshipping', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000016',
     '20000000-0000-0000-0000-000000000004',
     'Buy Black Cards', 'Buy Black Cards - E-commerce', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000017',
     '20000000-0000-0000-0000-000000000004',
     'Greeting Cards', 'Greeting Cards - E-commerce', 'Commercial', FALSE, FALSE, 'Active');

-- AYEYE Experiences → 2 Commercial units
INSERT INTO business_unit (unit_id, division_id, name, dba_name, mode, mode_locked, govcon_eligible, status) VALUES
    ('30000000-0000-0000-0000-000000000018',
     '20000000-0000-0000-0000-000000000005',
     'AYEYE Provisions', 'AYEYE Provisions - Catering', 'Commercial', FALSE, FALSE, 'Active'),

    ('30000000-0000-0000-0000-000000000019',
     '20000000-0000-0000-0000-000000000005',
     'ENWD Travel', 'ENWD Travel', 'Commercial', FALSE, FALSE, 'Active');

-- ============================================================================
-- TEST ADMIN USER
-- Requires a department and role under VISTAGAN (the primary GovCon BU).
-- ============================================================================

-- Admin department under VISTAGAN
INSERT INTO department (department_id, unit_id, name, function, cost_type, is_active) VALUES
    ('40000000-0000-0000-0000-000000000001',
     '30000000-0000-0000-0000-000000000001',
     'Administration', 'Admin', 'Indirect', TRUE);

-- Admin role
INSERT INTO role (role_id, department_id, title, level, is_billable, standard_hours_per_year, is_active) VALUES
    ('50000000-0000-0000-0000-000000000001',
     '40000000-0000-0000-0000-000000000001',
     'System Administrator', 'Exec', FALSE, 2080, TRUE);

-- Test admin person
INSERT INTO person (
    person_id, role_id, employee_number, first_name, last_name, email,
    hire_date, employment_type, default_department_id, clearance_level, status
) VALUES (
    '60000000-0000-0000-0000-000000000001',
    '50000000-0000-0000-0000-000000000001',
    'EMP-0001',
    'Admin',
    'User',
    'admin@slmholdings.com',
    '2025-01-01',
    'W2_FT',
    '40000000-0000-0000-0000-000000000001',
    'None',
    'Active'
);

-- Set admin as department manager
UPDATE department
SET manager_person_id = '60000000-0000-0000-0000-000000000001'
WHERE department_id = '40000000-0000-0000-0000-000000000001';

COMMIT;
