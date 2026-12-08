# GitHub Collaboration Tasks

These tasks are prepared for genuine collaboration going forward. They are **not completed work** and must not be represented as past contributions.

See also: `docs/project/GITHUB_ISSUES_PLAN.md` (ready-to-copy GitHub issue drafts) and `docs/project/IMPLEMENTATION_OWNERSHIP.md`.

## Status Legend
- `Not Started`
- `In Progress`
- `Blocked`
- `Completed` (only after PR merged and evidence added)

---

## Gulshan Kumar (@gulshankumar-dev) ? Frontend Developer (assigned tasks)

### TASK-FE-01: Responsive UI validation
- **Assigned to:** Gulshan Kumar (@gulshankumar-dev)
- **Status:** Not Started
- **Description:** Test landing, login, register, dashboard, feedback, and Ask AI pages across desktop/tablet/mobile sizes.
- **Relevant files:** `frontend/src/pages/*`, `frontend/src/components/layout.jsx`, `frontend/src/index.css`
- **Acceptance criteria:** Real pass/fail notes with screenshots; bugs filed with reproduction steps.
- **Verification steps:** Run frontend locally, test breakpoints, record results in issue/PR.

### TASK-FE-02: Accessibility and UI consistency improvements
- **Assigned to:** Gulshan Kumar (@gulshankumar-dev)
- **Status:** Not Started
- **Description:** Review focus states, labels, keyboard flow, buttons/forms/tables, loading/empty states.
- **Relevant files:** `frontend/src/components/ui/*`, `frontend/src/pages/*`
- **Acceptance criteria:** Findings documented with file references; fixes (if any) verified.
- **Verification steps:** Manual keyboard/visual checks; attach before/after screenshots for fixes.

### TASK-FE-03: Frontend tests / QA checklist
- **Assigned to:** Gulshan Kumar (@gulshankumar-dev)
- **Status:** Not Started
- **Description:** Run frontend checks and document results; add small UI tests only if practical and agreed.
- **Relevant files:** `frontend/package.json`, `docs/testing/TEST_CASES.md`
- **Acceptance criteria:** Actual commands/results recorded; no fabricated pass claims.
- **Verification steps:** `npm run lint`, `npm run build`, manual smoke test.

---

## Nikhil Kumar (@nikhilkumar-09) ? Database & Testing (assigned tasks)

### TASK-DBT-01: Database schema and setup validation
- **Assigned to:** Nikhil Kumar (@nikhilkumar-09)
- **Status:** Not Started
- **Description:** Validate MySQL schema/index/seed scripts and local setup instructions against actual project behavior.
- **Relevant files:** `database/01_schema.sql`, `database/02_indexes.sql`, `database/03_seed.sql`, `README.md`
- **Acceptance criteria:** Setup steps verified and documented; mismatches reported/fixed.
- **Verification steps:** Run DB setup (Docker or local MySQL), confirm tables/seed load.

### TASK-DBT-02: API and authentication/authorization testing
- **Assigned to:** Nikhil Kumar (@nikhilkumar-09)
- **Status:** Not Started
- **Description:** Test auth, RBAC, and key API flows (products/feedback/import/analytics).
- **Relevant files:** `docs/API_DOCUMENTATION.md`, `backend/src/main/java/com/feedbackiq/config/SecurityConfig.java`, `docs/testing/TEST_CASES.md`
- **Acceptance criteria:** Actual 200/401/403/validation results documented; secrets redacted.
- **Verification steps:** Use Swagger/Postman/curl with Admin and Product Manager accounts.

### TASK-DBT-03: Integration bug reporting and regression checks
- **Assigned to:** Nikhil Kumar (@nikhilkumar-09)
- **Status:** Not Started
- **Description:** Run end-to-end import/analyze/dashboard flow and report reproducible issues.
- **Relevant files:** `sample-data/*`, `docs/testing/BUG_REPORT_TEMPLATE.md`
- **Acceptance criteria:** Evidence-backed bug reports or test notes.
- **Verification steps:** Import sample CSV, run analysis, verify dashboard/feedback/assistant behavior.

---

## Aryan Kumar Singh (@aryan-dev1) ? ML Service & Documentation (assigned tasks)

### TASK-ML-01: ML service setup and smoke validation
- **Assigned to:** Aryan Kumar Singh (@aryan-dev1)
- **Status:** Not Started
- **Description:** Validate ML service local setup and health/prediction endpoints.
- **Relevant files:** `ml-service/requirements.txt`, `ml-service/app/main.py`, `docs/ml/ML_ARCHITECTURE.md`
- **Acceptance criteria:** Actual commands and responses recorded.
- **Verification steps:** Start ML service, call `/health` and prediction endpoint.

### TASK-ML-02: ML evaluation and dataset preprocessing review
- **Assigned to:** Aryan Kumar Singh (@aryan-dev1)
- **Status:** Not Started
- **Description:** Review dataset/preprocessing/training/evaluation flow and document limitations.
- **Relevant files:** `ml-service/app/*`, `ml-service/models/metrics.json`, `ml-service/tests/*`, `docs/ml/MODEL_EVALUATION.md`
- **Acceptance criteria:** No fabricated metrics; clearly separates existing artifacts from new runs.
- **Verification steps:** Inspect code/metrics, run `pytest` if environment is ready, record output.

### TASK-ML-03: Technical/academic documentation updates
- **Assigned to:** Aryan Kumar Singh (@aryan-dev1)
- **Status:** Not Started
- **Description:** Improve ML/architecture/setup documentation for accuracy and clarity.
- **Relevant files:** `README.md`, `docs/API_DOCUMENTATION.md`, `docs/SYSTEM_ARCHITECTURE.md`, `docs/ml/*`
- **Acceptance criteria:** Docs match actual implementation; no duplicate docs created unnecessarily.
- **Verification steps:** Cross-check docs against code/config and running services.

---

## Amit Rajwar (@amitxthedev) ? Full-Stack Developer (assigned tasks)

### TASK-LEAD-01: Integration review and main-branch maintenance
- **Assigned to:** Amit Rajwar (@amitxthedev)
- **Status:** Not Started
- **Description:** Review PRs, check for regressions/security issues, and maintain stable main branch.
- **Acceptance criteria:** PR reviews include verification notes; no secrets or broken builds merged.
- **Verification steps:** Review diffs, run relevant checks, merge only verified PRs.
