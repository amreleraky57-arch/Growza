BEGIN;
CREATE TABLE IF NOT EXISTS growza_private.payments(
 id TEXT PRIMARY KEY,lead_id TEXT NOT NULL REFERENCES growza_private.leads(id),request_id TEXT NOT NULL UNIQUE,request_hash TEXT NOT NULL,
 reference TEXT NOT NULL UNIQUE,title TEXT NOT NULL,amount_minor BIGINT NOT NULL CHECK(amount_minor>=500),currency TEXT NOT NULL DEFAULT 'SAR',
 status TEXT NOT NULL CHECK(status IN ('creating','pending','paid','canceled','reconcile_required')),transaction_no TEXT UNIQUE,
 payment_url TEXT NOT NULL DEFAULT '',gateway_status TEXT NOT NULL DEFAULT '',review_required INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL,updated_at TEXT NOT NULL,verified_at TEXT);
CREATE INDEX IF NOT EXISTS payments_lead_idx ON growza_private.payments(lead_id,created_at);
ALTER TABLE growza_private.payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON growza_private.payments FROM PUBLIC;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='growza_app') THEN CREATE ROLE growza_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;END IF;END $$;
GRANT USAGE ON SCHEMA growza_private TO growza_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA growza_private TO growza_app;
DO $$ DECLARE tbl TEXT; BEGIN
 FOREACH tbl IN ARRAY ARRAY['clients','leads','erp_events','rate_limits','payments'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='growza_private' AND tablename=tbl AND policyname='growza_server') THEN
   EXECUTE format('CREATE POLICY growza_server ON growza_private.%I FOR ALL TO growza_app USING(true) WITH CHECK(true)',tbl);
  END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON growza_private.payments FROM anon;END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON growza_private.payments FROM authenticated;END IF;
END $$;
COMMIT;
-- Set the growza_app password privately. Never paste a password into a shared SQL file.
