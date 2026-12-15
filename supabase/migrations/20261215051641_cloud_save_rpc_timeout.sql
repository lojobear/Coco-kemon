-- Scope the longer timeout to cloud save writes; preserve ownership and revision checks.
alter function public.write_game_save(jsonb,integer) set statement_timeout = '45s';
notify pgrst, 'reload schema';
notify pgrst, 'reload config';
