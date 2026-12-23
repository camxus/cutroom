-- Editable job types per project, each with its price and delivery time. Replaces the rate per job.
-- Run after 0002_recurring_jobs.sql.
begin;

alter table public.projects add column job_types jsonb check (
  job_types is null or (jsonb_typeof(job_types) = 'array' and jsonb_array_length(job_types) between 1 and 100 and pg_column_size(job_types) < 32000));

-- Keep what each project charged: a type without its own price takes the old rate per job.
alter table public.projects disable trigger project_activity;
update public.projects p set job_types = (
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'name', t.name,
    'price', coalesce((p.type_prices ->> t.id)::numeric, nullif(p.rate, 0)),
    'days', coalesce((p.delivery ->> t.id)::int, t.days))) order by t.ord)
  from (values (1, 'short', 'Short-form / reel', 3), (2, 'long', 'Long-form edit', 10), (3, 'trailer', 'Trailer / promo', 7),
    (4, 'motion', 'Motion graphics', 7), (5, 'colour', 'Colour grade', 3), (6, 'other', 'Other', 5)) as t(ord, id, name, days))
where p.rate > 0 or p.type_prices is not null or p.delivery is not null;
alter table public.projects enable trigger project_activity;

alter table public.projects drop column rate, drop column type_prices, drop column delivery;
grant insert (job_types), update (job_types) on public.projects to authenticated;

create or replace function public.create_workspace(p_id text, p_name text, p_client text, p_key text, p_limit int) returns public.workspaces
language plpgsql security definer set search_path = '' as $$
declare w public.workspaces;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.workspaces (id, owner_id, name, client, key, default_revision_limit)
  values (public.check_id(p_id), auth.uid(), trim(p_name), trim(coalesce(p_client, '')), upper(trim(p_key)), coalesce(p_limit, 3))
  returning * into w;
  insert into public.projects (id, workspace_id, number, name) values (w.id || '-general', w.id, 1, 'General');
  return w;
end $$;

commit;
