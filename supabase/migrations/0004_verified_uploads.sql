-- A file counts as added only once Storage holds all of it. Run after 0003_job_types.sql.
begin;

alter table public.assets add column ready boolean not null default false;

create function public.stored_in_full(p_path text, p_size bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from storage.objects o where o.bucket_id = 'files' and o.name = p_path and (o.metadata ->> 'size')::bigint = p_size)
$$;

drop trigger asset_activity on public.assets;
-- Uploads that never finished stay hidden.
update public.assets set ready = true where kind = 'link' or public.stored_in_full(path, size_bytes);

create or replace function public.before_asset_insert() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.uploaded_by := auth.uid();
  new.uploaded_by_name := coalesce(public.actor_name(), 'Someone');
  new.uploaded_at := now();
  new.ready := new.kind = 'link';
  return new;
end $$;

-- "added" is announced when the file becomes usable, not when its row is reserved.
create or replace function public.on_asset_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.assets;
begin
  if tg_op = 'DELETE' then
    a := old;
    if not a.ready then return null; end if;
  else
    a := new;
    if not a.ready or (tg_op = 'UPDATE' and old.ready) then return null; end if;
  end if;
  perform public.log_activity(a.workspace_id, case when tg_op = 'DELETE' then 'asset.removed' else 'asset.added' end, a.id,
    case when tg_op = 'DELETE' then 'removed ' else 'added ' end || a.name, public.asset_href(a), 'all', a.job_id, null,
    case when tg_op <> 'DELETE' then a.id end);
  return null;
end $$;
create trigger asset_activity after insert or update of ready or delete on public.assets for each row execute function public.on_asset_change();

-- Marks an upload complete after checking Storage, and attaches it to its job.
create function public.confirm_upload(p_asset text) returns void language plpgsql security definer set search_path = '' as $$
declare a public.assets; j public.jobs;
begin
  select * into a from public.assets where id = p_asset for update;
  if a.id is null or not (a.uploaded_by = auth.uid() or public.is_manager(a.workspace_id)) then raise exception 'File not found'; end if;
  if a.ready then return; end if;
  if not public.stored_in_full(a.path, a.size_bytes) then raise exception 'The upload is incomplete. Try again.'; end if;
  if a.job_id is not null then j := public.lock_job(a.job_id); end if;
  update public.assets set ready = true where id = a.id;
  if j.id is not null and not a.id = any (j.asset_ids) then
    update public.jobs set asset_ids = asset_ids || a.id where id = j.id;
    perform public.log_job(j.id, 'attached ' || a.name);
    perform public.log_job_activity(j, 'asset.linked', 'changed the job files');
  end if;
end $$;

-- Lets the uploader drop an upload they gave up on.
create function public.discard_upload(p_asset text) returns void language sql security definer set search_path = '' as $$
  delete from public.assets where id = p_asset and uploaded_by = auth.uid() and not ready
$$;

-- Unfinished files cannot be attached to jobs or sent for review.
create function public.only_ready_files() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'jobs' then
    new.asset_ids := array(select x from unnest(new.asset_ids) with ordinality t(x, n) where exists (select 1 from public.assets a where a.id = x and a.ready) order by n);
  else
    new.file_ids := array(select x from unnest(new.file_ids) with ordinality t(x, n) where exists (select 1 from public.assets a where a.id = x and a.ready) order by n);
  end if;
  return new;
end $$;
create trigger jobs_ready_files before insert or update of asset_ids on public.jobs for each row execute function public.only_ready_files();
create trigger revisions_ready_files before insert on public.revisions for each row execute function public.only_ready_files();

drop policy asset_read on public.assets;
create policy asset_read on public.assets for select using (public.asset_access(id) in ('manage', 'contribute') and (ready or uploaded_by = auth.uid()));

create or replace function public.public_project(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.projects; job_ids text[]; asset_ids text[];
begin
  select * into p from public.projects where public_slug = p_slug and visibility = 'public' and not revoked;
  if p.id is null then return null; end if;
  select coalesce(array_agg(id), '{}') into job_ids from public.jobs where project_id = p.id;
  select coalesce(array_agg(a.id), '{}') into asset_ids from public.assets a
    where a.ready and a.workspace_id = p.workspace_id and (a.job_id = any (job_ids)
      or exists (select 1 from public.jobs j where j.project_id = p.id and a.id = any (j.asset_ids)));
  return jsonb_build_object(
    'member', public.project_access(p.id) in ('manage', 'contribute'),
    'workspace', (select jsonb_build_object('id', w.id, 'name', w.name, 'client', w.client, 'key', w.key,
      'default_revision_limit', w.default_revision_limit) from public.workspaces w where w.id = p.workspace_id),
    'project', jsonb_build_object('id', p.id, 'workspace_id', p.workspace_id, 'number', p.number, 'name', p.name,
      'description', p.description, 'notes', p.notes, 'updates', p.updates),
    'jobs', (select coalesce(jsonb_agg((to_jsonb(j) - 'created_by' - 'limit_override') || jsonb_build_object(
        'revisions', (select coalesce(jsonb_agg(to_jsonb(r) - 'submitted_by' - 'decision_by' order by r.number), '[]')
          from public.revisions r where r.job_id = j.id)) order by j.created_at, j.key), '[]')
      from public.jobs j where j.project_id = p.id),
    'assets', (select coalesce(jsonb_agg(to_jsonb(a) - 'uploaded_by' order by a.uploaded_at desc), '[]')
      from public.assets a where a.id = any (asset_ids)),
    'comments', (select coalesce(jsonb_agg(to_jsonb(c) - 'author' order by c.created_at), '[]')
      from public.comments c where not c.internal and c.thread = any (job_ids || asset_ids)));
end $$;

revoke execute on function public.stored_in_full(text, bigint), public.confirm_upload(text), public.discard_upload(text), public.only_ready_files() from public, anon, authenticated;
grant execute on function public.confirm_upload(text), public.discard_upload(text) to authenticated;

commit;
