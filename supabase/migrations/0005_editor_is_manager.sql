-- Every video editor is a manager, however the role row is written.
create function public.editor_is_manager() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'video_editor' then
    insert into public.user_roles (user_id, role) values (new.user_id, 'manager') on conflict do nothing;
  end if;
  return new;
end $$;
create trigger editor_is_manager after insert or update on public.user_roles
  for each row execute function public.editor_is_manager();

-- Existing video editors.
insert into public.user_roles (user_id, role)
select user_id, 'manager' from public.user_roles where role = 'video_editor' on conflict do nothing;
