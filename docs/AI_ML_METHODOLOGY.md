# FeedbackIQ — AI / ML Methodology

This document explains how FeedbackIQ turns raw feedback text into structured
intelligence. It describes every provider, the exact routing rules, the prompt
and response contract used for LLMs, the local scikit-learn baseline, the
deterministic rule baseline, and the scoring formulas used for issues, feature
requests, anomaly detection, duplicate clustering and the grounded assistant.

Two principles govern the whole design:

1. **Never fake an AI result.** Every analysis row stores the provider and mode
   that actually produced it. A fallback is persisted as `LOCAL_ML` or
   `RULE_BASELINE`, never relabelled as an LLM.
2. **Never invent a metric.** The numbers reported on the ML Evaluation page are
   the real hold-out metrics written by the training script. The training data
   is synthetic and is labelled as such everywhere.

---

## 1. Provider architecture

All providers implement one interface:

```java
public interface AiProvider {
    AnalysisProvider provider();      // GEMINI, VERTEX_AI, LOCAL_ML, RULE_BASELINE
    AnalysisMode mode();              // LLM, ML, RULE_BASED
    String modelName();               // concrete model identifier
    boolean available();              // credential/service configured?
    String availabilityDetail();      // human-readable status
    List<AiAnalysisResult> analyzeBatch(List<AiAnalysisInput> inputs);
}
```

`AiProviderRouter` owns one instance of each registered provider:

| Provider | Mode | Model (default) | Requirement |
| --- | --- | --- | --- |
| `GEMINI` | `LLM` | `gemini-2.0-flash` | `GEMINI_API_KEY` |
| `VERTEX_AI` | `LLM` | `gemini-2.0-flash-001` | `VERTEX_PROJECT_ID` + Google credentials |
| `LOCAL_ML` | `ML` | `tfidf-logistic-regression` | Local FastAPI service on `:8000` |
| `RULE_BASELINE` | `RULE_BASED` | `feedbackiq-lexicon-v1` | None (always available) |

### 1.1 `AUTO` resolution

When a request does not name a provider (or names `auto`), the router resolves
in this order:

```text
Gemini API key configured ?  -> GEMINI
      else Vertex project configured ? -> VERTEX_AI
      else -> LOCAL_ML
```

`LOCAL_ML` is always considered *available* because it can degrade to the rule
baseline internally. `RULE_BASELINE` is not a router-selectable provider; it is
the internal fallback used by `LocalMlProvider` when the Python service is
unreachable or disabled. This is why the platform always has a working analysis
path with zero credentials.

When a provider is explicitly requested but not configured, the API returns
`409` and does not silently substitute another provider.

### 1.2 `LOCAL_ML` behaviour in detail

`LocalMlProvider.analyzeBatch`:

1. Runs the deterministic `LexiconAnalyzer` for the full structured result
   (category, topic, subtopic, emotion, urgency, severity, summary, bug
   description, feature requests). This also guarantees a complete result if
   the HTTP call fails.
2. If the ML service is enabled, sends the texts to `POST /analyze`.
3. If predictions come back, replaces the **sentiment** and **confidence** with
   the scikit-learn output and labels the row `LOCAL_ML` / `ML`.
4. If the service is disabled, unreachable, or returns nothing, returns the
   rule-baseline results unchanged, labelled `RULE_BASELINE` / `RULE_BASED`.

> **Honest scope note:** the Python service also trains a category model and
> reports its accuracy, but the backend `LOCAL_ML` path currently uses the
> scikit-learn model for **sentiment only**. Category and all other structure
> remain rule-based. The category model is exposed on the ML Evaluation page as
> an additional, clearly-labelled experiment. It is not used to overwrite the
> category of stored feedback.

---

## 2. LLM pipeline (Gemini and Vertex AI)

### 2.1 System prompt

Both LLM adapters share the same prompt and schema in `LlmPipelineSupport`.
The model is instructed to:

- return **only** a JSON array, one object per input, preserving the numeric
  `id`;
- never add commentary or markdown;
- classify `sentiment` as `POSITIVE`, `NEGATIVE` or `NEUTRAL`;
- classify `category` as one of the ten `FeedbackCategory` values;
- choose an `emotion` from the nine `Emotion` values;
- assign `urgency` and `severity` from `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`;
- write a concise `summary` and, only when relevant, a `bugDescription`;
- list only explicitly requested features in `featureRequests`;
- return `confidence` between 0 and 1.

