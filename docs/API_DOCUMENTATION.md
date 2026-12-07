# FeedbackIQ — API Documentation

Base URL (local): `http://localhost:8080`
API prefix: `/api`
Interactive reference: `http://localhost:8080/swagger-ui.html`
OpenAPI JSON: `http://localhost:8080/v3/api-docs`

All request and response bodies are JSON unless stated otherwise. Timestamps are
ISO-8601 UTC strings. Authenticated requests require:

```
Authorization: Bearer <jwt>
```

---

## 1. Conventions

### 1.1 Response envelope

Single objects and arrays are returned directly. Paginated endpoints return:

```json
{
  "content": [],
  "page": 0,
  "size": 20,
  "totalElements": 0,
  "totalPages": 0,
  "first": true,
  "last": true
}
```

Simple confirmations return:

```json
{ "message": "Operation completed." }
```

### 1.2 Error envelope

```json
{
  "timestamp": "2026-12-04T10:30:50.598568Z",
  "status": 403,
  "code": "FORBIDDEN",
  "message": "You do not have permission to perform this action",
  "path": "/api/admin/stats"
}
```

Validation failures include a field map:

```json
{
  "timestamp": "2026-12-04T10:31:00Z",
  "status": 400,
  "code": "VALIDATION_FAILED",
  "message": "Request validation failed",
  "path": "/api/auth/register",
  "fieldErrors": { "password": "Password must contain a number" }
}
```

### 1.3 Status codes

| Code | Meaning |
| --- | --- |
| 200 | Success |
| 201 | Resource created |
| 204 | Deleted / no content |
| 400 | Validation or malformed request |
| 401 | Missing or invalid token |
| 403 | Authenticated but not allowed |
| 404 | Resource not found or not owned |
| 409 | Conflict (duplicate email, provider unavailable) |
| 413 | Upload too large |
| 422 | Semantically invalid request |
| 500 | Unexpected server error |
| 502 | External provider failure |

### 1.4 Enumerations

| Enum | Values |
| --- | --- |
| `Sentiment` | `POSITIVE`, `NEGATIVE`, `NEUTRAL` |
| `FeedbackCategory` | `UI_UX`, `PERFORMANCE`, `PRICING`, `AUTHENTICATION`, `PAYMENT`, `SECURITY`, `BUG_REPORT`, `CUSTOMER_SUPPORT`, `FEATURE_REQUEST`, `OTHER` |
| `Emotion` | `JOY`, `SATISFACTION`, `FRUSTRATION`, `ANGER`, `DISAPPOINTMENT`, `CONFUSION`, `ANXIETY`, `NEUTRAL`, `GRATITUDE` |
| `Urgency` / `Severity` / `Priority` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |
| `FeedbackStatus` | `PENDING`, `ANALYZED`, `FAILED` |
| `AnalysisProvider` | `GEMINI`, `VERTEX_AI`, `LOCAL_ML`, `RULE_BASELINE` |
| `AnalysisMode` | `LLM`, `ML`, `RULE_BASED` |
| `AnalysisJobStatus` | `QUEUED`, `RUNNING`, `COMPLETED`, `PARTIAL`, `FAILED` |
| `IngestionStatus` | `COMPLETED`, `PARTIAL`, `FAILED` |
| `IssueStatus` | `OPEN`, `ACKNOWLEDGED`, `RESOLVED` |
| `ProductStatus` | `ACTIVE`, `PAUSED`, `ARCHIVED` |
| `FeedbackSourceType` | `CSV_UPLOAD`, `EXCEL_UPLOAD`, `MANUAL`, `WEB_FORM`, `REST_API`, `PLAY_STORE`, `SURVEY`, `SOCIAL_MEDIA`, `SAMPLE_DATASET`, `OTHER` |
| `NotificationType` | `ANOMALY`, `CRITICAL_ISSUE`, `INGESTION`, `ANALYSIS`, `INFO` |

---

