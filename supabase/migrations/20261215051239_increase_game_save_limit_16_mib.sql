-- Applied to production 2026-12-15; preserves all existing rows and format checks.
begin;
alter table public.game_saves drop constraint save_size, add constraint save_size check (octet_length(payload::text) <= 16777216);
commit;
