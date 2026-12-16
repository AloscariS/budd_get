# budd_get
Only work with AloscariS/budd_get. Python runs inside .venv only.
Backend: FastAPI + SQLAlchemy; frontend: Next.js + TypeScript.
Run migrations before the API. Never commit .env, database files or credentials.
Money is integer cents. Missing budget differs from zero. Every query is owner scoped.
Keep services small; use composition and Google-style docstrings for public functions.
Checks: `.venv/Scripts/python -m pytest backend/tests`, `npm.cmd run check --prefix frontend`.
See docs/architecture.md for domain rules.
