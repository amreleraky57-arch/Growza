BEGIN;
CREATE SCHEMA IF NOT EXISTS growza_private;
REVOKE ALL ON SCHEMA growza_private FROM PUBLIC;
    CREATE TABLE growza_private.clients (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE CHECK(email=lower(email)),
      phone TEXT NOT NULL DEFAULT '', business TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
      external_id TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE growza_private.leads (
      id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, request_id TEXT NOT NULL UNIQUE, request_hash TEXT NOT NULL,
      name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', business TEXT NOT NULL DEFAULT '',
      service TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','qualified','won','lost')),
      internal_notes TEXT NOT NULL DEFAULT '', client_id TEXT REFERENCES growza_private.clients(id), consent_at TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX leads_created_idx ON growza_private.leads(created_at DESC);
    CREATE INDEX leads_status_idx ON growza_private.leads(status,created_at DESC);
    CREATE INDEX clients_created_idx ON growza_private.clients(created_at DESC);
    CREATE TABLE growza_private.erp_events (
      id TEXT PRIMARY KEY, schema_version INTEGER NOT NULL DEFAULT 1, type TEXT NOT NULL,
      entity_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','acknowledged')),
      acknowledged_at TEXT, external_id TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX erp_status_idx ON growza_private.erp_events(status,created_at);

CREATE TABLE growza_private.rate_limits(key text PRIMARY KEY,bucket bigint NOT NULL,count integer NOT NULL);
CREATE INDEX rate_bucket_idx ON growza_private.rate_limits(bucket);
ALTER TABLE growza_private.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE growza_private.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE growza_private.erp_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE growza_private.rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA growza_private FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
  REVOKE ALL ON SCHEMA growza_private FROM anon;
  REVOKE ALL ON ALL TABLES IN SCHEMA growza_private FROM anon;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
  REVOKE ALL ON SCHEMA growza_private FROM authenticated;
  REVOKE ALL ON ALL TABLES IN SCHEMA growza_private FROM authenticated;
 END IF;
END $$;
COMMIT;
