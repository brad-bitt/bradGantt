begin;
create extension if not exists pgtap with schema extensions;

-- Indépendant de `supabase/seed.sql` : tout est annulé par le `rollback` final.
delete from auth.users;

select plan(6);

create schema tests;
grant usage on schema tests to authenticated;
create function tests.login_as(uid uuid, mail text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email', mail, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

insert into auth.users (id, email) values ('d0000000-0000-0000-0000-000000000001', 'alice@test.local');

select tests.login_as('d0000000-0000-0000-0000-000000000001', 'alice@test.local');
select public.create_project('Projet flou');
select tests.logout();
create table tests.ctx (project_id uuid);
insert into tests.ctx select id from public.projects where name = 'Projet flou';
grant select on tests.ctx to authenticated;

select tests.login_as('d0000000-0000-0000-0000-000000000001', 'alice@test.local');
insert into public.tasks (id, project_id, title, type, start_date, end_date)
select 'e0000000-0000-0000-0000-000000000001', project_id, 'Ouverture des ventes', 'milestone', '2027-03-15', '2027-03-15' from tests.ctx;
insert into public.tasks (id, project_id, title, type, start_date, end_date, a_confirmer)
select 'e0000000-0000-0000-0000-000000000002', project_id, 'Montage', 'task', '2027-10-06', '2027-10-07', true from tests.ctx;
select tests.logout();

select is((select a_confirmer from public.tasks where id = 'e0000000-0000-0000-0000-000000000001'), false, 'une date est sûre par défaut');
select is((select a_confirmer from public.tasks where id = 'e0000000-0000-0000-0000-000000000002'), true, 'la case s''écrit à la création');

-- Un éditeur coche et décoche la case
select tests.login_as('d0000000-0000-0000-0000-000000000001', 'alice@test.local');
select lives_ok($$ update public.tasks set a_confirmer = true where id = 'e0000000-0000-0000-0000-000000000001' $$, 'un éditeur coche la case');
update public.tasks set a_confirmer = false where id = 'e0000000-0000-0000-0000-000000000002';
select tests.logout();
select is((select details->'a_confirmer' from public.historique where task_id = 'e0000000-0000-0000-0000-000000000002' and action = 'modifiee'),
  '[true, false]'::jsonb, 'l''historique dit que la date a été confirmée');

-- La copie d'un projet garde ses dates provisoires
select tests.login_as('d0000000-0000-0000-0000-000000000001', 'alice@test.local');
create temporary table copie as select public.duplicate_project((select project_id from tests.ctx), 'Copie floue', 0) as id;
select tests.logout();
select is((select a_confirmer from public.tasks where project_id = (select id from copie) and title = 'Ouverture des ventes'), true,
  'une date à confirmer le reste dans la copie');
select is((select a_confirmer from public.tasks where project_id = (select id from copie) and title = 'Montage'), false,
  'une date confirmée le reste aussi');

select * from finish();
rollback;
