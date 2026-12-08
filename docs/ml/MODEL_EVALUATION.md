# Model Evaluation

## Purpose
This document describes how to evaluate the FeedbackIQ ML components and how to report results honestly.

## What Can Be Evaluated
- Local ML prediction API (`/health`, predict endpoint)
- Existing metrics files under `ml-service/models/` (e.g., `metrics.json`, version metrics)
- Retraining/evaluation scripts and pytest tests in `ml-service/tests/`

## Existing Metrics Artifacts (Repository)
The repository contains metric JSON files (for example):
- `ml-service/models/metrics.json`
- `ml-service/models/versions/v1/metrics.json` ... `v4/metrics.json`
- `ml-service/models/cfpb/cfpb_metrics.json`
- `ml-service/models/external_experiment.json`

These files are project artifacts. When reporting them academically, cite the file and the exact run context if known. Do not present them as new results unless you reproduced them.

## Reproducible Evaluation Steps (Example)
1. Start ML service locally.
2. Check health:
   ```bash
   curl http://127.0.0.1:8000/health
   ```
3. Run ML tests:
   ```bash
   cd ml-service
   pytest
   ```
4. If running training/evaluation scripts, record:
   - command used
   - dataset/source used
   - date/time
   - produced metrics files
   - environment (Python version, OS)

## Reporting Template

| Date | Environment | Command/Script | Dataset/Source | Metrics Output | Notes |
|---|---|---|---|---|---|
| YYYY-MM-DD | local/docker | `pytest` / script |  |  |  |

## Limitations / Cautions
- Do not claim accuracy/F1 improvements without a recorded run.
- Do not claim Gemini output quality without test prompts and observed responses.
- Separate "existing artifact metrics" from "newly executed evaluation".