Key rules embedded in the prompt:

- Never infer a feature that was not requested.
- Do not treat a feature request as a bug.
- Preserve the customer's meaning; do not embellish quotes.
- If the text is ambiguous, prefer `NEUTRAL` / `OTHER` with lower confidence.

### 2.2 Response schema

A strict JSON schema is sent with the request (Gemini `responseSchema`,
Vertex equivalent). Required fields per item: `id`, `sentiment`, `category`,
`summary`, `featureRequests`. Optional but expected: `topic`, `subtopic`,
`emotion`, `urgency`, `severity`, `bugDescription`, `confidence`.

### 2.3 Parsing and validation

`LlmPipelineSupport.parse` is deliberately defensive:

- Strips Markdown code fences if a model adds them.
- Accepts either a bare array or `{ "analyses": [...] }`.
- Matches results by `id`; falls back to positional matching; a missing item
  becomes a persisted **failure**, not a fabricated result.
- Normalises enum synonyms (for example `UX` → `UI_UX`, `CRASH` →
  `BUG_REPORT`).
- Applies conservative defaults for absent optional fields: `emotion =
NEUTRAL`; `urgency`/`severity = LOW` for positive text and `MEDIUM`
  otherwise; missing `summary` becomes a neutral placeholder; `confidence`
  defaults to `0.75`.
- Clamps confidence to `[0, 1]`.
- Truncates long free-text fields to safe lengths before persistence.

If parsing throws, the whole item is stored with `success=false` and the error
message, so the failure is visible and countable.

### 2.4 Batching and rate limiting

- Default batch size: **8** (`AI_BATCH_SIZE`), maximum **20**
  (`AI_MAX_BATCH_SIZE`). A request may set `batchSize` within that range.
- Default rate limit: **12 requests/minute** (`AI_REQUESTS_PER_MINUTE`).
- Throttling applies only to `LLM` mode and only between batches. After each
  batch the service sleeps `60_000 / requestsPerMinute` ms (default 5000 ms).
- Progress is committed after each batch, so an interrupted job retains the
  work already completed.

### 2.5 Failure semantics

| Situation | Persisted outcome |
| --- | --- |
| HTTP error / timeout / quota | Every item in the batch `success=false` with the provider error |
| Model returns invalid JSON | Items parsed where possible; invalid items `success=false` |
| Model omits an item | That item `success=false` ("omitted this feedback item") |
| Local ML unreachable | Full rule-based result, provider `RULE_BASELINE` |
| Pub/Sub publish fails | Event processed locally; feedback not dropped |

A failed item is stored in `feedback_analysis` and its `feedback.status` is set
to `FAILED`. The analysis job ends `COMPLETED`, `PARTIAL` or `FAILED` based on
the failure count.

---

## 3. Local scikit-learn baseline

### 3.1 Dataset

- ~135 hand-written, **synthetic** examples in `ml-service/app/dataset.py`.
- Each example has text, a sentiment label (`POSITIVE`, `NEUTRAL`, `NEGATIVE`)
  and a category label.
- The dataset is deliberately small and balanced enough to train quickly on a
  CPU. It is **not** real customer data.

### 3.2 Models

| Target | Pipeline |
| --- | --- |
| Sentiment | `TfidfVectorizer(ngram_range=(1,2))` → `LogisticRegression` |
| Category | `TfidfVectorizer(ngram_range=(1,2))` → `LogisticRegression` |

Training uses a **stratified 70/30 train/test split** with `random_state=42`.
Artifacts (`sentiment.joblib`, `category.joblib`, `metrics.json`) are written to
`ml-service/models/`. If artifacts are missing, the service trains on first
start.

### 3.3 Measured hold-out results (synthetic)

These are the actual numbers in `ml-service/models/metrics.json`:

| Metric (sentiment) | Value |
| --- | --- |
| Train size | 94 |
| Test size | 41 |
| Accuracy | **0.6098** |
| Macro precision | 0.6580 |
| Macro recall | 0.6117 |
| Macro F1 | 0.5958 |

Per class:

| Class | Precision | Recall | F1 | Support |
| --- | --- | --- | --- | --- |
| NEGATIVE | 0.5294 | 0.6923 | 0.6000 | 13 |
| NEUTRAL | 0.8333 | 0.3571 | 0.5000 | 14 |
| POSITIVE | 0.6111 | 0.7857 | 0.6875 | 14 |

