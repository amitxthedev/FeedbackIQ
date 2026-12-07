# FeedbackIQ

FeedbackIQ is a full-stack product feedback intelligence platform. It collects customer feedback, analyzes sentiment and themes, tracks issues and feature requests, and presents product insights through a role-based dashboard.

## What it does

- Imports feedback from CSV/Excel and structured sources
- Analyzes feedback with local ML and Gemini-powered workflows
- Tracks sentiment, categories, recurring issues, and feature requests
- Shows analytics dashboards, trends, and anomaly signals
- Provides a grounded Ask AI assistant for product questions
- Supports JWT authentication and role-based access (Admin / Product Manager)

## System Pipeline

```mermaid
flowchart LR
    A[Feedback Sources\nCSV / Excel / API / Manual] --> B[Ingestion & Validation]
    B --> C[(MySQL)]
    C --> D[Analysis Engine]
    D --> D1[Local ML Service\nFastAPI + scikit-learn]
    D --> D2[Gemini API\nGrounded AI responses / analysis]
    D1 --> E[Stored Results\nSentiment / Category / Confidence]
    D2 --> E
    E --> C
    C --> F[Spring Boot REST API\nJWT + RBAC + SSE]
    F --> G[React Dashboard\nCharts / Tables / Ask AI]
```

## Architecture

| Layer | Stack |
|---|---|
| Frontend | React, Vite, Tailwind CSS, shadcn/ui, Recharts |
| Backend | Java 17, Spring Boot 3, Spring Security (JWT), JPA/Hibernate |
| ML Service | Python, FastAPI, scikit-learn (TF-IDF + Logistic Regression) |
| Database | MySQL 8.4 |
| AI | Gemini API (configured via environment), local ML fallback |
| Delivery | Docker Compose, Nginx (frontend container) |

## Repository Structure

```text
FeedbackIQ/
??? backend/        # Spring Boot API
??? frontend/       # React + Vite dashboard
??? ml-service/     # FastAPI ML service
??? database/       # MySQL schema/index/seed SQL
??? docs/           # Project documentation
??? sample-data/    # Sample feedback files
??? scripts/        # Utility/test scripts
??? docker-compose.yml
??? .env.example
```

## Core Modules

- **Dashboard:** feedback volume, sentiment mix, trends, categories, issues, anomalies, ML status
- **Feedback Explorer:** search/filter/review feedback records
- **AI Analysis:** run and track analysis jobs
- **Ask AI:** grounded product Q&A using stored analytics + Gemini (with fallback)
- **ML Evaluation:** model metrics, versions, training history (admin)
- **Data Imports / Sources:** ingestion workflows and source management
- **Admin:** user/role management and system controls

## Quick Start (Docker)

### 1. Configure environment

```bash
cp .env.example .env
```

Set required values in `.env` (DB credentials, JWT secret, Gemini key if used).

### 2. Start the stack

```bash
docker compose up --build
```

### 3. Open services

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8080`
- ML Service: `http://localhost:8000`

## Local Development

### Backend

```bash
cd backend
mvn spring-boot:run
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### ML Service

```bash
cd ml-service
python -m venv .venv
# Windows
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## Environment Notes

- Do not commit `.env` or secrets.
- Gemini features require `GEMINI_API_KEY`.
- The assistant is designed to be grounded in stored analytics; Gemini is used with fallback handling.

## Testing

Frontend:
```bash
cd frontend
npm run lint
npm run build
```

Backend:
```bash
cd backend
mvn test
```

ML service:
```bash
cd ml-service
pytest
```

## License

Add your license here (MIT/Apache-2.0/etc.) before making the repository public.
