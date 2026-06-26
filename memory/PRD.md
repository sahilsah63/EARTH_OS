# Earth OS — PRD (Product Requirements Document)

Last updated: 2026-06-26

## 1. Original Problem Statement
Build an AI Operating System for Earth — a unified web platform with planetary
intelligence across disasters, climate, agriculture, water, forests, energy, supply
chain, oceans and satellites. Every feature must help a real-world decision. All
data must be real and live (no fake/demo data).

## 2. User Choices (from ask_human)
- Data: Free public APIs only (USGS, NASA EONET, Open-Meteo, World Bank, NASA GIBS)
- AI: Claude Sonnet 4.5 via Emergent Universal LLM Key
- Auth: JWT custom (email/password, bcrypt, JWT cookies + Bearer)
- Modules: All modules in scope (functional MVP + extendable)
- Globe: CesiumJS (loaded via CDN, OpenStreetMap imagery, no Ion token)

## 3. Architecture
- Backend: FastAPI + Motor (MongoDB). All routes under `/api`.
- Frontend: React 19 + CRA/CRACO + Tailwind, shadcn/ui base.
- 3D Globe: CesiumJS 1.117 via CDN.
- Icons: @phosphor-icons/react.
- AI: emergentintegrations LlmChat → Claude Sonnet 4.5.
- DB collections: users, reports, alerts, places, ai_messages, audit_log.

## 4. Personas
- Citizen / Operator — reports issues, monitors hometown, gets alerts.
- Researcher — exports CSV, asks AI to summarise datasets.
- Government — district dashboards & active incidents.
- NGO / Organization — team reports & dashboards.
- Super Admin — manages users, reviews reports, monitors KPIs & audit.

## 5. Implemented in v1.0 (2026-06-26)
- Auth: register, login, /me, logout, JWT 12h cookie + Bearer.
- Real-time data: USGS earthquakes, NASA EONET disasters (wildfires, storms, floods, volcanoes), Open-Meteo weather/AQI, World Bank indicators, NASA GIBS imagery.

## 5b. Added in v1.1 (2026-06-26)
- **Live Mandi Prices** (data.gov.in) — Agriculture module shows min/median/max modal prices, filterable by commodity/state. 13,000+ daily rows.
- **Sea Surface Temperature** (Open-Meteo Marine / NOAA blended) — Ocean module shows 9 global ocean regions + 7-day wave-height sparkline for a selected region.
- **Analytics page** — Interactive heatmap of 25 Indian cities for AQI / Temperature / Rainfall + 3–16d forecast chart (temp max/min + precipitation bars). Click any city to update forecast. AI insights button.
- Concurrency safety: `asyncio.Semaphore` on Open-Meteo fan-outs → 25/25 fill rate.
- Mandi: rows with null modal_price filtered before stats; resilient to data.gov.in NR values.
- Pages:
  - Landing
  - Dashboard with AI Briefing (Claude), India city snapshot, emergency banner
  - 3D Globe (CesiumJS) with 5 toggleable hazard layers
  - CrisisOS (live event list + AI risk analysis)
  - AI Assistant (Claude chat with history)
  - Citizen Reporting (photo upload base64, geolocation, AI triage priority)
  - Smart Alerts (CRUD)
  - Saved Places (live weather/AQI snapshot per place)
  - Module page (Agriculture, Water, Forest, Energy, Supply, Ocean, Earth Intel, Community, Organization, Government) — each pulls real data where available + AI brief
  - Satellite Intelligence (NASA GIBS before/after)
  - Research Hub (run queries, export CSV, AI summary)
  - Settings (theme/units/lang/account)
  - Admin Panel (stats, users, reports, audit, KPIs, role changes, report status)

## 6. Backlog / P1
- P1: Streaming AI replies (SSE) on chat page
- P1: Object storage for citizen reports media (replace base64)
- P1: GIS layers (countries / states / rivers / hospitals / power plants) on globe
- P1: Mandi prices live (Data.gov.in)
- P1: Sea surface temperature (NOAA ERSST)
- P1: Browser-push notifications for triggered alerts
- P2: Multi-language i18n
- P2: PDF export in Research Hub
- P2: Organization team management (invitations)
- P2: Visualisation: heatmaps, time-series in Analytics page
- P2: Discussion threads in Community

## 7. Test Credentials (see /app/memory/test_credentials.md)
- Admin: admin@earthos.app / EarthOS@2026
- Citizen test: register via UI
