-- Stands in for the parts of the platform the migration relies on (roles and auth.uid()),
-- so that the same migration runs in the demo's in-browser Postgres and in the tests.
create role anon nologin; create role authenticated nologin;
grant usage on schema public to anon, authenticated;
create schema auth; grant usage on schema auth to anon, authenticated;
create function auth.uid() returns text language sql stable
  as $$ select nullif(current_setting('request.uid', true), '') $$;
