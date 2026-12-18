# Architecture and invariants

FastAPI owns rules, authentication and persistence. Next.js serves the interface
and proxies `/api` to FastAPI on the same origin. SQLAlchemy sessions commit only
after a successful request; failed operations roll back. Alembic owns the schema.

- Monetary values are positive integer EUR cents. Category kind determines sign.
- Categories have immutable IDs, owner, kind, display order and optional parent.
  Only two levels exist. Parents and children must share owner and kind.
- Category totals include direct movements and children once. Budget comparisons
  are independent: never sum parent and child budgets into a global target.
- A missing Budget row means no comparison; zero is an explicit target.
  Each target is unique by owner, category and inclusive date range.
  Calendar months use the first and last day. Comparisons always cover the
  full target period, even for partial filters. Saving a movement returns all
  exceeded targets containing that date for its category and parent.
- Categories with children cannot be deleted. Deletion previews counts and
  atomically applies reassign/delete/Unknown to movements and removes budgets.
  Unknown is protected and separate for income and expense.
- Every operation scopes records to the authenticated user. Session tokens are
  random; only their SHA-256 digests are stored. Passwords use Argon2. Mutations
  require the configured Origin and the session's CSRF token. Login attempts are
  limited per normalized account (10 failures / 15 minutes). Reset revokes sessions.
- SQLite uses WAL, foreign keys and bounded lock waiting. Keep the database on
  local persistent server storage, with one backend instance initially. PostgreSQL
  migration needs data transfer and validation as well as schema migrations.

Future modules: `app/investments`, `app/ai`, `app/integrations/telegram`.
Integrations call authorized services; they must never bypass ownership checks.

The initial UI uses React Query for server state, a single workspace with five
sections, Recharts for aggregates and semantic CSS colors with Tailwind available.
Theme is persisted on User. System preference applies until explicitly changed.
