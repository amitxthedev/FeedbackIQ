# ML-01: ML Service Setup and Smoke Test

- **Assigned team member:** Aryan Kumar Singh (@aryan-dev1)
- **Role:** ML Service & Documentation
- **Type:** Testing / documentation
- **Suggested branch:** `test/ml-service-smoke`

## Problem description
The ML service is part of the main workflow but there is no fresh, recorded smoke-test report for local setup and basic endpoints.

## Expected outcome
A reproducible smoke-test note for ML service startup and health/prediction checks.

## Acceptance criteria
- [ ] Documents setup commands used (venv/install/run).
- [ ] Verifies `/health` response.
- [ ] Verifies one prediction request/response (redact nothing sensitive; avoid secrets).
- [ ] Records environment and actual result.

## Relevant project files
- `ml-service/requirements.txt`
- `ml-service/app/main.py`
- `README.md`
- `docs/ml/ML_ARCHITECTURE.md`

## Verification notes
If prediction endpoint requires specific payload, document the exact payload used.
