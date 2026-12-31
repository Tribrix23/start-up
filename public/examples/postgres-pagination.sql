-- Pollybase PostgreSQL pagination lab
-- https://pollybase.com/docs/resources/postgres-pagination
-- Run in a fresh psql session with ON_ERROR_STOP enabled.
-- Expected IDs: first 41,42 | offset 44,45 | keyset 43,44 then 45.

BEGIN;
CREATE TEMP TABLE packing_queue (
  id integer PRIMARY KEY,
  item text NOT NULL
);
INSERT INTO pg_temp.packing_queue (id, item) VALUES
  (41, 'Notebook'), (42, 'Pencil'), (43, 'Ruler'),
  (44, 'Eraser'), (45, 'Folder');

SELECT id, item FROM pg_temp.packing_queue
ORDER BY id LIMIT 2;

DELETE FROM pg_temp.packing_queue WHERE id = 41;
SELECT id, item FROM pg_temp.packing_queue
ORDER BY id LIMIT 2 OFFSET 2;

SELECT id, item FROM pg_temp.packing_queue
WHERE id > 42 ORDER BY id LIMIT 2;

SELECT id, item FROM pg_temp.packing_queue
WHERE id > 44 ORDER BY id LIMIT 2;
ROLLBACK;
