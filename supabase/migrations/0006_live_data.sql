-- Every screen reads and writes here. The database decides who may do what:
-- a workspace owner manages it; invited clients contribute to their projects;
-- holders of a public share link can view that one project.
-- Replaces the first draft of the tables (0001-0003), which never held data.

do $$ begin
  if exists (select 1 from public.workspaces) then raise exception 'workspaces already hold data'; end if;
end $$;

drop policy if exists files_read on storage.objects;
drop policy if exists files_add on storage.objects;
drop table if exists public.activity_recipients, public.activity, public.comments, public.assets, public.jobs, public.projects, public.invites, public.workspaces cascade;
drop function if exists public.create_job(uuid, text, text), public.review_job(uuid, boolean, text), public.bump_revision(), public.can_access(uuid), public.is_manager(uuid) cascade;
drop type if exists public.job_status;

-- Tables ---------------------------------------------------------------------

create table public.workspaces (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  client text not null default '' check (char_length(client) <= 200),
  key text not null check (key ~ '^[A-Z0-9]{1,10}$'),
  description text not null default '' check (char_length(description) <= 5000),
  default_revision_limit int not null default 3 check (default_revision_limit between 0 and 100),
  next_job_number int not null default 1,
  created_at timestamptz not null default now()
);

create table public.billing (
  workspace_id text primary key references public.workspaces on delete cascade,
  name text not null default '' check (char_length(name) <= 300),
  address text not null default '' check (char_length(address) <= 2000),
  email text not null default '' check (char_length(email) <= 320),
  payment text not null default '' check (char_length(payment) <= 2000)
);

create table public.projects (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  workspace_id text not null references public.workspaces on delete cascade,
  number int not null default 1,
  name text not null check (char_length(name) between 1 and 200),
  description text check (char_length(description) <= 20000),
  notes text check (char_length(notes) <= 20000),
  rate numeric(12,2) not null default 0 check (rate >= 0),
  downpayment numeric(12,2) not null default 0 check (downpayment >= 0),
  downpayment_paid boolean not null default false,
  paid boolean not null default false,
  currency text check (char_length(currency) <= 10),
  express_type text check (express_type in ('percent', 'flat')),
  express_value numeric(12,2) check (express_value >= 0),
  delivery jsonb check (delivery is null or jsonb_typeof(delivery) = 'object'),
  type_prices jsonb check (type_prices is null or jsonb_typeof(type_prices) = 'object'),
  updates jsonb not null default '[]' check (jsonb_typeof(updates) = 'array'),
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  share_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  revoked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create table public.project_invites (
  project_id text not null references public.projects on delete cascade,
  email text not null check (email = lower(email) and email like '%_@_%' and char_length(email) <= 320),
  name text check (char_length(name) <= 200),
  invited_at timestamptz not null default now(),
  primary key (project_id, email)
);

create table public.jobs (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  workspace_id text not null references public.workspaces on delete cascade,
  project_id text not null,
  key text not null,
  title text not null check (char_length(title) between 1 and 300),
  description text not null default '' check (char_length(description) <= 20000),
  status text not null check (status in ('requested', 'todo', 'editing', 'for_review', 'changes_requested', 'approved')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  type text check (char_length(type) <= 60),
  estimate_days numeric check (estimate_days between 0 and 365),
  due_date text not null default '' check (char_length(due_date) <= 40),
  created_by uuid default auth.uid(),
  created_by_name text not null,
  created_by_role text not null check (created_by_role in ('manager', 'client')),
  assignee text,
  revision int not null default 0,
  limit_override jsonb,
  extra_granted int not null default 0,
  request_decision text check (request_decision in ('accepted', 'declined')),
  asset_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, key),
  unique (id, workspace_id),
  foreign key (project_id, workspace_id) references public.projects (id, workspace_id)
);

create table public.revisions (
  job_id text not null references public.jobs on delete cascade,
  number int not null,
  submitted_at timestamptz not null default now(),
  submitted_by uuid default auth.uid(),
  submitted_by_name text not null,
  file_ids text[] not null default '{}',
  note text check (char_length(note) <= 5000),
  decision text check (decision in ('approved', 'changes_requested')),
  decision_by uuid,
  decision_by_name text,
  decision_at timestamptz,
  decision_note text check (char_length(decision_note) <= 5000),
  primary key (job_id, number)
);

create table public.extra_requests (
  id uuid primary key default gen_random_uuid(),
  job_id text not null references public.jobs on delete cascade,
  requested_by uuid default auth.uid(),
  requested_by_name text not null,
  at timestamptz not null default now(),
  note text not null check (char_length(note) between 1 and 2000),
  status text not null default 'pending' check (status in ('pending', 'granted', 'declined')),
  resolved_by uuid,
  resolved_at timestamptz,
  -- The job shows its latest request until the next revision is submitted.
  shown boolean not null default true
);
create unique index extra_requests_one_pending on public.extra_requests (job_id) where status = 'pending';

create table public.job_log (
  id uuid primary key default gen_random_uuid(),
  job_id text not null references public.jobs on delete cascade,
  at timestamptz not null default now(),
  by_id uuid default auth.uid(),
  by_name text not null,
  text text not null
);
create index job_log_job on public.job_log (job_id, at desc);

create table public.assets (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  workspace_id text not null references public.workspaces on delete cascade,
  scope text not null check (scope in ('master', 'job', 'deliverable')),
  job_id text,
  revision int,
  name text not null check (char_length(name) between 1 and 500),
  kind text not null check (kind in ('video', 'audio', 'document', 'photo', 'link')),
  size_bytes bigint check (size_bytes >= 0),
  path text unique,
  url text check (url ~ '^https?://'),
  mime text check (char_length(mime) <= 200),
  duration_sec numeric,
  pages int,
  excerpt text check (char_length(excerpt) <= 5000),
  link_provider text check (char_length(link_provider) <= 200),
  category text check (char_length(category) <= 200),
  uploaded_by uuid not null default auth.uid(),
  uploaded_by_name text not null,
  uploaded_at timestamptz not null default now(),
  foreign key (job_id, workspace_id) references public.jobs (id, workspace_id) on delete cascade,
  check ((kind = 'link' and url is not null and path is null) or (kind <> 'link' and path is not null and url is null)),
  check (path is null or (split_part(path, '/', 1) = workspace_id and split_part(path, '/', 2) = id)),
  check (scope = 'master' or job_id is not null)
);

create table public.comments (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  -- A job id, or an asset id for files outside a job.
  thread text not null,
  workspace_id text not null references public.workspaces on delete cascade,
  rev int not null default 1,
  t numeric,
  author uuid not null default auth.uid(),
  by_name text not null,
  body text not null check (char_length(body) between 1 and 5000),
  resolved boolean not null default false,
  internal boolean not null default false,
  parent text references public.comments on delete cascade,
  created_at timestamptz not null default now()
);
create index comments_thread on public.comments (thread);

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null references public.workspaces on delete cascade,
  actor_id uuid default auth.uid(),
  actor_name text not null,
  type text not null,
  entity text not null,
  text text not null,
  href text not null,
  job_id text,
  project_id text,
  asset_id text,
  comment_id text,
  t numeric,
  audience text not null default 'all' check (audience in ('all', 'managers')),
  at timestamptz not null default now()
);
create index activity_ws on public.activity (workspace_id, at desc);

create table public.activity_reads (
  activity_id uuid not null references public.activity on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (activity_id, user_id)
);

-- Who the caller is --------------------------------------------------------

create function public.me_email() returns text language sql stable set search_path = '' as
$$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

-- Share links the app sends in the x-share-tokens header.
create function public.share_tokens() returns text[] language sql stable set search_path = '' as $$
  select coalesce(string_to_array(nullif(nullif(current_setting('request.headers', true), '')::json ->> 'x-share-tokens', ''), ','), '{}')
$$;

create function public.actor_name() returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    nullif(trim(coalesce(u.raw_user_meta_data ->> 'first_name', '') || ' ' || coalesce(u.raw_user_meta_data ->> 'last_name', '')), ''),
    u.email, 'Someone')
  from auth.users u where u.id = auth.uid()
$$;

-- Access ---------------------------------------------------------------------

create function public.is_manager(ws text) returns boolean language sql stable security definer set search_path = '' as
$$ select auth.uid() is not null and exists (select 1 from public.workspaces w where w.id = ws and w.owner_id = auth.uid()) $$;

-- 'manage' | 'contribute' | 'view' | 'revoked' | 'none'
create function public.project_access(p text) returns text language plpgsql stable security definer set search_path = '' as $$
declare pr public.projects; owner uuid; invited boolean; has_link boolean;
begin
  select * into pr from public.projects where id = p;
  if pr.id is null then return 'none'; end if;
  select owner_id into owner from public.workspaces where id = pr.workspace_id;
  if auth.uid() is not null and owner = auth.uid() then return 'manage'; end if;
  invited := auth.uid() is not null and exists (select 1 from public.project_invites i where i.project_id = p and i.email = public.me_email());
  has_link := pr.share_token = any (public.share_tokens());
  if pr.revoked then return case when invited or has_link then 'revoked' else 'none' end; end if;
  if invited then return 'contribute'; end if;
  if pr.visibility = 'public' and has_link then return 'view'; end if;
  return 'none';
end $$;

create function public.can_view(p text) returns boolean language sql stable set search_path = '' as
$$ select public.project_access(p) in ('manage', 'contribute', 'view') $$;

create function public.can_contribute(p text) returns boolean language sql stable set search_path = '' as
$$ select public.project_access(p) in ('manage', 'contribute') $$;

create function public.ws_access(ws text) returns text language sql stable security definer set search_path = '' as $$
  select case when public.is_manager(ws) then 'manage' else coalesce((
    select a from (select public.project_access(id) a from public.projects where workspace_id = ws) x
    order by array_position(array['contribute', 'view', 'revoked', 'none'], a) limit 1), 'none') end
$$;

create function public.job_project(j text) returns text language sql stable security definer set search_path = '' as
$$ select project_id from public.jobs where id = j $$;

create function public.asset_access(a text) returns text language plpgsql stable security definer set search_path = '' as $$
declare x public.assets; best text := 'none';
begin
  select * into x from public.assets where id = a;
  if x.id is null then return 'none'; end if;
  if public.is_manager(x.workspace_id) then return 'manage'; end if;
  if x.job_id is not null then best := public.project_access(public.job_project(x.job_id));
  elsif x.scope = 'master' and public.ws_access(x.workspace_id) = 'contribute' then best := 'contribute';
  end if;
  if best in ('contribute', 'view') then return best; end if;
  -- A file attached to a job the caller can see.
  if exists (select 1 from public.jobs j where j.workspace_id = x.workspace_id and a = any (j.asset_ids) and public.can_view(j.project_id)) then return 'view'; end if;
  return best;
