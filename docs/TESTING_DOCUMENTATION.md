# FeedbackIQ — Testing Documentation

This document records what was actually tested, how it was tested, and what was
**not** tested. Results below come from a fresh run on **2026-12-04** in the
authoring environment. No test result is reported as passing unless it was
executed.

---

## 1. Test environment

| Item | Value |
| --- | --- |
| OS | Windows 11 (PowerShell 5.1) |
| Java | OpenJDK 17.0.20.1 |
| Node | v24.18.0 / npm 11.10.1 |
| Python | 3.10.11 |
| Backend build | Maven 3.9 (JUnit 5, Surefire 3.2.5) |
| Backend test DB | H2 in-memory, `test` profile |
| ML test runner | pytest |
| Frontend | Vite 5.4.8, ESLint |

The backend was tested with `SPRING_PROFILES_ACTIVE=test`, which uses an
in-memory H2 database and `DEMO_SEED=false` unless a test explicitly seeds.
The ML tests instantiate the FastAPI app with its in-process lifespan.

---

## 2. Automated test suites

### 2.1 Backend — 16 tests, 16 passed

Command (run from `backend/`):

```powershell
java -classpath "C:\apache-maven\boot\plexus-classworlds-2.9.0.jar" `
  "-Dclassworlds.conf=C:\apache-maven\bin\m2.conf" `
  "-Dmaven.home=C:\apache-maven" `
  "-Dmaven.multiModuleProjectDirectory=$PWD" `
  org.codehaus.plexus.classworlds.launcher.Launcher test
```

Result:

