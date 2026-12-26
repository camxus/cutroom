-- Authorization checks. Run after all migrations against a THROWAWAY database: it inserts test users.
\set ON_ERROR_STOP on
\set QUIET on
create or replace function public.t_as(uid text, email text, slug text default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when uid is null then '' else json_build_object('sub', uid, 'email', email)::text end, false);
  perform set_config('request.headers', case when slug is null then '' else json_build_object('x-public-slug', slug)::text end, false);
end $$;
create or replace function public.t_denied(q text, label text) returns void language plpgsql as $$
declare n bigint;
begin
  begin execute q; get diagnostics n = row_count;
  exception when others then return; end;
  if n > 0 then raise exception 'ALLOWED but should be denied: %', label; end if;
end $$;
create or replace function public.t_ok(c boolean, label text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAILED: %', label; end if; end $$;
grant execute on function public.t_as, public.t_denied, public.t_ok to anon, authenticated;

insert into auth.users values
 ('00000000-0000-0000-0000-00000000000a','owner@x.co','{"roles":["video_editor"]}'),
 ('00000000-0000-0000-0000-00000000000b','client@x.co','{}'),
 ('00000000-0000-0000-0000-00000000000c','stranger@x.co','{}');

-- owner
select public.t_as('00000000-0000-0000-0000-00000000000a','owner@x.co');
set role authenticated;
select public.t_ok((select count(*) from public.user_roles) = 2, 'video editor is also manager');
insert into public.user_roles(user_id,role,enabled) values ('00000000-0000-0000-0000-00000000000a','manager',true)
  on conflict (user_id,role) do update set user_id=excluded.user_id, role=excluded.role, enabled=excluded.enabled;
select public.create_workspace('ws1','W','Acme','AC',3);
insert into public.projects(id,workspace_id,number,name,job_types) values ('p2','ws1',2,'Launch','[{"id":"short","name":"Reel","price":900,"days":3}]');
insert into public.project_invites(project_id,email) values ('p2','client@x.co');
select public.create_jobs('ws1','[{"id":"j1","title":"Edit","projectId":"p2"},{"id":"j2","title":"Secret"}]');
insert into public.assets(id,workspace_id,scope,job_id,name,kind,path,size_bytes) values ('a1','ws1','job','j1','a.mp4','video','ws1/a1/a.mp4',10);
select public.t_denied($$select public.confirm_upload('a1')$$, 'confirm before the file arrives');
select public.link_assets('j1', array['a1']);
select public.t_ok((select asset_ids = '{}' from public.jobs where id='j1'), 'unfinished file cannot be attached');
insert into storage.objects(bucket_id,name,metadata) values ('files','ws1/a1/a.mp4','{"size":4}');
select public.t_denied($$select public.confirm_upload('a1')$$, 'confirm a partial file');
reset role; update storage.objects set metadata='{"size":10}' where name='ws1/a1/a.mp4'; set role authenticated;
select public.t_denied($$update public.assets set ready=true where id='a1'$$, 'set ready directly');
select public.t_ok((select count(*) from public.activity where type='asset.added') = 0, 'not announced before verified');
select public.confirm_upload('a1');
select public.t_ok((select ready from public.assets where id='a1'), 'verified');
select public.t_ok((select asset_ids = array['a1'] from public.jobs where id='j1'), 'attached once verified');
select public.t_ok((select count(*) from public.activity where type='asset.added') = 1, 'announced once');
insert into public.assets(id,workspace_id,scope,name,kind,path,size_bytes) values ('half','ws1','master','h','video','ws1/half/h',10);
select public.discard_upload('half');
select public.t_ok(not exists(select 1 from public.assets where id='half'), 'uploader discards an unfinished upload');
insert into public.comments(id,thread,body) values ('c1','j1','hello');
insert into public.comments(id,thread,body,internal) values ('c2','j1','margin is thin',true);
insert into public.billing(workspace_id,name) values ('ws1','Studio') on conflict (workspace_id) do update set name=excluded.name;
select public.set_project_visibility('p2','public');
select public_slug as slug from public.projects where id='p2' \gset
select share_token as token from public.projects where id='p2' \gset
select public.t_denied($$update public.projects set visibility='private' where id='p2'$$, 'direct visibility write');

-- anonymous
reset role; select public.t_as(null,null,:'slug'); set role anon;
select public.t_denied('select * from public.projects', 'anon reads projects');
select public.t_denied('select * from public.jobs', 'anon reads jobs');
select public.t_denied('select * from public.comments', 'anon reads comments');
select public.t_ok(public.public_project(:'slug') #> '{project,job_types}' is null, 'no price in public read');
select public.t_ok(jsonb_array_length(public.public_project(:'slug')->'jobs') = 1, 'only this project''s jobs');
select public.t_ok(jsonb_array_length(public.public_project(:'slug')->'comments') = 1, 'no internal comments');
select public.t_ok(public.public_project(:'slug')::text not like '%' || :'token' || '%', 'no share token');
select public.t_ok((select count(*) from storage.objects) = 1, 'anon with slug can sign the file');
select public.t_denied($$insert into storage.objects(bucket_id,name) values ('files','ws1/a1/b')$$, 'anon upload');
select public.t_denied($$select public.create_jobs('ws1','[{"id":"x","title":"x"}]')$$, 'anon create job');
reset role; select public.t_as(null,null,null); set role anon;
select public.t_ok((select count(*) from storage.objects) = 0, 'no file without slug');

-- signed-in stranger holding the public link: read only
reset role; select public.t_as('00000000-0000-0000-0000-00000000000c','stranger@x.co',:'slug'); set role authenticated;
select public.t_ok(not (public.public_project(:'slug')->>'member')::boolean, 'stranger is not a member');
select public.t_denied('select * from public.projects', 'stranger reads projects table');
select public.t_denied('select * from public.jobs', 'stranger reads jobs table');
select public.t_denied($$select public.update_job('j1','{}','forged history')$$, 'stranger writes history');
select public.t_denied($$insert into public.comments(id,thread,body) values ('c9','j1','x')$$, 'stranger comments');
select public.t_denied($$select public.approve_revision('j1')$$, 'stranger approves');
select public.t_denied($$select public.set_project_visibility('p2','private')$$, 'stranger changes sharing');
select public.t_denied($$select public.delete_assets(array['a1'])$$, 'stranger deletes');
select public.t_denied($$delete from public.workspaces where id='ws1'$$, 'stranger deletes workspace');
select public.t_denied($$insert into public.project_invites(project_id,email) values ('p2','stranger@x.co')$$, 'self invite');

-- invited client
reset role; select public.t_as('00000000-0000-0000-0000-00000000000b','client@x.co'); set role authenticated;
select public.t_ok((select count(*) from public.projects) = 1, 'client sees only the invited project');
select public.t_ok((select count(*) from public.jobs) = 1, 'client sees only its jobs');
select public.t_ok((select count(*) from public.comments) = 1, 'client sees no internal comments');
select public.t_denied($$delete from public.comments where id='c1'$$, 'client deletes another comment');
insert into public.comments(id,thread,body) values ('c3','j1','mine');
insert into public.comments(id,thread,body,parent) values ('c4','j1','reply','c3');
delete from public.comments where id='c3';
select public.t_ok((select count(*) from public.comments) = 1, 'author deletes own comment and its replies');
select public.create_jobs('ws1','[{"id":"j3","title":"Request"}]');
select public.t_ok((select status = 'requested' and project_id = 'p2' from public.jobs where id='j3'), 'client job is a request');
select public.update_job('j1','{"title":"Better"}');
select public.t_denied($$select public.update_job('j1','{"priority":"urgent"}')$$, 'client sets priority');
select public.t_denied($$select public.set_job_status(array['j1'],'approved')$$, 'client sets status');
select public.t_denied($$select public.submit_revision('j1',array['a1'])$$, 'client submits');
select public.t_denied($$update public.projects set job_types=null where id='p2'$$, 'client changes price');
insert into public.assets(id,workspace_id,scope,job_id,name,kind,path,size_bytes) values ('a2','ws1','job','j1','b.png','photo','ws1/a2/b.png',1);
insert into storage.objects(bucket_id,name) values ('files','ws1/a2/b.png');
select public.t_denied($$insert into public.assets(id,workspace_id,scope,job_id,name,kind,path) values ('a3','ws1','deliverable','j1','c','video','ws1/a3/c')$$, 'client adds deliverable');
select public.t_denied($$delete from storage.objects where name='ws1/a1/a.mp4'$$, 'client removes file');
insert into public.activity_reads(activity_id) select id from public.activity limit 1;

-- co-managers and folders
reset role; select public.t_as('00000000-0000-0000-0000-00000000000c','stranger@x.co'); set role authenticated;
select public.t_denied($$insert into public.workspace_managers(workspace_id,email) values ('ws1','stranger@x.co')$$, 'stranger makes self manager');
select public.t_denied($$insert into public.asset_folders(workspace_id,name) values ('ws1','x')$$, 'stranger adds folder');
reset role; select public.t_as('00000000-0000-0000-0000-00000000000a','owner@x.co'); set role authenticated;
insert into public.workspace_managers(workspace_id,email) values ('ws1','stranger@x.co');
reset role; select public.t_as('00000000-0000-0000-0000-00000000000c','stranger@x.co'); set role authenticated;
select public.t_ok((select count(*) from public.projects) = 2, 'co-manager sees every project');
select public.set_job_status(array['j2'],'editing');
insert into public.asset_folders(workspace_id,name) values ('ws1','Intros');
insert into public.assets(id,workspace_id,scope,name,kind,url) values ('lnk','ws1','master','ref','link','https://x.co');
select public.move_assets(array['lnk'],'Intros');
select public.t_ok((select category from public.assets where id='lnk') = 'Intros', 'co-manager moves files');
select public.delete_assets(array['lnk']);
select public.t_denied($$delete from public.workspaces where id='ws1'$$, 'co-manager deletes workspace');
select public.t_denied($$insert into public.workspace_managers(workspace_id,email) values ('ws1','friend@x.co')$$, 'co-manager adds managers');
select public.t_denied($$update public.billing set payment='pay me' where workspace_id='ws1'$$, 'co-manager redirects payments');
delete from public.workspace_managers where email='stranger@x.co';
select public.t_ok((select count(*) from public.projects) = 0, 'access ends on leaving');
reset role; select public.t_as('00000000-0000-0000-0000-00000000000b','client@x.co'); set role authenticated;
select public.t_denied($$select public.move_assets(array['a1'],'x')$$, 'client moves files');
select public.t_denied('select * from public.workspace_managers', 'client reads managers');

-- recurring jobs
reset role; select public.t_as('00000000-0000-0000-0000-00000000000a','owner@x.co'); set role authenticated;
select * from public.create_recurrence('ws1','p2','Weekly reel','','short','medium','{}','week',current_date);
select public.t_ok((select count(*) from public.jobs where title='Weekly reel') = 9, 'weekly: 60 days ahead');
select public.run_recurrences();
select public.t_ok((select count(*) from public.jobs where title='Weekly reel') = 9, 'running again adds nothing');
select * from public.create_recurrence('ws1','p2','Far','','','medium','{}','month',(current_date + 200));
select public.t_ok((select count(*) from public.jobs where title='Far') = 1, 'first job exists even beyond the window');
select public.t_denied($$select * from public.create_recurrence('ws1','p2','Old','','','medium','{}','week',current_date - 30)$$, 'past start');
reset role; select public.t_as('00000000-0000-0000-0000-00000000000b','client@x.co'); set role authenticated;
select public.run_recurrences();
select public.t_denied($$select * from public.create_recurrence('ws1','p2','x','','','medium','{}','week',current_date)$$, 'client schedules');
select public.t_denied('select * from public.recurrences', 'client reads schedules');
select public.t_denied('delete from public.recurrences', 'client stops schedules');
select public.t_denied($$select public.generate_recurrence('x')$$, 'generator is internal');
reset role; select public.t_as('00000000-0000-0000-0000-00000000000a','owner@x.co'); set role authenticated;
delete from public.recurrences where title='Weekly reel';
select public.t_ok((select count(*) from public.jobs where title='Weekly reel' and recurrence_id is null and recurring) = 9, 'stopping keeps created jobs');

-- owner: slug rotation, private, delete
reset role; select public.t_as('00000000-0000-0000-0000-00000000000a','owner@x.co'); set role authenticated;
select public.submit_revision('j1',array['a1']);
select public.set_project_visibility('p2','public',true);
select public.t_ok(public.public_project(:'slug') is null, 'rotated slug is dead');
select public_slug as slug2 from public.projects where id='p2' \gset
select public.set_project_visibility('p2','private');
select public.t_ok(public.public_project(:'slug2') is null, 'private slug is dead');
select public.delete_assets(array['a1']);
delete from storage.objects where name='ws1/a1/a.mp4';
select public.t_ok(not exists(select 1 from storage.objects where name='ws1/a1/a.mp4'), 'owner removes orphaned file');

-- deleting projects and workspaces, transferring ownership
select public.t_denied($$delete from public.workspaces where id='ws1'$$, 'direct delete skips file cleanup');
insert into public.projects(id,workspace_id,number,name) values ('p3','ws1',3,'Temp');
select public.create_jobs('ws1','[{"id":"j8","title":"Doomed","projectId":"p3"},{"id":"j9","title":"Keeper"}]');
insert into public.assets(id,workspace_id,scope,job_id,name,kind,path,size_bytes) values ('a8','ws1','job','j8','x.mp4','video','ws1/a8/x.mp4',10);
insert into storage.objects(bucket_id,name,metadata) values ('files','ws1/a8/x.mp4','{"size":10}');
select public.confirm_upload('a8');
select * from public.create_recurrence('ws1','p3','Gone too','','','medium','{}','week',current_date);
reset role; select public.t_as('00000000-0000-0000-0000-00000000000b','client@x.co'); set role authenticated;
select public.t_denied($$select public.delete_project('p3')$$, 'client deletes project');
select public.t_denied($$select public.delete_workspace('ws1')$$, 'client deletes workspace');
select public.t_denied($$select public.transfer_workspace('ws1','client@x.co')$$, 'client takes workspace');
reset role; select public.t_as('00000000-0000-0000-0000-00000000000a','owner@x.co'); set role authenticated;
select public.t_denied($$select public.delete_project('ws1-general')$$, 'General is deleted');
select public.t_ok(public.delete_project('p3') = array['ws1/a8/x.mp4'], 'project delete returns its files');
select public.t_ok(not exists(select 1 from public.projects where id='p3') and not exists(select 1 from public.jobs where project_id='p3'), 'project and jobs gone');
select public.t_ok((select count(*) from public.jobs where id='j9') = 1, 'other jobs stay');
select public.t_ok(not exists(select 1 from public.recurrences where project_id='p3'), 'schedule gone');
delete from storage.objects where name='ws1/a8/x.mp4';

select public.t_denied($$select public.transfer_workspace('ws1','stranger@x.co')$$, 'transfer to a non-manager');
insert into public.workspace_managers(workspace_id,email) values ('ws1','nobody@x.co'), ('ws1','stranger@x.co');
select public.t_denied($$select public.transfer_workspace('ws1','nobody@x.co')$$, 'transfer to someone without an account');
insert into public.billing(workspace_id,payment) values ('ws1','pay the old owner') on conflict (workspace_id) do update set payment = excluded.payment;
select public.transfer_workspace('ws1','Stranger@x.co');
select public.t_ok(public.is_manager('ws1') and not public.is_owner('ws1'), 'old owner stays as manager');
select public.t_denied($$select public.delete_workspace('ws1')$$, 'old owner deletes workspace');
select public.t_denied($$select public.transfer_workspace('ws1','owner@x.co')$$, 'old owner takes it back');
reset role; select public.t_as('00000000-0000-0000-0000-00000000000c','stranger@x.co'); set role authenticated;
select public.t_ok(public.is_owner('ws1'), 'new owner');
select public.t_ok((select count(*) from public.billing) = 0, 'invoice details cleared');
select public.t_ok(exists(select 1 from public.user_roles where role='manager' and enabled), 'new owner gets manager screens');
select public.t_ok(not exists(select 1 from public.workspace_managers where email='stranger@x.co'), 'owner is not also a manager');

-- a file with no row, as a failed cleanup would leave
reset role; insert into storage.objects(bucket_id,name) values ('files','ws1/zz/left.bin'); set role authenticated;
select public.t_ok('ws1/zz/left.bin' = any(public.delete_workspace('ws1')), 'workspace delete returns every file');
select public.t_ok((select count(*) from public.workspaces) = 0, 'workspace delete cascades');
reset role;
select public.t_ok(not exists(select 1 from public.jobs) and not exists(select 1 from public.projects) and not exists(select 1 from public.assets)
  and not exists(select 1 from public.comments) and not exists(select 1 from public.activity) and not exists(select 1 from public.workspace_managers), 'nothing left behind');
select public.t_as('00000000-0000-0000-0000-00000000000a','owner@x.co'); set role authenticated;
select public.t_denied($$delete from storage.objects where name='ws1/zz/left.bin'$$, 'former owner clears files');
select public.t_denied($$select public.create_workspace('ws1','W','Acme','AC',3)$$, 'deleted id reused');
reset role; select public.t_as('00000000-0000-0000-0000-00000000000c','stranger@x.co'); set role authenticated;
delete from storage.objects where name='ws1/zz/left.bin';
reset role;
select public.t_ok(not exists(select 1 from storage.objects where name='ws1/zz/left.bin'), 'deleting owner clears leftover files');
reset role;
\echo ALL AUTHORIZATION CHECKS PASSED
