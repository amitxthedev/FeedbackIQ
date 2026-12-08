# LEAD-02: Release Readiness Smoke Check

- **Assigned team member:** Amit Rajwar (@amitxthedev)
- **Role:** Full-Stack Developer
- **Type:** Integration / QA coordination
- **Suggested branch:** `docs/release-readiness-smoke`

## Problem description
Before merging team PRs, the project needs a simple release-readiness smoke checklist for local run/build.

## Expected outcome
A documented smoke-check list and first recorded run (when executed).

## Acceptance criteria
- [ ] Covers frontend build/lint, backend test/build, ML service health, and env safety checks.
- [ ] Clearly marks what was run vs not run.
- [ ] No secrets and no fabricated results.

## Relevant project files
- `frontend/package.json`
- `backend/pom.xml`
- `ml-service/requirements.txt`
- `README.md`
- `docs/testing/TESTING_STRATEGY.md`

## Verification notes
This is coordination/verification work; do not bundle unrelated code changes.
