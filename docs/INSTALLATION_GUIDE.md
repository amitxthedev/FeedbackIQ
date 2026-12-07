# FeedbackIQ — Installation Guide

This guide covers three ways to run FeedbackIQ:

1. **Local development** (recommended for a demo/viva) — H2 file database, no
   Docker, no cloud credentials.
2. **Local with MySQL** — production-style database on your machine.
3. **Docker Compose** — MySQL + ML + backend + frontend in containers.

The application is designed so option 1 works with **zero external services**.

---

## 1. Prerequisites

| Tool | Minimum | Check |
| --- | --- | --- |
| Java JDK | 17 | `java -version` |
| Maven | 3.8+ | `mvn -version` |
| Node.js + npm | 18+ | `node -v`, `npm -v` |
| Python | 3.10+ | `python --version` |
| MySQL | 8.0+ | Only for the MySQL profile |
| Docker + Compose | recent | Only for the Docker option |

Optional:

- A Google AI Studio API key for Gemini.
- A Google Cloud project with Vertex AI / BigQuery / Pub/Sub enabled.

You do **not** need any of the optional services to complete the core demo.

---

## 2. Get the project

```bash
cd FeedbackIQ
```

Create a `.env` file from the example (optional for the dev profile):

```bash
# Windows PowerShell
Copy-Item .env.example .env
# macOS / Linux
cp .env.example .env
```

The backend reads environment variables; the frontend reads
`VITE_API_BASE_URL` at build time. Every value has a working default.

The repository-root `.env` is the **single source of configuration** for the
native stack: Spring Boot imports it automatically via `spring.config.import`,
and Vite reads it via `envDir: '..'`. The backend port in `.env` (`SERVER_PORT`)
also drives the Vite dev proxy, so you do not need to edit two files.

---

## 3. Option A — Local development (no Docker, no cloud)

### 3.0 Recommended one-command start

From the repository root:

```powershell
Copy-Item .env.example .env      # first time only
scripts\start-local.ps1
```

`start-local.ps1`:

- loads the root `.env`,
- prefers a working Python interpreter and the already-built backend jar
  (falling back to Maven when needed),
- starts the ML service, backend and Vite frontend as detached processes,
- waits for health checks and writes PID files under `.run/`,
- logs to `logs/<service>.out.log` and `logs/<service>.err.log`.

Stop everything with:

```powershell
scripts\stop-local.ps1
```

Docker is not used. The manual steps below are equivalent if you prefer separate
terminals.

### 3.1 Start the ML service (optional but recommended)

```bash
cd ml-service
python -m venv .venv
```

Activate the virtual environment:

```powershell
# Windows PowerShell
.\.venv\Scripts\Activate.ps1
```

```bash
# macOS / Linux
source .venv/bin/activate
```

Install and run:

```bash
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

On first start the service trains TF-IDF + Logistic Regression models from the
synthetic dataset and writes artifacts to `ml-service/models/`. Verify:

```bash
curl http://localhost:8000/health
# {"status":"ok","model":"tfidf-logistic-regression",...}
```

If you skip this step, the backend still works and labels analyses
`RULE_BASELINE`.

### 3.2 Start the backend

```bash
cd backend
mvn spring-boot:run
```

If Maven is not installed, build and run the jar:

```bash
mvn -DskipTests package
java -jar target/feedbackiq-backend-1.0.0.jar
```

On Windows, if `mvn` fails because `MAVEN_HOME` points at `bin`, invoke the
classworlds launcher directly:

```powershell
java -classpath "C:\apache-maven\boot\plexus-classworlds-2.9.0.jar" `
  "-Dclassworlds.conf=C:\apache-maven\bin\m2.conf" `
  "-Dmaven.home=C:\apache-maven" `
  "-Dmaven.multiModuleProjectDirectory=$PWD" `
  org.codehaus.plexus.classworlds.launcher.Launcher spring-boot:run
```

What the `dev` profile does:

- Uses H2 at `backend/data/feedbackiq` in MySQL compatibility mode.
- Creates/updates the schema automatically (`ddl-auto=update`).
- Seeds two roles and ten feedback sources.
- Seeds a synthetic demo workspace when `DEMO_SEED=true` (default).
- Starts on `http://localhost:8080`.

