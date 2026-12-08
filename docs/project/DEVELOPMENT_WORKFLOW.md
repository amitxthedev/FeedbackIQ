# Development Workflow

## Branching
- `main` is the primary branch.
- Create a feature/docs/test branch for each task.

Example:
```bash
git checkout -b docs/member3-architecture-diagram
```

## Local Setup
1. Copy `.env.example` to `.env` (do not commit `.env`).
2. Start services using Docker or local dev setup (see README).
3. Confirm backend, frontend, and ML service are reachable.

## Typical Task Flow
1. Pick an issue/task (`docs/project/GITHUB_COLLABORATION_TASKS.md`).
2. Reproduce or inspect the relevant code/docs.
3. Make a small, focused change.
4. Run relevant checks/tests.
5. Commit with a clear message.
6. Push branch and open PR.
7. Request review from teammates.

## Suggested Checks Before PR
- Frontend (if touched): `npm run lint`, `npm run build`
- Backend (if touched): `mvn test` (or targeted tests)
- ML service (if touched): `pytest`
- Docs: verify file paths/links and remove secrets/fake claims

## Commit/PR Hygiene
- No secrets, `.env`, logs, local DB files, or generated junk.
- No fake test evidence.
- Include exact commands run in PR description.
- If a test was not run, state that clearly.

## Git Safety for This Project
- Do not rewrite history to change authorship.
- Do not create fake commits for teammates.
- Do not force-push shared branches unless the team agrees and understands the impact.
