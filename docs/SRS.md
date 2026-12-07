# FeedbackIQ — Software Requirements Specification (SRS)

**Version:** 1.0
**Status:** Implemented
**Reference architecture:** `docs/SYSTEM_ARCHITECTURE.md`
**Data model:** `docs/DATABASE_DESIGN.md`

---

## 1. Introduction

### 1.1 Purpose

This document specifies the functional and non-functional requirements for
FeedbackIQ, an AI-assisted customer feedback intelligence platform. It is the
authoritative statement of what the system must do and the constraints under
which it operates.

### 1.2 Scope

FeedbackIQ is a web application that ingests customer feedback, analyses it,
groups it into recurring issues, ranks feature requests, computes trend and
anomaly analytics, and presents the results through a role-aware dashboard.

The system is a single-tenant-per-product implementation: each product belongs
to one user, and all feedback, issues, features, analyses and imports are scoped
to that product. Administrative functions are restricted to users with the
`ADMIN` role.

### 1.3 Definitions

| Term | Meaning |
| --- | --- |
| **Product / workspace** | A named application or service whose feedback is analysed independently. |
| **Feedback item** | One customer comment, review, ticket or form submission. |
| **Analysis** | The structured output (sentiment, category, topic, etc.) produced for one feedback item by one provider. |
| **Issue group** | A cluster of feedback items that share a category and topic. |
| **Feature request** | A requested capability extracted from analysed feedback. |
| **Provider** | The implementation used for analysis: `GEMINI`, `VERTEX_AI`, `LOCAL_ML`, `RULE_BASELINE`. |
| **LLM** | Large language model (Gemini or Vertex AI). |
| **Grounded assistant** | An assistant that answers only from stored, computed values. |

### 1.4 Actors

| Actor | Description | Permissions |
| --- | --- | --- |
| **Visitor** | Unauthenticated user. | View landing, login, register, and submit the public feedback form for an enabled product. |
| **Product Manager** | Authenticated default role. | Full CRUD on their products and all product-scoped features. |
| **Administrator** | Authenticated privileged role. | All Product Manager capabilities plus the admin panel, user management, platform statistics and audit log. |
| **Anonymous respondent** | A customer using the public form. | Submit feedback to a specific product via its public key. |
| **External system** | A system calling the ingestion API. | Submit feedback with a product public key. |

---

## 2. Functional requirements

### 2.1 Authentication and account management

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-AUTH-1 | A visitor shall register with full name, email and a password of 8–72 characters containing at least one letter and one digit. | Must |
| FR-AUTH-2 | The system shall reject duplicate email addresses and invalid credentials with a clear error. | Must |
| FR-AUTH-3 | A successful login shall return a signed JWT and the user's roles. Passwords shall be stored as BCrypt hashes. | Must |
| FR-AUTH-4 | An authenticated user shall view and update their profile (name, email). | Must |
| FR-AUTH-5 | An authenticated user shall change their password after confirming the current password. | Must |
| FR-AUTH-6 | The system shall redirect unauthenticated API requests to a 401 response; the frontend shall return to the login page. | Must |
| FR-AUTH-7 | Access to `/api/admin/**` shall require the `ADMIN` role. | Must |

### 2.2 Product management

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-PROD-1 | A user shall create, view, update and archive products. | Must |
| FR-PROD-2 | Product names shall be unique per owner. | Must |
| FR-PROD-3 | Each product shall have a unique public key used by the public form and ingestion API. | Must |
| FR-PROD-4 | A user shall regenerate the public key, invalidating the previous form URL. | Should |
| FR-PROD-5 | A product shall expose counts of feedback, open issues and feature requests. | Should |
| FR-PROD-6 | Archived products shall no longer accept new feedback. | Should |
| FR-PROD-7 | A user shall only access products they own; administrators may access all products. | Must |