## 2. Authentication — `/api/auth`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/register` | Public | Create an account and return a token. |
| POST | `/login` | Public | Authenticate and return a token. |
| POST | `/logout` | Bearer | Acknowledge logout (JWT is discarded client-side). |
| GET | `/me` | Bearer | Return the current user. |
| PUT | `/profile` | Bearer | Update full name and email. |
| PUT | `/password` | Bearer | Change the password. |

### 2.1 POST `/api/auth/register`

```json
{
  "fullName": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "Secret123"
}
```

Validation: full name ≤ 120 chars; valid email ≤ 190 chars; password 8–72
chars with at least one letter and one digit.

Response `201`:

```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 86400000,
  "user": {
    "id": 3,
    "fullName": "Ada Lovelace",
    "email": "ada@example.com",
    "roles": ["PRODUCT_MANAGER"],
    "enabled": true,
    "createdAt": "2026-12-04T10:00:00Z",
    "lastLoginAt": null
  }
}
```

`409 CONFLICT` if the email already exists.

### 2.2 POST `/api/auth/login`

```json
{ "email": "admin@feedbackiq.local", "password": "Admin@12345" }
```

Response `200`: same `AuthResponse` shape. `401` for invalid credentials or a
disabled account.

### 2.3 POST `/api/auth/logout`

Returns `{ "message": "Signed out." }`. The client removes the token; no server
session exists.

### 2.4 GET `/api/auth/me`

Returns the `UserDto` for the current token.

### 2.5 PUT `/api/auth/profile`

```json
{ "fullName": "Ada Byron", "email": "ada.byron@example.com" }
```

Returns a new `AuthResponse` with a refreshed token and updated user. `409` if
the new email is already used.

### 2.6 PUT `/api/auth/password`

```json
{ "currentPassword": "Secret123", "newPassword": "Stronger456" }
```

`400` if the current password is wrong or the new password fails validation.

---

