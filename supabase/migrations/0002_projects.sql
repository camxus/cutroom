create table projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces on delete cascade,
  name text not null,
  rate numeric(12,2) not null default 0 check (rate >= 0),
  downpayment numeric(12,2) not null default 0 check (downpayment >= 0),
  downpayment_paid boolean not null default false,
  paid boolean not null default false,
  unique (id, workspace_id)
);
alter table jobs add column project_id uuid,
  add foreign key (project_id, workspace_id) references projects (id, workspace_id);
alter table projects enable row level security;
create policy project_read on projects for select using (can_access(workspace_id));
create policy project_manage on projects for all using (is_manager(workspace_id)) with check (is_manager(workspace_id));