Confusion matrix (rows = actual, columns = predicted; labels
`NEGATIVE`, `NEUTRAL`, `POSITIVE`):

```text
[[9, 1, 3],
 [5, 5, 4],
 [3, 0, 11]]
```

Category model accuracy on the same hold-out split: **0.4634** (display only).

> These results describe a tiny synthetic sample. They are **not** a production
> benchmark, and the application repeats that caveat on the ML Evaluation page.

### 3.4 Service contract

| Endpoint | Request | Response |
| --- | --- | --- |
| `GET /health` | — | `{status, model, datasetType, trainedAt}` |
| `GET /metrics` | — | The metrics document above |
| `POST /analyze` | `{ "texts": ["..."] }` (1–200 non-empty) | `{model, predictions:[{sentiment, confidence, category, categoryConfidence}]}` |

The backend treats the service as optional. It probes `/health` with a short
timeout (`LOCAL_ML_TIMEOUT_MS`, default 4000 ms) and falls back cleanly.

---

## 4. Deterministic rule baseline (`RULE_BASELINE`)

`LexiconAnalyzer` is a transparent, dependency-free classifier used as the final
fallback and as the structural layer for `LOCAL_ML`. It is labelled
`RULE_BASELINE` / `RULE_BASED` everywhere and stores its signals in
`rawResponse` for auditability.

### 4.1 Sentiment

1. Tokenise the lower-cased text and accumulate a lexicon score.
2. Handle negation ("not good", "never works") by flipping the sign of the next
   scored token.
3. Apply phrase bonuses/penalties, for example:
   - "not working", "waste of money" → −3
   - "works great", "works perfectly" → +2.5
   - "cannot login", "charged twice" → −2.5
4. Add a rating prior: rating ≤ 2 → −1.5; rating ≥ 4 → +1.0.
5. Classify: score ≥ 1.0 → `POSITIVE`; score ≤ −1.0 → `NEGATIVE`; otherwise
   `NEUTRAL`.
6. Confidence: `min(0.9, 0.58 + |score| × 0.045)`.

### 4.2 Category, topic and structure

- Category keywords are grouped per `FeedbackCategory`; multi-word keyword
  matches score 2, single-word matches score 1. Extracted feature requests add
  to `FEATURE_REQUEST`.
- The highest-scoring category wins; ties resolve deterministically; no match
  falls back to `OTHER`.
- Topic is derived from the dominant matched keyword/phrase; subtopic stays
  null unless a second signal is present.
- Emotion is mapped from sentiment + urgency cues.
- Urgency/severity combine negative signals, bug/crash/security keywords and
  rating.
- Summary is an extractive, length-bounded restatement of the text; no new facts
  are introduced.
- Bug description is populated only when bug/crash/error signals are present.

---

## 5. Issue grouping and priority

Recurring negative/neutral feedback is grouped by **category + topic**. Each
group stores counts, first/last seen timestamps, dominant severity and a
priority score.

### 5.1 Priority score

```text
frequencyScore = min(1, log1p(count) / log1p(20))
negativeRatio  = negativeCount / count
severityScore  = clamp(averageSeverity / 4.0, 0, 1)
recencyScore   = exp(-daysSinceLastSeen / 30)
priorityScore  = 40*frequencyScore + 30*negativeRatio + 20*severityScore + 10*recencyScore
```

Severity is encoded as `LOW=1`, `MEDIUM=2`, `HIGH=3`, `CRITICAL=4` before
averaging.

### 5.2 Priority bands

| Score | Priority |
| --- | --- |
| ≥ 82 | `CRITICAL` |
| ≥ 62 | `HIGH` |
| ≥ 40 | `MEDIUM` |
| < 40 | `LOW` |

Rebuilding groups is idempotent: existing groups are updated, new ones created,
and groups with no remaining members removed. The rebuild response reports
created / updated / grouped / archived counts.

---

## 6. Feature-request prioritisation

Feature requests are extracted per feedback item, normalised to a key
(lower-case, trimmed, punctuation-stripped) and aggregated per product.

### 6.1 Priority score

```text
frequency = min(1, log1p(count) / log1p(25))
negativeRatio = negativeCount / count
urgency = min(1, averageUrgencyOrdinal / 3)   // LOW=0, MEDIUM=1, HIGH=2, CRITICAL=3
recency = exp(-daysSinceLastRequested / 30)
priorityScore = 40*frequency + 30*negativeRatio + 20*urgency + 10*recency
```

