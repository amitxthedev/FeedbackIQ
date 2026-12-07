# FeedbackIQ — Deployment Guide

**Date:** 2026-12-06
**Audience:** operator deploying FeedbackIQ for a demo or a single-node production pilot.
**Status:** the stack runs locally (dev/MySQL profiles verified). Docker Compose files are complete but were **not executed** in this audit; follow the checklist and run the smoke tests after `up`.

Related: [`FINAL_PROJECT_AUDIT.md`](FINAL_PROJECT_AUDIT.md) · [`TEST_RESULTS.md`](TEST_RESULTS.md) · [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md) · [`REMAINING_WORK.md`](REMAINING_WORK.md)

---

## 1. Architecture and ports

```
Browser
  │ HTTPS (reverse proxy / TLS)
  ▼
Frontend  ── nginx: serves React build, proxies /api/ → backend:8080   (host 5173 in compose)
  │
  ▼
Backend (Spring Boot, profile mysql) ──────────────► MySQL 8 (3306)
  │         │
  │         ├──► ML service (FastAPI, 8000) ──► models/, DuckDB (data/)
  │         ├──► Gemini / Vertex AI (optional, outbound)
  │         ├──► BigQuery / Pub/Sub (optional, outbound)
  │         └──► SSE stream (/api/events/stream)
  ▼
Client (JWT bearer)
```

| Service | Default host port | Internal | Notes |
| --- | --- | ---: | --- |
| frontend | 5173 | 80 | nginx; SPA + `/api` proxy |
| backend | 8080 | 8080 | Spring Boot; actuator `health,info` |
| ml-service | 8000 | 8000 | FastAPI; keep private in production |
| mysql | 3306 | 3306 | MySQL 8.4; keep private |

---

## 2. Prerequisites

| Tool | Version used / recommended |
| --- | --- |
| Java | 17 (backend targets 17) |
| Node.js | 20 (Dockerfile `node:20-alpine`) |
| Python | 3.11 (ML Dockerfile); local venv may be 3.10–3.11 |
| MySQL | 8.0 / 8.4 |
| Docker + Compose | Optional, only for container deployment |
| Maven | 3.9 (or use the Docker build) |

No cloud account is required for local operation: `AI_PROVIDER=local_ml` and optional BigQuery/Pub/Sub default to local fallbacks.

---

## 3. Configuration

The backend auto-imports a repo-root `.env` (`optional:file:./.env` and `../.env`). Copy `.env.example` → `.env` and edit.

```powershell
Copy-Item .env.example .env
```

### 3.1 Required for any non-trivial deployment

| Variable | Purpose | Example / rule |
| --- | --- | --- |
| `JWT_SECRET` | Signs JWTs | ≥ 32 random bytes; **never** the placeholder |
| `SPRING_PROFILES_ACTIVE` | Datasource | `dev` (H2) or `mysql` |
| `MYSQL_HOST/PORT/DATABASE/USER/PASSWORD` | MySQL connection | Use a dedicated app user |
| `CORS_ALLOWED_ORIGINS` | Browser origin(s) | Exact scheme+host, comma-separated |
| `PUBLIC_BASE_URL` | Links in responses/public forms | e.g. `https://feedback.example.com` |
| `DEMO_SEED` | Seeds demo accounts/workspace | `false` in production |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Seed admin (only if seeding) | Strong, unique |
| `LOCAL_ML_URL` | Backend → ML | `http://ml-service:8000` in compose |
| `LOCAL_ML_API_KEY` | Shared ML secret | **Set it**; must match ML service |

### 3.2 Optional / feature flags