Verify:

```bash
curl http://localhost:8080/actuator/health
```

Swagger UI: `http://localhost:8080/swagger-ui.html`

### 3.3 Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` to
`http://localhost:8080`.

### 3.4 Create your real account (default configuration)

The submitted `.env` sets `DEMO_SEED=false`, so the database starts empty: no
demo product, no synthetic feedback and no demo users. Open
`http://localhost:5173/register` and create your own account with your name,
email and password. Registration assigns the `PRODUCT_MANAGER` role; create your
first product from the UI.

If you need the platform-admin panel, promote the first account to `ADMIN` after
registration. With the backend running, use the H2 shell from the `backend`
directory:

```powershell
$h2="$env:USERPROFILE\.m2\repository\com\h2database\h2\2.2.224\h2-2.2.224.jar"
$url='jdbc:h2:file:./data/feedbackiq;MODE=MySQL;DATABASE_TO_LOWER=TRUE;CASE_INSENSITIVE_IDENTIFIERS=TRUE;AUTO_SERVER=TRUE'
java -cp $h2 org.h2.tools.Shell -url $url -user sa -sql "INSERT INTO user_roles (user_id, role_id) SELECT u.id, r.id FROM users u, roles r WHERE u.email='you@example.com' AND r.name='ADMIN' AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id=u.id AND ur.role_id=r.id);"
```

Replace `you@example.com` with the registered email. You may hold both
`PRODUCT_MANAGER` and `ADMIN`.

**Optional demo workspace.** To explore the synthetic example instead, set
`DEMO_SEED=true` in the root `.env`, delete `backend/data`, and restart the
backend. The demo accounts are then:

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@feedbackiq.local` | `Admin@12345` |
| Product manager | `demo@feedbackiq.local` | `Demo@12345` |

These are development credentials. Change them in any real deployment.

### 3.5 Reset the local database

Stop the backend, then delete the H2 files:

```powershell
Remove-Item -Recurse -Force backend\data
```

Restart the backend to reseed. On macOS/Linux: `rm -rf backend/data`.

---

## 4. Option B — Local with MySQL

### 4.1 Create the database and user

Connect as an administrator:

```sql
CREATE DATABASE feedbackiq CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'feedbackiq'@'localhost' IDENTIFIED BY 'feedbackiq';
GRANT ALL PRIVILEGES ON feedbackiq.* TO 'feedbackiq'@'localhost';
FLUSH PRIVILEGES;
```

### 4.2 Load the schema (recommended)

```bash
mysql -u feedbackiq -p feedbackiq < database/01_schema.sql
mysql -u feedbackiq -p feedbackiq < database/02_indexes.sql
mysql -u feedbackiq -p feedbackiq < database/03_seed.sql
```

`03_seed.sql` inserts the built-in roles and the ten feedback sources. The
backend also seeds these idempotently, so running it twice is safe.

Alternatively, let Hibernate create the schema with `ddl-auto=update`.

### 4.3 Configure and run

Set the environment (or put it in `.env`):

```bash
SPRING_PROFILES_ACTIVE=mysql
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_DATABASE=feedbackiq
MYSQL_USER=feedbackiq
MYSQL_PASSWORD=feedbackiq
DEMO_SEED=false
JWT_SECRET=replace-with-a-long-random-secret
```

Then run the backend and frontend as in sections 3.2 and 3.3.

> The MySQL path was implemented and the DDL was written, but a MySQL server was
> not available in the authoring environment, so the MySQL profile itself was
> **not executed end-to-end**. See `TESTING_DOCUMENTATION.md`.

---

## 5. Option C — Docker Compose

> Docker was not running in the authoring environment. The files below are
> provided and reviewed for consistency, but the stack was not launched here.

### 5.1 Build and start

```bash
docker compose up --build
```

Services and ports:

| Service | URL / port | Notes |
| --- | --- | --- |
| `frontend` | `http://localhost:5173` | nginx serving the built SPA |
| `backend` | `http://localhost:8080` | Spring Boot, MySQL profile |
| `ml-service` | `http://localhost:8000` | FastAPI baseline |
| `mysql` | `localhost:3306` | MySQL 8.4, initialised from `database/` |

