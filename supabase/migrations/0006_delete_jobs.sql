-- Deleting jobs. Run after 0005_managers_and_folders.sql.
begin;

-- Removes jobs with their history, comments and files. A file another job still links to
-- (duplicated jobs share files) moves to that job instead. Returns the storage paths to remove.
create function public.delete_jobs(p_ids text[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; gone_jobs public.jobs[] := '{}'; files text[]; paths text[];
begin
  for j in select * from public.jobs where id = any (p_ids) order by id for update loop
    if not public.is_manager(j.workspace_id) then raise exception 'Only a workspace manager can delete jobs'; end if;
    gone_jobs := gone_jobs || j;
  end loop;
  if cardinality(gone_jobs) = 0 then raise exception 'Job not found'; end if;

  update public.assets a set job_id = keep.id, scope = 'job', revision = null
    from (select distinct on (x) x as asset_id, k.id, k.workspace_id
      from public.jobs k cross join unnest(k.asset_ids) x
      where not k.id = any (p_ids) order by x, k.created_at, k.id) keep
    where a.id = keep.asset_id and a.workspace_id = keep.workspace_id and a.job_id = any (p_ids);

  select coalesce(array_agg(id), '{}'), coalesce(array_agg(path) filter (where path is not null), '{}')
    into files, paths from public.assets where job_id = any (p_ids);
  delete from public.assets where id = any (files);
  delete from public.comments where thread = any (p_ids || files);
  delete from public.jobs where id = any (p_ids);
  -- Old entries would link to pages that no longer exist.
  delete from public.activity where job_id = any (p_ids);

  foreach j in array gone_jobs loop
    perform public.log_activity(j.workspace_id, 'job.deleted', j.id, 'deleted a job · ' || j.key || ' ' || j.title,
      '/w?ws=' || j.workspace_id || '&tab=jobs', 'managers');
  end loop;
  return paths;
end $$;

revoke execute on function public.delete_jobs(text[]) from public, anon, authenticated;
grant execute on function public.delete_jobs(text[]) to authenticated;

commit;
