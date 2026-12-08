# System Architecture (Project)

## Overview
FeedbackIQ is a 3-tier web application with an additional ML service.

- **Frontend (React/Vite):** UI for auth, product management, feedback import/explorer, analytics, issues/features, Ask AI, admin and ML pages.
- **Backend (Spring Boot):** REST API, JWT auth, RBAC, business logic, persistence, SSE, integration with ML service and Gemini provider.
- **Database:** MySQL in Docker/mysql profile; H2 in default dev profile.
- **ML Service (FastAPI):** sentiment/category prediction, training, retraining, evaluation, model registry, DuckDB storage helpers.

## Component Diagram

```mermaid
flowchart TB
    subgraph Client
        A[React SPA\nfrontend/src]
    end

    subgraph Backend[Spring Boot API\nbackend/src/main/java/com/feedbackiq]
        C[Controllers / Web Layer]
        S[Services]
        SEC[Security\nJWT + RBAC]
        R[JPA Repositories]
        AI[AI Providers\nGemini / Local ML / fallback]
    end

    subgraph Data
        DB[(MySQL or H2)]
    end

    subgraph ML[ML Service\nml-service/app]
        MAPI[FastAPI endpoints]
        MODEL[scikit-learn models\nTF-IDF + Logistic Regression]
        DDB[(DuckDB / local data files)]
    end

    subgraph External
        G[Gemini API]
    end

    A -->|/api/* JSON| C
    A -->|/api/events/stream SSE| C
    C --> SEC
    C --> S
    S --> R
    R --> DB
    S --> AI
    AI --> MAPI
    MAPI --> MODEL
    MAPI --> DDB
    AI --> G
```

## Backend Modules (actual packages)
- `web/` ? REST controllers (auth, products, feedback, analytics, assistant, admin, ML, ingestion, sources, etc.)
- `service/` ? business logic (analysis, analytics, assistant, ingestion, issues/features, ML integration)
- `security/` ? JWT service/filter, current user, security user details
- `config/` ? security config, app properties, OpenAPI, filters
- `domain/` ? JPA entities and enums
- `repository/` ? Spring Data repositories
- `ai/` ? Gemini/Local ML/Vertex/provider routing and analysis support
- `event/` ? ingestion/analysis events and SSE-related publishers/listeners

## Frontend Modules (actual)
- `src/pages/` ? route-level pages (Dashboard, Feedback Explorer, Ask AI, Admin, ML Evaluation, etc.)
- `src/components/layout.jsx` ? app shell/sidebar/topbar
- `src/components/ui/` ? reusable UI components
- `src/lib/api.js` ? API client wrappers
- `src/context/` ? auth/product/toast contexts

## Runtime Modes
- **Dev (default):** Spring profile `dev`, H2 database, local services.
- **MySQL profile / Docker:** Spring profile `mysql`, MySQL service, Docker network service names.

## Security
- JWT bearer authentication for protected endpoints.
- RBAC enforced in security config and UI route guards.
- Public endpoints include auth register/login, public feedback APIs, ingestion endpoints (with specific restrictions), health/docs.

## Notes
- This document describes the implemented structure at a high level. For endpoint-level details, see `docs/API_DOCUMENTATION.md`.