## 3. Products — `/api/products`

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/products` | Paginated product list for the current user. |
| GET | `/api/products/all` | All active/paused products (no pagination) for selectors. |
| GET | `/api/products/{id}` | Product detail. |
| POST | `/api/products` | Create a product. |
| PUT | `/api/products/{id}` | Update a product. |
| DELETE | `/api/products/{id}` | Archive a product. |
| POST | `/api/products/{id}/public-key` | Regenerate the public form key. |

Query parameters for `GET /api/products`: `q` (name search), `status`
(`ACTIVE`, `PAUSED`, `ARCHIVED`), `page` (default 0), `size` (default 12).

### 3.1 Product request

```json
{
  "name": "Nimbus Notes",
  "description": "Collaborative note-taking workspace",
  "category": "Productivity",
  "industry": "SaaS",
  "status": "ACTIVE",
  "autoAnalyze": true,
  "webFormEnabled": true
}
```

### 3.2 Product response

```json
{
  "id": 1,
  "name": "Nimbus Notes (Demo)",
  "description": "Synthetic demo workspace...",
  "category": "Productivity",
  "industry": "SaaS",
  "status": "ACTIVE",
  "publicKey": "7ac0f219-89a9-4d8f-83fa-bba52c33fbdf",
  "autoAnalyze": false,
  "webFormEnabled": true,
  "demoData": true,
  "feedbackCount": 56,
  "openIssueCount": 16,
  "featureRequestCount": 12,
  "webFormUrl": "http://localhost:5173/public/feedback/7ac0f219-89a9-4d8f-83fa-bba52c33fbdf",
  "createdAt": "2026-12-04T09:00:00Z",
  "updatedAt": "2026-12-04T09:00:00Z"
}
```

- `POST` returns `201` with the created product.
- `DELETE` archives the product and returns `204`.
- `POST /{id}/public-key` returns the product with a new `publicKey`; the old
  public form URL stops working immediately.
- Names are unique per owner; a duplicate returns `409`.

---

## 4. Feedback — `/api/products/{productId}/feedback`, `/api/feedback`

### 4.1 GET `/api/products/{productId}/feedback`

| Parameter | Type | Notes |
| --- | --- | --- |
| `q` | string | Text search. |
| `sentiment` | enum | `POSITIVE` / `NEGATIVE` / `NEUTRAL`. |
| `category` | enum | Feedback category. |
| `sourceType` | enum | Feedback source type. |
| `priority` | enum | Matches urgency. |
| `from`, `to` | ISO instant | Submission window. |
| `analyzed` | boolean | Filter by analysis state. |
| `page`, `size` | int | Defaults 0 / 20. |
| `sort` | string | Default `newest`. |

Returns `PagedResponse<FeedbackDto>`.

### 4.2 FeedbackDto

```json
{
  "id": 1,
  "productId": 1,
  "productName": "Nimbus Notes (Demo)",
  "source": "Web form",
  "sourceType": "WEB_FORM",
  "externalId": null,
  "authorName": "Test Visitor",
  "authorEmail": "visitor@example.com",
  "rating": 4,
  "language": "en",
  "originalText": "The public feedback form works...",
  "cleanedText": "the public feedback form works...",
  "submittedAt": "2026-12-04T10:31:00Z",
  "status": "ANALYZED",
  "sentiment": "POSITIVE",
  "category": "OTHER",
  "topic": "Feedback form",
  "subtopic": null,
  "emotion": "SATISFACTION",
  "urgency": "LOW",
  "severity": "LOW",
  "summary": "A visitor reports the public form works.",
  "bugDescription": null,
  "analysisProvider": "LOCAL_ML",
  "analysisMode": "ML",
  "analysisConfidence": 0.51,
  "analyzedAt": "2026-12-04T10:31:02Z",
  "issueGroupId": null,
  "issueTitle": null,
  "featureRequests": [],
  "createdAt": "2026-12-04T10:31:00Z"
}
```

### 4.3 GET `/api/products/{productId}/feedback/recent-negative?limit=10`

Returns the most recent negative feedback as `FeedbackDto[]`. `limit` defaults
to 10.

### 4.4 GET `/api/feedback/{feedbackId}`

Returns `FeedbackDetailDto`:

```json
{
  "feedback": { "...": "FeedbackDto" },
  "analyses": [
    {
      "id": 12,
      "provider": "LOCAL_ML",
      "mode": "ML",
      "modelName": "tfidf-logistic-regression",
      "success": true,
      "sentiment": "NEGATIVE",
      "category": "PAYMENT",
      "topic": "Checkout failure",
      "subtopic": "Corporate card",
      "emotion": "FRUSTRATION",
      "urgency": "HIGH",
      "severity": "HIGH",
      "summary": "Checkout fails with a corporate card.",
      "bugDescription": "Checkout rejects corporate cards.",
      "featureRequests": [],
      "confidence": 0.46,
      "latencyMs": 14,
      "errorMessage": null,
      "primary": true,
      "createdAt": "2026-12-04T09:30:00Z"
    }
  ],
  "similarFeedback": []
}
```

### 4.5 PUT `/api/feedback/{feedbackId}/classification`

Manually overrides the current classification. Allowed fields:

```json
{
  "sentiment": "NEGATIVE",
  "category": "BUG_REPORT",
  "severity": "HIGH",
  "urgency": "HIGH",
  "summary": "Checkout fails for corporate cards."
}
```

`sentiment` and `category` are required. Returns the updated
`FeedbackDetailDto`. This writes a manual analysis history row so the override is
auditable.

### 4.6 DELETE `/api/feedback/{feedbackId}`

Deletes the feedback item and its dependent analyses/feature rows. Returns
`204`.

### 4.7 GET `/api/feedback/{feedbackId}/analyses`

Returns `FeedbackAnalysisDto[]`, newest first, including failed attempts.

### 4.8 POST `/api/feedback/{feedbackId}/analyze?provider=auto`

Runs analysis for one item. `provider` is optional (`auto`, `gemini`, `vertex`,
`local_ml`). Returns `{ "message": "..." }` on success. If the provider fails,
the failure is persisted and the endpoint returns `502` with
`AI_ANALYSIS_FAILED`.

---

## 5. Ingestion — imports, manual entry, public API

### 5.1 POST `/api/products/{productId}/feedback`

Create feedback manually. Query parameter `sourceType` is optional and defaults
to `MANUAL`.

```json
{
  "text": "Checkout fails every time I use my corporate card.",
  "authorName": "Daniel Okafor",
  "authorEmail": "daniel@example.com",
  "rating": 1,
  "submittedAt": "2026-12-04T10:05:00Z",
  "sourceType": "MANUAL",
  "externalId": "TICKET-1042"
}
```

`text` 3–5000 chars; `rating` required 1–5. Returns `201 FeedbackDto`. A duplicate
content hash for the product returns `409 DUPLICATE_FEEDBACK`.

### 5.2 POST `/api/products/{productId}/ingest/file`

`multipart/form-data`:

| Part | Type | Notes |
| --- | --- | --- |
| `file` | file | CSV, XLS or XLSX, ≤ 10 MB, ≤ 5000 rows. |
| `sourceType` | query enum | Defaults to `CSV_UPLOAD` (or `EXCEL_UPLOAD` for xlsx). |

The parser auto-detects columns: text (`text`, `feedback`, `comment`, `review`,
`message`), author, email, rating, date, external id.

Response `ImportResultDto`:

```json
{
  "jobId": 1,
  "fileName": "feedback-sample.csv",
  "sourceType": "CSV_UPLOAD",
  "status": "COMPLETED",
  "totalRecords": 20,
  "successCount": 20,
  "duplicateCount": 0,
  "failureCount": 0,
  "queuedForAnalysis": 20,
  "message": "Imported 20 of 20 rows.",
  "errors": [],
  "startedAt": "2026-12-04T10:20:00Z",
  "completedAt": "2026-12-04T10:20:01Z"
}
```

`status` is `COMPLETED`, `PARTIAL` or `FAILED`. Row errors contain `row` and
`message`.

### 5.3 POST `/api/ingest/preview`

`multipart/form-data` with `file`. Returns the detected headers, mapping, sample
rows and row count without persisting anything:

```json
{
  "headers": ["text", "author", "email", "rating", "date", "external_id"],
  "detectedMapping": {
    "text": "text",
    "author": "author",
    "email": "email",
    "rating": "rating",
    "date": "date",
    "externalId": "external_id"
  },
  "sampleRows": [{ "text": "...", "rating": "5" }],
  "rowCount": 20
}
```

### 5.4 GET `/api/products/{productId}/ingest/jobs`

Paginated `IngestionJobDto` list for the product (`page`, `size`). Each row
contains the counters, status, file name, product, creator and timestamps.

### 5.5 GET `/api/products/{productId}/ingest/jobs/{jobId}`

Returns the `ImportResultDto` for a single import, including row errors.

### 5.6 GET `/api/ingest/jobs`

Paginated import history across all products the current user can access.

---

## 6. Analysis — `/api/products/{productId}/analysis`

### 6.1 POST `/api/products/{productId}/analysis`

```json
{ "scope": "PENDING", "provider": "auto", "batchSize": 8 }
```

- `scope`: `ALL`, `PENDING` or `FAILED` (required).
- `provider`: optional; `auto`, `gemini`, `vertex`, `local_ml`.
- `batchSize`: 1–20; defaults to `AI_BATCH_SIZE`.

Returns `201 AnalysisJobDto`:

```json
{
  "id": 2,
  "productId": 1,
  "provider": "LOCAL_ML",
  "mode": "ML",
  "status": "QUEUED",
  "scope": "PENDING",
  "totalItems": 21,
  "processedItems": 0,
  "failedItems": 0,
  "errorMessage": null,
  "startedAt": null,
  "completedAt": null,
  "createdAt": "2026-12-04T10:25:00Z"
}
```

If no items match, the job is created and immediately marked `COMPLETED` with
zero items. `409` if a explicitly requested provider is not configured.

### 6.2 GET `/api/products/{productId}/analysis/jobs`

Paginated job history (`page`, `size`).

### 6.3 GET `/api/products/{productId}/analysis/jobs/{jobId}`

Returns the current `AnalysisJobDto`. Poll this to follow progress.

### 6.4 GET `/api/products/{productId}/analysis/comparison`

Returns the LLM-vs-local agreement statistics:

```json
{
  "feedbackCompared": 0,
  "sentimentAgreements": 0,
  "sentimentAgreementPercent": 0,
  "categoryComparisons": 0,
  "categoryAgreements": 0,
  "categoryAgreementPercent": 0,
  "geminiAnalyses": 0,
  "localAnalyses": 56,
  "note": "No feedback has been analysed by both an LLM provider and the local baseline yet..."
}
```

Agreement is computed only where the same feedback has successful analyses from
both an LLM provider and the local baseline.

---

## 7. Analytics — `/api/products/{productId}/analytics`

All analytics endpoints accept optional ISO `from` / `to` instants. When omitted,
a recent window is used (30 days for overview/anomalies).

### 7.1 GET `/analytics/overview`

Returns `OverviewResponse`:

```json
{
  "productId": 1,
  "productName": "Nimbus Notes (Demo)",
  "demoData": true,
  "from": "2026-11-04T10:31:00Z",
  "to": "2026-12-04T10:31:00Z",
  "totalFeedback": 57,
  "analyzedFeedback": 57,
  "pendingFeedback": 0,
  "sentiment": {
    "total": 57,
    "positive": 13,
    "negative": 28,
    "neutral": 16,
    "positivePercent": 22.8,
    "negativePercent": 49.1,
    "neutralPercent": 28.1
  },
  "averageRating": 3.1,
  "feedbackThisWeek": 14,
  "feedbackPreviousWeek": 12,
  "feedbackWowChange": 16.7,
  "negativeThisWeek": 7,
  "negativePreviousWeek": 6,
  "negativeWowChange": 16.7,
  "openIssues": 16,
  "highPriorityIssues": 9,
  "criticalIssues": 0,
  "activeAnomalies": 5,
  "featureRequestMentions": 12,
  "distinctFeatureRequests": 12,
  "sourceCount": 3,
  "lastIngestedAt": "2026-12-04T10:31:00Z",
  "topCategories": [{ "key": "AUTHENTICATION", "label": "Authentication", "count": 9, "percent": 15.8 }],
  "topTopics": [{ "key": "password reset", "label": "password reset", "count": 3, "percent": 5.3 }],
  "severityDistribution": [],
  "urgencyDistribution": [],
  "sourceDistribution": [],
  "wowMetrics": []
}
```

All values are computed from stored rows. `demoData` indicates that the product
is the synthetic demo workspace.

### 7.2 GET `/analytics/trends?granularity=day&from=&to=`

`granularity` is `day`, `week` or `month` (default `day`). Returns:

```json
{
  "granularity": "day",
  "from": "2026-11-04T10:31:00Z",
  "to": "2026-12-04T10:31:00Z",
  "points": [
    {
      "date": "2026-12-01",
      "label": "Dec 1",
      "positive": 2,
      "negative": 3,
      "neutral": 1,
      "total": 6,
      "averageRating": 3.2
    }
  ],
  "totals": { "...": "SentimentBreakdown" }
}
```

### 7.3 GET `/analytics/compare`

Compares the current window with the immediately preceding window of equal
length. Returns `TrendComparison` with both sentiment breakdowns, negative and
positive percentage change, and volume change.

### 7.4 GET `/analytics/anomalies`

Returns up to eight `AnomalyDto` rows, highest score first:

```json
[
  {
    "id": "NEGATIVE_VOLUME_SPIKE:2026-11-28",
    "type": "NEGATIVE_VOLUME_SPIKE",
    "title": "Negative feedback spike",
    "description": "Negative feedback rose to 5 on 2026-11-28, compared with a 7-day average of 1.4.",
    "severity": "MEDIUM",
    "score": 2.7,
    "metric": "negative_feedback",
    "currentValue": 5,
    "baselineValue": 1.4,
    "percentChange": 257.1,
    "periodStart": "2026-11-28",
    "periodEnd": "2026-11-28",
    "evidence": [
      {
        "feedbackId": 12,
        "text": "Checkout fails every time...",
        "sentiment": "NEGATIVE",
        "submittedAt": "2026-11-28T09:12:00Z"
      }
    ]
  }
]
```

Detection rule: current day count ≥ 3, ≥ 1.5× the previous 7-day mean, and ≥ 2
standard deviations above it. Category spikes additionally require score ≥ 2.5.

---

## 8. Issues — `/api/products/{productId}/issues`

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | List issue groups by priority score. |
| POST | `/rebuild` | Recompute issue groups from analysed negative feedback. |
| GET | `/duplicates?threshold=0.62&limit=10` | Duplicate-complaint clusters. |
| GET | `/{issueId}` | Issue detail with feedback and top phrases. |
| PATCH | `/{issueId}/status` | Update issue status. |

`IssueDto`:

```json
{
  "id": 4,
  "productId": 1,
  "title": "Payment Failures",
  "description": "3 negative reports about payment failures.",
  "category": "PAYMENT",
  "priority": "HIGH",
  "priorityScore": 73.4,
  "status": "OPEN",
  "feedbackCount": 3,
  "negativeCount": 3,
  "negativePercent": 100,
  "avgSeverity": 3.0,
  "dominantSeverity": "HIGH",
  "firstSeenAt": "2026-11-10T10:00:00Z",
  "lastSeenAt": "2026-12-03T10:00:00Z"
}
```

`POST /rebuild` returns:

```json
{ "groupsCreated": 3, "groupsUpdated": 13, "feedbackGrouped": 28, "groupsArchived": 0, "processingMs": 42 }
```

`PATCH /{issueId}/status`:

```json
{ "status": "ACKNOWLEDGED" }
```

`GET /{issueId}` returns `IssueDetailDto` = `{ issue, feedback: FeedbackDto[], topPhrases: string[] }`.

`GET /duplicates` returns clusters with `title`, `category`, `size`,
`averageSimilarity`, `maxSimilarity` and embedded feedback.

---

## 9. Feature requests — `/api/products/{productId}/features`

### 9.1 GET `/`

Optional `from` filter. Returns `FeatureDto[]` sorted by priority score:

```json
[
  {
    "key": "dark mode",
    "name": "Dark mode",
    "requestCount": 4,
    "negativeCount": 1,
    "negativeContextPercent": 25,
    "priority": "MEDIUM",
    "priorityScore": 48.2,
    "averageUrgency": "MEDIUM",
    "lastRequestedAt": "2026-12-02T10:00:00Z",
    "exampleFeedback": ["I would love a dark mode option."]
  }
]
```

### 9.2 GET `/{key}`

Returns `{ feature: FeatureDto, relatedFeedback: FeedbackDto[] }`.

---

## 10. Assistants

### POST `/api/products/{productId}/assistant`

```json
{
  "question": "What are the top issues right now?",
  "from": "2026-11-01T00:00:00Z",
  "to": "2026-12-04T00:00:00Z"
}
```

`question` is required (≤ 1000 chars); `from`/`to` are optional.

Response:

```json
{
  "answer": "Nimbus Notes (Demo) currently has 16 open issue groups, including 9 high-priority and 0 critical. ...",
  "generatedBy": "FeedbackIQ grounded analytics engine",
  "provider": "LOCAL_GROUNDED",
  "dataWindowFrom": "2026-11-04T10:31:00Z",
  "dataWindowTo": "2026-12-04T10:31:00Z",
  "groundedFacts": [
    { "label": "Feedback analysed", "value": "57 items (57 AI-analysed)" },
    { "label": "Sentiment mix", "value": "23% positive, 49% negative, 28% neutral" },
    { "label": "Open issues", "value": "16" }
  ],
  "evidence": [
    { "feedbackId": 12, "text": "Checkout fails every time...", "sentiment": "NEGATIVE", "submittedAt": "2026-11-28T09:12:00Z" }
  ],
  "suggestedQuestions": [
    "Which issues are most urgent?",
    "What are the most requested features?",
    "Are there any unusual spikes?"
  ],
  "warning": "Answers are generated from stored feedback analytics only; no external LLM is called...",
  "latencyMs": 18
}
```

No external LLM is called. The provider is always `LOCAL_GROUNDED`.

---

## 11. ML — `/api/ml`

### GET `/api/ml/status`

```json
{
  "enabled": true,
  "reachable": true,
  "model": "tfidf-logistic-regression",
  "detail": "scikit-learn ML service reachable. Model: tfidf-logistic-regression",
  "baseUrl": "http://localhost:8000",
  "generatedAt": "2026-12-04T10:30:00Z"
}
```

### GET `/api/ml/metrics`

Returns the real hold-out metrics produced by `app/train.py`:

```json
{
  "available": true,
  "model": "tfidf-logistic-regression",
  "dataset": "synthetic-labelled-feedback",
  "datasetType": "SYNTHETIC",
  "trainedAt": "2026-12-04T10:04:21.310770+00:00",
  "trainSize": 94,
  "testSize": 41,
  "accuracy": 0.6098,
  "macroPrecision": 0.658,
  "macroRecall": 0.6117,
  "macroF1": 0.5958,
  "confusionMatrix": [
    [9, 1, 3],
    [5, 5, 4],
    [3, 0, 11]
  ],
  "labels": ["NEGATIVE", "NEUTRAL", "POSITIVE"],
  "perClass": [
    { "label": "NEGATIVE", "precision": 0.5294, "recall": 0.6923, "f1": 0.6, "support": 13 }
  ],
  "notes": ["Metrics are computed on a held-out 30% test split..."],
  "baseUrl": "http://localhost:8000"
}
```

If the service is unreachable, `available` is `false` and the numeric fields are
null/empty; no values are invented.

### GET `/api/products/{productId}/ml/comparison`

Alias of the analysis comparison endpoint.

### ML service endpoints

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/health` | — | `{status, model, datasetType, trainedAt}` |
| GET | `/metrics` | — | Metrics document above. |
| POST | `/analyze` | `{ "texts": ["..."] }` | `{ predictions: [{sentiment, confidence, category, categoryConfidence, ...}], model }` |