### 2.3 Feedback ingestion

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-ING-1 | A user shall import CSV and Excel files containing feedback text and optional author, email, rating, date and external id columns. | Must |
| FR-ING-2 | The system shall detect columns by header name and report the detected mapping before import. | Must |
| FR-ING-3 | The system shall validate every row and record row-level errors without aborting the whole import. | Must |
| FR-ING-4 | The system shall reject duplicates within a product using a SHA-256 hash of normalised text. | Must |
| FR-ING-5 | A user shall create feedback manually with text, optional author details, a 1–5 rating and a submission date. | Must |
| FR-ING-6 | The public form shall accept feedback for an existing product whose web form is enabled. | Must |
| FR-ING-7 | An external system shall submit feedback through an API using the product public key. | Must |
| FR-ING-8 | Every ingestion run shall be recorded as an ingestion job with totals for success, duplicates and failures. | Must |
| FR-ING-9 | When a product has automatic analysis enabled, newly ingested feedback shall be queued for analysis after the ingest transaction commits. | Must |
| FR-ING-10 | Files larger than 10 MB or with more than 5000 rows shall be rejected. | Must |

### 2.4 AI/ML analysis

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-AI-1 | The system shall support Gemini, Vertex AI, a local scikit-learn service and a deterministic rule baseline through one provider interface. | Must |
| FR-AI-2 | With `AI_PROVIDER=auto`, the system shall select Gemini if configured, otherwise Vertex AI if configured, otherwise the local provider. | Must |
| FR-AI-3 | The local provider shall use the scikit-learn service when reachable and the rule baseline otherwise, labelling the persisted result with the provider that actually ran. | Must |
| FR-AI-4 | Each analysis shall produce sentiment, category, topic, subtopic, emotion, urgency, severity, summary, bug description (when applicable) and feature requests. | Must |
| FR-AI-5 | Analysis shall be batched with a configurable batch size and a maximum requests-per-minute for LLM providers. | Must |
| FR-AI-6 | LLM responses shall be requested as JSON against a strict schema and validated before persistence. | Must |
| FR-AI-7 | A failed analysis shall be persisted with `success=false` and an error message; it shall not be silently discarded or replaced with fabricated output. | Must |
| FR-AI-8 | Every analysis attempt shall be stored in an immutable history, and the current result shall be cached on the feedback record. | Must |
| FR-AI-9 | A user shall trigger analysis for pending, failed or all feedback, and shall be able to analyse a single item. | Must |
| FR-AI-10 | Batch analysis shall be tracked as a job with status, progress and failure counters. | Must |
| FR-AI-11 | A user shall be able to override the classification of an individual feedback item. | Should |
| FR-AI-12 | The system shall expose a provider comparison showing agreement between LLM and local analyses where both exist. | Should |

### 2.5 Issue intelligence

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-ISS-1 | The system shall group analysed negative feedback by category and topic into issue groups. | Must |
| FR-ISS-2 | Each issue group shall have a priority score computed from frequency (40%), negative ratio (30%), average severity (20%) and recency (10%). | Must |
| FR-ISS-3 | Priority bands shall be Critical ≥ 82, High ≥ 62, Medium ≥ 40, otherwise Low. | Must |
| FR-ISS-4 | A user shall rebuild issue groups on demand and see created/updated/grouped counts. | Must |
| FR-ISS-5 | A user shall change an issue's status between Open, Acknowledged and Resolved. | Must |
| FR-ISS-6 | The system shall expose duplicate-complaint clusters using TF-IDF cosine similarity with a configurable threshold. | Should |
| FR-ISS-7 | Issue details shall include the linked feedback and top phrases. | Should |

### 2.6 Feature requests

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-FEAT-1 | The system shall extract requested features from analysed feedback and store them per feedback item. | Must |
| FR-FEAT-2 | Feature requests shall be aggregated by normalised key per product. | Must |
| FR-FEAT-3 | Feature priority shall combine volume (40%), negative context (30%), urgency (20%) and recency (10%). | Must |
| FR-FEAT-4 | A user shall view feature detail with related feedback. | Should |

