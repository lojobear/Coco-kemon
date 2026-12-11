-- Preserve the retired collector's records outside the exposed API schema.
update public.bloop_controls set enabled = false where id = 'bloop';

revoke execute on function public.bloop_claim(text,bigint) from anon;
revoke execute on function public.bloop_finish(text,bigint,jsonb,jsonb) from anon;
revoke select on public.bloop_profiles, public.bloop_activity, public.bloop_controls from authenticated;
revoke update(enabled) on public.bloop_controls from authenticated;

alter table public.bloop_activity set schema bloop_private;
alter table public.bloop_controls set schema bloop_private;
alter table public.bloop_profiles set schema bloop_private;

notify pgrst, 'reload schema';
