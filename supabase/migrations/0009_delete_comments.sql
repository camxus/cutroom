-- Deleting comments and replies.
-- Run after 0008_delete_and_transfer.sql.
begin;

-- Same people who can resolve: a manager, or the author while they still have access.
-- Deleting a comment takes its replies with it (parent cascades).
create policy comment_delete on public.comments for delete
  using (public.is_manager(workspace_id) or (author = auth.uid() and public.thread_access(thread) = 'contribute'));
grant delete on public.comments to authenticated;

-- Notifications quote the comment, so they go too. Fires for cascaded replies as well.
create function public.on_comment_delete() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.activity where comment_id = old.id;
  return null;
end $$;
create trigger comment_removed after delete on public.comments for each row execute function public.on_comment_delete();

commit;