---

## 12. Data sources — `/api/sources`

### GET `/api/sources`

```json
[
  {
    "id": 1,
    "type": "CSV_UPLOAD",
    "name": "Csv upload",
    "description": "Feedback received through Csv upload.",
    "active": true,
    "feedbackCount": 20,
    "lastIngestedAt": "2026-12-04T10:20:00Z"
  }
]
```

### GET `/api/sources/overview`

```json
{ "totalSources": 10, "activeSources": 10, "totalFeedback": 77, "lastIngestedAt": "2026-12-04T10:31:00Z" }
```

---

## 13. System and integrations — `/api/system`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/status` | Bearer | Application, database, AI, ML, BigQuery and Pub/Sub status plus counts. |
| GET | `/ai-providers` | Bearer | Availability of Gemini, Vertex AI and local provider. |
| GET | `/bigquery` | Bearer | BigQuery mode and configuration. |
| POST | `/bigquery/sync?productId=1` | Bearer | Export one product to BigQuery or local NDJSON. |
| GET | `/pubsub` | Bearer | Pub/Sub mode and configuration. |

`GET /api/system/status` includes `application`, `version`, `profile`,
`database`, `geminiConfigured`, `vertexConfigured`, `activeAiProvider`,
`localMlConfigured`, `localMlReachable`, `localMlModel`, `bigqueryEnabled`,
`bigqueryProject`, `bigqueryDataset`, `pubsubEnabled`, `pubsubMode`,
`totalFeedback`, `totalAnalyses`, `pendingAnalyses`, `generatedAt`.