Startup order is enforced with health checks: the backend waits for MySQL and
the ML service to be healthy. Data persists in the `mysql-data` volume.

### 5.2 Override secrets

Copy `.env.example` to `.env` and change at least:

```bash
JWT_SECRET=...
MYSQL_ROOT_PASSWORD=...
MYSQL_PASSWORD=...
ADMIN_PASSWORD=...
GEMINI_API_KEY=...        # optional
```

### 5.3 Stop and clean

```bash
docker compose down            # stop, keep data
docker compose down -v         # stop, delete the MySQL volume
```

---

## 6. Configuration reference

All variables are documented in `.env.example`. The most important:

### Application

| Variable | Default | Meaning |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | `dev` | `dev` or `mysql`. |
| `SERVER_PORT` | `8080` | Backend port. |
| `PUBLIC_BASE_URL` | `http://localhost:5173` | Base URL used to build public form links. |
| `CORS_ALLOWED_ORIGINS` | localhost origins | Comma-separated allowed origins. |

### Security

| Variable | Default | Meaning |
| --- | --- | --- |
| `JWT_SECRET` | dev value | **Replace** with ≥32 random characters. |
| `JWT_EXPIRATION_MS` | `86400000` | Token lifetime (24 h). |

### Demo data

| Variable | Default | Meaning |
| --- | --- | --- |
| `DEMO_SEED` | `true` (dev) | Seed the synthetic workspace. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | dev credentials | Seeded admin. |
| `DEMO_USER_EMAIL` / `DEMO_USER_PASSWORD` | dev credentials | Seeded product manager. |

### AI

| Variable | Default | Meaning |
| --- | --- | --- |
| `AI_PROVIDER` | `auto` | `auto`, `gemini`, `vertex`, `local_ml`. |
| `AI_BATCH_SIZE` | `8` | Items per provider call. |
| `AI_MAX_BATCH_SIZE` | `20` | Upper bound accepted from a request. |
| `AI_REQUESTS_PER_MINUTE` | `12` | LLM throttle. |
| `GEMINI_API_KEY` | empty | Enables Gemini. |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Gemini model id. |
| `VERTEX_PROJECT_ID` | empty | Enables Vertex AI. |
| `VERTEX_LOCATION` | `us-central1` | Vertex region. |
| `VERTEX_MODEL` | `gemini-2.0-flash-001` | Vertex model id. |
| `GOOGLE_APPLICATION_CREDENTIALS` | empty | Service-account JSON path (or ADC). |
| `LOCAL_ML_ENABLED` | `true` | Use the Python service when reachable. |
| `LOCAL_ML_URL` | `http://localhost:8000` | ML service base URL. |
| `LOCAL_ML_TIMEOUT_MS` | `4000` | ML health/analysis timeout. |

### BigQuery and Pub/Sub

| Variable | Default | Meaning |
| --- | --- | --- |
| `BIGQUERY_ENABLED` | `false` | Stream exports when true; local NDJSON otherwise. |
| `BIGQUERY_PROJECT_ID` | empty | Target project. |
| `BIGQUERY_DATASET` | `feedbackiq_analytics` | Target dataset. |
| `BIGQUERY_LOCAL_EXPORT_DIR` | `./data/bigquery` | NDJSON output directory. |
| `PUBSUB_ENABLED` | `false` | Enable Pub/Sub publishing. |
| `PUBSUB_MODE` | `local` | `local` or `google`. |
| `PUBSUB_PROJECT_ID` | empty | Pub/Sub project. |
| `PUBSUB_TOPIC` / `PUBSUB_SUBSCRIPTION` | `feedback-ingestion` / `feedback-ingestion-worker` | Topic and subscription names. |

### Frontend

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | API prefix; proxied by Vite/nginx. |

---

## 7. Enabling Gemini / Vertex AI

