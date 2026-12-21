\set ON_ERROR_STOP on
\getenv app_password FCFUND_APP_PASSWORD
BEGIN;
DO $$
BEGIN
  IF current_database() NOT IN ('fcfund_production', 'fcfund_cutover') OR current_user <> 'fcfund_restore'
    OR to_regclass('public.fund_transactions') IS NULL
    OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fcfund_preview') THEN
    RAISE EXCEPTION 'Wrong live candidate target';
  END IF;
END $$;
SELECT NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fcfund_live_app') AS create_live_role \gset
\if :create_live_role
CREATE ROLE fcfund_live_app LOGIN PASSWORD :'app_password'
  NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION NOBYPASSRLS;
\endif
SELECT current_database() AS live_database \gset
GRANT CONNECT ON DATABASE :"live_database" TO fcfund_live_app;
GRANT USAGE ON SCHEMA public TO fcfund_live_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO fcfund_live_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fcfund_live_app;
COMMIT;
