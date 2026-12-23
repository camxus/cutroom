-- Recurring jobs. Run after 0001_init.sql.
begin;

create table public.recurrences (
  id text primary key default 'rec_' || replace(gen_random_uuid()::text, '-', ''),
  workspace_id text not null references public.workspaces on delete cascade,
  project_id text not null,
  title text not null check (char_length(title) between 1 and 300),
  description text not null default '' check (char_length(description) <= 20000),
  type text check (char_length(type) <= 60),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  asset_ids text[] not null default '{}',
  every text not null check (every in ('week', '2weeks', 'month')),
  start_date date not null,
  made int not null default 0,
  created_at timestamptz not null default now(),
  foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete cascade
);
alter table public.jobs add column recurrence_id text references public.recurrences on delete set null;
-- Stays true after a schedule is stopped: it decides billing and the Express surcharge.
alter table public.jobs add column recurring boolean not null default false;

-- The nth delivery date, counted from the start so that the 31st does not drift to the 28th.
create function public.occurrence(start date, every text, n int) returns date language sql immutable set search_path = '' as $$
  select (start + n * case every when 'week' then interval '7 days' when '2weeks' then interval '14 days' else interval '1 month' end)::date
$$;

-- Creates the jobs for one schedule up to 60 days ahead, and always the first one. Internal.
create function public.generate_recurrence(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.recurrences; j public.jobs; n int; k text; d date; owner uuid; owner_name text;
begin
  -- Locked, so two people loading at once cannot create the same job twice.
  select * into r from public.recurrences where id = p_id for update;
  if r.id is null then return; end if;
  select w.owner_id, coalesce(
      nullif(trim(coalesce(u.raw_user_meta_data ->> 'first_name', '') || ' ' || coalesce(u.raw_user_meta_data ->> 'last_name', '')), ''),
      u.email, 'Someone')
    into owner, owner_name from public.workspaces w join auth.users u on u.id = w.owner_id where w.id = r.workspace_id;
  for i in 1 .. 100 loop
    d := public.occurrence(r.start_date, r.every, r.made);
    exit when r.made > 0 and d > current_date + 60;
    update public.workspaces set next_job_number = next_job_number + 1 where id = r.workspace_id returning next_job_number - 1, key into n, k;
    insert into public.jobs (id, workspace_id, project_id, key, title, description, status, priority, type, due_date, created_by, created_by_name, created_by_role, assignee, asset_ids, recurrence_id, recurring)
    values ('job_' || replace(gen_random_uuid()::text, '-', ''), r.workspace_id, r.project_id, k || '-' || n, r.title, r.description, 'todo',
      r.priority, r.type, d::text, owner, owner_name, 'manager', owner_name,
      coalesce((select array_agg(a.id) from public.assets a where a.id = any (r.asset_ids) and a.workspace_id = r.workspace_id), '{}'), r.id, true)
    returning * into j;
    -- Written as the owner: whoever happened to open the app did not create these.
    insert into public.job_log (job_id, by_id, by_name, text) values (j.id, owner, owner_name, 'created this recurring job');
    insert into public.activity (workspace_id, actor_id, actor_name, type, entity, text, href, job_id, project_id)
    values (r.workspace_id, owner, owner_name, 'job.created', j.id, 'scheduled a job · ' || j.key || ' ' || j.title, public.job_href(j), j.id, j.project_id);
    r.made := r.made + 1;
  end loop;
  update public.recurrences set made = r.made where id = r.id;
end $$;

-- Tops up every schedule in the caller's workspaces. Safe to call at any time.
create function public.run_recurrences() returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  for r in select id from public.recurrences where public.ws_access(workspace_id) in ('manage', 'contribute') order by id loop
    perform public.generate_recurrence(r.id);
  end loop;
end $$;

create function public.create_recurrence(p_ws text, p_project text, p_title text, p_description text, p_type text, p_priority text, p_assets text[], p_every text, p_start date)
returns table (job_id text, job_key text) language plpgsql security definer set search_path = '' as $$
declare rid text;
begin
  if not public.is_manager(p_ws) then raise exception 'Only the workspace owner can schedule recurring jobs'; end if;
  if not exists (select 1 from public.projects p where p.id = p_project and p.workspace_id = p_ws) then raise exception 'Project not found'; end if;
  -- One day of slack for time zones. Older starts would create a backlog of late jobs.
  if p_start is null or p_start < current_date - 1 then raise exception 'A recurring job must start today or later'; end if;
  if p_start > current_date + 366 then raise exception 'Start within a year'; end if;
  insert into public.recurrences (workspace_id, project_id, title, description, type, priority, asset_ids, every, start_date)
  values (p_ws, p_project, left(coalesce(nullif(trim(p_title), ''), 'Untitled job'), 300), coalesce(p_description, ''), nullif(p_type, ''),
    coalesce(nullif(p_priority, ''), 'medium'),
    coalesce((select array_agg(a.id) from public.assets a where a.id = any (p_assets) and a.workspace_id = p_ws), '{}'), p_every, p_start)
  returning id into rid;
  perform public.generate_recurrence(rid);
  return query select j.id, j.key from public.jobs j where j.recurrence_id = rid order by j.due_date limit 1;
end $$;

-- Schedules are the owner's alone. Deleting one stops it; jobs already created stay.
alter table public.recurrences enable row level security;
create policy recurrence_read on public.recurrences for select using (public.is_manager(workspace_id));
create policy recurrence_stop on public.recurrences for delete using (public.is_manager(workspace_id));
revoke all on public.recurrences from anon, authenticated;
grant select, delete on public.recurrences to authenticated;
revoke execute on function public.occurrence(date, text, int), public.generate_recurrence(text), public.run_recurrences(),
  public.create_recurrence(text, text, text, text, text, text, text[], text, date) from public, anon, authenticated;
grant execute on function public.run_recurrences(), public.create_recurrence(text, text, text, text, text, text, text[], text, date) to authenticated;

commit;
