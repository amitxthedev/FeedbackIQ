# Contributing to FeedbackIQ

This repository is a B.Tech CSE final-year group project. Contributions should be genuine, traceable, and submitted through GitHub issues and pull requests.

## Ground Rules

- Do not fabricate commits, test results, screenshots, or authorship.
- Do not commit secrets (`.env`, API keys, passwords, private keys).
- Do not rewrite Git history to manufacture contributor activity.
- Keep pull requests focused and small.
- Update documentation when behavior, setup, or APIs change.

## Getting Started

1. Clone the repository and create a branch from `main`.
2. Read `README.md` and `docs/project/DEVELOPMENT_WORKFLOW.md`.
3. Pick an issue or a task from `docs/project/GITHUB_COLLABORATION_TASKS.md`.
4. Make changes locally and test what you changed.
5. Open a pull request using the PR template.

## Branch Naming

Use descriptive branch names, for example:

- `docs/api-testing-report`
- `test/auth-validation-cases`
- `docs/ml-evaluation-notes`
- `fix/feedback-filter-bug` (only if fixing a real bug)

## Commit Messages

Use clear commit messages:

- `docs: add API testing checklist`
- `test: document login validation cases`
- `docs: update database ERD notes`

## Pull Requests

Every PR should include:

- What changed
- Why it changed
- Files/areas affected
- How it was verified (commands run, manual checks)
- Screenshots for UI changes (if applicable)

## Reporting Bugs

Use the bug report issue template and include:
- Steps to reproduce
- Expected vs actual behavior
- Environment (OS, browser, local/docker)
- Logs/screenshots (with secrets removed)

## Security

If you find an exposed secret:
- Do not post the secret in issues/PRs.
- Report it to the team immediately.
- Rotate/revoke the credential.
- Document the remediation steps.

## Code of Conduct (Basic)

Be respectful, review constructively, and keep discussions technical and project-focused.