| Variable | Default | Effect |
| --- | --- | --- |
| `AI_PROVIDER` | `local_ml` | `gemini`, `vertex`, `local_ml`, `auto`, `rule_baseline` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | empty / `gemini-2.0-flash` | Gemini inference |
| `VERTEX_PROJECT_ID`, `VERTEX_LOCATION`, `GOOGLE_APPLICATION_CREDENTIALS` | empty | Vertex AI |
| `BIGQUERY_ENABLED` + `BIGQUERY_*` | `false` | BigQuery export (local NDJSON when off) |
| `PUBSUB_ENABLED`, `PUBSUB_MODE` + `PUBSUB_*` | `false` / `local` | Pub/Sub transport (in-process bus when local) |
| `ML_RETRAIN_ENABLED`, `ML_RETRAIN_THRESHOLD` | `true` / `200` | Automatic champion–challenger retraining |
| `ML_EXTERNAL_*` | committed defaults | External dataset provenance/paths |
| `FEEDBACKIQ_ML_API_KEY` | empty | ML service-side key (maps from `LOCAL_ML_API_KEY` in compose) |
| `FEEDBACKIQ_CFPB_SOURCE_DIR` | `ml-service/data` | Confines CFPB import paths |
| `FEEDBACKIQ_DUCKDB_PATH` | `ml-service/data/feedbackiq.duckdb` | Analytics store location |
| `SERVER_PORT`, `FRONTEND_PORT`, `ML_PORT`, `MYSQL_PORT` | 8080/5173/8000/3306 | Compose host ports |

### 3.3 Generate strong secrets