1. Obtain a Gemini API key from Google AI Studio, or configure a Google Cloud
   project with the Vertex AI API enabled.
2. Set `GEMINI_API_KEY` (or `VERTEX_PROJECT_ID` plus credentials).
3. Set `AI_PROVIDER=auto` (or force `gemini` / `vertex`).
4. Restart the backend.
5. Open **Settings → System status** and confirm the provider is reported as
   configured.
6. Run **AI Analysis** on a product. The stored provider on each result should
   read `GEMINI` or `VERTEX_AI`.

If the call fails, the analysis is recorded as failed; it is not silently
replaced.

---

## 8. Enabling BigQuery / Pub/Sub (optional)

### BigQuery

```bash
BIGQUERY_ENABLED=true
BIGQUERY_PROJECT_ID=your-project
BIGQUERY_DATASET=feedbackiq_analytics
BIGQUERY_CREDENTIALS_PATH=C:\path\to\service-account.json
```

Use **System → BigQuery sync** or `POST /api/system/bigquery/sync?productId=1`.
With `BIGQUERY_ENABLED=false`, the same button writes NDJSON to
`backend/data/bigquery/` and reports `LOCAL_NDJSON_EXPORT`.

### Pub/Sub

```bash
PUBSUB_ENABLED=true
PUBSUB_MODE=google
PUBSUB_PROJECT_ID=your-project
PUBSUB_TOPIC=feedback-ingestion
PUBSUB_SUBSCRIPTION=feedback-ingestion-worker
```

If publishing fails, the event is processed locally so feedback is never
dropped.

---

## 9. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Frontend shows network errors | Backend not running | Start the backend on `:8080`; confirm `/actuator/health`. |
| `401` on every call | Missing/expired JWT | Log in again; clear `localStorage`. |
| `403` on `/api/admin` | User lacks `ADMIN` | Log in as the admin account. |
| Analyses show `RULE_BASELINE` | ML service not reachable | Start `uvicorn` on `:8000`; check `LOCAL_ML_URL`. |
| ML service fails to start | Missing dependencies | `pip install -r requirements.txt`; use Python 3.10+. |
| Port already in use | Another process | Change `SERVER_PORT` / Vite port / `ML_PORT`. |
| H2 "database is locked" | Two backend instances | Stop the other instance; H2 file allows one server. |
| `mvn` fails with classworlds error | `MAVEN_HOME` misconfigured | Use the direct launcher command in §3.2. |
| MySQL connection refused | Server not running / wrong host | Start MySQL; check `MYSQL_*` values. |
| Docker build can't reach network | Offline / proxy | Configure Docker proxy or build images individually. |
| Build warning about 838 kB chunk | Single-bundle Vite build | Advisory only; add `manualChunks` if desired. |

---

## 10. Production checklist

- [ ] Replace `JWT_SECRET` with a long random value.
- [ ] Change all seeded passwords or set `DEMO_SEED=false`.
- [ ] Use the `mysql` profile with a dedicated database user.
- [ ] Restrict `CORS_ALLOWED_ORIGINS` to your real frontend origin.
- [ ] Put the API behind HTTPS (reverse proxy / load balancer).
- [ ] Set `PUBLIC_BASE_URL` to the public frontend URL.
- [ ] Store cloud credentials in a secret manager, not in `.env`.
- [ ] Set `ddl-auto=validate` and manage schema with migrations.
- [ ] Monitor logs and the audit table.
- [ ] Configure backups for MySQL / BigQuery.

---

## 11. Verifying the installation

| Check | Expected |
| --- | --- |
| `GET /actuator/health` | `{"status":"UP"}` |
| `GET :8000/health` | `{"status":"ok","model":"tfidf-logistic-regression"}` |
| Login as admin | `200` with a JWT |
| Dashboard | Seeded demo KPIs load |
| `GET /api/ml/metrics` | accuracy `0.6098`, dataset `SYNTHETIC` |
| `POST /api/products/1/analysis` | Job `QUEUED` → `COMPLETED` |
| Public form URL | Loads for an enabled product |

For a full verification record see `TESTING_DOCUMENTATION.md`.
