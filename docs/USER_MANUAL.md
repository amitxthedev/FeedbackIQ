# FeedbackIQ — User Manual

This manual walks through every screen and the main end-to-end workflows. It
assumes the application is already running (see `INSTALLATION_GUIDE.md`).

> **Data note.** The seeded workspace is **synthetic** demo data and is labelled
> as such in the UI. Treat it as a demonstration, not real customer feedback.

---

## 1. Getting started

### 1.1 Create an account

1. Open `http://localhost:5173`.
2. Click **Get started** / **Register**.
3. Enter a full name, email, and a password of at least 8 characters containing
   a letter and a number.
4. Submit. You are signed in automatically and land on the dashboard.

### 1.2 Sign in

1. Open `/login`.
2. Enter your email and password.
3. Submit.

Development accounts:

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@feedbackiq.local` | `Admin@12345` |
| Product manager | `demo@feedbackiq.local` | `Demo@12345` |

If a session expires, the app clears the token and returns you to the login page
with a "Session expired" notice.

### 1.3 Navigation

The sidebar is grouped:

- **Workspace** — Dashboard, Products.
- **Product intelligence** — Feedback Explorer, Issue Tracking, Feature Requests,
  Trend Analytics, AI Analysis, AI Assistant (all product-scoped).
- **Platform** — Data Sources, Import History, ML Evaluation, Settings.
- **Admin** — visible only to administrators.

The top bar contains the product switcher, notifications, and your profile menu.
Product-scoped pages require an active product; if none is selected, choose one
from the switcher or open a product first.

---

## 2. Product workspaces

### 2.1 Create a product

1. Go to **Products**.
2. Click **New product**.
3. Fill in:
   - **Name** (required, unique for your account),
   - **Description** (optional),
   - **Category** and **Industry** (optional),
   - **Status** (`ACTIVE`, `PAUSED`, `ARCHIVED`),
   - **Auto-analyse new feedback** (on/off),
   - **Public web form enabled** (on/off).
4. Save.

Each product gets a random **public key** used by the public form and the
ingestion API.

### 2.2 Product details

Open a product card to see:

- workspace profile and configuration,
- the public feedback form URL with a **copy** action,
- recent feedback,
- top issues by priority,
- edit / archive controls.

### 2.3 Switch products

Use the product switcher in the top bar. The selection is remembered across
navigation. Switching while on a product subpage keeps you on the equivalent
page for the newly selected product.

### 2.4 Regenerate the public key

From the product's public-form section, regenerate the key. The previous public
URL stops working immediately — update any shared links.

### 2.5 Archive a product

Archiving hides the product from active use and stops new public submissions.
You are asked to confirm. Archived products can be filtered in the product list.

---

## 3. Getting feedback in

There are four ingestion routes.

### 3.1 Import a CSV or Excel file

1. Select the product.
2. Go to **Import History** (the page is titled **Ingest feedback**).
3. Choose a `.csv`, `.xls`, or `.xlsx` file (max 10 MB, max 5000 rows).
4. The app previews the file and shows the **detected mapping**:
   text, author, email, rating, date, external id.
5. Confirm the import.
6. Review the summary: total, success, duplicates, failures, queued for
   analysis, and any row-level errors.

Accepted header aliases include `text`, `feedback`, `comment`, `review`,
`message` for the required text column, plus common variants for author, email,
rating, date and external id. A file with no recognisable text column is
rejected before import.

The bundled `sample-data/feedback-sample.csv` (20 synthetic rows) is a safe way
to try this.

### 3.2 Add feedback manually

1. Open the product.
2. Use the **Add feedback** action.
3. Enter the feedback text (3–5000 characters), optional author name/email,
   a rating (1–5), submission date, and an external id.
4. Submit.

Exact duplicate text for the same product is rejected with a conflict message.

### 3.3 Public feedback form

1. Enable **Public web form** on the product.
2. Copy the public URL (`/public/feedback/<publicKey>`) from product details.
3. Share it with respondents. The page shows the product name, a text box,
   optional name/email and rating.
4. On submit, the respondent sees a thank-you message.

Public endpoints expose only the product name/description/category/industry and
whether the form is open. They never expose owner details or internal counts.
If the form is disabled or the product is archived, respondents see a "form is
currently closed" message.

### 3.4 REST ingestion

External systems can post feedback to `/api/ingest/{publicKey}` with JSON
containing `text` and optional metadata. See `API_DOCUMENTATION.md`. Duplicate
text returns `409`.

### 3.5 Automatic analysis on ingest

If the product has **Auto-analyse** enabled, newly ingested feedback is queued
for analysis after the ingest transaction commits. A failure during analysis
does not roll back the import. If auto-analysis is off (the demo product
intentionally has it off), run a batch job manually — see §4.

---

## 4. AI analysis

### 4.1 Run a batch job

1. Select the product and open **AI Analysis**.
2. Choose a **scope**:
   - **Pending feedback only** — default for new imports,
   - **Previously failed records** — retry failures,
   - **All feedback** — re-analyse everything.
3. Optionally choose a **provider** (`Auto`, Gemini, Vertex AI, Local ML) and a
   **batch size** (1–20).
4. Start the job.

The job appears in the **Analysis jobs** table with status `QUEUED` →
`RUNNING` → `COMPLETED` / `PARTIAL` / `FAILED`, and live processed/failed
counts. Progress is committed after each batch; you can leave the page and
return.

`Auto` resolves to Gemini if configured, otherwise Vertex AI, otherwise the
local provider. The provider shown on each result is the one that actually ran.

### 4.2 Provider status

The same page lists the live availability of Gemini, Vertex AI, and the local
provider, including the local ML model name and whether the Python service is
reachable. These values come from the backend, not a static claim.

### 4.3 Analyse a single item

Open a feedback item and use **Re-analyse**. The result, provider, latency and
any error are recorded in the **Analysis history** panel.

### 4.4 Override a classification

On the feedback detail page, choose **Override classification** to correct
sentiment, category, severity, urgency, or summary. The override is saved as a
manual analysis entry so the history remains auditable.

---

## 5. Feedback Explorer

1. Select a product and open **Feedback Explorer**.
2. Use the filters: text search, sentiment, category, source, urgency, analysis
   status, date range.
3. Sort and page through the results.
4. Click a row to open **Feedback Detail**.

Feedback Detail shows:

- the original text and metadata,
- the current structured analysis (sentiment, category, topic, emotion,
  urgency, severity, summary, bug description, feature requests),
- every analysis run, including failures and provider/model,
- similar feedback computed with TF-IDF cosine similarity,
- re-analyse and override actions.

Rows that have not been analysed show a clear **Not analysed** badge.

---

## 6. Issue Tracking

Issue groups are clusters of negative/neutral feedback sharing a category and
topic.

1. Open **Issue Tracking**.
2. Filter by priority, status, category, or search.
3. Review the priority score, mention count, negative share and severity.
4. Open an issue to see its linked feedback and top phrases.
5. Change status between **Open**, **Acknowledged** and **Resolved**.
6. Use **Rebuild groups** after importing or re-analysing feedback.

Priority combines frequency (40%), negative ratio (30%), average severity (20%)
and recency (10%), with bands Critical ≥82, High ≥62, Medium ≥40.

---

## 7. Feature Requests

1. Open **Feature Requests** (titled **Roadmap demand**).
2. Search or filter by priority.
3. Each request shows request count, negative context, priority and score, plus
   example quotes.
4. Open a request to see related feedback.

Priority combines volume (40%), negative context (30%), urgency (20%) and
recency (10%), with bands Critical ≥80, High ≥60, Medium ≥40. Features are
extracted from analysed feedback; if none have been detected, the page explains
why the list is empty.

---

## 8. Trend Analytics

Open **Trend Analytics** (titled **Sentiment over time**).

- Choose **Daily**, **Weekly**, or **Monthly** granularity.
- Adjust the date range.
- Review:
  - the sentiment trend chart (positive / negative / neutral),
  - feedback volume per bucket,
  - the sentiment breakdown for the window,
  - week-over-week movement.

The **Dashboard** summarises the same data: totals, sentiment mix, average
rating, weekly change, top categories/topics, priority issues, anomalies, recent
negative feedback and feature demand.

---

## 9. AI Assistant

1. Open **AI Assistant** (titled **Ask your feedback data**).
2. Type a question, for example:
   - "What are the top issues right now?"
   - "How is sentiment trending?"
   - "What features are most requested?"
   - "Are there any unusual spikes?"
3. Submit, or pick a suggested question.

The answer includes:

- a written summary,
- **grounded facts** with the values used,
- **evidence** links to real feedback,
- the data window,
- the provider label `LOCAL_GROUNDED` and a warning that no external LLM is
  called.

The assistant answers only from stored analytics, so it cannot invent numbers or
quotes. It warns when part of the window is still unanalysed.

---

## 10. ML Evaluation

Open **ML Evaluation** (titled **Local model evaluation**).

- A banner states the training data is synthetic.
- **Dataset & training** shows dataset type, train/test sizes, and model name.
- Headline metrics: accuracy, macro precision, macro recall, macro F1.
- **Per-class metrics** table and the confusion matrix.
- If the ML service is unreachable, the page says metrics are unavailable rather
  than showing stale or invented values.

These are the real hold-out metrics from the training script on the synthetic
sample. They are not a production benchmark.

---

## 11. Data Sources

Open **Data Sources** (titled **Feedback channels**).

- Ten built-in channels are listed: CSV upload, Excel upload, manual, web form,
  REST API, Play Store, survey, social media, sample dataset, other.
- Each row shows whether it is active, how much feedback it has, and the last
  ingest time.
- A source is a **channel definition**, not a live third-party connection.
  Importing a CSV tagged `CSV_UPLOAD` increments that source's count.

---

## 12. Import History

- Shows every upload job for the current product.
- Each row includes file name, source, status, totals, duplicates, failures,
  and timestamps.
- Open a job to see row-level errors.
- The same page hosts the upload and preview controls.

---

## 13. Settings

### 13.1 Profile

Update your full name and email. Saving returns a refreshed token. A duplicate
email is rejected.

### 13.2 Password

Enter your current password and a new password (8–72 characters, at least one
letter and one digit). Passwords are stored as BCrypt hashes.

### 13.3 System status

**Settings → System status** shows live values, not configuration claims:

- application name, version, active profile, database,
- whether Gemini and Vertex AI are configured,
- the active AI provider,
- local ML configuration, reachability and model,
- BigQuery enabled/project/dataset,
- Pub/Sub enabled/mode,
- total feedback, total analyses, pending analyses,
- generation timestamp.

### 13.4 Integrations

From the same area you can inspect provider availability, BigQuery mode and
Pub/Sub mode. A BigQuery sync writes to BigQuery when enabled and configured;
otherwise it writes NDJSON locally and reports `LOCAL_NDJSON_EXPORT`.

---

## 14. Admin Panel

Visible only to users with the `ADMIN` role. Non-admins receive `403` from the
API and are redirected away in the UI.

- **Platform statistics**: users, products, feedback, analyses, failures,
  notifications.
- **User accounts**: search, view roles and product counts, enable/disable an
  account, and change roles.
- **Audit trail**: paginated security-relevant actions such as logins, product
  changes, imports, analyses and admin updates.

Role changes take effect on the user's next request.

---

## 15. Notifications

The bell in the top bar shows an unread count. Open it to see notifications for
anomalies, critical issues, ingestion, analysis and general information. You can
mark one or all as read, and follow a notification's link to the relevant page.

---

## 16. Common tasks cheat-sheet

| Goal | Steps |
| --- | --- |
| Try the app quickly | Log in as demo → open the seeded product → browse Dashboard/Issues/Features/Analytics/Assistant. |
| Import sample data | Product → Import History → choose `sample-data/feedback-sample.csv` → import. |
| Analyse pending feedback | Product → AI Analysis → scope Pending → start. |
| See what to fix first | Issue Tracking (priority score) and Feature Requests (demand score). |
| Find a spike | Dashboard → Anomalies, or Trend Analytics, or ask the assistant. |
| Retry failed analyses | AI Analysis → scope Previously failed. |
| Share a feedback form | Product details → copy public form URL. |
| Correct a classification | Feedback Detail → Override classification. |
| Check model honesty | ML Evaluation (synthetic banner + real metrics). |
| Check provider status | Settings → System status / AI providers. |
| Manage users | Admin panel (admin only). |

---

## 17. Troubleshooting for users

| Problem | What to do |
| --- | --- |
| "No product selected" | Pick a product in the top-bar switcher. |
| Import says all rows duplicate | The same text already exists for this product; edit the source or use a new product. |
| Analysis status stays Pending | Auto-analyse may be off; run a batch job, or check that the ML service/keys are configured. |
| Results labelled `RULE_BASELINE` | The ML service is unreachable; start it or accept the rule fallback. |
| Assistant says data is limited | Widen the date range or analyse more feedback. |
| ML Evaluation shows unavailable | Start the Python service on port 8000. |
| Cannot see Admin panel | Your account lacks the `ADMIN` role. |
| Public form is closed | The product has the web form disabled or is archived. |
| Session expired | Sign in again. |

---

## 18. Data and privacy notes

- The bundled demo data is synthetic and labelled in the UI.
- Feedback is scoped to a product and visible only to its owner (and admins).
- Public endpoints expose only minimal product information.
- Uploaded files are parsed, not executed; spreadsheet formulas are not
  evaluated.
- API keys are never logged, and Gemini error bodies are redacted.
