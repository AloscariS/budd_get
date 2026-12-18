# Architecture and invariants

FastAPI owns rules, authentication and persistence. Next.js serves the interface
and proxies `/api` to FastAPI on the same origin. SQLAlchemy sessions commit only
after a successful request; failed operations roll back. Alembic owns the schema.

- Monetary values are positive integer EUR cents. A group's kind determines the
  sign of every movement assigned to one of its categories. Groups alone own
  kind and optional #RRGGBB color. A category always belongs to one group.
- Names are trimmed and unique per owner (groups) or group (categories) using
  Unicode NFC and case folding. A group name cannot contain emoji or a slash.
  UI paths use Group/Category. Always use IDs for references and filtering.
- Groups and categories have separate ID spaces. Composite foreign keys include
  the owner. GET /api/groups and /api/categories provide the catalog. Category
  mutations accept name and group_id. PUT /api/groups/{id}/order accepts a
  complete permutation of the group's category IDs.
- The movement and overview endpoints take the union of group_ids and
  category_ids, intersected with date, kind and recurrence. Overview amounts
  are keyed by category and include all matching rows, even beyond the five
  most recent movements. The report's groups array aggregates each row once.
- A budget has exactly one target (group_id or category_id), unique per owner,
  target and inclusive date range. Missing and zero are different. Comparisons
  cover the full period, even for partial filters. Never add group and category
  budgets together. Saving a movement returns every exceeded matching target.
- Renames, recoloring and transfers preserve IDs. A move changes historical
  membership in group reports, while the category keeps its own budgets.
  Changing kind is blocked by any affected movement or budget. A nonempty
  group cannot be deleted. Deleting an empty group removes its group budgets.
  Category deletion removes its targets and reassigns movements to a category
  of the same kind, deletes them or uses the owner's protected fallback for
  that kind. Fallback records cannot be manually assigned or edited.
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
