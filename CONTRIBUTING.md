# Contributing to FeedbackIQ

This repository is a B.Tech CSE final-year group project. Contributions should be genuine, traceable, and submitted through GitHub issues and pull requests.

## Ground Rules

- Do not fabricate commits, test results, screenshots, or authorship.
- Do not commit secrets (`.env`, API keys, passwords, private keys).
- Do not rewrite Git history to manufacture contributor activity.
- Keep pull requests focused and small.
- Update documentation when behavior, setup, or APIs change.
- Do not attribute existing implementation to someone who did not author it.

## Team Workflow (Use Your Own GitHub Account)

Each member must contribute from their own GitHub account.

1. **Accept/access the repo** (collaborator invite from repo owner).
2. **Clone the repo**:
   ```bash
   git clone https://github.com/amitxthedev/FeedbackIQ.git
   cd FeedbackIQ
   ```
3. **Configure your own Git identity (local to this repo)**:
   ```bash
   git config user.name "Your Name"
   git config user.email "your-github-email@example.com"
   ```
4. **Create a branch from `main`** (never commit directly to `main`):
   ```bash
   git checkout main
   git pull origin main
   git checkout -b <type>/<short-task-name>
   ```
5. Make changes, test what you changed, then commit and push:
   ```bash
   git add <files>
   git commit -m "type: short description"
   git push -u origin <branch-name>
   ```
6. **Open a Pull Request** to `main` from your branch.
7. Respond to review comments and update the PR.

## Branch Naming

Use descriptive branch names:

- `frontend/responsive-dashboard-check`
- `backend/auth-rbac-tests`
- `ml/evaluation-methodology-doc`
- `docs/api-setup-update`
- `fix/<real-bug-name>`

## Commit Messages

Use clear commit messages:

- `docs: add API testing checklist`
- `test: document login validation cases`
- `fix: handle empty feedback import error`
- `docs: update ML evaluation methodology`

## Pull Request Guidelines

Every PR should include:

- What changed
- Why it changed
- Files/areas affected
- How it was verified (commands run, manual checks)
- Screenshots for UI changes (if applicable)
- Linked issue (`Closes #...`)

Before opening a PR:
- [ ] Branch is up to date with `main` (or rebased/merged as requested)
- [ ] No secrets or `.env` committed
- [ ] No fabricated test results/contributions
- [ ] Relevant checks run (or explicitly marked not run)

## Issue & Task Workflow

- Use prepared tasks in `docs/project/GITHUB_COLLABORATION_TASKS.md` and `docs/project/GITHUB_ISSUES_PLAN.md`.
- Open/assign a GitHub issue before starting work.
- Keep issue status/comments factual.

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
