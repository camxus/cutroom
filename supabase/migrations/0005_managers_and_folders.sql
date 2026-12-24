-- Shared workspace management and Master Bucket folders. Run after 0004_verified_uploads.sql.
-- Managers are matched by email address, so keep "Confirm email" on in Supabase Auth.
begin;

create table public.workspace_managers (
  workspace_id text not null references public.workspaces on delete cascade,
  email text not null check (email = lower(email) and email like '%_@_%' and char_length(email) <= 320),
  invited_at timestamptz not null default now(),
  primary key (workspace_id, email)
);

create function public.is_owner(ws text) returns boolean language sql stable security definer set search_path = '' as
$$ select auth.uid() is not null and exists (select 1 from public.workspaces w where w.id = ws and w.owner_id = auth.uid()) $$;

-- Now the owner or anyone the owner has added.
create or replace function public.is_manager(ws text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_owner(ws) or (auth.uid() is not null and exists (
    select 1 from public.workspace_managers m where m.workspace_id = ws and m.email = public.me_email()))
$$;

create or replace function public.project_access(p text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pr public.projects;
  owner uuid;
  invited boolean;
  slug text;
begin
  select * into pr from public.projects where id = p;
  if pr.id is null then return 'none'; end if;

  select owner_id into owner from public.workspaces where id = pr.workspace_id;
  if public.is_manager(pr.workspace_id) then return 'manage'; end if;

  invited := auth.uid() is not null and exists (
    select 1 from public.project_invites i
    where i.project_id = p and i.email = public.me_email()
  );

  if pr.revoked then
    return case when invited then 'revoked' else 'none' end;
  end if;

  if invited then return 'contribute'; end if;

  slug := public.public_slug();
  if pr.visibility = 'public'
     and slug is not null
     and pr.public_slug = slug
  then
    return 'view';
  end if;

  return 'none';
end;
$$;


create or replace function public.can_view(p text) returns boolean language sql stable set search_path = '' as
$$ select public.project_access(p) in ('manage', 'contribute', 'view') $$;

create or replace function public.can_contribute(p text) returns boolean language sql stable set search_path = '' as
$$ select public.project_access(p) in ('manage', 'contribute') $$;

create or replace function public.ws_access(ws text) returns text language sql stable security definer set search_path = '' as $$
  select case when public.is_manager(ws) then 'manage' else coalesce((
    select a from (select public.project_access(id) a from public.projects where workspace_id = ws) x
    order by array_position(array['contribute', 'view', 'revoked', 'none'], a) limit 1), 'none') end
$$;

create or replace function public.job_project(j text) returns text language sql stable security definer set search_path = '' as
$$ select project_id from public.jobs where id = j $$;

create or replace function public.asset_access(a text) returns text language plpgsql stable security definer set search_path = '' as $$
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
  if exists (select 1 from public.jobs j where j.workspace_id = x.workspace_id and a = any (j.asset_ids) and public.can_contribute(j.project_id)) then return 'contribute'; end if;
  if exists (select 1 from public.jobs j where j.workspace_id = x.workspace_id and a = any (j.asset_ids) and public.can_view(j.project_id)) then return 'view'; end if;
  return best;
end $$;

-- Only the owner may delete the workspace, change where clients pay, or choose the managers.
drop policy ws_delete on public.workspaces;
create policy ws_delete on public.workspaces for delete using (public.is_owner(id));
drop policy billing_write on public.billing;
create policy billing_write on public.billing for all using (public.is_owner(workspace_id)) with check (public.is_owner(workspace_id));

alter table public.workspace_managers enable row level security;
create policy managers_read on public.workspace_managers for select using (public.is_manager(workspace_id));
create policy managers_add on public.workspace_managers for insert with check (public.is_owner(workspace_id));
create policy managers_remove on public.workspace_managers for delete using (public.is_owner(workspace_id) or email = public.me_email());
revoke all on public.workspace_managers from anon, authenticated;
grant select, insert (workspace_id, email), delete on public.workspace_managers to authenticated;

-- Folders ------------------------------------------------------------------------
-- A file's folder is its `category`. This table keeps folders that are still empty.
create table public.asset_folders (
  workspace_id text not null references public.workspaces on delete cascade,
  name text not null check (name = trim(name) and char_length(name) between 1 and 60),
  primary key (workspace_id, name)
);
alter table public.asset_folders enable row level security;
create policy folders_read on public.asset_folders for select using (public.ws_access(workspace_id) in ('manage', 'contribute'));
create policy folders_add on public.asset_folders for insert with check (public.is_manager(workspace_id));
create policy folders_remove on public.asset_folders for delete using (public.is_manager(workspace_id));
revoke all on public.asset_folders from anon, authenticated;
grant select, insert (workspace_id, name), delete on public.asset_folders to authenticated;

create function public.move_assets(p_ids text[], p_folder text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.assets where id = any (p_ids) and (scope <> 'master' or not public.is_manager(workspace_id))) then
    raise exception 'Only a workspace manager can move Master Bucket files';
  end if;
  if nullif(trim(p_folder), '') is null or char_length(trim(p_folder)) > 60 then raise exception 'Choose a folder'; end if;
  update public.assets set category = trim(p_folder) where id = any (p_ids);
end $$;

-- Sort what is already there by type.
update public.assets set category = case
    when name ilike '%logo%' then 'Logos' when kind = 'audio' then 'Music' when kind = 'video' then 'Videos'
    when kind = 'photo' then 'Photos' when kind = 'link' then 'Links' else 'Documents' end
  where scope = 'master' and (category is null or category = 'Other');

revoke execute on function public.is_owner(text), public.move_assets(text[], text) from public, anon, authenticated;
grant execute on function public.is_owner(text), public.move_assets(text[], text) to authenticated;

commit;
