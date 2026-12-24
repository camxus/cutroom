-- Files over 50 MB are for Pro accounts. Run after 0006_delete_jobs.sql.
-- Only you can make someone Pro, from the SQL editor:
--   insert into public.pro_accounts (user_id) select id from auth.users where email = 'name@example.com';
-- The Supabase project must also be on a paid plan with a higher "Global file size limit"
-- (Storage settings), or Supabase itself still stops files at 50 MB.
begin;

create table public.pro_accounts (
  user_id uuid primary key references auth.users on delete cascade,
  since timestamptz not null default now()
);
-- People can see whether they are Pro. The app cannot write this table.
alter table public.pro_accounts enable row level security;
create policy pro_read on public.pro_accounts for select using (user_id = auth.uid());
revoke all on public.pro_accounts from anon, authenticated;
grant select on public.pro_accounts to authenticated;

-- confirm_upload checks the stored file against size_bytes, so a smaller declared size does not get through.
create function public.limit_file_size() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'link' and (new.size_bytes is null or new.size_bytes > 52428800)
     and not exists (select 1 from public.pro_accounts where user_id = auth.uid()) then
    raise exception 'Files over 50 MB need Pro';
  end if;
  return new;
end $$;
create trigger asset_size_limit before insert on public.assets for each row execute function public.limit_file_size();
revoke execute on function public.limit_file_size() from public, anon, authenticated;

commit;
