create type job_status as enum ('requested','todo','editing','for_review','changes_requested','approved');

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  name text not null, client text not null default '', key text not null,
  default_revision_limit int not null default 3,
  next_job_number int not null default 1,
  created_at timestamptz not null default now()
);
create table invites (
  workspace_id uuid not null references workspaces on delete cascade,
  email text not null check (email = lower(email)),
  primary key (workspace_id, email)
);
create table jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces on delete cascade,
  key text not null, title text not null, description text not null default '',
  status job_status not null default 'todo',
  priority text not null default 'medium', due_date date,
  revision int not null default 0,
  limit_override int,            -- null: workspace default, -1: unlimited
  created_at timestamptz not null default now(),
  unique (workspace_id, key), unique (id, workspace_id)
);
create table assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces on delete cascade,
  job_id uuid, name text not null, path text not null,
  uploaded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (job_id, workspace_id) references jobs (id, workspace_id) on delete cascade,
  check (split_part(path, '/', 1) = workspace_id::text)
);
create table comments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null, job_id uuid not null,
  author uuid not null default auth.uid(),
  body text not null, at_seconds numeric, revision int not null default 1,
  internal boolean not null default false, resolved boolean not null default false,
  foreign key (job_id, workspace_id) references jobs (id, workspace_id) on delete cascade
);

create function is_manager(ws uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from workspaces where id = ws and owner_id = auth.uid()) $$;
create function can_access(ws uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_manager(ws) or exists (select 1 from invites where workspace_id = ws and email = lower(auth.jwt() ->> 'email')) $$;

alter table workspaces enable row level security;
alter table invites enable row level security;
alter table jobs enable row level security;
alter table assets enable row level security;
alter table comments enable row level security;

create policy ws_read on workspaces for select using (owner_id = auth.uid() or can_access(id));
create policy ws_write on workspaces for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy inv_manage on invites for all using (is_manager(workspace_id)) with check (is_manager(workspace_id));
create policy job_read on jobs for select using (can_access(workspace_id));
create policy job_manage on jobs for all using (is_manager(workspace_id)) with check (is_manager(workspace_id));
create policy asset_read on assets for select using (can_access(workspace_id));
create policy asset_add on assets for insert with check (can_access(workspace_id) and uploaded_by = auth.uid());
create policy asset_manage on assets for all using (is_manager(workspace_id)) with check (is_manager(workspace_id));
create policy com_read on comments for select using (is_manager(workspace_id) or (can_access(workspace_id) and not internal));
create policy com_add on comments for insert with check (author = auth.uid() and can_access(workspace_id) and (is_manager(workspace_id) or not internal));
create policy com_change on comments for update
  using (is_manager(workspace_id) or (author = auth.uid() and can_access(workspace_id)))
  with check (is_manager(workspace_id) or (author = auth.uid() and can_access(workspace_id) and not internal));

-- Numbering is locked per workspace. Clients can only create requests.
create function create_job(ws uuid, p_title text, p_description text default '') returns jobs
language plpgsql security definer set search_path = public as $$
declare n int; k text; j jobs;
begin
  if not coalesce(can_access(ws), false) then raise exception 'not allowed'; end if;
  update workspaces set next_job_number = next_job_number + 1 where id = ws returning next_job_number - 1, key into n, k;
  insert into jobs (workspace_id, key, title, description, status)
  values (ws, k || '-' || n, p_title, p_description, case when is_manager(ws) then 'todo'::job_status else 'requested' end)
  returning * into j;
  return j;
end $$;

-- Approve or request changes, with the revision limit enforced here.
create function review_job(p_job uuid, p_approve boolean, p_note text default null) returns jobs
language plpgsql security definer set search_path = public as $$
declare j jobs; lim int;
begin
  select * into j from jobs where id = p_job for update;
  if j.id is null or not coalesce(can_access(j.workspace_id), false) then raise exception 'not allowed'; end if;
  if j.status <> 'for_review' then raise exception 'job is not in review'; end if;
  select coalesce(j.limit_override, default_revision_limit) into lim from workspaces where id = j.workspace_id;
  if not p_approve then
    if lim >= 0 and j.revision >= lim then raise exception 'revision limit reached'; end if;
    if coalesce(trim(p_note), '') = '' and not exists (select 1 from comments where job_id = p_job and not resolved and not internal)
      then raise exception 'add a note or a comment'; end if;
    if coalesce(trim(p_note), '') <> '' then
      insert into comments (workspace_id, job_id, body, revision) values (j.workspace_id, p_job, p_note, greatest(j.revision, 1));
    end if;
  end if;
  update jobs set status = case when p_approve then 'approved'::job_status else 'changes_requested' end where id = p_job returning * into j;
  return j;
end $$;

create function bump_revision() returns trigger language plpgsql as $$
begin
  if new.status = 'for_review' and old.status <> 'for_review' then new.revision := old.revision + 1; end if;
  return new;
end $$;
create trigger jobs_revision before update on jobs for each row execute function bump_revision();

revoke execute on function create_job, review_job from public, anon;
grant execute on function create_job, review_job to authenticated;

insert into storage.buckets (id, name, public) values ('files', 'files', false);
create policy files_read on storage.objects for select to authenticated
  using (bucket_id = 'files' and public.can_access(((storage.foldername(name))[1])::uuid));
create policy files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and public.can_access(((storage.foldername(name))[1])::uuid));