### 2.7 Analytics

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-AN-1 | The dashboard shall show total, analysed and pending feedback, sentiment mix, average rating, weekly movement, open/high/critical issues, active anomalies, feature demand and source count. | Must |
| FR-AN-2 | The system shall provide daily, weekly or monthly trend points with sentiment counts and average rating. | Must |
| FR-AN-3 | The system shall compare the current period with the preceding equal-length period. | Must |
| FR-AN-4 | The system shall detect daily negative-volume anomalies when the count is at least 3, at least 1.5× the previous 7-day mean, and at least 2 standard deviations above that mean. | Must |
| FR-AN-5 | Category spikes shall be reported when the same rule holds with a score of at least 2.5. | Should |
| FR-AN-6 | Anomalies shall include evidence links to stored feedback. | Should |
| FR-AN-7 | Analytics shall default to a recent window and accept explicit `from`/`to` timestamps. | Must |

### 2.8 Grounded assistant

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-AS-1 | The assistant shall answer questions about sentiment, issues, features, anomalies, trends and sources using only stored analytics. | Must |
| FR-AS-2 | The response shall include the provider label `LOCAL_GROUNDED`, the data window, grounded facts and evidence. | Must |
| FR-AS-3 | The assistant shall warn when some feedback in the window has not been analysed. | Should |
| FR-AS-4 | The assistant shall not call an external LLM. | Must |

### 2.9 ML evaluation

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-ML-1 | The system shall report whether the ML service is enabled and reachable. | Must |
| FR-ML-2 | The system shall expose the model name, dataset description, dataset type, train/test sizes, accuracy, macro precision/recall/F1, per-class metrics and confusion matrix. | Must |
| FR-ML-3 | Metrics shall be labelled as computed on a synthetic hold-out split. | Must |
| FR-ML-4 | The ML service shall expose health, metrics and batch analysis endpoints. | Must |

### 2.10 Data sources, imports and notifications

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-DS-1 | The system shall maintain ten built-in feedback source types and show feedback counts and last ingestion time per source. | Must |
| FR-DS-2 | The system shall list import jobs for a product and across all accessible products. | Must |
| FR-DS-3 | The system shall create in-app notifications for relevant events and expose an unread count. | Should |
| FR-DS-4 | A user shall mark a notification read or mark all notifications read. | Should |

### 2.11 Administration

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-ADM-1 | An administrator shall list and search users with pagination. | Must |
| FR-ADM-2 | An administrator shall update a user's roles and enabled status. | Must |
| FR-ADM-3 | An administrator shall view platform statistics. | Must |
| FR-ADM-4 | An administrator shall view a paginated audit log of security-relevant actions. | Must |

### 2.12 Integrations

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-INT-1 | The system shall expose AI provider availability and configuration status. | Must |
| FR-INT-2 | When BigQuery is enabled and configured, the system shall stream feedback and analysis rows to a BigQuery table. | Should |
| FR-INT-3 | When BigQuery is disabled, the system shall write the same rows to local NDJSON and report `LOCAL_NDJSON_EXPORT`. | Should |
| FR-INT-4 | When Pub/Sub is enabled in Google mode, ingestion events shall be published to a topic. | Could |
| FR-INT-5 | When Pub/Sub is disabled or unavailable, the system shall process the event locally so feedback is never dropped. | Must |

---

## 3. Non-functional requirements

### 3.1 Performance

| ID | Requirement |
| --- | --- |
| NFR-PERF-1 | Page-level API responses for normal product sizes should return within 2 seconds on a developer laptop. |
| NFR-PERF-2 | Analysis shall process feedback in batches to control provider latency and quota. |
| NFR-PERF-3 | The frontend bundle shall build successfully and the production build shall be served with gzip and asset caching. |
| NFR-PERF-4 | Large imports shall be bounded (10 MB, 5000 rows) to protect the server. |

### 3.2 Security

| ID | Requirement |
| --- | --- |
| NFR-SEC-1 | Passwords shall be hashed with BCrypt and never returned by any endpoint. |
| NFR-SEC-2 | The API shall be stateless and authenticate requests with a signed JWT. |
| NFR-SEC-3 | All product-scoped operations shall verify ownership server-side, not only in the UI. |
| NFR-SEC-4 | Administrative endpoints shall be role-protected. |
| NFR-SEC-5 | Uploaded files shall be parsed without executing content, and spreadsheet formulas shall not be evaluated. |
| NFR-SEC-6 | The system shall not log API keys; Gemini error bodies shall be redacted. |
| NFR-SEC-7 | CORS origins shall be configurable and default to local development origins. |

