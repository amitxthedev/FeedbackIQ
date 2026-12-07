# FeedbackIQ — System Architecture

## 1. Architectural style

FeedbackIQ uses a **three-tier, service-oriented architecture**:

1. **Presentation tier** — a React single-page application (Vite build) served
   by nginx in production or the Vite dev server locally.
2. **Application tier** — a Spring Boot REST API implementing authentication,
   business rules, persistence, analytics and AI-provider orchestration.
3. **Data / intelligence tier** — MySQL (or H2), a Python FastAPI ML service,
   and optional Google Cloud services (Gemini, Vertex AI, BigQuery, Pub/Sub).

The backend is stateless with respect to sessions: every request is authenticated
with a signed JWT. The frontend and backend communicate only through a
versioned-by-convention `/api` prefix.

```mermaid
flowchart LR
    subgraph Client
        B[Browser SPA\nReact + Vite]
        PF[Public feedback form]
    end

    subgraph Edge
        N[nginx / Vite proxy]
    end

    subgraph Backend["Spring Boot API"]
        SEC[Security filter chain\nJWT]
        WEB[REST controllers]
        SVC[Domain services]
        AI[AI provider router]
        EV[Spring event bus\nlocal or Pub/Sub]
    end

    subgraph Data
        DB[(MySQL 8 / H2)]
        ML[FastAPI\nscikit-learn]
    end

    subgraph Cloud["Optional Google Cloud"]
        GEM[Gemini API]
        VTX[Vertex AI]
        BQ[(BigQuery)]
        PS[Pub/Sub]
    end

    B --> N --> SEC --> WEB --> SVC --> DB
    PF --> N
    SVC --> AI
    AI --> GEM
    AI --> VTX
    AI --> ML
    SVC --> EV
    EV --> PS
    SVC --> BQ
```

---

## 2. Component catalogue

### 2.1 Frontend (`frontend/`)

| Component | Responsibility |
| --- | --- |
| `src/App.jsx` | Route table, protected/admin routes, layout nesting. |
| `src/context/AuthContext.jsx` | Login/logout, token persistence, current user. |
| `src/context/ProductContext.jsx` | Active product selection, persisted across navigation. |
| `src/context/ToastContext.jsx` | Global success/error notifications. |
| `src/lib/api.js` | Axios instance, JWT header injection, 401 redirect. |
| `src/lib/useAsync.js` | Loading/error/data hook used by pages. |
| `src/components/layout.jsx` | Sidebar, top bar, product switcher, responsive shell. |
| `src/components/ui.jsx` | Cards, buttons, badges, tables, empty states, charts wrappers. |
| `src/pages/*` | 18 required pages, not-found, public form. |

The frontend holds no business logic beyond presentation and form validation.
All authorisation decisions are enforced again by the backend.

### 2.2 Backend (`backend/src/main/java/com/feedbackiq/`)

| Package | Responsibility |
| --- | --- |
| `web` | REST controllers, request validation, HTTP status mapping. |
| `service` | Business logic: ingestion, analysis, analytics, issues, features, assistant, admin, integrations. |
| `repository` | Spring Data JPA repositories and aggregate queries. |
| `domain` | 14 JPA entities and enumerations. |
| `dto` | Immutable request/response records. |
| `ai` | Provider interface and four implementations, prompt/schema support, local ML client, rule baseline. |
| `security` | JWT service and filter, user-details service, current-user resolution. |
| `config` | Security, properties, CORS, async executor, role/source initializers. |
| `event` | Ingestion/analysis events, local publisher, Google Pub/Sub publisher and subscriber. |
| `seed` | Synthetic demo workspace seeder. |
| `exception` | Typed API exceptions and global error handler. |
| `util` | Text normalisation, hashing and truncation helpers. |

### 2.3 ML service (`ml-service/`)

| File | Responsibility |
| --- | --- |
| `app/dataset.py` | ~135 synthetic labelled feedback examples. |
| `app/train.py` | TF-IDF + Logistic Regression training, stratified 70/30 split, metrics and artifacts. |
| `app/main.py` | FastAPI `/health`, `/metrics`, `/analyze`. |
| `models/` | Joblib model artifacts and `metrics.json`. |
| `tests/` | pytest suite for health, metrics and prediction contracts. |

### 2.4 Database and infrastructure

