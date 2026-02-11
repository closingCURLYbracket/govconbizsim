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