### 3.3 Reliability and data integrity

| ID | Requirement |
| --- | --- |
| NFR-REL-1 | Ingested feedback shall be deduplicated per product by content hash. |
| NFR-REL-2 | Analysis failures shall be persisted and countable. |
| NFR-REL-3 | Batch analysis shall persist progress after each batch so a crash does not lose completed work. |
| NFR-REL-4 | Local ML unavailability shall degrade to the rule baseline rather than failing ingestion. |
| NFR-REL-5 | Pub/Sub unavailability shall not drop an ingestion event. |

### 3.4 Usability and accessibility

| ID | Requirement |
| --- | --- |
| NFR-UX-1 | The UI shall be responsive and usable from 360 px to desktop widths. |
| NFR-UX-2 | Empty, loading and error states shall be explicit on every data page. |
| NFR-UX-3 | Synthetic demo data shall be visibly labelled as synthetic. |
| NFR-UX-4 | Destructive actions shall require confirmation and provide feedback via toasts. |
| NFR-UX-5 | Forms shall show field-level validation messages from the API. |

### 3.5 Maintainability and portability

| ID | Requirement |
| --- | --- |
| NFR-MNT-1 | The backend shall follow a layered package structure (web, service, repository, domain, ai). |
| NFR-MNT-2 | The application shall run on Java 17, Node 18+ and Python 3.10+. |
| NFR-MNT-3 | The dev profile shall run with no external database or cloud credentials. |
| NFR-MNT-4 | Configuration shall be environment-driven and documented in `.env.example`. |
| NFR-MNT-5 | The database schema shall be reproducible from SQL scripts. |

### 3.6 Honesty and auditability

| ID | Requirement |
| --- | --- |
| NFR-HON-1 | Every analysis shall record the provider and mode that produced it. |
| NFR-HON-2 | Metrics shall state that the training data is synthetic. |
| NFR-HON-3 | The system shall not fabricate feedback, analyses, statistics or accuracy. |
| NFR-HON-4 | Credential-dependent features shall be identifiable as unverified in the documentation. |

---

## 4. External interfaces

### 4.1 User interfaces

- Responsive single-page application at `/`.
- 18 primary screens plus a not-found page and an anonymous public form.
- REST/JSON communication through an axios client with JWT injection.

### 4.2 Software interfaces

| Interface | Direction | Protocol |
| --- | --- | --- |
| Gemini API | Outbound | HTTPS REST, JSON, API key |
| Vertex AI | Outbound | HTTPS REST, OAuth 2.0 bearer token |
| Local ML service | Outbound | HTTP REST, JSON |
| BigQuery | Outbound | Google Cloud BigQuery Java client |
| Pub/Sub | Outbound | Google Cloud Pub/Sub client |
| MySQL | Outbound | JDBC |
| Browser | Inbound | HTTP/HTTPS |

### 4.3 Data interfaces

- CSV (comma-separated, header row, UTF-8).
- XLS/XLSX via Apache POI.
- JSON REST payloads.
- NDJSON export for the local BigQuery fallback.
- MySQL DDL in `database/`.

---

## 5. Constraints

1. The system must run locally without paid cloud credentials.
2. The frontend must use JavaScript, not TypeScript.
3. The backend must use Java 17 and Spring Boot.
4. The database must be MySQL-compatible while allowing an embedded development
   database.
5. No AI result, statistic or test result may be fabricated.
6. Cloud-only paths may be documented as unverified when credentials are absent.

---

## 6. Acceptance criteria

The project is accepted when:

1. The backend compiles and all automated backend tests pass.
2. The Python ML service trains, serves predictions and all its tests pass.
3. The frontend builds and lints without errors.
4. A user can register/login, create a product, import feedback, run analysis,
   view issues/features/analytics/anomalies, ask the assistant and view ML
   metrics.
5. The public form accepts feedback for an enabled product.
6. Role enforcement prevents a non-admin from using admin endpoints.
7. All 13 required documents exist and describe the implementation accurately.
8. Limitations and unverified cloud paths are stated explicitly.

All of the above were verified except the MySQL/Docker end-to-end stack and the
cloud API calls, which are documented as unverified in the authoring
environment.
