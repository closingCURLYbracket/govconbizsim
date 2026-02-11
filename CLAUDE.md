# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

GovConBizSim is a business forecasting/simulation tool for entrepreneurs operating in Government Contracting (GovCon) and/or Commercial modes. The data model is defined in `docs/GovConBizSim_Schema_v1.xlsx` (60 entities across 58 sheets).

## Key Domain Concepts

- **Mode system**: Each BUSINESS_UNIT selects GovCon or Commercial mode. Mode is **LOCKED** after the first transaction — this is a critical invariant.
- **Pre-configured org**: SLM Holdings with 5 Divisions (VISTAGAN Group, AYEYE Creative, AYEYE Digital, AYEYE Commerce, AYEYE Experiences) and 19 Business Units. Only VISTAGAN Group is GovCon; all others are Commercial.
- **Entity tiers**: TEAL = Core MVP (15 entities), PURPLE = GovCon-specific (12), GRAY = Standard (25), ORANGE = Lookups (8).
- **GovCon compliance**: DCAA-compliant timekeeping (employee certification + supervisor approval), FAR Part 31 allowability tracking, indirect rate structures (Fringe/OH/G&A/B&P/IR&D), and EVM (Earned Value Management) on projects.
- **Hierarchy**: HOLDING_COMPANY → DIVISION → BUSINESS_UNIT → DEPARTMENT → ROLE → PERSON.

## Repository Structure

- `docs/` — Schema documentation (Excel workbook with entity definitions, relationships, lookups, reports)
- `packages/database/` — SQL schema and seed data (PostgreSQL/Supabase)
- `apps/web/` — React frontend (Vite + TypeScript + Tailwind CSS v4)

## Frontend (apps/web)

```
npm run dev      # Start dev server (localhost:5173)
npm run build    # Type-check + production build
```

Requires `.env` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`).

**Stack**: React 18, React Router v7, Tailwind CSS v4, @supabase/supabase-js. Uses `@/` path alias for `src/`.

**Architecture**: `AuthContext` wraps the app with Supabase auth state. `ProtectedRoute` guards authenticated pages. `AppShell` provides sidebar + content layout via `<Outlet />`.

## Schema Reference

The Excel workbook contains: entity definitions (one sheet per entity), a LOOKUPS sheet with all enumerations, a RELATIONSHIPS sheet with cardinality and business rules, org structure seed data (SLM_ORG_STRUCTURE), and report definitions for both GovCon and Commercial modes.