```text
Tests run: 16, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

| Test class | Tests | What it verifies |
| --- | --- | --- |
| `LexiconAnalyzerTest` | 4 | Negative authentication complaint classification; positive feedback; feature extraction + categorisation; critical payment issue detection. |
| `FeedbackFileParserTest` | 4 | CSV parsing with detected mapping and row errors; preview mapping + samples; rejection of a file with no text column; rejection of an unsupported file type. |
| `TextSimilarityServiceTest` | 4 | Tokenisation/stopword removal; cosine similarity of identical vectors = 1; nearest similar complaint; recurring-complaint clustering. |
| `DemoSeedIntegrationTest` | 1 | Full `test`-profile boot; role/source seeding; synthetic demo workspace; login as demo and admin; overview, trends, issues, features, anomalies, assistant, ML metrics and admin stats all return success. |
| `FeedbackIqApiIntegrationTest` | 3 | Register → login → create product → add feedback → query list/overview/sources/system → public form post; unauthenticated request gets 401 and a normal user gets 403 on `/api/admin/stats`; login returns a valid JWT for a registered user. |

Per-class timings from the fresh run: `LexiconAnalyzerTest` 0.95 s,
`DemoSeedIntegrationTest` 45.5 s, `FeedbackFileParserTest` 0.10 s,
`TextSimilarityServiceTest` 0.03 s, `FeedbackIqApiIntegrationTest` 15.1 s.
Total suite time ≈ 74 s.

### 2.2 ML service — 5 tests, 5 passed

Command (run from `ml-service/`):

```powershell
python -m pytest -q
```

Result:

```text
5 passed, 2 warnings in 12.65s
```

| Test | What it verifies |
| --- | --- |
| `test_health_reports_model` | `/health` returns `status=ok` and the model name. |
| `test_metrics_are_real_and_well_formed` | `/metrics` exposes accuracy, macro P/R/F1, per-class rows, confusion matrix and a `SYNTHETIC` dataset label. |
| `test_analyze_returns_one_prediction_per_text` | `/analyze` returns exactly one prediction per input with sentiment, confidence (0–1), category and categoryConfidence. |
| `test_analyze_rejects_empty_batch` | Empty `texts` is rejected with HTTP 400. |
| `test_analyze_rejects_blank_text` | A whitespace-only text is rejected with HTTP 400. |

The two warnings are third-party deprecation notices from Starlette
(`python_multipart` and `anyio` aliases); they do not affect results.

### 2.3 Frontend — build and lint passed

Commands (run from `frontend/`):

```powershell
npm run build
npm run lint
```

Results:

- `npm run build`: **success** — 2242 modules transformed, `dist/` produced.
  CSS 37.23 kB (6.92 kB gzip); JS 838.24 kB (234.38 kB gzip).
- `npm run lint`: **success** — `eslint src --ext js,jsx --max-warnings 0`
  produced no errors or warnings.

The only build message is Vite's advisory that a single JS chunk exceeds
500 kB. This is a performance suggestion, not a failure. Code-splitting with
`manualChunks` is listed as a future improvement.

### 2.4 What the automated tests do **not** cover

- Gemini and Vertex AI HTTP calls (no credentials).
- BigQuery streaming and Pub/Sub publishing (no Google Cloud project).
- MySQL-specific DDL execution and dialect behaviour (no MySQL server).
- Docker Compose startup and cross-container networking (no Docker daemon).
- Browser-level UI automation (no Playwright/Cypress suite).
- Load, soak and concurrency testing.

These gaps are stated rather than papered over. Manual checks below cover the
core application behaviour on H2.

---

## 3. Manual end-to-end verification (local, H2 `dev` profile)

These checks were performed against the running backend (`:8080`) and ML service
(`:8000`) using real HTTP requests. Counts are from the run and reflect the
seeded demo workspace at that point.

### 3.1 Authentication and RBAC

| Check | Result |
| --- | --- |
| Login as `admin@feedbackiq.local` | `200`, JWT returned |
| Login as `demo@feedbackiq.local` | `200`, JWT returned |
| Demo user → `GET /api/admin/stats` | `403 FORBIDDEN` |
| Admin → `GET /api/admin/stats` | `200`, `totalUsers=2` |
| Admin → `GET /api/admin/audit-logs` | `200`, audit entries present (e.g. `LOGIN`) |

### 3.2 Demo workspace and analytics

| Check | Result |
| --- | --- |
| `GET /api/products/all` | 1 product: `Nimbus Notes (Demo)`, `demoData=true` |
| `GET /api/products/1/analytics/overview` | 56 total, 28 negative, 13 positive (seeded window) |
| `GET /api/products/1/issues` | 16 issue groups |
| `GET /api/products/1/features` | 12 feature requests |
| `GET /api/products/1/analytics/anomalies` | 5 anomalies with evidence |
| `GET /api/sources` | 10 built-in sources |
| `GET /api/products/1/ingest/jobs` | 1 ingestion job |
| Feedback analysis rows | 56, all `LOCAL_ML` |
| `POST /api/products/1/assistant` | `200`, `LOCAL_GROUNDED`, grounded facts + evidence |

### 3.3 Batch analysis

Request:

```json
{ "scope": "PENDING", "provider": "auto", "batchSize": 8 }
```

Result: job status `COMPLETED`, **21 processed, 0 failed**, all remaining
feedback moved to `ANALYZED`. After the run, the workspace had **77 feedback
items, all analysed** with `LOCAL_ML`. This demonstrates the batch pipeline,
per-batch persistence, provider resolution and job tracking.

### 3.4 File import

Using `sample-data/feedback-sample.csv`:

| Step | Result |
| --- | --- |
| `POST /api/ingest/preview` | Detected all 6 columns: `text`, `author`, `email`, `rating`, `date`, `external_id` |
| `POST /api/products/1/ingest/file?sourceType=CSV_UPLOAD` | `COMPLETED`, 20 of 20 rows imported, 0 duplicates, 0 failures |
| Import job detail | Counters and row errors (none) returned correctly |

### 3.5 Public feedback form

| Step | Result |
| --- | --- |
| `GET /api/public/products/{publicKey}` | `200`, `webFormEnabled=true` |
| `POST /api/public/products/{publicKey}/feedback` | `201`, "Thank you…" |
| `GET /api/products/1/analytics/overview` | Total incremented, confirming persistence |

### 3.6 ML service live check

| Step | Result |
| --- | --- |
| `GET :8000/health` | `status=ok`, `model=tfidf-logistic-regression` |
| `GET :8000/metrics` | accuracy `0.6098`, macro F1 `0.5958`, `datasetType=SYNTHETIC` |
| `POST :8000/analyze` | Real predictions for sample texts |
| `GET :8080/api/ml/status` | `reachable=true`, model reported |

---

## 4. Test-to-requirement traceability

| Requirement area | Automated | Manual |
| --- | --- | --- |
| Auth, JWT, RBAC | ✅ integration tests | ✅ admin/demo 403 check |
| Product CRUD and ownership | ✅ integration | ✅ product list |
| File ingestion + validation | ✅ parser tests | ✅ 20/20 import |
| Public feedback | ✅ integration | ✅ live public form |
| Deduplication | — | ✅ Import reported 0 duplicates; hash check exercised during ingest |
| Analysis providers | ✅ lexicon tests | ✅ 77 `LOCAL_ML` analyses |
| Batch analysis + jobs | — | ✅ 21 processed, 0 failed |
| Issues / features / anomalies | ✅ seeded integration | ✅ counts + responses |
| Grounded assistant | ✅ seeded integration | ✅ live response |
| ML metrics | ✅ pytest | ✅ live `/metrics` |
| Frontend build/lint | ✅ | — |
| MySQL / Docker / cloud | ❌ not executed | ❌ not executed |

---

## 5. How to reproduce the checks

### 5.1 Backend tests

```powershell
cd backend
java -classpath "C:\apache-maven\boot\plexus-classworlds-2.9.0.jar" `
  "-Dclassworlds.conf=C:\apache-maven\bin\m2.conf" `
  "-Dmaven.home=C:\apache-maven" `
  "-Dmaven.multiModuleProjectDirectory=$PWD" `
  org.codehaus.plexus.classworlds.launcher.Launcher test
