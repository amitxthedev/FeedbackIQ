# DBT-02: Auth and RBAC API Test Cases

- **Assigned team member:** Nikhil Kumar (@nikhilkumar-09)
- **Role:** Database & Testing
- **Type:** API testing
- **Suggested branch:** `test/auth-rbac-api-cases`

## Problem description
Auth and role-based access are core security features. There is no recorded manual API test report for Admin vs Product Manager behavior.

## Expected outcome
A documented test-case run covering register/login/me and admin-only endpoint restrictions.

## Acceptance criteria
- [ ] Tests register/login/me/profile/password flows (as available).
- [ ] Tests Admin vs Product Manager access for `/api/admin/**`, `/api/ml/**`, `/api/sources/**`, `/api/system/**`.
- [ ] Records actual status codes/results in `docs/testing/TEST_CASES.md`.
- [ ] Redacts tokens/passwords/secrets from evidence.

## Relevant project files
- `backend/src/main/java/com/feedbackiq/config/SecurityConfig.java`
- `backend/src/main/java/com/feedbackiq/web/AuthController.java`
- `docs/API_DOCUMENTATION.md`
- `docs/testing/TEST_CASES.md`

## Verification notes
Use local running backend. If a case is blocked, mark it blocked with reason.
