# Testing Strategy

## Purpose
This document defines how FeedbackIQ should be tested. It is a strategy/checklist, not a record of completed test execution.

## Test Levels

### 1. Backend Unit/Service Tests (JUnit)
Location: `backend/src/test/java/com/feedbackiq/`

Existing tests:
- `ai/LexiconAnalyzerTest.java`
- `service/FeedbackFileParserTest.java`
- `service/TextSimilarityServiceTest.java`
- `seed/DemoSeedIntegrationTest.java`
- `web/FeedbackIqApiIntegrationTest.java`

Run:
```bash
cd backend
mvn test
```

### 2. Frontend Static/Build Checks
Run:
```bash
cd frontend
npm run lint
npm run build
```

### 3. ML Service Tests (pytest)
Location: `ml-service/tests/`

Existing tests:
- `test_api.py`
- `test_external_dataset.py`
- `test_external_training.py`
- `test_retraining.py`

Run:
```bash
cd ml-service
pytest
```

### 4. Manual API Testing
Use Swagger UI (`/swagger-ui.html`) or Postman/curl to validate:
- Auth (register/login/me/profile/password)
- RBAC (Admin vs Product Manager)
- Product/feedback CRUD and import flows
- Analytics and assistant endpoints
- Admin/ML endpoints

### 5. Manual UI/E2E Smoke Testing
Suggested smoke flow:
- Login
- Select/create product
- Upload/import feedback
- Run analysis
- View dashboard/feedback/analytics
- Ask AI question
- Verify admin-only pages are restricted for Product Manager

A Playwright script exists at `scripts/playwright_e2e.py` (requires local services + Playwright Python setup).

## Evidence Rules
- Record actual command output and date/environment when tests are run.
- Do not mark a test as passed unless it was executed.
- For failures, attach logs/screenshots and open a bug issue.
