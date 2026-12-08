# Project Overview

## Project Title
**FeedbackIQ ? AI-Powered Customer Feedback Intelligence Platform**

## Academic Context
- Bachelor of Technology (B.Tech), Computer Science and Engineering
- Final-Year Group Project
- Project mentor: **Abhijit Tiwary**
- Team members: 4 (see `TEAM_AND_RESPONSIBILITIES.md`)

## Summary
FeedbackIQ is a full-stack web application for collecting and analyzing product feedback. It supports feedback import/manual entry, sentiment and category analysis, issue and feature-request grouping, analytics dashboards, and a grounded Ask AI assistant. The system uses a React frontend, Spring Boot backend, MySQL/H2 database, a Python FastAPI ML service, and optional Gemini API integration.

## Current Implementation (Repository State)
The repository contains a working codebase with:
- Backend API (`backend/`) with authentication, RBAC, product/feedback/analytics/admin endpoints.
- Frontend dashboard (`frontend/`) with product, feedback, analytics, AI, admin, and ML evaluation pages.
- ML service (`ml-service/`) with prediction, training, evaluation, registry, and DuckDB-backed data handling.
- SQL schema/index/seed scripts (`database/`).
- Docker Compose setup (`docker-compose.yml`) for MySQL + ML service + backend + frontend.
- Existing project documentation in `docs/` (architecture, API, DB, testing, deployment, SRS, etc.).

## Implementation Ownership
The initial end-to-end software implementation of FeedbackIQ, including the frontend, backend, database, machine learning service, AI integrations, analytics and technical documentation, was independently developed by Amit Rajwar.

Other team members are assigned project areas (Frontend, Backend, ML & Documentation). Their actual contributions, testing activities, improvements and documentation work will be recorded as they are completed.