```powershell
# 48-byte random secret (PowerShell)
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

Use the output for `JWT_SECRET`. Generate a **separate** random value for `LOCAL_ML_API_KEY`.

> `JwtService` refuses to start if `JWT_SECRET` is shorter than 32 bytes and logs a warning if it is the published development placeholder. Treat the warning as a release blocker.

---

## 4. Database

### 4.1 MySQL (recommended)

1. Create database and user (adjust names/passwords):

```sql
CREATE DATABASE feedbackiq CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'feedbackiq'@'%' IDENTIFIED BY '<strong-password>';
GRANT ALL PRIVILEGES ON feedbackiq.* TO 'feedbackiq'@'%';
FLUSH PRIVILEGES;
```

2. Apply the canonical schema (idempotent scripts):

```
database/01_schema.sql     -- 14 tables, 17 FKs
database/02_indexes.sql    -- secondary/composite indexes (guarded, re-runnable)
database/03_seed.sql       -- optional reference rows
```

```powershell
mysql -u root -p < database\01_schema.sql
mysql -u root -p < database\02_indexes.sql
# optional: mysql -u root -p < database\03_seed.sql
```

3. Set `SPRING_PROFILES_ACTIVE=mysql`. The `mysql` profile uses `ddl-auto=update` and disables the H2 console and demo seeding.

> The Docker MySQL image runs `database/*.sql` **only on first initialisation** of an empty data volume. If you change the schema later, apply migrations manually or recreate the volume (which deletes data — back up first).

### 4.2 H2 (local/demo only)

`SPRING_PROFILES_ACTIVE=dev` uses a file H2 database at `./data/feedbackiq` with MySQL compatibility mode. No external DB is needed. The H2 console is at `/h2-console` in this profile — **do not expose it**.

---

## 5. Running locally (manual, verified)

Start in this order; each service must be healthy before dependents are useful.

**1) ML service**

```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Health: `GET http://localhost:8000/health` → `status: ok`, `activeVersion`, `eligibleLabels`.

**2) Backend**

```powershell
cd backend
C:\apache-maven\bin\mvn.cmd spring-boot:run
```

Health: `GET http://localhost:8080/actuator/health` → `{"status":"UP"}`.

**3) Frontend**

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`.

> The backend reads `.env` from the repo root automatically; running from `backend/` still finds `../.env`.

---

## 6. Docker Compose

```powershell
Copy-Item .env.example .env
# edit .env: JWT_SECRET, LOCAL_ML_API_KEY, MYSQL_PASSWORD/ROOT, CORS_ALLOWED_ORIGINS, DEMO_SEED
docker compose --env-file .env up --build -d
docker compose ps
```

Compose behaviour:

- `mysql` is initialised with `database/` scripts and a named `mysql-data` volume.
- `backend` waits for `mysql` and `ml-service` health, then starts on profile `mysql`.
- `ml-service` gets `FEEDBACKIQ_ML_API_KEY` from `LOCAL_ML_API_KEY`.
- `frontend` is nginx on host `5173` and proxies `/api/` to the backend.

**Important persistence gap (must fix before a real pilot):** the compose file mounts only `mysql-data`. Retrained model artifacts (`/app/models`) and DuckDB (`/app/data`) live inside the `ml-service` container and are **lost when the container is recreated**. Add named volumes before relying on retraining:

```yaml
# docker-compose.yml (recommended addition)
services:
  ml-service:
    volumes:
      - ml-models:/app/models
      - ml-data:/app/data

volumes:
  mysql-data:
  ml-models:
  ml-data:
```

Ensure `/app/data` exists and is owned by the runtime user in the ML image (`RUN mkdir -p /app/data && chown -R feedbackiq:feedbackiq /app`) so the non-root user can write when the volume is first created. Then verify with `docker compose exec ml-service python -c "import os;print(os.access('/app/data', os.W_OK))"`.

---

## 7. Health checks

| Component | Check | Healthy |
| --- | --- | --- |
| MySQL | `mysqladmin ping` (compose healthcheck) | `mysqld is alive` |
| ML | `GET /health` | HTTP 200, `status: ok` |
| Backend | `GET /actuator/health` | `{"status":"UP"}` |
| Frontend | `GET /` | HTTP 200 (index.html) |
| Auth | `GET /api/products` without token | `401` |
| ML active model | `GET /models/active` | JSON with `sentimentMacroF1`, `testSize` |

Post-deploy smoke script (bash/PowerShell):

```powershell
Invoke-RestMethod http://localhost:8080/actuator/health
Invoke-RestMethod http://localhost:8000/health
try { Invoke-WebRequest http://localhost:8080/api/products } catch { $_.Exception.Response.StatusCode.value__ }  # 401
Invoke-WebRequest http://localhost:5173/
```

---

## 8. Reverse proxy and TLS

Compose serves HTTP on 5173. For any non-local deployment put a TLS terminator (Caddy, Traefik, nginx, or a cloud LB) in front and:

- Terminate TLS; redirect HTTP → HTTPS.
- Proxy `https://<host>/` → frontend:80 and `https://<host>/api/` → backend:8080 (the frontend nginx already proxies `/api`, so a single upstream to the frontend is enough).
- Pass `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`. The backend rate limiter trusts the **last** `X-Forwarded-For` hop, so the proxy must append, not just forward a client-supplied value.
- Add security headers at the proxy: `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`.
- **Do not publish** `3306`, `8000`, or `8080` to the public internet. Bind them to `127.0.0.1` or keep them on a private network; only the frontend/proxy should be reachable.
- Set `CORS_ALLOWED_ORIGINS` and `PUBLIC_BASE_URL` to the real external URL (HTTPS).

---

## 9. ML artifacts, persistence and recovery

| Data | Location | Persist? |
| --- | --- | --- |
| Model registry | `ml-service/models/registry.json` | Yes |
| Versioned models | `ml-service/models/versions/v1…v4/` | Yes |
| Flat compatibility artifacts | `ml-service/models/*.joblib` | Yes |
| External dataset cache | `ml-service/data/external/` | Optional (re-downloadable) |
| DuckDB analytics | `ml-service/data/feedbackiq.duckdb` | Yes if analytics history matters |
| CFPB DuckDB | `ml-service/data/cfpb.duckdb` | Optional |
| Uploads/BigQuery local export | `backend/data/` (if local fallback) | As required |

- Back up `models/` **and** the registry together; a model without its registry entry cannot be selected by version.
- `active_model_paths()` prefers the registry's active version directory and falls back to flat artifacts if missing. Prefer restoring the active version directory; the fallback is a recovery convenience, not a substitute.
- **Rollback:** `POST /models/{version}/rollback` (admin-authenticated via backend `/api/admin/ml/...`) switches the active version. Verify with `GET /models/active`. Keep the previous version directory and registry intact.

---

## 10. Backup and recovery

| Data | Method | Frequency | Restore test |
| --- | --- | --- | --- |
| MySQL | `mysqldump --single-transaction --routines feedbackiq > backup.sql` | Daily + before upgrades | Restore into a scratch DB |
| ML models/registry | Filesystem snapshot/archive of `models/` | After each promotion | Load `/models/active` |
| DuckDB | Snapshot `data/*.duckdb` while ML stopped, or use its export | Daily if used | Open + `/duckdb/health` |
| `.env`/secrets | Secret manager / encrypted vault | On change | Never commit |

MySQL restore:

```powershell
mysql -u root -p feedbackiq < backup.sql
```

Recovery order: MySQL → ML (`models/` restored) → backend → frontend. Then run §7 checks and re-sync DuckDB (`POST /duckdb/sync`) if it was reset.

---

## 11. Logging and monitoring

- Backend logs to stdout with a timestamp/level/thread/logger pattern (`application.yml`); ship to your log platform in containers.
- ML logs to stdout (uvicorn); `PYTHONUNBUFFERED=1` in the image.
- Watch: `401/403/429` spikes (auth/abuse), backend `500`s, ML `/health` failures, retrain status (`/training/status`), DuckDB sync status (`/duckdb/sync/status`), provider errors (`AI_PROVIDER` fallback events).
- Do **not** log feedback bodies, emails, JWTs, or API keys. The error handler logs server-side details but returns generic messages to clients.
- Alert on: backend health down, ML health down, disk usage (models/DuckDB), MySQL connection saturation, repeated failed logins.

---

## 12. Go-live checklist

**Configuration**
- [ ] Unique `JWT_SECRET` ≥ 32 bytes set (startup does not warn).
- [ ] `LOCAL_ML_API_KEY` set and identical on backend + ML.
- [ ] `SPRING_PROFILES_ACTIVE=mysql`; strong DB credentials; DB port private.
- [ ] `DEMO_SEED=false`; default admin/demo passwords not used.
- [ ] `CORS_ALLOWED_ORIGINS` and `PUBLIC_BASE_URL` set to the real HTTPS origin.
- [ ] Cloud flags set intentionally (`AI_PROVIDER`, BigQuery, Pub/Sub); unset means local fallbacks.
- [ ] `.env` excluded from the submission archive / repo.

**Infrastructure**
- [ ] TLS terminated; HTTP→HTTPS redirect.
- [ ] Only 443 (and SSH from trusted IPs) exposed; 3306/8000/8080 private.
- [ ] Persistent volumes for MySQL **and** `ml-service/models` (+ `data` if DuckDB used).
- [ ] Resource limits/restart policies; disk space headroom.
- [ ] Security headers at the proxy.

**Verification**
- [ ] `docker compose up` (or manual start) succeeds; all health checks green.
- [ ] Register/login, create product, import CSV/XLSX, run analysis, view dashboard/issues/features/analytics/assistant.
- [ ] `GET /api/products` without token → 401; non-admin → 403 on `/api/admin/**`.
- [ ] ML `/models/active` shows the expected active version; rollback tested on a staging copy.
- [ ] Backup taken and a restore rehearsed.
- [ ] Re-run `TEST_RESULTS.md` suites (Python, Maven, lint, build, E2E).

**Known blockers if skipped:** published dev JWT secret, open ML port, default credentials, no model volume, exposed DB/ML ports, no backup.

---

## 13. Upgrade / rollback procedure

1. Back up MySQL + `models/` + `.env`.
2. Build new images (`docker compose build`) or deploy new jars/bundles.
3. Apply any DB migration (scripts are idempotent; `ddl-auto=update` handles additive changes).
4. Start ML first, then backend, then frontend.
5. Run §7 health checks + the E2E suite.
6. If unhealthy: redeploy the previous images and restore `models/` if the active model changed; restore the DB only if a migration was destructive.

---

## 14. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Backend won't start: "JWT_SECRET must be at least 32 bytes" | Short/empty secret | Set a ≥32-byte `JWT_SECRET` |
| Analyses show `RULE_BASELINE` | ML unreachable or key mismatch | Check `LOCAL_ML_URL`, ML `/health`, `LOCAL_ML_API_KEY` |
| ML returns 401 to backend | Keys differ | Make backend and ML keys identical |
| 401 on every API call | Expired/absent token | Sign in again; check `JWT_EXPIRATION_MS` |
| CORS error in browser | Origin not allowed | Add exact origin to `CORS_ALLOWED_ORIGINS` |
| `429` repeated | Rate limit | Wait; adjust gateway limits for legitimate load |
| Dashboard empty | `DEMO_SEED=false` and no data | Import feedback or enable seeded demo |
| Retrained model disappears after restart | No model volume | Add `ml-models` volume (see §6) |
| DuckDB health fails | Path/permissions | Check `FEEDBACKIQ_DUCKDB_PATH`, writable `/app/data` |
| MySQL init scripts didn't run | Volume already initialised | Apply scripts manually (do not delete volume without backup) |
| E2E can't find product | Demo data not seeded / different id | Set `FEEDBACKIQ_PRODUCT_ID` / `FEEDBACKIQ_PRODUCT_NAME` |
