# GitHub Collaboration Tasks

These tasks are prepared for genuine collaboration going forward. They are **not completed work** and must not be represented as past contributions.

## Status Legend
- `Not Started`
- `In Progress`
- `Blocked`
- `Completed` (only after PR merged and evidence added)

---

## Member 2 ? Nikhil Kumar (@nikhilkumar-09) ? Frontend (proposed tasks)

### TASK-FE-01: UI smoke test and responsive validation
- **Assigned to:** Nikhil Kumar (@nikhilkumar-09)
- **Status:** Not Started
- **Description:** Validate key pages (landing, login/register, dashboard, feedback, Ask AI, admin/ML views as permitted) on desktop/tablet/mobile widths.
- **Relevant files:** `frontend/src/pages/*`, `frontend/src/components/layout.jsx`, `frontend/src/pages/LandingPage.jsx`, `docs/testing/TEST_CASES.md`
- **Acceptance criteria:**
  - Actual viewport results documented (pass/fail/blocked) with screenshots.
  - UI bugs filed with reproduction steps.
- **Verification steps:**
  1. Run frontend + backend locally.
  2. Test common breakpoints and navigation flows.
  3. Record evidence in test cases/issues.

### TASK-FE-02: Component consistency and accessibility review
- **Assigned to:** Nikhil Kumar (@nikhilkumar-09)
- **Status:** Not Started
- **Description:** Review shared UI components for consistency (buttons, inputs, tables, loading/empty/error states, focus visibility).
- **Relevant files:** `frontend/src/components/ui/*`, `frontend/src/index.css`, `frontend/src/pages/*`
- **Acceptance criteria:**
  - Findings documented with file references and screenshots.
  - No fabricated fixes/results.
- **Verification steps:**
  1. Inspect shared components and key pages.
  2. Check keyboard/focus/disabled/loading states.
  3. Open issues or a PR with concrete evidence.

### TASK-FE-03: Frontend workflow documentation
- **Assigned to:** Nikhil Kumar (@nikhilkumar-09)
- **Status:** Not Started
- **Description:** Document actual frontend run/build/lint workflow and common UI routes for contributors.
- **Relevant files:** `frontend/package.json`, `README.md`, `docs/project/DEVELOPMENT_WORKFLOW.md`
- **Acceptance criteria:**
  - Commands verified by execution and documented.
  - Any mismatch in docs corrected.
- **Verification steps:**
  1. Run `npm install`, `npm run dev`, `npm run lint`, `npm run build`.
  2. Record actual outcomes.

---

## Member 3 ? Aryan Kumar Singh (@aryan-dev1) ? Backend (proposed tasks)

### TASK-BE-01: API smoke test documentation (Auth + Products)
- **Assigned to:** Aryan Kumar Singh (@aryan-dev1)
- **Status:** Not Started
- **Description:** Run and document smoke tests for auth and product APIs using Swagger/Postman/curl against local setup.
- **Relevant files:** `docs/API_DOCUMENTATION.md`, `backend/src/main/java/com/feedbackiq/web/AuthController.java`, `backend/src/main/java/com/feedbackiq/web/ProductController.java`, `docs/testing/TEST_CASES.md`
- **Acceptance criteria:**
  - Test cases updated with actual results.
  - Requests/responses captured with secrets redacted.
- **Verification steps:**
  1. Start backend.
  2. Test register/login/me/profile/password and product endpoints.
  3. Record evidence.

### TASK-BE-02: Authentication and RBAC validation
- **Assigned to:** Aryan Kumar Singh (@aryan-dev1)
- **Status:** Not Started
- **Description:** Validate Admin vs Product Manager access for protected endpoints/routes.
- **Relevant files:** `backend/src/main/java/com/feedbackiq/config/SecurityConfig.java`, `frontend/src/App.jsx`, `frontend/src/components/layout.jsx`
- **Acceptance criteria:**
  - Actual 401/403/200 behavior documented for both roles.
  - UI route/sidebar restrictions verified.
- **Verification steps:**
  1. Login as admin and product manager.
  2. Call admin/ML/system endpoints with both tokens.
  3. Record results.

### TASK-BE-03: Database/import workflow validation
- **Assigned to:** Aryan Kumar Singh (@aryan-dev1)
- **Status:** Not Started
- **Description:** Validate CSV import and persistence flow against DB; document any reproducible issues.
- **Relevant files:** `sample-data/*.csv`, `database/01_schema.sql`, `backend/src/main/java/com/feedbackiq/web/IngestionController.java`, `backend/src/main/java/com/feedbackiq/service/IngestionService.java`
- **Acceptance criteria:**
  - One documented import run with actual outcome.
  - Bugs logged with repro steps.
- **Verification steps:**
  1. Start MySQL/dev profile backend.
  2. Import sample CSV.
  3. Verify records/status in API/UI.

---

## Member 4 ? Gulshan Kumar (@gulshankumar-dev) ? ML & Documentation (proposed tasks)

### TASK-MLD-01: ML service smoke test and endpoint validation
- **Assigned to:** Gulshan Kumar (@gulshankumar-dev)
- **Status:** Not Started
- **Description:** Run ML service and validate health/prediction endpoints with sample inputs.
- **Relevant files:** `ml-service/app/main.py`, `ml-service/requirements.txt`, `docs/ml/ML_ARCHITECTURE.md`, `docs/testing/TEST_CASES.md`
- **Acceptance criteria:**
  - Actual requests/responses recorded.
  - Setup/run commands documented.
- **Verification steps:**
  1. Start ML service.
  2. Call `/health` and prediction endpoint.
  3. Save evidence.

### TASK-MLD-02: ML evaluation artifact review
- **Assigned to:** Gulshan Kumar (@gulshankumar-dev)
- **Status:** Not Started
- **Description:** Review existing metrics artifacts and document what they represent (and what is unknown).
- **Relevant files:** `ml-service/models/metrics.json`, `ml-service/models/versions/*/metrics.json`, `docs/ml/MODEL_EVALUATION.md`
- **Acceptance criteria:**
  - Clear distinction between existing artifacts and newly executed runs.
  - No fabricated performance claims.
- **Verification steps:**
  1. Inspect metrics JSON files.
  2. Document observed fields/values and provenance gaps.
  3. Open PR with notes.

### TASK-MLD-03: Architecture/academic documentation maintenance
- **Assigned to:** Gulshan Kumar (@gulshankumar-dev)
- **Status:** Not Started
- **Description:** Review and maintain architecture/academic docs for consistency with actual implementation.
- **Relevant files:** `docs/SYSTEM_ARCHITECTURE.md`, `docs/project/SYSTEM_ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md`, `docs/SRS.md`, `README.md`
- **Acceptance criteria:**
  - Inconsistencies identified and corrected with code references.
  - No duplicate docs created unnecessarily.
- **Verification steps:**
  1. Compare docs against code/config.
  2. Update existing docs.
  3. Record changes in PR.
