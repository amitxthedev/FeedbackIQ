<p align="center">
  <img src="docs/screenshots/branding/Brandlogo.svg" alt="FeedbackIQ logo" width="96" />
</p>

<h1 align="center">FeedbackIQ</h1>

<p align="center"><strong>AI-Powered Customer Feedback Intelligence</strong></p>

<p align="center">
  FeedbackIQ helps teams collect product feedback, analyze sentiment and themes, track issues and feature requests, and make better product decisions through a role-based dashboard.
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB" />
  <img alt="Spring Boot" src="https://img.shields.io/badge/Spring_Boot-1B1F23?style=flat-square&logo=springboot&logoColor=6DB33F" />
  <img alt="MySQL" src="https://img.shields.io/badge/MySQL-0F172A?style=flat-square&logo=mysql&logoColor=4479A1" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-0B1F1A?style=flat-square&logo=fastapi&logoColor=009688" />
  <img alt="Gemini" src="https://img.shields.io/badge/Google_Gemini-111111?style=flat-square&logo=googlegemini&logoColor=8E75FF" />
</p>


## Academic Project

- **Project name:** FeedbackIQ ? AI-Powered Customer Feedback Intelligence Platform
- **Degree:** Bachelor of Technology (B.Tech)
- **Department:** Computer Science and Engineering
- **Project type:** Final-Year Group Project
- **Team size:** 4 Members
- **Project mentor:** Abhijit Tiwary

## Project Team

| No. | Name | Role | GitHub |
|---|---|---|---|
| 1 | Amit Rajwar | Full-Stack Developer | [@amitxthedev](https://github.com/amitxthedev) |
| 2 | Gulshan Kumar | Frontend Developer | [@gulshankumar-dev](https://github.com/gulshankumar-dev) |
| 3 | Nikhil Kumar | Database & Testing | [@nikhilkumar-09](https://github.com/nikhilkumar-09) |
| 4 | Aryan Kumar Singh | ML Service & Documentation | [@aryan-dev1](https://github.com/aryan-dev1) |

**Project Mentor:** Abhijit Tiwary

These are the assigned team responsibilities for this collaborative B.Tech CSE final-year project. Actual completed contributions are tracked through GitHub issues and pull requests.

See [docs/project/TEAM_AND_RESPONSIBILITIES.md](docs/project/TEAM_AND_RESPONSIBILITIES.md) and [docs/project/IMPLEMENTATION_OWNERSHIP.md](docs/project/IMPLEMENTATION_OWNERSHIP.md) for responsibility and attribution details.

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


## Application Screenshots

### Landing & Authentication
![FeedbackIQ Landing Page](docs/screenshots/landing-page.png)
*Landing page presenting the product value proposition and platform overview.*

![FeedbackIQ Login](docs/screenshots/login-page.png)
*Secure login screen for role-based access.*

### Dashboard & Analytics
![FeedbackIQ Dashboard](docs/screenshots/dashboard.png)
*Main dashboard with feedback volume, sentiment mix, trends, and product insights.*

![Trend Analytics](docs/screenshots/trend-analytics.png)
*Trend analytics view for tracking feedback patterns over time.*

### Feedback Intelligence
![Feedback Management](docs/screenshots/feedback-management.png)
*Feedback explorer for reviewing, filtering, and inspecting incoming feedback.*

![Feedback Details](docs/screenshots/feedback-details.png)
*Detailed feedback view with analysis context.*

![Feature Requests](docs/screenshots/feature-requests.png)
*Grouped feature requests extracted from customer feedback.*

![Issue Tracking](docs/screenshots/issue-tracking.png)
*Issue tracking view for recurring product problems.*

### AI Assistant
![AI Assistant](docs/screenshots/ai-assistant.png)
*Ask AI assistant providing grounded answers based on stored analytics data.*

### Machine Learning
![ML Evaluation](docs/screenshots/ml-evaluation.png)
*ML evaluation and model status view (admin access).*

### Administration
![Admin Panel](docs/screenshots/admin-panel.png)
*Admin panel for user/role and system management.*

### Responsive Experience
<p>
  <img src="docs/screenshots/mobile-dashboard.png" alt="Mobile Dashboard" width="280" />
  <img src="docs/screenshots/mobile-feedback.png" alt="Mobile Feedback" width="280" />
</p>

*Responsive mobile views of the dashboard and feedback screens.*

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

## Contribution Guidelines

This repository is being prepared for transparent collaborative work. Please read:
- [CONTRIBUTING.md](CONTRIBUTING.md)
- [docs/project/DEVELOPMENT_WORKFLOW.md](docs/project/DEVELOPMENT_WORKFLOW.md)
- [docs/project/GITHUB_COLLABORATION_TASKS.md](docs/project/GITHUB_COLLABORATION_TASKS.md)

## License

No license file is currently included. Add a license before public distribution.
