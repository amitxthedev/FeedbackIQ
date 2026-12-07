# FeedbackIQ — Target Architecture

**Date:** 2026-12-05
**Source:** Master implementation prompt (real-time AI customer feedback intelligence platform)
**Status:** Design baseline for migration execution.

---

## 1. Target stack overview

| Concern | Target | Status |
| --- | --- | --- |
| Frontend | React + JavaScript + Tailwind + Recharts + existing HTTP client | Existing (preserved) |
| Backend | Java 17 + Spring Boot 3.3.5 + Spring Security + Spring Data JPA | Existing (preserved) |
| Primary database | **MySQL Community Edition** | Existing profile present; runtime setup pending |
| Analytics engine | **DuckDB** | Not implemented (replaces BigQuery sink) |
| Event bus | **RabbitMQ** (Spring AMQP) | Not implemented (replaces Pub/Sub) |
| AI | **Google Gemini** (real API) | Implemented and verified |
| ML | **Python FastAPI + scikit-learn** | Implemented; training data provenance pending |

---

## 2. Target runtime flow

```
Customer feedback submission
        |
        v
Spring Boot REST (auth/validation)
        |
        v
MySQL write (source of truth)
        |
        v
Transactional outbox (MySQL)
        |
        v
RabbitMQ durable exchange / queue / routing key
        |
        v
Consumer (Spring AMQP)
        |
        +----> Gemini (real LLM analysis)
        +----> Python ML (real prediction when trained)
        +----> DuckDB sync (incremental)
        |
        v
Dashboard / analytics read path (DuckDB + MySQL source of truth)
```

---

## 3. Database design (target)

- MySQL remains the transactional source of truth.
- DuckDB is an analytical read store; no conflicting transactional role.
- Preserve existing entities: users, roles, user_roles, products, feedback, feedback_analysis,
  feedback_sources, ingestion_jobs, analysis_jobs, issue_groups, feature_requests, notifications,
  audit_logs, ai_model_runs.
- Add: outbox table; sync cursor/health state.

---

## 4. Event pipeline (target)

- Outbox entity + publisher.
- RabbitMQ durable exchange/queue, routing key, persistent message.
- Consumer: ack, retry policy, DLQ, idempotent processing.
- Failure semantics: feedback write must survive AI/queue failures.

---

## 5. AI design (finalised in this session)

- Provider: Google Gemini (`AiProviderRouter` → `GeminiProvider`).
- Verified model: `gemini-3.5-flash-lite`.
- Structured JSON output via `responseMimeType=application/json` + `responseSchema`.
- Errors: 429/500/503/timeout/auth → recorded, feedback preserved, analysis failed/pending; no fake response.
- Persist: provider, model, mode, latency, token usage (when available), status, failure reason, timestamp.

---

## 6. ML design (final state)

- Python FastAPI + scikit-learn TF-IDF + Logistic Regression.
- Currently synthetic training data; must move to genuine labelled data / real training run.
- Sentiment + category + evaluation metrics; insufficient-data handling.

---

## 7. Analytics design (final state)

- DuckDB analytics sink replacing BigQuery export.
- Incremental sync, genuine SQL analytics, insufficient-data states.

---

## 8. Non-goals / guardrails

- No paid Google Cloud billing required to run the migrated system.
- No dummy data in production execution.
- No simulated AI results.
- No fake analytics or model metrics.
- Failures displayed as failures, not successes.

---

## 9. Open migration decisions

1. RabbitMQ deployment (local Windows: Docker vs native binary) — Docker daemon currently unavailable.
2. DuckDB version/connector from Spring Boot.
3. MySQL credentials / schema initialisation.
4. Live-update transport: WebSocket vs SSE (currently none).
