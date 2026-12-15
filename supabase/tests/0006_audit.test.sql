begin;
create extension if not exists pgtap with schema extensions;
delete from auth.users;

select plan(13);

create schema tests;
grant usage on schema tests to authenticated, anon;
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

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'alice@test.local'),
  ('a0000000-0000-0000-0000-000000000002', 'bob@test.local');

select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select public.create_project('Source');
select tests.logout();
create table tests.ctx as select id as project_id from public.projects where name = 'Source';
grant select on tests.ctx to authenticated, anon;
update public.projects set jour_j = '2027-06-12' where name = 'Source';

insert into public.tasks (id, project_id, title, type, start_date, end_date) select
  'b0000000-0000-0000-0000-000000000001', project_id, 'Phase', 'group', '2027-06-01', '2027-06-01' from tests.ctx;
insert into public.tasks (id, project_id, parent_id, title, start_date, end_date, progress, notes, assignee_id) select
  'b0000000-0000-0000-0000-000000000002', project_id, 'b0000000-0000-0000-0000-000000000001', 'Devis', '2027-06-01', '2027-06-03', 80, 'Code 12', 'a0000000-0000-0000-0000-000000000001' from tests.ctx;
insert into public.tasks (id, project_id, title, type, start_date, end_date) select
  'b0000000-0000-0000-0000-000000000003', project_id, 'Jour J', 'milestone', '2027-06-12', '2027-06-12' from tests.ctx;
insert into public.dependencies (project_id, from_task_id, to_task_id) select
  project_id, 'b0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000003' from tests.ctx;

-- ===== Notes =====
-- Un compte rendu tient en 20 000 signes (20261216000001_comptes_rendus.sql), plus au-delà.
select lives_ok($$ update public.tasks set notes = repeat('x', 20000) where id = 'b0000000-0000-0000-0000-000000000002' $$,
  'un compte rendu de 20 000 caractères passe');
select throws_ok($$ update public.tasks set notes = repeat('x', 20001) where id = 'b0000000-0000-0000-0000-000000000002' $$,
  '23514', null, 'des notes de plus de 20 000 caractères sont refusées');
update public.tasks set notes = 'Code 12' where id = 'b0000000-0000-0000-0000-000000000002';

-- ===== Dupliquer =====
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
create temporary table copie as select public.duplicate_project((select project_id from tests.ctx), 'Copie', 7) as id;
select tests.logout();
select is((select count(*) from public.tasks where project_id = (select id from copie)), 3::bigint, 'les trois lignes sont copiées');
select is((select count(*) from public.dependencies where project_id = (select id from copie)), 1::bigint, 'le lien est copié');
select is((select start_date from public.tasks where project_id = (select id from copie) and title = 'Devis'), '2027-06-08'::date, 'les dates sont décalées');
select is((select progress from public.tasks where project_id = (select id from copie) and title = 'Devis'), 0, 'l''avancement repart de zéro');
select is((select assignee_id from public.tasks where project_id = (select id from copie) and title = 'Devis'), null, 'personne n''est assigné dans la copie');
select is((select p.title from public.tasks c join public.tasks p on p.id = c.parent_id where c.project_id = (select id from copie) and c.title = 'Devis'),
  'Phase', 'la tâche reste dans le groupe copié');
select is((select jour_j from public.projects where id = (select id from copie)), '2027-06-19'::date, 'le jour J suit le décalage');
select is((select role::text from public.memberships where project_id = (select id from copie) and user_id = 'a0000000-0000-0000-0000-000000000001'),
  'owner', 'qui duplique devient propriétaire de la copie');

select tests.login_as('a0000000-0000-0000-0000-000000000002', 'bob@test.local');
select throws_ok($$ select public.duplicate_project((select project_id from tests.ctx), 'Vol', 0) $$,
  'P0001', 'not_found', 'on ne duplique pas un projet dont on n''est pas membre');
select tests.logout();

-- ===== Rappels =====
set local role anon;
select throws_ok($$ select * from public.claim_due_reminders('mauvais') $$, 'P0001', 'forbidden', 'sans le bon secret, rien');
reset role;
select is((select count(*)::int from public.claim_due_reminders((select valeur from prive.reglages where cle = 'cron_secret'))),
  0, 'avec le bon secret, aucun appareil abonné : rien à envoyer, sans erreur');

select * from finish();
rollback;
