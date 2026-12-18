# Architecture and invariants

FastAPI owns rules, authentication and persistence. Next.js serves the interface
and proxies `/api` to FastAPI on the same origin. SQLAlchemy sessions commit only
after a successful request; failed operations roll back. Alembic owns the schema.

- Monetary values are positive integer EUR cents. A group's kind determines the
  sign of every movement assigned to one of its categories. Standalone
  categories store their own kind. Grouped categories inherit kind and optional
  #RRGGBB color.
- Names are trimmed and unique per owner (groups) or per group (categories)
  using Unicode NFC and case folding. A group name cannot contain emoji or a slash.
  Standalone names are unique per owner. UI paths use Group/Category or the
  standalone name. Always use IDs for references and filtering.
- Groups and categories have separate ID spaces. Composite foreign keys include
  the owner. GET /api/groups and /api/categories provide the catalog. Category
  mutations accept name and exactly one of group_id or kind.
  PUT /api/groups/{id}/order accepts a complete permutation of the group's
  category IDs.
- The movement and overview endpoints take the union of group_ids and
  category_ids, intersected with date, kind and recurrence. Overview amounts
  are summed in SQL and include all matching rows. The five most recent
  movements are retrieved separately. Report aggregates are split into groups
  and ungrouped categories. The list requests pages of 50 from
  GET /api/transactions/page. CSV and HTML exports fetch the complete filtered
  list on demand. Bulk selection requests only the matching IDs and uses the
  same 1,000-movement limit as bulk deletion.
- A budget has exactly one target (group_id or category_id), unique per owner,
  target and inclusive date range. Missing and zero are different. Comparisons
  cover the full period, even for partial filters. Never add group and category
  budgets together. Saving a movement returns every exceeded matching target.
- Renames, recoloring and transfers preserve IDs. A move changes historical
  membership in group reports, while the category keeps its own budgets.
  Changing kind is blocked by any affected movement or budget. Group deletion
  requires a confirmed preview revision and always removes the group's budgets.
  Transfer each member to a group of the same kind, detach all members with
  their original kind, or delete all members with an explicit movement policy.
  A stale preview or name conflict aborts the entire operation.
  Single-category deletion also requires a confirmed preview revision.
  It removes its targets and reassigns movements to a category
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
