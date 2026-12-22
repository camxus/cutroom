-- Approved schema. Entry-creating triggers and the /activity Edge Function are not written yet.
create table public.activity (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null, actor_id uuid not null,
  type text not null, entity_type text not null, entity_id uuid not null,
  project_id uuid, job_id uuid, asset_id uuid, comment_id uuid, t_seconds numeric,
  data jsonb not null default '{}', internal boolean not null default false, created_at timestamptz not null default now()
);
create table public.activity_recipients (
  activity_id uuid not null references public.activity on delete cascade,
  user_id uuid not null references auth.users on delete cascade, read_at timestamptz,
  primary key (activity_id, user_id)
);
create table public.user_roles (
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('video_editor','manager','client')), enabled boolean not null default true,
  primary key (user_id, role)
);
alter table public.activity enable row level security;
alter table public.activity_recipients enable row level security;
alter table public.user_roles enable row level security;
create policy "read own" on public.activity_recipients for select using (user_id = auth.uid());
create policy "mark own" on public.activity_recipients for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "read addressed" on public.activity for select using (
  exists (select 1 from public.activity_recipients r where r.activity_id = activity.id and r.user_id = auth.uid()));
create policy "own roles read" on public.user_roles for select using (user_id = auth.uid());
-- Roles here are preferences only. Never grant access from this table.
create policy "own roles write" on public.user_roles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