```

If `mvn` works on your machine, `mvn test` is equivalent.

### 5.2 ML tests

```powershell
cd ml-service
pip install -r requirements.txt
python -m pytest -q
```

### 5.3 Frontend

```powershell
cd frontend
npm install
npm run lint
npm run build
```

### 5.4 Full manual smoke

1. Start the ML service: `python -m uvicorn app.main:app --port 8000` from
   `ml-service/`.
2. Start the backend: `java -jar target/feedbackiq-backend-1.0.0.jar` from
   `backend/` (dev profile is default).
3. Start the frontend: `npm run dev` from `frontend/`.
4. Log in with `admin@feedbackiq.local` / `Admin@12345`.
5. Walk through Dashboard → Products → Import → Analysis → Issues → Features →
   Analytics → Assistant → ML Evaluation → Admin.

---

## 6. Unexecuted / credential-dependent paths

The following were implemented but could **not** be executed in the authoring
environment. They are recorded here as unverified:

| Path | Reason | What was verified instead |
| --- | --- | --- |
| Gemini live calls | No `GEMINI_API_KEY` | Adapter compiles; routing falls back correctly; parsing covered by code review and unit-level logic |
| Vertex AI live calls | No Google Cloud project/credentials | Adapter compiles; `AUTO` skips to local when unconfigured |
| BigQuery export | No project/credentials | Local NDJSON fallback path and DTO shape implemented |
| Pub/Sub publishing | No topic/subscription | Local Spring event path verified; publish failure falls back locally |
| MySQL schema | No MySQL server running | H2 MySQL-mode schema auto-created; canonical DDL written |
| Docker Compose | Docker daemon not running | Dockerfiles and Compose file written; native stack verified |
| Browser automation | No E2E framework installed | Manual UI walkthrough on the dev server |

These are stated as limitations in `PROJECT_REPORT.md` and `README.md`. The
project does not claim they were runtime-verified.

---

## 7. Known test gaps and recommendations

1. **Add provider contract tests.** Mock the Gemini/Vertex HTTP layer and assert
   schema parsing, retry and failure persistence without real credentials.
2. **Add a MySQL Testcontainers profile.** This would exercise the canonical SQL
   scripts and dialect differences automatically.
3. **Add frontend E2E tests.** A small Playwright suite covering login, import,
   analysis and public form would protect the most important flows.
4. **Add concurrency tests.** Exercise two analysis jobs and overlapping imports
   to validate executor and transaction behaviour.
5. **Add performance baselines.** Measure overview/trends latency on a synthetic
   10k-item dataset to document scaling limits.
6. **Increase the ML dataset.** The current ~135-example synthetic set is enough
   to demonstrate the pipeline but too small for meaningful generalisation; a
   larger, licensed dataset with a proper train/validation/test split would make
   the metrics informative.
