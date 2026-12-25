# Data Workspace selection and table creation

The schema picker loads accessible schema names independently of the table list.
An empty `public` schema remains selectable and shows a zero table count; selecting
it does not jump to a populated system schema. Schema discovery respects the
connection role's USAGE permissions and excludes PostgreSQL and Pollybase internal
schemas. This lists existing schemas; it does not create schemas or grant access.
Built-in PollyDB exposes its owner-scoped virtual `public` catalog only.

Explorer remembers the selected schema/table in browser storage per cluster.
The preference also records its schema signature to distinguish same-name table
variants, but schema/name remains the fallback identity after column changes.
This preference survives refreshes, navigation and database-selection changes
when the table remains available. It stores no table contents.

A table-list search does not change the active table. Loading, a temporarily
empty database selection or a partial catalog failure cannot invalidate the
remembered choice. Only a successful, complete catalog for selected databases
can confirm that it disappeared and select a replacement. If a partial catalog
cannot find it, Explorer keeps the preference until the catalog can be retried.
If browser storage is unavailable, the existing in-memory preference fallback
still supports navigation within the session.

New table has separate Policies and Databases groups. Every connected PostgreSQL
database is listed, including policy members and databases outside the current
Explorer selection. Choosing a database creates the table only there. Choosing
a policy creates it on its full validated member set. The dialog shows affected
databases and marks those outside the Explorer selection.

Only this new-table operation permits individual-database targeting inside a
policy. It does not relax mutation checks for existing managed tables. The
server verifies ownership and rejects a name already managed by a policy;
remote preflight prevents overwriting any existing table. SQL/column/row
mutation dialogs retain their own policy validation rules.

## SQL editor

SQL keywords, types, functions, strings, numbers and comments have syntax colors
in the editor, statement picker and confirmation preview. Multiple statements
are selected and executed individually.

`CREATE TABLE [IF NOT EXISTS] public.name (...)` uses the same validated creation
path as New table. Choose one selected database or a complete available policy.
Definitions support up to 32 columns, inline primary/unique/not-null constraints,
the supported Explorer types plus `varchar(n)`, literal defaults, `now()` and
`gen_random_uuid()`. Inline `CHECK (column IN ('value', ...))` accepts up to 100
string values. Inline `REFERENCES public.table(column)` supports ON DELETE and
ON UPDATE actions; the referenced table must exist on each target, or reference
the new table itself. References to policy-managed tables must be added through
Explorer's coordinated foreign-key flow after creation.
Arbitrary expressions, table-level constraints,
`CREATE TABLE AS`, and extension installation other than the allowlisted
pgcrypto operation are not accepted by this grammar. Use the provider's SQL
console for other extensions. PostgreSQL 13+ includes `gen_random_uuid()` without
requiring pgcrypto.

Confirmation requires typing RUN and is bound to the exact reviewed SQL.
`IF NOT EXISTS` skips existing tables without changing or validating their
structure. A multi-database interruption can leave some targets completed;
refresh each target before retrying. Deploy the updated API alongside the UI.

### Run all

The SQL toolbar includes Run all when exactly one PostgreSQL/PollyDB database is
selected. It supports up to 50 statements and understands quoted strings,
comments and dollar-quoted function bodies. Write syntax is checked for the full
script before confirmation. Unsupported writes or policy-managed tables stop
preflight without executing any statements. Read syntax, dependencies, database
permissions and object existence are checked during execution.

After typing RUN ALL, statements execute sequentially in separate transactions.
The first error stops execution; earlier successful statements remain committed.
The dialog shows statement status and results (long result previews are truncated).
It never retries writes automatically. On a timeout or lost connection, inspect
the database before retrying because the failed request may have committed.
Run all does not expand the editor into a complete PostgreSQL console: arbitrary
stored code and advanced SQL outside the validated grammar remain unsupported.

Index columns may specify ASC or DESC, including mixed directions. Standalone
setup also accepts DROP TRIGGER [IF EXISTS] on a public unmanaged table and the
allowlisted CREATE EXTENSION [IF NOT EXISTS] pgcrypto operation. Extension
installation requires the connection role's PostgreSQL permissions.

The Run all dialog has one scrollable body; its confirmation and action footer
remain visible. Expanded SQL previews wrap and grow with the body.

Direct-table INSERT VALUES rows can contain scalar lookups of the form
`(SELECT id FROM public.categories WHERE name = 'Design')`, optionally with
`LIMIT 1`. Values are bound through the source column's PostgreSQL type. A missing
match produces NULL; multiple matches fail unless LIMIT 1 was explicit. All
lookups and inserts share the insert transaction, so a failed lookup commits no
rows. Lookup sources and targets cannot be policy-managed tables; use explicit
keys and the routed API for sharded data. Arbitrary nested queries remain outside
this lookup grammar.

Standalone database setup also supports named `CREATE [UNIQUE] INDEX [IF NOT
EXISTS] ... ON public.table(column, ...)`, and `INSERT ... VALUES ... ON CONFLICT
(column, ...) DO NOTHING`. Conflict inserts report the number actually inserted.
These operations retain ownership, confirmation, timeout and transaction checks.

For automatic timestamps, the SQL editor accepts a zero-argument public PL/pgSQL
trigger function whose body sets `NEW.updated_at = now()` and returns `NEW`, plus
`CREATE TRIGGER ... BEFORE UPDATE ON public.table FOR EACH ROW EXECUTE FUNCTION
public.function()`. The server rebuilds the function with invoker permissions and
a fixed search path, and verifies its body before attaching a trigger. Arbitrary
function bodies, security-definer functions, index expressions and other trigger
events are not supported by this setup path. Setup targets one database; table
operations on sharded data continue through coordinated policy operations.
