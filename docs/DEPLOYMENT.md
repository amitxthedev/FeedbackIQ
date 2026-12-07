# FeedbackIQ Deployment Guide

## Status
This guide describes a practical, low-cost deployment for the current verified architecture.
It does **not** require Google Cloud billing, Vertex AI, or BigQuery.

## Architecture (production target)
- Frontend: static React/Vite build served by Nginx (or any static host)
- Backend: Spring Boot (Java 17) jar/container
- ML/Analytics service: FastAPI (Python) service (model inference + DuckDB analytics sync)
- Database: MySQL 8 (primary source of truth)
- Analytics store: DuckDB file on persistent disk (derived, rebuildable from MySQL)

## Required services
| Service | Purpose | Required |
|---|---|---|
| MySQL 8 | Primary transactional data | Yes |
| Backend (8080) | API/auth/business logic | Yes |
| ML service (8000) | Local ML inference + DuckDB sync/analytics | Yes |
| Frontend (static) | UI | Yes |
| RabbitMQ | Durable broker for target event architecture | Optional/blocked in current env |

## Environment profiles
- `dev` / `test`: local development/testing (H2/tests as configured by project)
- `mysql`: production-like runtime with MySQL primary DB (verified)

Set `SPRING_PROFILES_ACTIVE=mysql` for real deployments.

## Secrets / configuration
Provide via environment variables or a secret manager (never commit secrets):
- `JWT_SECRET` (strong random, >= 32 chars; rotate for production)
- `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`
- `GEMINI_API_KEY` (optional; only for real Gemini analysis)
- `GEMINI_MODEL=gemini-3.5-flash-lite` (verified)
- `APP_CORS_ALLOWED_ORIGINS` (set to real frontend origin)
- `FEEDBACKIQ_DUCKDB_PATH` (persistent path)
- `FEEDBACKIQ_DUCKDB_AUTO_SYNC=true`
- `FEEDBACKIQ_DUCKDB_SYNC_INTERVAL_SECONDS=30`

## Deployment steps (minimal)
1. Provision MySQL 8 with persistent storage; create DB/user with least privilege.
2. Configure env vars/secrets (no defaults in production).
3. Start backend with `SPRING_PROFILES_ACTIVE=mysql`.
4. Start ML service with access to MySQL (read) and a persistent DuckDB path.
5. Build frontend (`npm run build`) and serve `frontend/dist` behind HTTPS.
6. Configure reverse proxy:
   - `/api/*` -> backend:8080
   - `/actuator/health` -> backend:8080 (or internal)
   - ML service should remain internal (not public) unless explicitly required.
7. Run health checks and E2E smoke test.

## Health checks
- Backend: `GET /actuator/health` (expect `UP`)
- ML: `GET /health` and `GET /duckdb/sync/status`

## Persistence & backups
- MySQL: regular logical backups (`mysqldump`) + persistent volume; test restore.
- DuckDB: file is derived; can be rebuilt by running sync from MySQL. Back up optional.
- Logs: persist application logs; monitor errors/rate-limit events.

## Restart behavior
- Backend/ML should run under a supervisor (systemd, Docker restart policy, or service manager).
- After restart: MySQL data persists; DuckDB re-syncs incrementally from checkpoint.

## Security notes
- Do not expose MySQL publicly.
- Use HTTPS.
- Set strong `JWT_SECRET` and rotate credentials.
- Keep Gemini key server-side only.
- Public feedback endpoints are rate-limited in-app (single-node); use gateway/WAF limits in production.

## Resource requirements (observed/estimated)
- Backend: Java 17, ~512MB+ RAM recommended
- ML service: Python 3.10+, ~256MB+ RAM (model is small scikit-learn baseline)
- MySQL: 1GB+ RAM recommended for small deployments
- Disk: MySQL data + DuckDB file + logs (small for early-stage usage)

## Known limitations
- RabbitMQ durable broker processing is BLOCKED in current authoring environment (not required for MySQL/DuckDB/Gemini core path).
- Real-time dashboard uses polling / refresh patterns; SSE push is not fully implemented.
- DuckDB auto-sync is polling-based (configurable interval), not CDC.
