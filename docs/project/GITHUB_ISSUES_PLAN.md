# GitHub Issues Plan (Prepared)

Prepared issue drafts for legitimate future contributions. Do not mark complete until work is actually done and verified.

## How to use
1. Create a GitHub issue for each task.
2. Assign it to the responsible member (their own GitHub account).
3. Use labels (`frontend`, `backend`, `database`, `testing`, `ml`, `documentation`, `bug`).
4. Work on a branch and open a PR linking the issue.

---

## Gulshan Kumar (@gulshankumar-dev) ? Frontend Developer

### Issue FE-1: Responsive QA across key pages
**Labels:** `frontend`, `testing`  
**Scope:** Landing, login/register, dashboard, feedback, Ask AI.  
**Acceptance:** Real screenshots/notes, pass/fail/blocked, bugs filed for reproducible issues.

### Issue FE-2: Accessibility and UI consistency pass
**Labels:** `frontend`, `accessibility`  
**Scope:** Focus states, keyboard nav, labels, button/input/table consistency.  
**Acceptance:** File references + evidence; fixes in separate verified PRs.

### Issue FE-3: Frontend smoke checks and test notes
**Labels:** `frontend`, `testing`  
**Scope:** `npm run lint`, `npm run build`, manual smoke flow.  
**Acceptance:** Actual command results documented.

---

## Nikhil Kumar (@nikhilkumar-09) ? Database & Testing

### Issue DBT-1: Database setup validation (MySQL/H2)
**Labels:** `database`, `testing`  
**Scope:** Validate `database/01_schema.sql`, `02_indexes.sql`, `03_seed.sql` and README setup steps.  
**Acceptance:** Actual setup result documented; mismatches reported.

### Issue DBT-2: API/auth/RBAC test cases
**Labels:** `backend`, `testing`  
**Scope:** Auth endpoints and Admin/Product Manager access checks.  
**Acceptance:** Real request/response results (secrets redacted), cases added to `docs/testing/TEST_CASES.md`.

### Issue DBT-3: End-to-end import/analyze regression test
**Labels:** `testing`, `bug`  
**Scope:** CSV import -> analysis -> dashboard/feedback/assistant checks.  
**Acceptance:** Evidence-backed report; bugs filed if found.

---

## Aryan Kumar Singh (@aryan-dev1) ? ML Service & Documentation

### Issue ML-1: ML service smoke test
**Labels:** `ml`, `testing`  
**Scope:** Setup ML service, test `/health` and prediction flow.  
**Acceptance:** Actual commands/responses documented.

### Issue ML-2: Evaluation/preprocessing review
**Labels:** `ml`, `documentation`  
**Scope:** Review training/evaluation/preprocessing code and existing metrics artifacts.  
**Acceptance:** No fabricated metrics; distinguishes existing artifacts vs new runs.

### Issue ML-3: Technical/academic documentation update
**Labels:** `documentation`  
**Scope:** Improve README/ML/architecture docs for accuracy.  
**Acceptance:** Factual, code-referenced updates.

---

## Amit Rajwar (@amitxthedev) ? Full-Stack Developer

### Issue LEAD-1: PR review and integration checklist
**Labels:** `process`, `documentation`  
**Scope:** Review PRs, verify checks, maintain main branch stability.  
**Acceptance:** Review notes and merge decisions documented; no secrets/fake results merged.