### 6.2 Priority bands

| Score | Priority |
| --- | --- |
| ≥ 80 | `CRITICAL` |
| ≥ 60 | `HIGH` |
| ≥ 40 | `MEDIUM` |
| < 40 | `LOW` |

Results are sorted by score, then by request count, then by recency. Each
feature exposes up to three example quotes drawn from the stored feedback.

---

## 7. Statistical anomaly detection

Anomalies are computed from **daily buckets** of negative feedback. Detection is
a real statistic, not a heuristic label: a day is flagged only when all
conditions hold.

### 7.1 Negative-volume spikes

```text
mean = average negative count over the previous 7 calendar days
std  = population standard deviation of those 7 values
score = current > mean ? (current - mean) / max(std, 0.5) : 0   // std floor 0.5
detected = current >= 3
        && mean > 0
        && current >= 1.5 * mean
        && score >= 2.0
```

### 7.2 Category spikes

The same rule is applied per category using that category's daily negative
counts, with an additional requirement that `score >= 2.5`.

### 7.3 Output

- At most **8** anomalies, sorted by score descending.
- Severity by score: `CRITICAL` ≥ 4, `HIGH` ≥ 3, otherwise `MEDIUM`.
- Each anomaly carries up to **3** evidence references (real feedback ids,
  truncated text, sentiment, submitted time).
- At least 8 daily data points are required before detection runs, to avoid
  flagging noise on a nearly empty series.

---

## 8. Duplicate-complaint clustering

`TextSimilarityService` implements TF-IDF + cosine similarity over feedback
text with no external dependency.

1. Tokenise, lower-case, strip punctuation and stopwords.
2. Build TF-IDF vectors across the candidate set + target.
3. Compute pairwise cosine similarity.
4. Union-find merges pairs above the threshold into clusters.
5. API default threshold is **0.62** (clamped to `[0.15, 0.9]`), with a cluster
   cap of 800 candidate items.

Clusters are reported with title suggestion, category, size, average
similarity, max similarity and up to 30 member feedback items. The algorithm is
intentionally simple and quadratic; it targets hundreds to low thousands of
items, not millions.

---

## 9. Provider comparison

`GET /api/products/{id}/analysis/comparison` reports agreement between an LLM
and the local pipeline **only where the same feedback has successful analyses
from both**. It returns:

- number of feedback items compared;
- sentiment agreements and percentage;
- category comparisons, agreements and percentage;
- counts of Gemini and local analyses.

If no item has both an LLM and a local analysis, all comparison counts are zero
and a note explains why. Nothing is estimated or extrapolated.

---

## 10. Grounded assistant (`LOCAL_GROUNDED`)

The assistant is a deterministic, retrieval-style analytics composer. It does
**not** call an external LLM.

1. Resolve the product and a valid time window (default last 30 days).
2. Compute overview, issues, features, anomalies and source aggregates from
   stored rows.
3. Classify the question into an intent (top issues, sentiment, features,
   anomalies, trends, sources, overall summary) using keyword matching.
4. Compose an answer **only** from the computed values, including the data
   window and grounded facts.
5. Attach up to a few real feedback items as evidence.
6. Warn when some feedback in the window has not been analysed.

Because every sentence is built from stored numbers, the assistant cannot
hallucinate a statistic or invent a customer quote. The provider label is always
`LOCAL_GROUNDED`, and the response carries an explicit warning to that effect.

---

## 11. Honesty and limitations

| Claim | Reality |
| --- | --- |
| "Trained model" | Trained on ~135 synthetic examples written by the authors. |
| Reported accuracy 0.6098 | Hold-out score on that synthetic sample only. |
| "LLM analysis" | Only when a Gemini/Vertex credential is configured and the call succeeds. |
| "Fallback" | Persisted as `LOCAL_ML` or `RULE_BASELINE`; never disguised as an LLM. |
| "Assistant AI" | Deterministic grounded analytics; no external model. |
| "Anomaly detection" | Real mean/std statistic with documented thresholds. |
| "Duplicate detection" | Real TF-IDF + cosine + union-find. |

Known limitations:

- Small synthetic training set; weak neutral-class recall.
- Category in the `LOCAL_ML` path remains rule-based.
- LLM output quality depends on the external model and was not runtime-verified
  without credentials.
- Duplicate clustering is quadratic.
- Analysis jobs run in-process, not on a distributed queue.
