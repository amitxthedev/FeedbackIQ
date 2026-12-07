# FeedbackIQ

FeedbackIQ is a full-stack product feedback intelligence platform. It collects customer feedback, analyzes sentiment and themes, tracks issues and feature requests, and presents product insights through a role-based dashboard.

<p>
  <img alt="React" src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-1B1B1F?style=for-the-badge&logo=vite&logoColor=646CFF" />
  <img alt="Spring Boot" src="https://img.shields.io/badge/Spring_Boot-1B1F23?style=for-the-badge&logo=springboot&logoColor=6DB33F" />
  <img alt="MySQL" src="https://img.shields.io/badge/MySQL-0F172A?style=for-the-badge&logo=mysql&logoColor=4479A1" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-0B1F1A?style=for-the-badge&logo=fastapi&logoColor=009688" />
  <img alt="scikit-learn" src="https://img.shields.io/badge/scikit--learn-1F2937?style=for-the-badge&logo=scikitlearn&logoColor=F7931E" />
  <img alt="Google Gemini" src="https://img.shields.io/badge/Google_Gemini-111111?style=for-the-badge&logo=googlegemini&logoColor=8E75FF" />
</p>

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
    A[Feedback Sources<br/>CSV / Excel / API / Manual] --> B[Ingestion & Validation]
    B --> C[(MySQL)]
    C --> D[Analysis Engine]
    D --> D1[Local ML Service<br/>FastAPI + scikit-learn]
    D --> D2[Gemini API<br/>Grounded AI responses / analysis]
    D1 --> E[Stored Results<br/>Sentiment / Category / Confidence]
    D2 --> E
    E --> C
    C --> F[Spring Boot REST API<br/>JWT + RBAC + SSE]
    F --> G[React Dashboard<br/>Charts / Tables / Ask AI]
```

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | <img src="https://cdn.simpleicons.org/react/61DAFB" width="16" height="16" alt="React" /> React, <img src="https://cdn.simpleicons.org/vite/646CFF" width="16" height="16" alt="Vite" /> Vite, <img src="https://cdn.simpleicons.org/tailwindcss/06B6D4" width="16" height="16" alt="Tailwind CSS" /> Tailwind CSS, shadcn/ui, Recharts |
| Backend | <img src="https://cdn.simpleicons.org/springboot/6DB33F" width="16" height="16" alt="Spring Boot" /> Spring Boot 3, Java 17, Spring Security (JWT), JPA/Hibernate |
| ML Service | <img src="https://cdn.simpleicons.org/fastapi/009688" width="16" height="16" alt="FastAPI" /> FastAPI, <img src="https://cdn.simpleicons.org/python/3776AB" width="16" height="16" alt="Python" /> Python, <img src="https://cdn.simpleicons.org/scikitlearn/F7931E" width="16" height="16" alt="scikit-learn" /> scikit-learn |
| Database | <img src="https://cdn.simpleicons.org/mysql/4479A1" width="16" height="16" alt="MySQL" /> MySQL 8.4 |
| AI | <img src="https://cdn.simpleicons.org/googlegemini/8E75FF" width="16" height="16" alt="Gemini" /> Google Gemini API (with grounded fallback) |
| Delivery | <img src="https://cdn.simpleicons.org/docker/2496ED" width="16" height="16" alt="Docker" /> Docker Compose, Nginx |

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
