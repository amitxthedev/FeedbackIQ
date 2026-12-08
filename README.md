# FeedbackIQ

FeedbackIQ is a web-based customer feedback intelligence platform developed as a B.Tech CSE final-year group project. The project collects product feedback, analyzes sentiment and themes, groups related issues and feature requests, and presents insights through a role-based dashboard.

## Academic Project

- **Project name:** FeedbackIQ ? AI-Powered Customer Feedback Intelligence Platform
- **Degree:** Bachelor of Technology (B.Tech)
- **Department:** Computer Science and Engineering
- **Project type:** Final-Year Group Project
- **Team size:** 4 Members
- **Project mentor:** Abhijit Tiwary

## Team Members

| No. | Name | GitHub Username | Assigned Area |
|---|---|---|---|
| 1 | Amit Rajwar | [@amitxthedev](https://github.com/amitxthedev) | Full-Stack Development & Integration |
| 2 | Nikhil Kumar | [@nikhilkumar-09](https://github.com/nikhilkumar-09) | Frontend |
| 3 | Aryan Kumar Singh | [@aryan-dev1](https://github.com/aryan-dev1) | Backend |
| 4 | Gulshan Kumar | [@gulshankumar-dev](https://github.com/gulshankumar-dev) | Machine Learning & Documentation |

## Implementation Ownership

The initial end-to-end software implementation of FeedbackIQ, including the frontend, backend, database, machine learning service, AI integrations, analytics and technical documentation, was independently developed by Amit Rajwar.

The other team members are assigned their respective project areas. Their actual contributions, testing activities, improvements and documentation work will be recorded as they are completed.

## Problem Statement

Product teams receive feedback from many channels (reviews, forms, support messages, CSV imports). Manual analysis is slow and inconsistent, making it difficult to identify recurring issues, urgent complaints, and requested features. FeedbackIQ provides a single workflow to import feedback, analyze it, and review actionable product insights.

## Objectives

- Provide a central system for collecting and managing product feedback.
- Classify feedback by sentiment and category using a local ML service with fallback logic.
- Support AI-assisted analysis workflows (Gemini integration) where configured.
- Detect/group recurring issues and feature requests for product review.
- Provide dashboards and analytics for feedback trends and sentiment.
- Support role-based access for administrative and product management tasks.

## Major Features

- **Authentication & RBAC:** JWT-based login/register/profile APIs; Admin and Product Manager roles.
- **Product workspace:** Create and manage products; product-scoped feedback and analytics.
- **Feedback ingestion:** CSV/Excel upload, manual entry, public feedback form endpoint, and ingestion job tracking.
- **Feedback explorer:** Search/filter feedback records and view feedback details.
- **AI/ML analysis:** Local ML service (FastAPI + scikit-learn TF-IDF/Logistic Regression) for sentiment/category prediction; Gemini provider/fallback wiring in backend.
- **Ask AI:** Product-scoped assistant endpoint/UI that returns grounded answers based on stored analytics data.
- **Analytics dashboard:** Sentiment mix, trends, categories, issue/feature summaries, anomaly indicators, and ML status.
- **Issue & feature tracking:** Grouped issues and feature requests with priority/status-oriented views.
- **ML evaluation (admin):** Model metrics, versions, and training/evaluation endpoints exposed by ML service and backend admin pages.
- **Real-time updates:** SSE endpoint for event streaming (`/api/events/stream`).

## System Architecture

```mermaid
flowchart LR
    U[User / Admin / Product Manager] --> FE[React + Vite Frontend]
    FE -->|REST / JWT| BE[Spring Boot Backend]
    FE -->|SSE| BE
    BE --> DB[(MySQL / H2 in dev)]
    BE --> ML[Python ML Service\nFastAPI + scikit-learn + DuckDB]
    BE --> GEM[Gemini API\noptional]
    ML --> BE
    GEM --> BE
    BE --> FE
```

For implementation details, see:
- [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md)
- [docs/project/SYSTEM_ARCHITECTURE.md](docs/project/SYSTEM_ARCHITECTURE.md)
- [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, shadcn/ui components, Recharts, Axios, React Router |
| Backend | Java 17, Spring Boot 3.3.5, Spring Security, JWT (jjwt), Spring Data JPA, Spring Validation, Springdoc OpenAPI |
| ML Service | Python, FastAPI, scikit-learn, DuckDB, pandas/NumPy (see `ml-service/requirements.txt`) |
| Database | MySQL 8.4 (Docker/mysql profile), H2 (default dev profile) |
| AI Integration | Google Gemini API (optional, configured via environment variables) |
| Dev/Runtime | Docker Compose, Nginx (frontend container), Maven, npm |

## Repository Structure

```text
FeedbackIQ/
|-- backend/                 # Spring Boot REST API
|-- frontend/                # React + Vite dashboard
|-- ml-service/              # FastAPI ML service (training/prediction/evaluation)
|-- database/                # MySQL schema/index/seed SQL
|-- docs/                    # Project and technical documentation
|-- sample-data/             # Sample CSV files for testing/import
|-- scripts/                 # Local helper scripts
|-- docker-compose.yml       # Local multi-service setup
|-- .env.example             # Environment variable template
`-- README.md
```

## Installation

### Prerequisites

- Git
- Docker Desktop (recommended for full-stack run)
- Or for local manual run:
  - Java 17+
  - Maven 3.9+ (or use a compatible Maven install)
  - Node.js 18+ and npm
  - Python 3.10+ (for ML service)

### Clone

```bash
git clone https://github.com/amitxthedev/FeedbackIQ.git
cd FeedbackIQ
```

## Environment Configuration

1. Copy the example environment file:

```bash
cp .env.example .env
```

2. Update values in `.env` as needed.

Important variables (see `.env.example` for full list):

- `SPRING_PROFILES_ACTIVE` (`dev` uses H2, `mysql` uses MySQL)
- `JWT_SECRET`
- `MYSQL_*` (for MySQL profile/Docker)
- `GEMINI_API_KEY` (optional; enables Gemini provider when configured)
- `LOCAL_ML_URL` / `LOCAL_ML_ENABLED`

Do not commit `.env` or real credentials.

## Database Setup

### Option A: Docker Compose (MySQL)
Docker Compose mounts `./database` into MySQL init directory and runs:
- `database/01_schema.sql`
- `database/02_indexes.sql`
- `database/03_seed.sql` (seed data)

### Option B: Manual MySQL
Run the SQL scripts in order against a MySQL 8+ instance:

```bash
mysql -u root -p < database/01_schema.sql
mysql -u root -p < database/02_indexes.sql
mysql -u root -p < database/03_seed.sql
```

Then start backend with `SPRING_PROFILES_ACTIVE=mysql` and valid `MYSQL_*` env vars.

### Dev default (H2)
When running backend with default `dev` profile, it uses a local H2 database (no MySQL setup required).

## Run the Project

### Option A: Docker (recommended)

```bash
docker compose up --build
```

Services:
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8080`
- ML Service: `http://localhost:8000`
- MySQL: `localhost:3306`

### Option B: Run locally (manual)

#### 1. Backend (Spring Boot)

```bash
cd backend
mvn spring-boot:run
```

Default dev backend URL: `http://localhost:8080`

#### 2. Frontend (React/Vite)

```bash
cd frontend
npm install
npm run dev
```

Default frontend URL: `http://localhost:5173`

#### 3. ML Service (FastAPI)

```bash
cd ml-service
python -m venv .venv
# Windows
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

ML health endpoint: `http://localhost:8000/health`

## API Documentation

- Swagger UI (backend running): `http://localhost:8080/swagger-ui.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`
- Project API reference: [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)

## Testing

### Frontend
```bash
cd frontend
npm run lint
npm run build
```

### Backend
```bash
cd backend
mvn test
```

### ML Service
```bash
cd ml-service
pytest
```

See [docs/TESTING_DOCUMENTATION.md](docs/TESTING_DOCUMENTATION.md) and [docs/testing/TESTING_STRATEGY.md](docs/testing/TESTING_STRATEGY.md) for the test plan and test-case template. Do not record test results as passed unless they were executed in your environment.

## Screenshots

Add screenshots/GIFs here (dashboard, feedback explorer, Ask AI, analytics, admin/ML pages).

- `docs/screenshots/dashboard.png` (placeholder)
- `docs/screenshots/feedback-explorer.png` (placeholder)
- `docs/screenshots/ask-ai.png` (placeholder)

## Contribution Guidelines

This repository is being prepared for transparent collaborative work. Please read:
- [CONTRIBUTING.md](CONTRIBUTING.md)
- [docs/project/DEVELOPMENT_WORKFLOW.md](docs/project/DEVELOPMENT_WORKFLOW.md)
- [docs/project/GITHUB_COLLABORATION_TASKS.md](docs/project/GITHUB_COLLABORATION_TASKS.md)

## License

No license file is currently included. Add a license before public distribution.