| Asset | Purpose |
| --- | --- |
| `database/01_schema.sql` | Canonical MySQL DDL for 14 tables. |
| `database/02_indexes.sql` | Composite analytics indexes. |
| `database/03_seed.sql` | Roles and source catalogue seed. |
| `docker-compose.yml` | MySQL + ML + backend + frontend stack. |
| `backend/Dockerfile`, `frontend/Dockerfile`, `ml-service/Dockerfile` | Reproducible images. |
| `frontend/nginx.conf` | SPA fallback, API proxy, gzip and asset caching. |

---

## 3. Runtime deployment views

### 3.1 Local development (verified)

```mermaid
flowchart LR
    U[Developer browser\nlocalhost:5173] --> V[Vite dev server]
    V -->|/api proxy| API[Spring Boot\nlocalhost:8080]
    API --> H2[(H2 file\nbackend/data/feedbackiq)]
    API -->|HTTP| ML[FastAPI\nlocalhost:8000]
```

- `SPRING_PROFILES_ACTIVE=dev` (default).
- H2 in MySQL mode, file-backed, auto-created with `ddl-auto=update`.
- No cloud credentials required.
- If the ML service is not running, the backend uses the rule baseline.

### 3.2 MySQL profile

```mermaid
flowchart LR
    API[Spring Boot] -->|JDBC| MY[(MySQL 8)]
    API --> ML[FastAPI]
    API -. optional .-> GEM[Gemini / Vertex]
    API -. optional .-> BQ[BigQuery]
    API -. optional .-> PS[Pub/Sub]
```

Activated with `SPRING_PROFILES_ACTIVE=mysql` and `MYSQL_*` variables. Schema is
created by the SQL scripts and/or Hibernate `ddl-auto=update`.

### 3.3 Docker Compose

```mermaid
flowchart TB
    FE[frontend nginx :5173] --> BE[backend :8080]
    BE --> DB[(mysql :3306)]
    BE --> ML[ml-service :8000]
    DB --- VOL[(mysql-data volume)]
```

Startup ordering is enforced with health checks: MySQL must be healthy before
the backend starts, and the ML service must be healthy before the backend starts.
The frontend proxies `/api/` to `backend:8080` inside the Compose network.

> Docker was not available in the authoring environment, so this stack is
> provided but was not executed end-to-end. The native equivalents were
> verified.

---

## 4. Request flows

### 4.1 Authentication

```mermaid
sequenceDiagram
    participant U as User
    participant SPA as React SPA
    participant API as AuthController
    participant S as AuthService
    participant DB as Database

    U->>SPA: email + password
    SPA->>API: POST /api/auth/login
    API->>S: authenticate
    S->>DB: load user by email
    S->>S: BCrypt.matches
    S->>S: issue JWT (subject, roles, expiry)
    S->>DB: update last_login_at
    S-->>API: AuthResponse(token, user)
    API-->>SPA: 200 JSON
    SPA->>SPA: persist token, load profile
```

All subsequent requests carry `Authorization: Bearer <token>`. The JWT filter
validates the signature and populates the security context. A missing or invalid
token yields `401`; an authenticated user without the required role yields `403`.

### 4.2 File ingestion

```mermaid
sequenceDiagram
    participant U as User
    participant API as IngestionController
    participant P as FeedbackFileParser
    participant I as IngestionService
    participant DB as Database
    participant E as Event bus
    participant A as AnalysisService

    U->>API: POST /api/products/{id}/ingest/file (multipart)
    API->>P: parse CSV/XLSX
    P-->>API: rows + detected mapping
    API->>I: import rows
    I->>DB: create ingestion job
    loop each row
        I->>I: validate, clean, hash
        alt duplicate
            I->>I: increment duplicate count
        else valid
            I->>DB: save feedback (PENDING)
        end
    end
    I->>DB: complete job with counters
    I->>E: FeedbackIngestedEvent per saved row
    E-->>A: AFTER_COMMIT + @Async
    A->>DB: analyse + persist result
    API-->>U: ImportResultDto
```

The ingest transaction commits before analysis begins, so an analysis failure
cannot roll back successfully imported feedback.

### 4.3 Batch analysis