`BigQuerySyncResultDto`:

```json
{
  "mode": "LOCAL_NDJSON_EXPORT",
  "uploadedToBigQuery": false,
  "destination": "./data/bigquery/product-1-20261204T103000Z.ndjson",
  "feedbackRows": 77,
  "analysisRows": 77,
  "detail": "BigQuery is disabled. Rows were written as NDJSON for local inspection.",
  "completedAt": "2026-12-04T10:30:00Z"
}
```

---

## 14. Administration — `/api/admin` (ADMIN only)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/users?q=&page=&size=` | Paginated user list with role and product count. |
| PUT | `/users/{id}` | Update roles and enabled flag. |
| GET | `/stats` | Platform totals. |
| GET | `/audit-logs?page=&size=` | Paginated audit trail. |

Update user:

```json
{ "roles": ["ADMIN", "PRODUCT_MANAGER"], "enabled": true }
```

Stats:

```json
{
  "totalUsers": 2,
  "activeUsers": 2,
  "totalProducts": 1,
  "totalFeedback": 56,
  "totalAnalyses": 56,
  "geminiAnalyses": 0,
  "localAnalyses": 56,
  "failedAnalyses": 0,
  "totalNotifications": 0
}
```

Audit entry:

```json
{
  "id": 4,
  "user": "admin@feedbackiq.local",
  "action": "LOGIN",
  "entityType": "User",
  "entityId": "1",
  "details": "Successful login",
  "ipAddress": "127.0.0.1",
  "createdAt": "2026-12-04T10:30:00Z"
}
```

