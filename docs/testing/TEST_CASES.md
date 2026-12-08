# Test Cases

Use this file to record planned and executed test cases. Fill in actual results only after execution.

## Template

| ID | Area | Preconditions | Steps | Expected Result | Actual Result | Status (Pass/Fail/Blocked/Not Run) | Evidence |
|---|---|---|---|---|---|---|---|
| TC-001 | Auth | Backend running | Register a new user with valid data | 201/200 response with token/user payload |  | Not Run |  |
| TC-002 | Auth | Registered user exists | Login with valid credentials | Auth response returned |  | Not Run |  |
| TC-003 | Auth | Logged in as Product Manager | Open `/admin` page / call admin API | Access denied (403/UI blocked) |  | Not Run |  |
| TC-004 | Feedback Import | Logged in, product selected | Upload valid CSV from `sample-data/` | Import job accepted/completes |  | Not Run |  |
| TC-005 | Analysis | Feedback exists | Trigger analysis for product | Analysis job runs and statuses update |  | Not Run |  |
| TC-006 | Dashboard | Analyzed feedback exists | Open dashboard | Metrics/charts render without console errors |  | Not Run |  |
| TC-007 | Ask AI | Product has data | Ask comparison question | Grounded answer with facts/evidence shown |  | Not Run |  |
| TC-008 | ML Health | ML service running | Call `/health` | Health JSON returned |  | Not Run |  |

## Reporting
- Link failures to GitHub issues using the bug report template.
- Add screenshots/logs paths or PR comments as evidence.
