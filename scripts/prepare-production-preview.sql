\set ON_ERROR_STOP on
\getenv app_password FCFUND_APP_PASSWORD
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'fcfund_production' OR current_user <> 'fcfund_restore' THEN
    RAISE EXCEPTION 'Wrong production-preview target';
  END IF;
END $$;
CREATE ROLE fcfund_preview LOGIN PASSWORD :'app_password'
  NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION NOBYPASSRLS;
GRANT CONNECT ON DATABASE fcfund_production TO fcfund_preview;
GRANT USAGE ON SCHEMA public TO fcfund_preview;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO fcfund_preview;
ALTER ROLE fcfund_preview IN DATABASE fcfund_production SET default_transaction_read_only TO on;
COMMIT;