A non-admin request returns `403 FORBIDDEN` (verified).

---

## 15. Notifications — `/api/notifications`

| Method | Path | Description |
| --- | --- | --- |
| GET | `/?page=&size=` | Paginated notifications for the current user. |
| GET | `/unread-count` | `{ "count": 3 }` |
| POST | `/{id}/read` | Mark one notification read. |
| POST | `/read-all` | Mark all read. |

`NotificationDto` includes `id`, `type`, `title`, `message`, `severity`, `read`,
`link`, `productId`, `productName`, `createdAt`.

---

## 16. Public endpoints (no authentication)

### 16.1 GET `/api/public/products/{publicKey}`

Returns `PublicProductDto` (`id`, `name`, `description`, `category`, `industry`,
`webFormEnabled`). `404` for an unknown key. The response never exposes owner or
internal counts.

### 16.2 POST `/api/public/products/{publicKey}/feedback`

```json
{
  "text": "The public feedback form works.",
  "authorName": "Test Visitor",
  "authorEmail": "visitor@example.com",
  "rating": 4
}
```

`text` 3–5000 chars; `rating` optional 1–5. Returns `201`:

```json
{ "message": "Thank you. Your feedback has been received." }
```

`404` if the product or key is unknown; `409` if the web form is disabled or the
product is archived or the text duplicates an existing item.