```mermaid
sequenceDiagram
    participant U as User
    participant API as AnalysisController
    participant A as AnalysisService
    participant R as AiProviderRouter
    participant P as Provider
    participant DB as Database

    U->>API: POST /api/products/{id}/analysis {scope, provider, batchSize}
    API->>A: startJob
    A->>R: resolve provider
    A->>DB: create QUEUED job, total items
    A-->>API: job DTO
    A->>A: async runJob
    A->>DB: job RUNNING
    loop batches
        A->>DB: load batch
        A->>P: analyzeBatch(inputs)
        P-->>A: results or exception
        A->>DB: persist each result + analysis history
        A->>DB: update processed/failed counters
        alt LLM and more batches
            A->>A: throttle to configured RPM
        end
    end
    A->>DB: job COMPLETED / PARTIAL / FAILED
```

### 4.4 Public feedback form

1. The user opens `/public/feedback/:publicKey`.
2. The SPA calls `GET /api/public/products/{publicKey}`.
3. If `webFormEnabled` is true, the form is shown; otherwise a closed message is shown.
4. `POST /api/public/products/{publicKey}/feedback` stores the item with the
   `WEB_FORM` source.
5. If the product has automatic analysis enabled, the same post-commit event
   pipeline runs.

The public endpoints are the only unauthenticated API routes that write data.
They are constrained by the random product public key and the web-form flag.

### 4.5 Analytics request

```mermaid
sequenceDiagram
    participant SPA
    participant C as AnalyticsController
    participant S as AnalyticsService
    participant DB as Database

    SPA->>C: GET /analytics/overview?from&to
    C->>S: overview(productId, from, to)
    S->>S: requireProduct (ownership check)
    S->>S: normalise window (default recent 30 days)
    S->>DB: sentiment, category, source, issue and feature aggregates
    S->>DB: daily time points for anomaly detection
    S-->>C: OverviewResponse
    C-->>SPA: JSON
```

Analytics are computed on demand from stored rows; there is no cached dashboard
snapshot that could drift from the underlying data.

---

## 5. AI provider architecture

### 5.1 Interfaces

```java
public interface AiProvider {
    AnalysisProvider provider();
    AnalysisMode mode();
    String modelName();
    boolean available();
    String availabilityDetail();
    List<AiAnalysisResult> analyzeBatch(List<AiAnalysisInput> inputs);
}
```

`AiProviderRouter` owns one instance of each provider and resolves a request:

1. If the request names a provider, validate that it exists and is available.
2. If the request is `AUTO` or blank:
   - Gemini when `GEMINI_API_KEY` is configured;
   - otherwise Vertex AI when `VERTEX_PROJECT_ID` is configured;
   - otherwise the local provider.

The local provider is always considered available because it can degrade to the
rule baseline. It attempts the Python ML service first and falls back to the
lexicon analyzer, labelling the persisted result accordingly.

### 5.2 Provider matrix

| Provider | Mode | Credential | Output source |
| --- | --- | --- | --- |
| `GEMINI` | `LLM` | `GEMINI_API_KEY` | Gemini REST API with JSON schema |
| `VERTEX_AI` | `LLM` | `VERTEX_PROJECT_ID` + Google credentials | Vertex REST API with OAuth token |
| `LOCAL_ML` | `ML` | Local FastAPI service | scikit-learn sentiment + rule-based structure |
| `RULE_BASELINE` | `RULE_BASED` | None | Deterministic lexicon and rules |

### 5.3 Failure handling

- A provider exception is converted to a failure result for every item in the
  batch. The feedback row is marked `FAILED`, the analysis row stores
  `success=false` and the error message, and the job counters increase.
- If the local ML service is unreachable, the local provider returns complete
  rule-based results instead of failing.
- If Pub/Sub publishing fails, the event is processed through the local event
  bus so the feedback is not left unanalysed.
- If BigQuery is disabled or misconfigured, the export writes NDJSON and the
  response states `LOCAL_NDJSON_EXPORT`.

No failure is converted into a fabricated success.

---

## 6. Data architecture

### 6.1 Ownership boundary

Every product-scoped table carries `product_id`. `ProductAccessService` verifies
that the authenticated user owns the product before any service reads or writes
product data. This check is centralised so controllers cannot bypass it.

### 6.2 Persistence model

- `feedback` stores the current state and the latest successful analysis.
- `feedback_analysis` is append-only and stores every attempt, including
  failures, provider, mode, latency and raw response.
- `issue_groups` and `feature_requests` are derived tables rebuilt from feedback.
- `analysis_jobs` and `ingestion_jobs` provide progress and history.
- `notifications`, `audit_logs` and `ai_model_runs` provide operational and
  security telemetry.

