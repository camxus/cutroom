-- Deleting projects and workspaces, and handing a workspace to another owner.
-- Run after 0007_pro_uploads.sql.
begin;

-- Projects ------------------------------------------------------------------------
-- Takes the project's jobs with it (see delete_jobs). Invites and schedules cascade.
-- Returns the storage paths to remove.
create function public.delete_project(p_id text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare p public.projects; ids text[]; paths text[] := '{}';
begin
  -- Locked, so no job can be added while its jobs are being removed.
  select * into p from public.projects where id = p_id for update;
  if p.id is null or not public.is_manager(p.workspace_id) then raise exception 'Only a workspace manager can delete projects'; end if;
  if p.id = p.workspace_id || '-general' then raise exception 'The General project cannot be deleted'; end if;
  select coalesce(array_agg(id), '{}') into ids from public.jobs where project_id = p.id;
  if cardinality(ids) > 0 then paths := public.delete_jobs(ids); end if;
  delete from public.projects where id = p.id;
  -- One entry for the project instead of one per job, and none that link to missing pages.
  delete from public.activity where project_id = p.id or entity = any (ids);
  perform public.log_activity(p.workspace_id, 'project.deleted', p.id,
    'deleted a project · ' || p.name || case cardinality(ids) when 0 then '' when 1 then ' and 1 job' else ' and ' || cardinality(ids) || ' jobs' end,
    '/w?ws=' || p.workspace_id || '&tab=projects', 'managers');
  return paths;
end $$;

-- Workspaces ----------------------------------------------------------------------
-- Once a workspace is gone nobody "manages" its folder, so remember who may clear its files.
create table public.deleted_workspaces (
  id text primary key,
  owner_id uuid not null,
  deleted_at timestamptz not null default now()
);
alter table public.deleted_workspaces enable row level security;
revoke all on public.deleted_workspaces from anon, authenticated;

create function public.deleted_by_me(ws text) returns boolean language sql stable security definer set search_path = '' as
$$ select auth.uid() is not null and exists (select 1 from public.deleted_workspaces d where d.id = ws and d.owner_id = auth.uid()) $$;

-- Storage needs both to remove a file.
create policy files_read_deleted on storage.objects for select to authenticated using (
  bucket_id = 'files' and public.deleted_by_me(split_part(name, '/', 1)));
create policy files_remove_deleted on storage.objects for delete to authenticated using (
  bucket_id = 'files' and public.deleted_by_me(split_part(name, '/', 1)));

-- A deleted id is never reused: that would hand any leftover files to the new workspace.
create function public.keep_ids_retired() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.deleted_workspaces where id = new.id) then raise exception 'invalid id'; end if;
  return new;
end $$;
create trigger workspaces_retired_ids before insert on public.workspaces for each row execute function public.keep_ids_retired();

create function public.delete_workspace(p_ws text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare paths text[];
begin
  perform 1 from public.workspaces where id = p_ws for update;
  if not public.is_owner(p_ws) then raise exception 'Only the owner can delete this workspace'; end if;
  select coalesce(array_agg(x), '{}') into paths from (
    select path as x from public.assets where workspace_id = p_ws and path is not null
    union select name from storage.objects where bucket_id = 'files' and split_part(name, '/', 1) = p_ws) f;
  insert into public.deleted_workspaces (id, owner_id) values (p_ws, auth.uid());
  delete from public.workspaces where id = p_ws;
  return paths;
end $$;

-- Deleting now goes through the function above, so files are not left behind.
drop policy ws_delete on public.workspaces;
revoke delete on public.workspaces from authenticated;

-- Ownership -----------------------------------------------------------------------
-- The new owner must already be a manager with a confirmed account. The old owner
-- stays on as a manager. Invoice details belong to the old owner, so they are cleared.
create function public.transfer_workspace(p_ws text, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare target text := lower(trim(p_email)); heir uuid; mine text;
begin
  perform 1 from public.workspaces where id = p_ws for update;
  if not public.is_owner(p_ws) then raise exception 'Only the owner can transfer this workspace'; end if;
  if not exists (select 1 from public.workspace_managers where workspace_id = p_ws and email = target) then
    raise exception 'Add this person as a manager first';
  end if;
  select id into heir from auth.users where lower(email) = target and email_confirmed_at is not null order by created_at limit 1;
  if heir is null then raise exception 'They need to sign up and confirm that email first'; end if;
  if heir = auth.uid() then raise exception 'You already own this workspace'; end if;
  select lower(email) into mine from auth.users where id = auth.uid();

  update public.workspaces set owner_id = heir where id = p_ws;
  delete from public.workspace_managers where workspace_id = p_ws and email = target;
  insert into public.workspace_managers (workspace_id, email) values (p_ws, mine) on conflict do nothing;
  delete from public.billing where workspace_id = p_ws;
  -- Without this role the app would show the new owner the client's screens.
  insert into public.user_roles (user_id, role, enabled) values (heir, 'manager', true)
    on conflict (user_id, role) do update set enabled = true;
  perform public.log_activity(p_ws, 'workspace.transferred', p_ws, 'transferred ownership to ' || target,
    '/w?ws=' || p_ws || '&tab=sharing', 'managers');
end $$;

revoke execute on function public.delete_project(text), public.delete_workspace(text), public.transfer_workspace(text, text),
  public.deleted_by_me(text), public.keep_ids_retired() from public, anon, authenticated;
grant execute on function public.delete_project(text), public.delete_workspace(text), public.transfer_workspace(text, text),
  public.deleted_by_me(text) to authenticated;

commit;
