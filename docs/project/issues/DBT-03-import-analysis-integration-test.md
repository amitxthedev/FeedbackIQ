# DBT-03: Import ? Analysis ? Dashboard Integration Test

- **Assigned team member:** Nikhil Kumar (@nikhilkumar-09)
- **Role:** Database & Testing
- **Type:** Integration testing
- **Suggested branch:** `test/import-analysis-integration`

## Problem description
The main product workflow (import feedback, analyze, view dashboard/feedback) needs a reproducible end-to-end test report.

## Expected outcome
A documented end-to-end run using sample data, with evidence and bug reports for any failures.

## Acceptance criteria
- [ ] Uses a sample CSV from `sample-data/`.
- [ ] Verifies import job/result, analysis trigger/status, and dashboard/feedback visibility.
- [ ] Records actual outcome (pass/fail/blocked) and environment.
- [ ] Files bugs for reproducible failures.

## Relevant project files
- `sample-data/feedback-sample.csv`
- `frontend/src/pages/DataSourcesPage.jsx`
- `frontend/src/pages/DashboardPage.jsx`
- `backend/src/main/java/com/feedbackiq/web/IngestionController.java`
- `backend/src/main/java/com/feedbackiq/service/IngestionService.java`

## Verification notes
Do not claim ML/Gemini quality; report observed behavior only.