end $$;

create function public.thread_access(th text) returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.jobs where id = th) then public.project_access(public.job_project(th)) else public.asset_access(th) end
$$;

create function public.file_access(object_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assets a where a.path = object_name and public.asset_access(a.id) in ('manage', 'contribute', 'view'))
$$;

-- Logging (server side only) ----------------------------------------------------

create function public.log_job(j text, msg text) returns void language sql security definer set search_path = '' as
$$ insert into public.job_log (job_id, by_id, by_name, text) values (j, auth.uid(), public.actor_name(), msg) $$;

create function public.log_activity(
  ws text, kind text, ent text, msg text, link text, aud text default 'all',
  p_job text default null, p_project text default null, p_asset text default null, p_comment text default null, p_t numeric default null
) returns void language plpgsql security definer set search_path = '' as $$
declare prev public.activity;
begin
  if not exists (select 1 from public.workspaces where id = ws) then return; end if;
  -- Repeated edits to the same thing within 5 minutes become one entry.
  if kind like '%.updated' then
    select * into prev from public.activity where workspace_id = ws order by at desc limit 1;
    if prev.id is not null and prev.type = kind and prev.entity = ent and prev.actor_id is not distinct from auth.uid() and prev.at > now() - interval '5 minutes' then
      update public.activity set at = now(), text = msg where id = prev.id;
      delete from public.activity_reads where activity_id = prev.id;
      return;
    end if;
  end if;
  insert into public.activity (workspace_id, actor_id, actor_name, type, entity, text, href, audience, job_id, project_id, asset_id, comment_id, t)
  values (ws, auth.uid(), coalesce(public.actor_name(), 'Someone'), kind, ent, msg, link, aud, p_job, p_project, p_asset, p_comment, p_t);
end $$;

create function public.job_href(j public.jobs) returns text language sql immutable as
$$ select '/job?ws=' || j.workspace_id || '&job=' || j.id $$;

create function public.log_job_activity(j public.jobs, kind text, verb text, aud text default 'all') returns void language sql security definer set search_path = '' as
$$ select public.log_activity(j.workspace_id, kind, j.id, verb || ' · ' || j.key || ' ' || j.title, public.job_href(j), aud, j.id, j.project_id) $$;

-- Helpers ----------------------------------------------------------------------

create function public.status_label(s text) returns text language sql immutable as $$
  select case s when 'requested' then 'Pending' when 'todo' then 'To Do' when 'editing' then 'Editing'
    when 'for_review' then 'For Review' when 'changes_requested' then 'Changes Requested' when 'approved' then 'Approved' else s end
$$;

create function public.revision_limit(j public.jobs) returns int language sql stable security definer set search_path = '' as $$
  select case when j.limit_override ->> 'type' = 'unlimited' then null
    else coalesce(case when j.limit_override ->> 'type' = 'count' then (j.limit_override ->> 'value')::int end, w.default_revision_limit) + j.extra_granted end
  from public.workspaces w where w.id = j.workspace_id
$$;

create function public.check_id(v text) returns text language plpgsql immutable as $$
begin
  if v is null or v !~ '^[A-Za-z0-9_-]{1,64}$' then raise exception 'invalid id'; end if;
  return v;
end $$;

create function public.lock_job(p_job text) returns public.jobs language plpgsql security definer set search_path = '' as $$
declare j public.jobs;
begin
  select * into j from public.jobs where id = p_job for update;
  if j.id is null or not public.can_view(j.project_id) then raise exception 'Job not found'; end if;
  return j;
end $$;

create function public.touch_job() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger jobs_touch before update on public.jobs for each row execute function public.touch_job();

-- Workspaces and jobs ------------------------------------------------------------

create function public.create_workspace(p_id text, p_name text, p_client text, p_key text, p_limit int) returns public.workspaces
language plpgsql security definer set search_path = '' as $$
declare w public.workspaces;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.workspaces (id, owner_id, name, client, key, default_revision_limit)
  values (public.check_id(p_id), auth.uid(), trim(p_name), trim(coalesce(p_client, '')), upper(trim(p_key)), coalesce(p_limit, 3))
  returning * into w;
  insert into public.projects (id, workspace_id, number, name, rate) values (w.id || '-general', w.id, 1, 'General', 500);
  return w;
end $$;

create function public.create_jobs(p_ws text, p_jobs jsonb) returns setof public.jobs
language plpgsql security definer set search_path = '' as $$
declare mgr boolean := public.is_manager(p_ws); d jsonb; n int; k text; proj text; fallback text; j public.jobs; me text := public.actor_name(); files text[];
begin
  if jsonb_typeof(p_jobs) is distinct from 'array' or jsonb_array_length(p_jobs) not between 1 and 200 then raise exception 'Send 1 to 200 jobs'; end if;
  if not mgr then
    select id into fallback from public.projects where workspace_id = p_ws and public.project_access(id) = 'contribute' order by number limit 1;
    if fallback is null then raise exception 'You cannot request jobs here'; end if;
  end if;
  for d in select * from jsonb_array_elements(p_jobs) loop
    proj := nullif(d ->> 'projectId', '');
    if mgr then
      proj := coalesce(proj, p_ws || '-general');
      if not exists (select 1 from public.projects where id = proj and workspace_id = p_ws) then raise exception 'Project not found'; end if;
    elsif proj is null or public.project_access(proj) <> 'contribute' or not exists (select 1 from public.projects where id = proj and workspace_id = p_ws) then
      proj := fallback;
    end if;
    select coalesce(array_agg(x), '{}') into files from jsonb_array_elements_text(coalesce(d -> 'assetIds', '[]')) x
      where public.asset_access(x) in ('manage', 'contribute', 'view');
    update public.workspaces set next_job_number = next_job_number + 1 where id = p_ws returning next_job_number - 1, key into n, k;
    insert into public.jobs (id, workspace_id, project_id, key, title, description, status, priority, type, due_date, created_by, created_by_name, created_by_role, assignee, asset_ids)
    values (public.check_id(d ->> 'id'), p_ws, proj, k || '-' || n,
      left(coalesce(nullif(trim(d ->> 'title'), ''), 'Untitled job'), 300), coalesce(d ->> 'description', ''),
      case when mgr then 'todo' else 'requested' end, coalesce(nullif(d ->> 'priority', ''), 'medium'), nullif(d ->> 'type', ''),
      coalesce(d ->> 'dueDate', ''), auth.uid(), me, case when mgr then 'manager' else 'client' end, case when mgr then me end, files)
    returning * into j;
    perform public.log_job(j.id, case when mgr then 'created this job' else 'requested this job' end);
    if mgr then perform public.log_job_activity(j, 'job.created', 'created a job');
    else perform public.log_job_activity(j, 'job.requested', 'requested a job', 'managers'); end if;
    return next j;
  end loop;
end $$;

create function public.duplicate_jobs(p_ids text[], p_new_ids text[], p_with_assets boolean) returns setof public.jobs
language plpgsql security definer set search_path = '' as $$
declare src public.jobs; j public.jobs; n int; k text; me text := public.actor_name();
begin
  if coalesce(array_length(p_ids, 1), 0) <> coalesce(array_length(p_new_ids, 1), 0) then raise exception 'ids do not match'; end if;
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) loop
    select * into src from public.jobs where id = p_ids[i];
    if src.id is null or not public.is_manager(src.workspace_id) then raise exception 'Only the workspace owner can duplicate jobs'; end if;
    update public.workspaces set next_job_number = next_job_number + 1 where id = src.workspace_id returning next_job_number - 1, key into n, k;
    insert into public.jobs (id, workspace_id, project_id, key, title, description, status, priority, type, estimate_days, due_date, created_by, created_by_name, created_by_role, assignee, asset_ids)
    values (public.check_id(p_new_ids[i]), src.workspace_id, src.project_id, k || '-' || n, left(src.title || ' (copy)', 300), src.description, 'todo',
      src.priority, src.type, src.estimate_days, src.due_date, auth.uid(), me, 'manager', me,
      case when p_with_assets then coalesce((select array_agg(x) from unnest(src.asset_ids) x where exists (select 1 from public.assets a where a.id = x and a.scope <> 'deliverable')), '{}') else '{}' end)
    returning * into j;
    perform public.log_job(j.id, 'duplicated this job from ' || src.key || case when p_with_assets then ' with asset links' else '' end);
    perform public.log_job_activity(j, 'job.created', 'created a job');
    return next j;
  end loop;
end $$;

