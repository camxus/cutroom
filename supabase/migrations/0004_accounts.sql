-- Saves chosen roles when an account is created. Roles are preferences, not permissions.
create function public.save_signup_roles() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_roles (user_id, role)
  select new.id, r from jsonb_array_elements_text(coalesce(new.raw_user_meta_data->'roles', '[]'::jsonb)) r
  where r in ('video_editor','manager','client') on conflict do nothing;
  return new;
end $$;
create trigger save_signup_roles after insert on auth.users for each row execute function public.save_signup_roles();
