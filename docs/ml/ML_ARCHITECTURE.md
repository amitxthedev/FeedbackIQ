# ML Architecture

## Overview
FeedbackIQ includes a Python ML service (`ml-service/`) used by the backend for feedback classification and model management.

## Components
- **FastAPI app:** `ml-service/app/main.py` (API endpoints)
- **Training:** `ml-service/app/train.py`, `ml-service/app/cfpb/train.py`, `ml-service/app/external_train.py`
- **Evaluation:** `ml-service/app/evaluation.py`, `ml-service/app/external_experiment.py`
- **Dataset/labels/storage:** `ml-service/app/dataset.py`, `labels.py`, `duckdb_store.py`, `model_store.py`, `registry.py`
- **Model artifacts/metrics:** `ml-service/models/` (metrics/registry JSON tracked; joblib binaries may exist locally/tracked depending on gitignore rules)

## Backend Integration
- Backend AI/provider classes: `backend/src/main/java/com/feedbackiq/ai/`
- Local ML client/provider route requests to ML service (`LOCAL_ML_URL`)
- Assistant/analysis services use configured providers (Gemini/local/fallback paths depending on config and availability)

## Core Capabilities (from code/docs)
- Sentiment/category prediction endpoints
- Model health/status endpoints
- Training/retraining endpoints and scripts
- Evaluation metrics and versioned model metadata
- CFPB/experimental training scripts and DuckDB storage

## Data/Storage Notes
- DuckDB is used in the ML service for local dataset/experiment storage workflows.
- Large/local data files (e.g., `ml-service/data/*.duckdb`) should not be committed.
- `ml-service/models/*.joblib` ignore rule exists but nested version joblib files are currently tracked; see audit report.

## Limitations (to validate with actual runs)
- Model quality depends on dataset quality and label coverage.
- Gemini features depend on valid API configuration and network availability.
- Evaluation results should be reported from actual executed runs, not assumptions.