create function public.set_job_status(p_ids text[], p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs;
begin
  if p_status not in ('requested', 'todo', 'editing', 'for_review', 'changes_requested', 'approved') then raise exception 'Unknown status'; end if;
  for j in select * from public.jobs where id = any (p_ids) for update loop
    if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can change the status'; end if;
    if j.status = p_status then continue; end if;
    update public.jobs set status = p_status where id = j.id;
    perform public.log_job(j.id, 'changed status from ' || public.status_label(j.status) || ' to ' || public.status_label(p_status));
    perform public.log_job_activity(j, 'job.status_changed', 'changed the status');
  end loop;
end $$;

-- Owners can change any listed field; contributors can edit the title and description.
create function public.update_job(p_id text, p_patch jsonb, p_log text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_id); mgr boolean := public.is_manager(j.workspace_id); k text;
begin
  if jsonb_typeof(p_patch) is distinct from 'object' then raise exception 'Bad patch'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('title', 'description', 'priority', 'type', 'estimateDays', 'dueDate', 'assignee', 'projectId') then raise exception 'Cannot change %', k; end if;
    if not mgr and (k not in ('title', 'description') or not public.can_contribute(j.project_id)) then raise exception 'You cannot change this job'; end if;
  end loop;
  if p_patch ? 'projectId' and not exists (select 1 from public.projects where id = p_patch ->> 'projectId' and workspace_id = j.workspace_id) then raise exception 'Project not found'; end if;
  update public.jobs set
    title = case when p_patch ? 'title' then left(coalesce(nullif(trim(p_patch ->> 'title'), ''), title), 300) else title end,
    description = case when p_patch ? 'description' then coalesce(p_patch ->> 'description', '') else description end,
    priority = case when p_patch ? 'priority' then p_patch ->> 'priority' else priority end,
    type = case when p_patch ? 'type' then nullif(p_patch ->> 'type', '') else type end,
    estimate_days = case when p_patch ? 'estimateDays' then (p_patch ->> 'estimateDays')::numeric else estimate_days end,
    due_date = case when p_patch ? 'dueDate' then coalesce(p_patch ->> 'dueDate', '') else due_date end,
    assignee = case when p_patch ? 'assignee' then p_patch ->> 'assignee' else assignee end,
    project_id = case when p_patch ? 'projectId' then p_patch ->> 'projectId' else project_id end
  where id = p_id returning * into j;
  if nullif(trim(p_log), '') is not null then perform public.log_job(j.id, left(trim(p_log), 300)); end if;
  if p_patch ? 'projectId' then perform public.log_job_activity(j, 'job.moved', 'moved the job');
  else perform public.log_job_activity(j, 'job.updated', 'updated the job'); end if;
end $$;

create function public.link_assets(p_job text, p_ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job); fresh text[];
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot attach files here'; end if;
  select coalesce(array_agg(distinct x), '{}') into fresh from unnest(p_ids) x
    where not x = any (j.asset_ids) and exists (select 1 from public.assets a where a.id = x and a.workspace_id = j.workspace_id) and public.asset_access(x) in ('manage', 'contribute', 'view');
  if cardinality(fresh) = 0 then return; end if;
  update public.jobs set asset_ids = asset_ids || fresh where id = p_job;
  perform public.log_job(p_job, 'attached ' || cardinality(fresh) || case when cardinality(fresh) = 1 then ' asset' else ' assets' end);
  perform public.log_job_activity(j, 'asset.linked', 'changed the job files');
end $$;

create function public.unlink_asset(p_job text, p_asset text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot change these files'; end if;
  update public.jobs set asset_ids = array_remove(asset_ids, p_asset) where id = p_job;
end $$;

-- Returns the storage paths to remove.
create function public.delete_assets(p_ids text[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare paths text[];
begin
  if exists (select 1 from public.assets where id = any (p_ids) and not public.is_manager(workspace_id)) then raise exception 'Only the workspace owner can delete files'; end if;
  update public.jobs set asset_ids = (select coalesce(array_agg(x), '{}') from unnest(asset_ids) x where not x = any (p_ids)) where asset_ids && p_ids;
  with gone as (delete from public.assets where id = any (p_ids) returning path) select coalesce(array_agg(path) filter (where path is not null), '{}') into paths from gone;
  return paths;
end $$;

-- Review workflow -----------------------------------------------------------------

create function public.submit_revision(p_job text, p_files text[], p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job); n int; files text[];
begin
  if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can submit revisions'; end if;
  select coalesce(array_agg(x), '{}') into files from unnest(p_files) x where exists (select 1 from public.assets a where a.id = x and a.workspace_id = j.workspace_id);
  n := j.revision + 1;
  insert into public.revisions (job_id, number, submitted_by, submitted_by_name, file_ids, note) values (p_job, n, auth.uid(), public.actor_name(), files, nullif(trim(p_note), ''));
  update public.jobs set revision = n, status = 'for_review' where id = p_job returning * into j;
  update public.extra_requests set shown = false where job_id = p_job and status <> 'pending';
  perform public.log_job(p_job, 'submitted Rev ' || n || ' for review with ' || cardinality(files) || case when cardinality(files) = 1 then ' file' else ' files' end);
  perform public.log_job_activity(j, 'revision.submitted', 'submitted Rev ' || n);
end $$;

create function public.approve_revision(p_job text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot review this job'; end if;
  if j.status <> 'for_review' then raise exception 'This job is not waiting for review'; end if;
  update public.revisions set decision = 'approved', decision_by = auth.uid(), decision_by_name = public.actor_name(), decision_at = now(), decision_note = null
    where job_id = p_job and number = j.revision;
  update public.jobs set status = 'approved' where id = p_job returning * into j;
  perform public.log_job(p_job, 'approved Rev ' || j.revision);
  perform public.log_job_activity(j, 'revision.approved', 'approved the revision');
end $$;

create function public.request_changes(p_job text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job); lim int;
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot review this job'; end if;
  if j.status <> 'for_review' then raise exception 'This job is not waiting for review'; end if;
  if nullif(trim(p_note), '') is null or char_length(p_note) > 5000 then raise exception 'Describe the changes you need'; end if;
  lim := public.revision_limit(j);
  if lim is not null and j.revision >= lim then raise exception 'The revision limit is reached. Ask for an extra revision.'; end if;
  update public.revisions set decision = 'changes_requested', decision_by = auth.uid(), decision_by_name = public.actor_name(), decision_at = now(), decision_note = trim(p_note)
    where job_id = p_job and number = j.revision;
  update public.jobs set status = 'changes_requested' where id = p_job returning * into j;
  perform public.log_job(p_job, 'requested changes on Rev ' || j.revision || ': "' || left(trim(p_note), 250) || '"');
  perform public.log_job_activity(j, 'revision.changes_requested', 'requested changes');
end $$;

create function public.request_extra_revision(p_job text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot ask for revisions on this job'; end if;
  if nullif(trim(p_note), '') is null then raise exception 'Add a note'; end if;
  if exists (select 1 from public.extra_requests where job_id = p_job and status = 'pending') then raise exception 'A request is already waiting'; end if;
  update public.extra_requests set shown = false where job_id = p_job;
  insert into public.extra_requests (job_id, requested_by, requested_by_name, note) values (p_job, auth.uid(), public.actor_name(), left(trim(p_note), 2000));
  perform public.log_job(p_job, 'asked for an extra revision: "' || left(trim(p_note), 250) || '"');
  perform public.log_job_activity(j, 'extra_revision.changed', 'extra revision pending');
end $$;

create function public.resolve_extra_revision(p_job text, p_grant boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can answer this request'; end if;
  update public.extra_requests set status = case when p_grant then 'granted' else 'declined' end, resolved_by = auth.uid(), resolved_at = now()
    where job_id = p_job and status = 'pending';
  if not found then raise exception 'No request is waiting'; end if;
  if p_grant then update public.jobs set extra_granted = extra_granted + 1 where id = p_job returning * into j; end if;
  perform public.log_job(p_job, case when p_grant then 'granted 1 extra revision' else 'declined the extra revision request' end);
  perform public.log_job_activity(j, 'extra_revision.changed', 'extra revision ' || case when p_grant then 'granted' else 'declined' end);
end $$;

create function public.resolve_job_request(p_job text, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can answer job requests'; end if;
  if j.status <> 'requested' or j.request_decision is not null then raise exception 'This request was already answered'; end if;
  update public.jobs set request_decision = case when p_accept then 'accepted' else 'declined' end,
    status = case when p_accept then 'todo' else status end,
    assignee = case when p_accept then public.actor_name() else assignee end
  where id = p_job returning * into j;
  perform public.log_job(p_job, case when p_accept then 'approved this job request' else 'declined this job request' end);
  perform public.log_job_activity(j, 'job.status_changed', 'changed the status');
end $$;

create function public.set_limit_override(p_job text, p_override jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job); msg text;
begin
  if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can change the revision limit'; end if;
  if p_override is null or p_override = 'null'::jsonb then p_override := null; msg := 'removed the revision limit exemption';
  elsif p_override ->> 'type' = 'unlimited' then
    p_override := jsonb_strip_nulls(jsonb_build_object('type', 'unlimited', 'reason', left(p_override ->> 'reason', 500)));
    msg := 'set revisions to unlimited (exemption)';
  elsif p_override ->> 'type' = 'count' and (p_override ->> 'value') ~ '^\d{1,3}$' and (p_override ->> 'value')::int <= 100 then
    p_override := jsonb_strip_nulls(jsonb_build_object('type', 'count', 'value', (p_override ->> 'value')::int, 'reason', left(p_override ->> 'reason', 500)));
    msg := 'set the revision limit to ' || (p_override ->> 'value') || ' (exemption)';
  else raise exception 'Invalid revision limit';
  end if;
  update public.jobs set limit_override = p_override where id = p_job returning * into j;
  perform public.log_job(p_job, msg);
  perform public.log_job_activity(j, 'limit.changed', 'changed the revision limit', 'managers');
end $$;

-- Sharing ----------------------------------------------------------------------------

create function public.regenerate_share_token(p_project text) returns text
language plpgsql security definer set search_path = '' as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update public.projects set share_token = t where id = p_project and public.is_manager(workspace_id);
  if not found then raise exception 'Only the workspace owner can change share links'; end if;
  return t;
end $$;

-- Where a share link leads. Says nothing about links that do not exist.
create function public.resolve_share(p_token text) returns table (workspace_id text, project_id text, state text)
language sql stable security definer set search_path = '' as $$
  select p.workspace_id, p.id, case when p.revoked then 'revoked' when p.visibility = 'public' then 'public' else 'private' end
  from public.projects p where p.share_token = p_token and char_length(p_token) >= 32
$$;

-- Activity written by the database ----------------------------------------------------

create function public.on_project_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare link text := '/project?ws=' || new.workspace_id || '&id=' || new.id;
begin
  if tg_op = 'INSERT' then
    if new.id <> new.workspace_id || '-general' then perform public.log_activity(new.workspace_id, 'project.created', new.id, 'created a project · ' || new.name, link, 'all', null, new.id); end if;
  elsif (new.visibility, new.revoked, new.share_token) is distinct from (old.visibility, old.revoked, old.share_token) then
    perform public.log_activity(new.workspace_id, 'sharing.changed', new.id, 'changed sharing · ' || new.name, link, 'managers', null, new.id);
  elsif jsonb_array_length(new.updates) > jsonb_array_length(old.updates) then
    perform public.log_activity(new.workspace_id, 'project.update_posted', new.id, 'posted an update · ' || new.name, link, 'all', null, new.id);
  elsif (new.paid, new.downpayment_paid) is distinct from (old.paid, old.downpayment_paid) then
    perform public.log_activity(new.workspace_id, 'payment.updated', new.id, 'updated payment · ' || new.name, link, 'all', null, new.id);
  elsif to_jsonb(new) is distinct from to_jsonb(old) then
    perform public.log_activity(new.workspace_id, 'project.updated', new.id, 'updated the project · ' || new.name, link, 'all', null, new.id);
  end if;
  return new;
end $$;
create trigger project_activity after insert or update on public.projects for each row execute function public.on_project_change();

create function public.on_invite_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.projects;
begin
  select * into p from public.projects where id = coalesce(new.project_id, old.project_id);
  if p.id is not null then
    perform public.log_activity(p.workspace_id, 'sharing.changed', p.id, 'changed sharing · ' || p.name, '/project?ws=' || p.workspace_id || '&id=' || p.id, 'managers', null, p.id);
  end if;
  return null;
end $$;
create trigger invite_activity after insert or delete on public.project_invites for each row execute function public.on_invite_change();

create function public.on_workspace_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.name, new.client, new.key, new.description, new.default_revision_limit) is distinct from (old.name, old.client, old.key, old.description, old.default_revision_limit) then
    perform public.log_activity(new.id, 'workspace.updated', new.id, 'updated workspace settings', '/w?ws=' || new.id || '&tab=settings', 'managers');
  end if;
  return new;
end $$;
create trigger workspace_activity after update on public.workspaces for each row execute function public.on_workspace_change();

create function public.on_billing_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_activity(new.workspace_id, 'billing.updated', new.workspace_id, 'updated invoice details', '/w?ws=' || new.workspace_id || '&tab=settings', 'managers');
  return new;
end $$;
create trigger billing_activity after insert or update on public.billing for each row execute function public.on_billing_change();

create function public.asset_href(a public.assets) returns text language sql immutable as $$
  select case when a.scope = 'deliverable' then '/deliverables?ws=' || a.workspace_id
    when a.job_id is not null then '/job?ws=' || a.workspace_id || '&job=' || a.job_id
    else '/w?ws=' || a.workspace_id || '&tab=master' end
$$;

create function public.before_asset_insert() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.uploaded_by := auth.uid();
  new.uploaded_by_name := coalesce(public.actor_name(), 'Someone');
  new.uploaded_at := now();
  return new;
end $$;
create trigger asset_owner before insert on public.assets for each row execute function public.before_asset_insert();

create function public.on_asset_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.assets := coalesce(new, old);
begin
  perform public.log_activity(a.workspace_id, case when tg_op = 'INSERT' then 'asset.added' else 'asset.removed' end, a.id,
    case when tg_op = 'INSERT' then 'added ' else 'removed ' end || a.name, public.asset_href(a), 'all', a.job_id, null,
    case when tg_op = 'INSERT' then a.id end);
  return null;
end $$;
create trigger asset_activity after insert or delete on public.assets for each row execute function public.on_asset_change();

create function public.before_comment_insert() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.comments;
begin
  new.author := auth.uid();
  new.by_name := coalesce(public.actor_name(), 'Someone');
  new.created_at := now();
  new.resolved := false;
  new.workspace_id := coalesce((select workspace_id from public.jobs where id = new.thread), (select workspace_id from public.assets where id = new.thread));
  if new.parent is not null then
    select * into p from public.comments where id = new.parent;
    if p.id is null or p.thread <> new.thread or p.parent is not null then raise exception 'Reply to a comment in this thread'; end if;
    new.internal := p.internal; new.rev := p.rev; new.t := p.t;
  end if;
  return new;
end $$;
create trigger comment_owner before insert on public.comments for each row execute function public.before_comment_insert();

create function public.on_comment_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.assets; kind text; verb text;
begin
  if tg_op = 'UPDATE' and new.resolved = old.resolved then return null; end if;
  select * into a from public.assets x where x.id = new.thread
    or (x.job_id = new.thread and x.revision = new.rev and x.kind in ('video', 'audio')) order by (x.id = new.thread) desc limit 1;
  if a.id is null then return null; end if;
  kind := case when tg_op = 'UPDATE' then case when new.resolved then 'resolved' else 'reopened' end when new.parent is not null then 'replied' else 'created' end;
  verb := case when tg_op = 'UPDATE' then kind || ' a comment' when new.parent is not null then 'replied' else 'commented' end;
  perform public.log_activity(a.workspace_id, 'comment.' || kind, new.id, verb || ' on ' || a.name || ': ' || left(new.body, 200), public.asset_href(a),
    case when new.internal then 'managers' else 'all' end, a.job_id, null, a.id, new.id, new.t);
  return null;
end $$;
create trigger comment_activity after insert or update on public.comments for each row execute function public.on_comment_change();

-- Row level security -------------------------------------------------------------------

alter table public.workspaces enable row level security;
alter table public.billing enable row level security;
alter table public.projects enable row level security;
alter table public.project_invites enable row level security;
alter table public.jobs enable row level security;
alter table public.revisions enable row level security;
alter table public.extra_requests enable row level security;
alter table public.job_log enable row level security;
alter table public.assets enable row level security;
alter table public.comments enable row level security;
alter table public.activity enable row level security;
alter table public.activity_reads enable row level security;

create policy ws_read on public.workspaces for select using (public.ws_access(id) in ('manage', 'contribute', 'view'));
create policy ws_update on public.workspaces for update using (public.is_manager(id)) with check (public.is_manager(id));
create policy ws_delete on public.workspaces for delete using (public.is_manager(id));

create policy billing_read on public.billing for select using (public.ws_access(workspace_id) in ('manage', 'contribute'));
create policy billing_write on public.billing for all using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));

create policy project_read on public.projects for select using (public.can_view(id));
create policy project_add on public.projects for insert with check (public.is_manager(workspace_id));
create policy project_update on public.projects for update using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));

create policy invite_read on public.project_invites for select
  using (email = public.me_email() or public.project_access(project_id) = 'manage');
create policy invite_add on public.project_invites for insert with check (public.project_access(project_id) = 'manage');
create policy invite_remove on public.project_invites for delete using (public.project_access(project_id) = 'manage');

create policy job_read on public.jobs for select using (public.can_view(project_id));
create policy revision_read on public.revisions for select using (exists (select 1 from public.jobs j where j.id = job_id));
create policy extra_read on public.extra_requests for select using (exists (select 1 from public.jobs j where j.id = job_id));
create policy job_log_read on public.job_log for select using (exists (select 1 from public.jobs j where j.id = job_id));

create policy asset_read on public.assets for select using (public.asset_access(id) in ('manage', 'contribute', 'view'));
create policy asset_add on public.assets for insert with check (
  case scope
    when 'deliverable' then public.is_manager(workspace_id)
    when 'master' then job_id is null and (public.is_manager(workspace_id) or public.ws_access(workspace_id) = 'contribute')
    else exists (select 1 from public.jobs j where j.id = job_id and j.workspace_id = assets.workspace_id and public.can_contribute(j.project_id))
  end);

create policy comment_read on public.comments for select using (
  auth.uid() is not null and public.thread_access(thread) in ('manage', 'contribute', 'view') and (not internal or public.is_manager(workspace_id)));
create policy comment_add on public.comments for insert with check (
  auth.uid() is not null and workspace_id is not null and public.thread_access(thread) in ('manage', 'contribute', 'view') and (not internal or public.is_manager(workspace_id)));
create policy comment_resolve on public.comments for update
  using (public.is_manager(workspace_id) or (author = auth.uid() and public.thread_access(thread) in ('contribute', 'view')))
  with check (public.is_manager(workspace_id) or (author = auth.uid() and public.thread_access(thread) in ('contribute', 'view')));

create policy activity_read on public.activity for select using (
  public.is_manager(workspace_id) or (auth.uid() is not null and audience = 'all' and (
    case
      when job_id is not null then public.project_access(public.job_project(job_id)) = 'contribute'
      when project_id is not null then public.project_access(project_id) = 'contribute'
      when asset_id is not null then public.asset_access(asset_id) in ('contribute', 'view') and public.ws_access(workspace_id) = 'contribute'
      else public.ws_access(workspace_id) = 'contribute'
    end)));
create policy reads_own on public.activity_reads for select using (user_id = auth.uid());
create policy reads_add on public.activity_reads for insert with check (user_id = auth.uid() and exists (select 1 from public.activity a where a.id = activity_id));

-- Table privileges. RLS still limits rows; workflow changes go through the functions above.
revoke all on public.workspaces, public.billing, public.projects, public.project_invites, public.jobs, public.revisions,
  public.extra_requests, public.job_log, public.assets, public.comments, public.activity, public.activity_reads from anon, authenticated;
grant select on public.workspaces, public.projects, public.jobs, public.revisions, public.extra_requests, public.job_log, public.assets to anon, authenticated;
grant update (name, client, key, description, default_revision_limit), delete on public.workspaces to authenticated;
grant select, insert, update, delete on public.billing to authenticated;
grant insert (id, workspace_id, number, name, description, notes, rate, downpayment, downpayment_paid, paid, currency, express_type, express_value, delivery, type_prices, updates, visibility, revoked) on public.projects to authenticated;
grant update (number, name, description, notes, rate, downpayment, downpayment_paid, paid, currency, express_type, express_value, delivery, type_prices, updates, visibility, revoked) on public.projects to authenticated;
grant select, insert (project_id, email, name), delete on public.project_invites to authenticated;
grant insert (id, workspace_id, scope, job_id, revision, name, kind, size_bytes, path, url, mime, duration_sec, pages, excerpt, link_provider, category) on public.assets to authenticated;
grant select, insert (id, thread, rev, t, body, internal, parent), update (resolved) on public.comments to authenticated;
grant select on public.activity to authenticated;
grant select, insert (activity_id) on public.activity_reads to authenticated;

-- Function privileges. Internal helpers are not callable by the app.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.me_email(), public.share_tokens(), public.is_manager(text), public.project_access(text), public.can_view(text),
  public.can_contribute(text), public.ws_access(text), public.job_project(text), public.asset_access(text), public.thread_access(text),
  public.file_access(text), public.resolve_share(text) to anon, authenticated;
grant execute on function public.create_workspace(text, text, text, text, int), public.create_jobs(text, jsonb),
  public.duplicate_jobs(text[], text[], boolean), public.set_job_status(text[], text), public.update_job(text, jsonb, text),
  public.link_assets(text, text[]), public.unlink_asset(text, text), public.delete_assets(text[]),
  public.submit_revision(text, text[], text), public.approve_revision(text), public.request_changes(text, text),
  public.request_extra_revision(text, text), public.resolve_extra_revision(text, boolean), public.resolve_job_request(text, boolean),
  public.set_limit_override(text, jsonb), public.regenerate_share_token(text) to authenticated;
-- Trigger functions run as their owner; the account triggers keep working.
grant execute on function public.save_signup_roles(), public.editor_is_manager() to authenticated;

-- Files: <workspace>/<asset>/<name>. A file row must exist before its upload.
create policy files_read on storage.objects for select to anon, authenticated using (bucket_id = 'files' and public.file_access(name));
create policy files_add on storage.objects for insert to authenticated with check (
  bucket_id = 'files' and exists (select 1 from public.assets a where a.path = name and a.uploaded_by = auth.uid()));
create policy files_remove on storage.objects for delete to authenticated using (
  bucket_id = 'files' and public.is_manager((storage.foldername(name))[1]));-- Every screen reads and writes here. The database decides who may do what:
-- a workspace owner manages it; invited clients contribute to their projects;
-- holders of a public share link can view that one project.
-- Replaces the first draft of the tables (0001-0003), which never held data.

do $$ begin
  if exists (select 1 from public.workspaces) then raise exception 'workspaces already hold data'; end if;
end $$;

drop policy if exists files_read on storage.objects;
drop policy if exists files_add on storage.objects;
drop table if exists public.activity_recipients, public.activity, public.comments, public.assets, public.jobs, public.projects, public.invites, public.workspaces cascade;
drop function if exists public.create_job(uuid, text, text), public.review_job(uuid, boolean, text), public.bump_revision(), public.can_access(uuid), public.is_manager(uuid) cascade;
drop type if exists public.job_status;

-- Tables ---------------------------------------------------------------------

create table public.workspaces (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  client text not null default '' check (char_length(client) <= 200),
  key text not null check (key ~ '^[A-Z0-9]{1,10}$'),
  description text not null default '' check (char_length(description) <= 5000),
  default_revision_limit int not null default 3 check (default_revision_limit between 0 and 100),
  next_job_number int not null default 1,
  created_at timestamptz not null default now()
);

create table public.billing (
  workspace_id text primary key references public.workspaces on delete cascade,
  name text not null default '' check (char_length(name) <= 300),
  address text not null default '' check (char_length(address) <= 2000),
  email text not null default '' check (char_length(email) <= 320),
  payment text not null default '' check (char_length(payment) <= 2000)
);

create table public.projects (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  workspace_id text not null references public.workspaces on delete cascade,
  number int not null default 1,
  name text not null check (char_length(name) between 1 and 200),
  description text check (char_length(description) <= 20000),
  notes text check (char_length(notes) <= 20000),
  rate numeric(12,2) not null default 0 check (rate >= 0),
  downpayment numeric(12,2) not null default 0 check (downpayment >= 0),
  downpayment_paid boolean not null default false,
  paid boolean not null default false,
  currency text check (char_length(currency) <= 10),
  express_type text check (express_type in ('percent', 'flat')),
  express_value numeric(12,2) check (express_value >= 0),
  delivery jsonb check (delivery is null or jsonb_typeof(delivery) = 'object'),
  type_prices jsonb check (type_prices is null or jsonb_typeof(type_prices) = 'object'),
  updates jsonb not null default '[]' check (jsonb_typeof(updates) = 'array'),
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  share_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  revoked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create table public.project_invites (
  project_id text not null references public.projects on delete cascade,
  email text not null check (email = lower(email) and email like '%_@_%' and char_length(email) <= 320),
  name text check (char_length(name) <= 200),
  invited_at timestamptz not null default now(),
  primary key (project_id, email)
);

create table public.jobs (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  workspace_id text not null references public.workspaces on delete cascade,
  project_id text not null,
  key text not null,
  title text not null check (char_length(title) between 1 and 300),
  description text not null default '' check (char_length(description) <= 20000),
  status text not null check (status in ('requested', 'todo', 'editing', 'for_review', 'changes_requested', 'approved')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  type text check (char_length(type) <= 60),
  estimate_days numeric check (estimate_days between 0 and 365),
  due_date text not null default '' check (char_length(due_date) <= 40),
  created_by uuid default auth.uid(),
  created_by_name text not null,
  created_by_role text not null check (created_by_role in ('manager', 'client')),
  assignee text,
  revision int not null default 0,
  limit_override jsonb,
  extra_granted int not null default 0,
  request_decision text check (request_decision in ('accepted', 'declined')),
  asset_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, key),
  unique (id, workspace_id),
  foreign key (project_id, workspace_id) references public.projects (id, workspace_id)
);

create table public.revisions (
  job_id text not null references public.jobs on delete cascade,
  number int not null,
  submitted_at timestamptz not null default now(),
  submitted_by uuid default auth.uid(),
  submitted_by_name text not null,
  file_ids text[] not null default '{}',
  note text check (char_length(note) <= 5000),
  decision text check (decision in ('approved', 'changes_requested')),
  decision_by uuid,
  decision_by_name text,
  decision_at timestamptz,
  decision_note text check (char_length(decision_note) <= 5000),
  primary key (job_id, number)
);

create table public.extra_requests (
  id uuid primary key default gen_random_uuid(),
  job_id text not null references public.jobs on delete cascade,
  requested_by uuid default auth.uid(),
  requested_by_name text not null,
  at timestamptz not null default now(),
  note text not null check (char_length(note) between 1 and 2000),
  status text not null default 'pending' check (status in ('pending', 'granted', 'declined')),
  resolved_by uuid,
  resolved_at timestamptz,
  -- The job shows its latest request until the next revision is submitted.
  shown boolean not null default true
);
create unique index extra_requests_one_pending on public.extra_requests (job_id) where status = 'pending';

create table public.job_log (
  id uuid primary key default gen_random_uuid(),
  job_id text not null references public.jobs on delete cascade,
  at timestamptz not null default now(),
  by_id uuid default auth.uid(),
  by_name text not null,
  text text not null
);
create index job_log_job on public.job_log (job_id, at desc);

create table public.assets (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  workspace_id text not null references public.workspaces on delete cascade,
  scope text not null check (scope in ('master', 'job', 'deliverable')),
  job_id text,
  revision int,
  name text not null check (char_length(name) between 1 and 500),
  kind text not null check (kind in ('video', 'audio', 'document', 'photo', 'link')),
  size_bytes bigint check (size_bytes >= 0),
  path text unique,
  url text check (url ~ '^https?://'),
  mime text check (char_length(mime) <= 200),
  duration_sec numeric,
  pages int,
  excerpt text check (char_length(excerpt) <= 5000),
  link_provider text check (char_length(link_provider) <= 200),
  category text check (char_length(category) <= 200),
  uploaded_by uuid not null default auth.uid(),
  uploaded_by_name text not null,
  uploaded_at timestamptz not null default now(),
  foreign key (job_id, workspace_id) references public.jobs (id, workspace_id) on delete cascade,
  check ((kind = 'link' and url is not null and path is null) or (kind <> 'link' and path is not null and url is null)),
  check (path is null or (split_part(path, '/', 1) = workspace_id and split_part(path, '/', 2) = id)),
  check (scope = 'master' or job_id is not null)
);

create table public.comments (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  -- A job id, or an asset id for files outside a job.
  thread text not null,
  workspace_id text not null references public.workspaces on delete cascade,
  rev int not null default 1,
  t numeric,
  author uuid not null default auth.uid(),
  by_name text not null,
  body text not null check (char_length(body) between 1 and 5000),
  resolved boolean not null default false,
  internal boolean not null default false,
  parent text references public.comments on delete cascade,
  created_at timestamptz not null default now()
);
create index comments_thread on public.comments (thread);

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null references public.workspaces on delete cascade,
  actor_id uuid default auth.uid(),
  actor_name text not null,
  type text not null,
  entity text not null,
  text text not null,
  href text not null,
  job_id text,
  project_id text,
  asset_id text,
  comment_id text,
  t numeric,
  audience text not null default 'all' check (audience in ('all', 'managers')),
  at timestamptz not null default now()
);
create index activity_ws on public.activity (workspace_id, at desc);

create table public.activity_reads (
  activity_id uuid not null references public.activity on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (activity_id, user_id)
);

-- Who the caller is --------------------------------------------------------

create function public.me_email() returns text language sql stable set search_path = '' as
$$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

-- Share links the app sends in the x-share-tokens header.
create function public.share_tokens() returns text[] language sql stable set search_path = '' as $$
  select coalesce(string_to_array(nullif(nullif(current_setting('request.headers', true), '')::json ->> 'x-share-tokens', ''), ','), '{}')
$$;

create function public.actor_name() returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    nullif(trim(coalesce(u.raw_user_meta_data ->> 'first_name', '') || ' ' || coalesce(u.raw_user_meta_data ->> 'last_name', '')), ''),
    u.email, 'Someone')
  from auth.users u where u.id = auth.uid()
$$;

-- Access ---------------------------------------------------------------------

create function public.is_manager(ws text) returns boolean language sql stable security definer set search_path = '' as
$$ select auth.uid() is not null and exists (select 1 from public.workspaces w where w.id = ws and w.owner_id = auth.uid()) $$;

-- 'manage' | 'contribute' | 'view' | 'revoked' | 'none'
create function public.project_access(p text) returns text language plpgsql stable security definer set search_path = '' as $$
declare pr public.projects; owner uuid; invited boolean; has_link boolean;
begin
  select * into pr from public.projects where id = p;
  if pr.id is null then return 'none'; end if;
  select owner_id into owner from public.workspaces where id = pr.workspace_id;
  if auth.uid() is not null and owner = auth.uid() then return 'manage'; end if;
  invited := auth.uid() is not null and exists (select 1 from public.project_invites i where i.project_id = p and i.email = public.me_email());
  has_link := pr.share_token = any (public.share_tokens());
  if pr.revoked then return case when invited or has_link then 'revoked' else 'none' end; end if;
  if invited then return 'contribute'; end if;
  if pr.visibility = 'public' and has_link then return 'view'; end if;
  return 'none';
end $$;

create function public.can_view(p text) returns boolean language sql stable set search_path = '' as
$$ select public.project_access(p) in ('manage', 'contribute', 'view') $$;

create function public.can_contribute(p text) returns boolean language sql stable set search_path = '' as
$$ select public.project_access(p) in ('manage', 'contribute') $$;

create function public.ws_access(ws text) returns text language sql stable security definer set search_path = '' as $$
  select case when public.is_manager(ws) then 'manage' else coalesce((
    select a from (select public.project_access(id) a from public.projects where workspace_id = ws) x
    order by array_position(array['contribute', 'view', 'revoked', 'none'], a) limit 1), 'none') end
$$;

create function public.job_project(j text) returns text language sql stable security definer set search_path = '' as
$$ select project_id from public.jobs where id = j $$;

create function public.asset_access(a text) returns text language plpgsql stable security definer set search_path = '' as $$
declare x public.assets; best text := 'none';
begin
  select * into x from public.assets where id = a;
  if x.id is null then return 'none'; end if;
  if public.is_manager(x.workspace_id) then return 'manage'; end if;
  if x.job_id is not null then best := public.project_access(public.job_project(x.job_id));
  elsif x.scope = 'master' and public.ws_access(x.workspace_id) = 'contribute' then best := 'contribute';
  end if;
  if best in ('contribute', 'view') then return best; end if;
  -- A file attached to a job the caller can see.
  if exists (select 1 from public.jobs j where j.workspace_id = x.workspace_id and a = any (j.asset_ids) and public.can_view(j.project_id)) then return 'view'; end if;
  return best;
end $$;

create function public.thread_access(th text) returns text language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.jobs where id = th) then public.project_access(public.job_project(th)) else public.asset_access(th) end
$$;

create function public.file_access(object_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assets a where a.path = object_name and public.asset_access(a.id) in ('manage', 'contribute', 'view'))
$$;

-- Logging (server side only) ----------------------------------------------------

create function public.log_job(j text, msg text) returns void language sql security definer set search_path = '' as
$$ insert into public.job_log (job_id, by_id, by_name, text) values (j, auth.uid(), public.actor_name(), msg) $$;

create function public.log_activity(
  ws text, kind text, ent text, msg text, link text, aud text default 'all',
  p_job text default null, p_project text default null, p_asset text default null, p_comment text default null, p_t numeric default null
) returns void language plpgsql security definer set search_path = '' as $$
declare prev public.activity;
begin
  if not exists (select 1 from public.workspaces where id = ws) then return; end if;
  -- Repeated edits to the same thing within 5 minutes become one entry.
  if kind like '%.updated' then
    select * into prev from public.activity where workspace_id = ws order by at desc limit 1;
    if prev.id is not null and prev.type = kind and prev.entity = ent and prev.actor_id is not distinct from auth.uid() and prev.at > now() - interval '5 minutes' then
      update public.activity set at = now(), text = msg where id = prev.id;
      delete from public.activity_reads where activity_id = prev.id;
      return;
    end if;
  end if;
  insert into public.activity (workspace_id, actor_id, actor_name, type, entity, text, href, audience, job_id, project_id, asset_id, comment_id, t)
  values (ws, auth.uid(), coalesce(public.actor_name(), 'Someone'), kind, ent, msg, link, aud, p_job, p_project, p_asset, p_comment, p_t);
end $$;

create function public.job_href(j public.jobs) returns text language sql immutable as
$$ select '/job?ws=' || j.workspace_id || '&job=' || j.id $$;

create function public.log_job_activity(j public.jobs, kind text, verb text, aud text default 'all') returns void language sql security definer set search_path = '' as
$$ select public.log_activity(j.workspace_id, kind, j.id, verb || ' · ' || j.key || ' ' || j.title, public.job_href(j), aud, j.id, j.project_id) $$;

-- Helpers ----------------------------------------------------------------------

create function public.status_label(s text) returns text language sql immutable as $$
  select case s when 'requested' then 'Pending' when 'todo' then 'To Do' when 'editing' then 'Editing'
    when 'for_review' then 'For Review' when 'changes_requested' then 'Changes Requested' when 'approved' then 'Approved' else s end
$$;

create function public.revision_limit(j public.jobs) returns int language sql stable security definer set search_path = '' as $$
  select case when j.limit_override ->> 'type' = 'unlimited' then null
    else coalesce(case when j.limit_override ->> 'type' = 'count' then (j.limit_override ->> 'value')::int end, w.default_revision_limit) + j.extra_granted end
  from public.workspaces w where w.id = j.workspace_id
$$;

create function public.check_id(v text) returns text language plpgsql immutable as $$
begin
  if v is null or v !~ '^[A-Za-z0-9_-]{1,64}$' then raise exception 'invalid id'; end if;
  return v;
end $$;

create function public.lock_job(p_job text) returns public.jobs language plpgsql security definer set search_path = '' as $$
declare j public.jobs;
begin
  select * into j from public.jobs where id = p_job for update;
  if j.id is null or not public.can_view(j.project_id) then raise exception 'Job not found'; end if;
  return j;
end $$;

create function public.touch_job() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger jobs_touch before update on public.jobs for each row execute function public.touch_job();

-- Workspaces and jobs ------------------------------------------------------------

create function public.create_workspace(p_id text, p_name text, p_client text, p_key text, p_limit int) returns public.workspaces
language plpgsql security definer set search_path = '' as $$
declare w public.workspaces;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.workspaces (id, owner_id, name, client, key, default_revision_limit)
  values (public.check_id(p_id), auth.uid(), trim(p_name), trim(coalesce(p_client, '')), upper(trim(p_key)), coalesce(p_limit, 3))
  returning * into w;
  insert into public.projects (id, workspace_id, number, name, rate) values (w.id || '-general', w.id, 1, 'General', 500);
  return w;
end $$;

create function public.create_jobs(p_ws text, p_jobs jsonb) returns setof public.jobs
language plpgsql security definer set search_path = '' as $$
declare mgr boolean := public.is_manager(p_ws); d jsonb; n int; k text; proj text; fallback text; j public.jobs; me text := public.actor_name(); files text[];
begin
  if jsonb_typeof(p_jobs) is distinct from 'array' or jsonb_array_length(p_jobs) not between 1 and 200 then raise exception 'Send 1 to 200 jobs'; end if;
  if not mgr then
    select id into fallback from public.projects where workspace_id = p_ws and public.project_access(id) = 'contribute' order by number limit 1;
    if fallback is null then raise exception 'You cannot request jobs here'; end if;
  end if;
  for d in select * from jsonb_array_elements(p_jobs) loop
    proj := nullif(d ->> 'projectId', '');
    if mgr then
      proj := coalesce(proj, p_ws || '-general');
      if not exists (select 1 from public.projects where id = proj and workspace_id = p_ws) then raise exception 'Project not found'; end if;
    elsif proj is null or public.project_access(proj) <> 'contribute' or not exists (select 1 from public.projects where id = proj and workspace_id = p_ws) then
      proj := fallback;
    end if;
    select coalesce(array_agg(x), '{}') into files from jsonb_array_elements_text(coalesce(d -> 'assetIds', '[]')) x
      where public.asset_access(x) in ('manage', 'contribute', 'view');
    update public.workspaces set next_job_number = next_job_number + 1 where id = p_ws returning next_job_number - 1, key into n, k;
    insert into public.jobs (id, workspace_id, project_id, key, title, description, status, priority, type, due_date, created_by, created_by_name, created_by_role, assignee, asset_ids)
    values (public.check_id(d ->> 'id'), p_ws, proj, k || '-' || n,
      left(coalesce(nullif(trim(d ->> 'title'), ''), 'Untitled job'), 300), coalesce(d ->> 'description', ''),
      case when mgr then 'todo' else 'requested' end, coalesce(nullif(d ->> 'priority', ''), 'medium'), nullif(d ->> 'type', ''),
      coalesce(d ->> 'dueDate', ''), auth.uid(), me, case when mgr then 'manager' else 'client' end, case when mgr then me end, files)
    returning * into j;
    perform public.log_job(j.id, case when mgr then 'created this job' else 'requested this job' end);
    if mgr then perform public.log_job_activity(j, 'job.created', 'created a job');
    else perform public.log_job_activity(j, 'job.requested', 'requested a job', 'managers'); end if;
    return next j;
  end loop;
end $$;

create function public.duplicate_jobs(p_ids text[], p_new_ids text[], p_with_assets boolean) returns setof public.jobs
language plpgsql security definer set search_path = '' as $$
declare src public.jobs; j public.jobs; n int; k text; me text := public.actor_name();
begin
  if coalesce(array_length(p_ids, 1), 0) <> coalesce(array_length(p_new_ids, 1), 0) then raise exception 'ids do not match'; end if;
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) loop
    select * into src from public.jobs where id = p_ids[i];
    if src.id is null or not public.is_manager(src.workspace_id) then raise exception 'Only the workspace owner can duplicate jobs'; end if;
    update public.workspaces set next_job_number = next_job_number + 1 where id = src.workspace_id returning next_job_number - 1, key into n, k;
    insert into public.jobs (id, workspace_id, project_id, key, title, description, status, priority, type, estimate_days, due_date, created_by, created_by_name, created_by_role, assignee, asset_ids)
    values (public.check_id(p_new_ids[i]), src.workspace_id, src.project_id, k || '-' || n, left(src.title || ' (copy)', 300), src.description, 'todo',
      src.priority, src.type, src.estimate_days, src.due_date, auth.uid(), me, 'manager', me,
      case when p_with_assets then coalesce((select array_agg(x) from unnest(src.asset_ids) x where exists (select 1 from public.assets a where a.id = x and a.scope <> 'deliverable')), '{}') else '{}' end)
    returning * into j;
    perform public.log_job(j.id, 'duplicated this job from ' || src.key || case when p_with_assets then ' with asset links' else '' end);
    perform public.log_job_activity(j, 'job.created', 'created a job');
    return next j;
  end loop;