See `DATABASE_DESIGN.md` for columns, keys and indexes.

### 6.3 Event model

| Event | Published after | Consumed by |
| --- | --- | --- |
| `FeedbackIngestedEvent` | Ingest transaction commit | `AnalysisEventListener` (auto analysis) |
| `AnalysisJobRequestedEvent` | Job creation commit | `AnalysisEventListener` (async job run) |
| `AnalysisCompletedEvent` | Successful/failed analysis | `AnalysisEventListener` (post-processing hook) |

Transport is chosen by configuration:

- `PUBSUB_MODE=local` (default) — Spring application events.
- `PUBSUB_MODE=google` — Google Pub/Sub publisher, with a local fallback if the
  publish call fails.

---

## 7. Security architecture

```mermaid
flowchart LR
    R[HTTP request] --> F[JwtAuthenticationFilter]
    F -->|no/invalid token| E1[401 JSON]
    F -->|valid| C[SecurityContext]
    C --> Z[Authorization rules]
    Z -->|/api/admin/** without ADMIN| E2[403 JSON]
    Z --> H[Controller]
    H --> P[ProductAccessService]
    P -->|not owner| E3[404/403]
    P --> S[Service]
```

- Stateless security; CSRF disabled because no cookie session is used.
- BCrypt password hashing.
- JWT signed with `JWT_SECRET`; expiry configurable.
- Method-level and URL-level authorisation for admin routes.
- Central error handler emits a consistent JSON error envelope.
- File parsing uses Apache Commons CSV and Apache POI without formula evaluation.
- API keys are never logged; Gemini error bodies are redacted.

---

## 8. Cross-cutting concerns

### 8.1 Configuration

Configuration is loaded from environment variables with safe defaults. Profiles:

| Profile | Datasource | Demo seed | Use |
| --- | --- | --- | --- |
| `dev` | H2 file | `true` by default | Local development |
| `mysql` | MySQL | `false` by default | Production-style deployment |
| `test` | H2 in-memory | `false` | Automated tests |

### 8.2 Logging and auditing

- Application logs use SLF4J/Logback.
- Security-relevant actions (login, product changes, imports, analysis, admin
  updates) are written to `audit_logs`.
- Provider calls are recorded in `ai_model_runs` with latency and item counts.

### 8.3 Error model

All API errors return a JSON object containing `timestamp`, `status`, `code`,
`message` and `path`. Validation errors include field messages. The frontend
displays `message` in a toast or inline form error.

### 8.4 Pagination

List endpoints that can grow return a `PagedResponse` with `content`, `page`,
`size`, `totalElements`, `totalPages`, `first` and `last`.

---

## 9. Scalability and extensibility

- The backend is stateless and can be replicated behind a load balancer; JWT
  removes the need for sticky sessions.
- The analysis executor is a bounded thread pool, so analysis does not starve
  request threads.
- New AI providers only need to implement `AiProvider` and register with the
  router.
- New analytics can be added as service methods and controller endpoints
  without changing the persistence model.
- BigQuery export provides a path to long-term analytical storage.
- Pub/Sub provides a path to asynchronous, multi-worker ingestion.

Known scaling limits: analytics are computed on demand, duplicate clustering is
quadratic in the number of feedback items, and the analysis job runs in-process
rather than in a dedicated worker service.

---

## 10. Technology justification

| Choice | Why |
| --- | --- |
| React + Vite | Fast development, small configuration surface, strong charting ecosystem. |
| Spring Boot | Mature security, JPA and validation support; appropriate for a Java-based capstone. |
| MySQL | Widely available relational database with strong tooling. |
| H2 | Enables a zero-dependency local demo and fast tests. |
| FastAPI + scikit-learn | Small, reproducible, CPU-only ML baseline with clear metrics. |
| Docker Compose | Documents the full deployment topology in one file. |
| JWT | Stateless authentication suitable for an SPA and API. |

---

## 11. Deliberate design limitations

1. Analysis jobs run inside the API process, not a separate queue worker.
2. Analytics aggregates are computed per request, not pre-materialised.
3. Duplicate clustering is O(n²) and intended for hundreds, not millions, of
   records.
4. There is no organisation-level tenancy; access is per product owner.
5. Third-party channels are represented by import sources, not live pollers.
6. Cloud adapters require credentials and network access to execute.

These are documented so the architecture is not overstated.