### 16.3 POST `/api/ingest/{publicKey}`

Server-to-server ingestion with the product public key:

```json
{
  "text": "Checkout times out under load.",
  "externalId": "ext-9001",
  "authorName": "Integration Bot",
  "authorEmail": "bot@example.com",
  "rating": 2,
  "submittedAt": "2026-12-04T10:00:00Z"
}
```

Returns `201 { "message": "Feedback accepted." }`. Duplicate content for the same
product returns `409`.

---

## 17. cURL examples

```bash
# Login and capture a token (PowerShell: use Invoke-RestMethod)
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@feedbackiq.local","password":"Admin@12345"}' \
  | jq -r .token)

# List products
curl -s http://localhost:8080/api/products/all \
  -H "Authorization: Bearer $TOKEN"

# Import the synthetic sample
curl -s -X POST "http://localhost:8080/api/products/1/ingest/file?sourceType=CSV_UPLOAD" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@sample-data/feedback-sample.csv"

# Run pending analysis
curl -s -X POST http://localhost:8080/api/products/1/analysis \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"scope":"PENDING","batchSize":8}'

# Ask the grounded assistant
curl -s -X POST http://localhost:8080/api/products/1/assistant \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"What are the top issues right now?"}'
```

---

## 18. Endpoint summary

| Group | Count |
| --- | --- |
| Authentication | 6 |
| Products | 7 |
| Feedback | 7 |
| Ingestion | 6 |
| Analysis | 4 |
| Analytics | 4 |
| Issues | 5 |
| Features | 2 |
| Assistant | 1 |
| ML | 3 |
| Sources | 2 |
| System | 5 |
| Admin | 4 |
| Notifications | 4 |
| Public / API ingestion | 3 |
| **Total** | **63** |