end $$;

create function public.set_job_status(p_ids text[], p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs;
begin
  if p_status not in ('requested', 'todo', 'editing', 'for_review', 'changes_requested', 'approved') then raise exception 'Unknown status'; end if;
  for j in select * from public.jobs where id = any (p_ids) for update loop
    if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can change the status'; end if;
    if j.status = p_status then continue; end if;
    update public.jobs set status = p_status where id = j.id;
    perform public.log_job(j.id, 'changed status from ' || public.status_label(j.status) || ' to ' || public.status_label(p_status));
    perform public.log_job_activity(j, 'job.status_changed', 'changed the status');
  end loop;
end $$;

-- Owners can change any listed field; contributors can edit the title and description.
create function public.update_job(p_id text, p_patch jsonb, p_log text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_id); mgr boolean := public.is_manager(j.workspace_id); k text;
begin
  if jsonb_typeof(p_patch) is distinct from 'object' then raise exception 'Bad patch'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('title', 'description', 'priority', 'type', 'estimateDays', 'dueDate', 'assignee', 'projectId') then raise exception 'Cannot change %', k; end if;
    if not mgr and (k not in ('title', 'description') or not public.can_contribute(j.project_id)) then raise exception 'You cannot change this job'; end if;
  end loop;
  if p_patch ? 'projectId' and not exists (select 1 from public.projects where id = p_patch ->> 'projectId' and workspace_id = j.workspace_id) then raise exception 'Project not found'; end if;
  update public.jobs set
    title = case when p_patch ? 'title' then left(coalesce(nullif(trim(p_patch ->> 'title'), ''), title), 300) else title end,
    description = case when p_patch ? 'description' then coalesce(p_patch ->> 'description', '') else description end,
    priority = case when p_patch ? 'priority' then p_patch ->> 'priority' else priority end,
    type = case when p_patch ? 'type' then nullif(p_patch ->> 'type', '') else type end,
    estimate_days = case when p_patch ? 'estimateDays' then (p_patch ->> 'estimateDays')::numeric else estimate_days end,
    due_date = case when p_patch ? 'dueDate' then coalesce(p_patch ->> 'dueDate', '') else due_date end,
    assignee = case when p_patch ? 'assignee' then p_patch ->> 'assignee' else assignee end,
    project_id = case when p_patch ? 'projectId' then p_patch ->> 'projectId' else project_id end
  where id = p_id returning * into j;
  if nullif(trim(p_log), '') is not null then perform public.log_job(j.id, left(trim(p_log), 300)); end if;
  if p_patch ? 'projectId' then perform public.log_job_activity(j, 'job.moved', 'moved the job');
  else perform public.log_job_activity(j, 'job.updated', 'updated the job'); end if;
end $$;

create function public.link_assets(p_job text, p_ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job); fresh text[];
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot attach files here'; end if;
  select coalesce(array_agg(distinct x), '{}') into fresh from unnest(p_ids) x
    where not x = any (j.asset_ids) and exists (select 1 from public.assets a where a.id = x and a.workspace_id = j.workspace_id) and public.asset_access(x) in ('manage', 'contribute', 'view');
  if cardinality(fresh) = 0 then return; end if;
  update public.jobs set asset_ids = asset_ids || fresh where id = p_job;
  perform public.log_job(p_job, 'attached ' || cardinality(fresh) || case when cardinality(fresh) = 1 then ' asset' else ' assets' end);
  perform public.log_job_activity(j, 'asset.linked', 'changed the job files');
end $$;

create function public.unlink_asset(p_job text, p_asset text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot change these files'; end if;
  update public.jobs set asset_ids = array_remove(asset_ids, p_asset) where id = p_job;
end $$;

-- Returns the storage paths to remove.
create function public.delete_assets(p_ids text[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare paths text[];
begin
  if exists (select 1 from public.assets where id = any (p_ids) and not public.is_manager(workspace_id)) then raise exception 'Only the workspace owner can delete files'; end if;
  update public.jobs set asset_ids = (select coalesce(array_agg(x), '{}') from unnest(asset_ids) x where not x = any (p_ids)) where asset_ids && p_ids;
  with gone as (delete from public.assets where id = any (p_ids) returning path) select coalesce(array_agg(path) filter (where path is not null), '{}') into paths from gone;
  return paths;
end $$;

-- Review workflow -----------------------------------------------------------------

create function public.submit_revision(p_job text, p_files text[], p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job); n int; files text[];
begin
  if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can submit revisions'; end if;
  select coalesce(array_agg(x), '{}') into files from unnest(p_files) x where exists (select 1 from public.assets a where a.id = x and a.workspace_id = j.workspace_id);
  n := j.revision + 1;
  insert into public.revisions (job_id, number, submitted_by, submitted_by_name, file_ids, note) values (p_job, n, auth.uid(), public.actor_name(), files, nullif(trim(p_note), ''));
  update public.jobs set revision = n, status = 'for_review' where id = p_job returning * into j;
  update public.extra_requests set shown = false where job_id = p_job and status <> 'pending';
  perform public.log_job(p_job, 'submitted Rev ' || n || ' for review with ' || cardinality(files) || case when cardinality(files) = 1 then ' file' else ' files' end);
  perform public.log_job_activity(j, 'revision.submitted', 'submitted Rev ' || n);
end $$;

create function public.approve_revision(p_job text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot review this job'; end if;
  if j.status <> 'for_review' then raise exception 'This job is not waiting for review'; end if;
  update public.revisions set decision = 'approved', decision_by = auth.uid(), decision_by_name = public.actor_name(), decision_at = now(), decision_note = null
    where job_id = p_job and number = j.revision;
  update public.jobs set status = 'approved' where id = p_job returning * into j;
  perform public.log_job(p_job, 'approved Rev ' || j.revision);
  perform public.log_job_activity(j, 'revision.approved', 'approved the revision');
end $$;

create function public.request_changes(p_job text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job); lim int;
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot review this job'; end if;
  if j.status <> 'for_review' then raise exception 'This job is not waiting for review'; end if;
  if nullif(trim(p_note), '') is null or char_length(p_note) > 5000 then raise exception 'Describe the changes you need'; end if;
  lim := public.revision_limit(j);
  if lim is not null and j.revision >= lim then raise exception 'The revision limit is reached. Ask for an extra revision.'; end if;
  update public.revisions set decision = 'changes_requested', decision_by = auth.uid(), decision_by_name = public.actor_name(), decision_at = now(), decision_note = trim(p_note)
    where job_id = p_job and number = j.revision;
  update public.jobs set status = 'changes_requested' where id = p_job returning * into j;
  perform public.log_job(p_job, 'requested changes on Rev ' || j.revision || ': "' || left(trim(p_note), 250) || '"');
  perform public.log_job_activity(j, 'revision.changes_requested', 'requested changes');
end $$;

create function public.request_extra_revision(p_job text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.can_contribute(j.project_id) then raise exception 'You cannot ask for revisions on this job'; end if;
  if nullif(trim(p_note), '') is null then raise exception 'Add a note'; end if;
  if exists (select 1 from public.extra_requests where job_id = p_job and status = 'pending') then raise exception 'A request is already waiting'; end if;
  update public.extra_requests set shown = false where job_id = p_job;
  insert into public.extra_requests (job_id, requested_by, requested_by_name, note) values (p_job, auth.uid(), public.actor_name(), left(trim(p_note), 2000));
  perform public.log_job(p_job, 'asked for an extra revision: "' || left(trim(p_note), 250) || '"');
  perform public.log_job_activity(j, 'extra_revision.changed', 'extra revision pending');
end $$;

create function public.resolve_extra_revision(p_job text, p_grant boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can answer this request'; end if;
  update public.extra_requests set status = case when p_grant then 'granted' else 'declined' end, resolved_by = auth.uid(), resolved_at = now()
    where job_id = p_job and status = 'pending';
  if not found then raise exception 'No request is waiting'; end if;
  if p_grant then update public.jobs set extra_granted = extra_granted + 1 where id = p_job returning * into j; end if;
  perform public.log_job(p_job, case when p_grant then 'granted 1 extra revision' else 'declined the extra revision request' end);
  perform public.log_job_activity(j, 'extra_revision.changed', 'extra revision ' || case when p_grant then 'granted' else 'declined' end);
end $$;

create function public.resolve_job_request(p_job text, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job);
begin
  if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can answer job requests'; end if;
  if j.status <> 'requested' or j.request_decision is not null then raise exception 'This request was already answered'; end if;
  update public.jobs set request_decision = case when p_accept then 'accepted' else 'declined' end,
    status = case when p_accept then 'todo' else status end,
    assignee = case when p_accept then public.actor_name() else assignee end
  where id = p_job returning * into j;
  perform public.log_job(p_job, case when p_accept then 'approved this job request' else 'declined this job request' end);
  perform public.log_job_activity(j, 'job.status_changed', 'changed the status');
end $$;

create function public.set_limit_override(p_job text, p_override jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs := public.lock_job(p_job); msg text;
begin
  if not public.is_manager(j.workspace_id) then raise exception 'Only the workspace owner can change the revision limit'; end if;
  if p_override is null or p_override = 'null'::jsonb then p_override := null; msg := 'removed the revision limit exemption';
  elsif p_override ->> 'type' = 'unlimited' then
    p_override := jsonb_strip_nulls(jsonb_build_object('type', 'unlimited', 'reason', left(p_override ->> 'reason', 500)));
    msg := 'set revisions to unlimited (exemption)';
  elsif p_override ->> 'type' = 'count' and (p_override ->> 'value') ~ '^\d{1,3}$' and (p_override ->> 'value')::int <= 100 then
    p_override := jsonb_strip_nulls(jsonb_build_object('type', 'count', 'value', (p_override ->> 'value')::int, 'reason', left(p_override ->> 'reason', 500)));
    msg := 'set the revision limit to ' || (p_override ->> 'value') || ' (exemption)';
  else raise exception 'Invalid revision limit';
  end if;
  update public.jobs set limit_override = p_override where id = p_job returning * into j;
  perform public.log_job(p_job, msg);
  perform public.log_job_activity(j, 'limit.changed', 'changed the revision limit', 'managers');
end $$;

-- Sharing ----------------------------------------------------------------------------

create function public.regenerate_share_token(p_project text) returns text
language plpgsql security definer set search_path = '' as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update public.projects set share_token = t where id = p_project and public.is_manager(workspace_id);
  if not found then raise exception 'Only the workspace owner can change share links'; end if;
  return t;
end $$;

-- Where a share link leads. Says nothing about links that do not exist.
create function public.resolve_share(p_token text) returns table (workspace_id text, project_id text, state text)
language sql stable security definer set search_path = '' as $$
  select p.workspace_id, p.id, case when p.revoked then 'revoked' when p.visibility = 'public' then 'public' else 'private' end
  from public.projects p where p.share_token = p_token and char_length(p_token) >= 32
$$;

-- Activity written by the database ----------------------------------------------------

create function public.on_project_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare link text := '/project?ws=' || new.workspace_id || '&id=' || new.id;
begin
  if tg_op = 'INSERT' then
    if new.id <> new.workspace_id || '-general' then perform public.log_activity(new.workspace_id, 'project.created', new.id, 'created a project · ' || new.name, link, 'all', null, new.id); end if;
  elsif (new.visibility, new.revoked, new.share_token) is distinct from (old.visibility, old.revoked, old.share_token) then
    perform public.log_activity(new.workspace_id, 'sharing.changed', new.id, 'changed sharing · ' || new.name, link, 'managers', null, new.id);
  elsif jsonb_array_length(new.updates) > jsonb_array_length(old.updates) then
    perform public.log_activity(new.workspace_id, 'project.update_posted', new.id, 'posted an update · ' || new.name, link, 'all', null, new.id);
  elsif (new.paid, new.downpayment_paid) is distinct from (old.paid, old.downpayment_paid) then
    perform public.log_activity(new.workspace_id, 'payment.updated', new.id, 'updated payment · ' || new.name, link, 'all', null, new.id);
  elsif to_jsonb(new) is distinct from to_jsonb(old) then
    perform public.log_activity(new.workspace_id, 'project.updated', new.id, 'updated the project · ' || new.name, link, 'all', null, new.id);
  end if;
  return new;
end $$;
create trigger project_activity after insert or update on public.projects for each row execute function public.on_project_change();

create function public.on_invite_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.projects;
begin
  select * into p from public.projects where id = coalesce(new.project_id, old.project_id);
  if p.id is not null then
    perform public.log_activity(p.workspace_id, 'sharing.changed', p.id, 'changed sharing · ' || p.name, '/project?ws=' || p.workspace_id || '&id=' || p.id, 'managers', null, p.id);
  end if;
  return null;
end $$;
create trigger invite_activity after insert or delete on public.project_invites for each row execute function public.on_invite_change();

create function public.on_workspace_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.name, new.client, new.key, new.description, new.default_revision_limit) is distinct from (old.name, old.client, old.key, old.description, old.default_revision_limit) then
    perform public.log_activity(new.id, 'workspace.updated', new.id, 'updated workspace settings', '/w?ws=' || new.id || '&tab=settings', 'managers');
  end if;
  return new;
end $$;
create trigger workspace_activity after update on public.workspaces for each row execute function public.on_workspace_change();

create function public.on_billing_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_activity(new.workspace_id, 'billing.updated', new.workspace_id, 'updated invoice details', '/w?ws=' || new.workspace_id || '&tab=settings', 'managers');
  return new;
end $$;
create trigger billing_activity after insert or update on public.billing for each row execute function public.on_billing_change();

create function public.asset_href(a public.assets) returns text language sql immutable as $$
  select case when a.scope = 'deliverable' then '/deliverables?ws=' || a.workspace_id
    when a.job_id is not null then '/job?ws=' || a.workspace_id || '&job=' || a.job_id
    else '/w?ws=' || a.workspace_id || '&tab=master' end
$$;

create function public.before_asset_insert() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.uploaded_by := auth.uid();
  new.uploaded_by_name := coalesce(public.actor_name(), 'Someone');
  new.uploaded_at := now();
  return new;
end $$;
create trigger asset_owner before insert on public.assets for each row execute function public.before_asset_insert();

create function public.on_asset_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.assets := coalesce(new, old);
begin
  perform public.log_activity(a.workspace_id, case when tg_op = 'INSERT' then 'asset.added' else 'asset.removed' end, a.id,
    case when tg_op = 'INSERT' then 'added ' else 'removed ' end || a.name, public.asset_href(a), 'all', a.job_id, null,
    case when tg_op = 'INSERT' then a.id end);
  return null;
end $$;
create trigger asset_activity after insert or delete on public.assets for each row execute function public.on_asset_change();

create function public.before_comment_insert() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.comments;
begin
  new.author := auth.uid();
  new.by_name := coalesce(public.actor_name(), 'Someone');
  new.created_at := now();
  new.resolved := false;
  new.workspace_id := coalesce((select workspace_id from public.jobs where id = new.thread), (select workspace_id from public.assets where id = new.thread));
  if new.parent is not null then
    select * into p from public.comments where id = new.parent;
    if p.id is null or p.thread <> new.thread or p.parent is not null then raise exception 'Reply to a comment in this thread'; end if;
    new.internal := p.internal; new.rev := p.rev; new.t := p.t;
  end if;
  return new;
end $$;
create trigger comment_owner before insert on public.comments for each row execute function public.before_comment_insert();

create function public.on_comment_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.assets; kind text; verb text;
begin
  if tg_op = 'UPDATE' and new.resolved = old.resolved then return null; end if;
  select * into a from public.assets x where x.id = new.thread
    or (x.job_id = new.thread and x.revision = new.rev and x.kind in ('video', 'audio')) order by (x.id = new.thread) desc limit 1;
  if a.id is null then return null; end if;
  kind := case when tg_op = 'UPDATE' then case when new.resolved then 'resolved' else 'reopened' end when new.parent is not null then 'replied' else 'created' end;
  verb := case when tg_op = 'UPDATE' then kind || ' a comment' when new.parent is not null then 'replied' else 'commented' end;
  perform public.log_activity(a.workspace_id, 'comment.' || kind, new.id, verb || ' on ' || a.name || ': ' || left(new.body, 200), public.asset_href(a),
    case when new.internal then 'managers' else 'all' end, a.job_id, null, a.id, new.id, new.t);
  return null;
end $$;
create trigger comment_activity after insert or update on public.comments for each row execute function public.on_comment_change();

-- Row level security -------------------------------------------------------------------

alter table public.workspaces enable row level security;
alter table public.billing enable row level security;
alter table public.projects enable row level security;
alter table public.project_invites enable row level security;
alter table public.jobs enable row level security;
alter table public.revisions enable row level security;
alter table public.extra_requests enable row level security;
alter table public.job_log enable row level security;
alter table public.assets enable row level security;
alter table public.comments enable row level security;
alter table public.activity enable row level security;
alter table public.activity_reads enable row level security;

create policy ws_read on public.workspaces for select using (public.ws_access(id) in ('manage', 'contribute', 'view'));
create policy ws_update on public.workspaces for update using (public.is_manager(id)) with check (public.is_manager(id));
create policy ws_delete on public.workspaces for delete using (public.is_manager(id));

create policy billing_read on public.billing for select using (public.ws_access(workspace_id) in ('manage', 'contribute'));
create policy billing_write on public.billing for all using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));

create policy project_read on public.projects for select using (public.can_view(id));
create policy project_add on public.projects for insert with check (public.is_manager(workspace_id));
create policy project_update on public.projects for update using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));

create policy invite_read on public.project_invites for select
  using (email = public.me_email() or public.project_access(project_id) = 'manage');
create policy invite_add on public.project_invites for insert with check (public.project_access(project_id) = 'manage');
create policy invite_remove on public.project_invites for delete using (public.project_access(project_id) = 'manage');

create policy job_read on public.jobs for select using (public.can_view(project_id));
create policy revision_read on public.revisions for select using (exists (select 1 from public.jobs j where j.id = job_id));
create policy extra_read on public.extra_requests for select using (exists (select 1 from public.jobs j where j.id = job_id));
create policy job_log_read on public.job_log for select using (exists (select 1 from public.jobs j where j.id = job_id));

create policy asset_read on public.assets for select using (public.asset_access(id) in ('manage', 'contribute', 'view'));
create policy asset_add on public.assets for insert with check (
  case scope
    when 'deliverable' then public.is_manager(workspace_id)
    when 'master' then job_id is null and (public.is_manager(workspace_id) or public.ws_access(workspace_id) = 'contribute')
    else exists (select 1 from public.jobs j where j.id = job_id and j.workspace_id = assets.workspace_id and public.can_contribute(j.project_id))
  end);

create policy comment_read on public.comments for select using (
  auth.uid() is not null and public.thread_access(thread) in ('manage', 'contribute', 'view') and (not internal or public.is_manager(workspace_id)));
create policy comment_add on public.comments for insert with check (
  auth.uid() is not null and workspace_id is not null and public.thread_access(thread) in ('manage', 'contribute', 'view') and (not internal or public.is_manager(workspace_id)));
create policy comment_resolve on public.comments for update
  using (public.is_manager(workspace_id) or (author = auth.uid() and public.thread_access(thread) in ('contribute', 'view')))
  with check (public.is_manager(workspace_id) or (author = auth.uid() and public.thread_access(thread) in ('contribute', 'view')));

create policy activity_read on public.activity for select using (
  public.is_manager(workspace_id) or (auth.uid() is not null and audience = 'all' and (
    case
      when job_id is not null then public.project_access(public.job_project(job_id)) = 'contribute'
      when project_id is not null then public.project_access(project_id) = 'contribute'
      when asset_id is not null then public.asset_access(asset_id) in ('contribute', 'view') and public.ws_access(workspace_id) = 'contribute'
      else public.ws_access(workspace_id) = 'contribute'
    end)));
create policy reads_own on public.activity_reads for select using (user_id = auth.uid());
create policy reads_add on public.activity_reads for insert with check (user_id = auth.uid() and exists (select 1 from public.activity a where a.id = activity_id));

-- Table privileges. RLS still limits rows; workflow changes go through the functions above.
revoke all on public.workspaces, public.billing, public.projects, public.project_invites, public.jobs, public.revisions,
  public.extra_requests, public.job_log, public.assets, public.comments, public.activity, public.activity_reads from anon, authenticated;
grant select on public.workspaces, public.projects, public.jobs, public.revisions, public.extra_requests, public.job_log, public.assets to anon, authenticated;
grant update (name, client, key, description, default_revision_limit), delete on public.workspaces to authenticated;
grant select, insert, update, delete on public.billing to authenticated;
grant insert (id, workspace_id, number, name, description, notes, rate, downpayment, downpayment_paid, paid, currency, express_type, express_value, delivery, type_prices, updates, visibility, revoked) on public.projects to authenticated;
grant update (number, name, description, notes, rate, downpayment, downpayment_paid, paid, currency, express_type, express_value, delivery, type_prices, updates, visibility, revoked) on public.projects to authenticated;
grant select, insert (project_id, email, name), delete on public.project_invites to authenticated;
grant insert (id, workspace_id, scope, job_id, revision, name, kind, size_bytes, path, url, mime, duration_sec, pages, excerpt, link_provider, category) on public.assets to authenticated;
grant select, insert (id, thread, rev, t, body, internal, parent), update (resolved) on public.comments to authenticated;
grant select on public.activity to authenticated;
grant select, insert (activity_id) on public.activity_reads to authenticated;

-- Function privileges. Internal helpers are not callable by the app.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.me_email(), public.share_tokens(), public.is_manager(text), public.project_access(text), public.can_view(text),
  public.can_contribute(text), public.ws_access(text), public.job_project(text), public.asset_access(text), public.thread_access(text),
  public.file_access(text), public.resolve_share(text) to anon, authenticated;
grant execute on function public.create_workspace(text, text, text, text, int), public.create_jobs(text, jsonb),
  public.duplicate_jobs(text[], text[], boolean), public.set_job_status(text[], text), public.update_job(text, jsonb, text),
  public.link_assets(text, text[]), public.unlink_asset(text, text), public.delete_assets(text[]),
  public.submit_revision(text, text[], text), public.approve_revision(text), public.request_changes(text, text),
  public.request_extra_revision(text, text), public.resolve_extra_revision(text, boolean), public.resolve_job_request(text, boolean),
  public.set_limit_override(text, jsonb), public.regenerate_share_token(text) to authenticated;
-- Trigger functions run as their owner; the account triggers keep working.
grant execute on function public.save_signup_roles(), public.editor_is_manager() to authenticated;

-- Files: <workspace>/<asset>/<name>. A file row must exist before its upload.
create policy files_read on storage.objects for select to anon, authenticated using (bucket_id = 'files' and public.file_access(name));
create policy files_add on storage.objects for insert to authenticated with check (
  bucket_id = 'files' and exists (select 1 from public.assets a where a.path = name and a.uploaded_by = auth.uid()));
create policy files_remove on storage.objects for delete to authenticated using (
  bucket_id = 'files' and public.is_manager((storage.foldername(name))[1]));