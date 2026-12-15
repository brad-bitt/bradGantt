begin;
create extension if not exists pgtap with schema extensions;

-- Indépendant de `supabase/seed.sql` : tout est annulé par le `rollback` final.
delete from auth.users;

select plan(16);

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

insert into auth.users (id, email) values
  ('b0000000-0000-0000-0000-000000000001', 'alice@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'bob@test.local'),
  ('b0000000-0000-0000-0000-000000000003', 'carol@test.local');
update public.profiles set display_name = 'Alice' where id = 'b0000000-0000-0000-0000-000000000001';

select tests.login_as('b0000000-0000-0000-0000-000000000001', 'alice@test.local');
select public.create_project('Projet historique');
select tests.logout();
create table tests.ctx (project_id uuid);
insert into tests.ctx select id from public.projects where name = 'Projet historique';
grant select on tests.ctx to authenticated;
insert into public.memberships (project_id, user_id, role)
select project_id, 'b0000000-0000-0000-0000-000000000002'::uuid, 'viewer'::public.member_role from tests.ctx;

-- Alice crée un groupe, deux tâches et un lien
select tests.login_as('b0000000-0000-0000-0000-000000000001', 'alice@test.local');
insert into public.tasks (id, project_id, title, type, start_date, end_date)
select 'c0000000-0000-0000-0000-000000000001', project_id, 'Organisation', 'group', '2027-01-01', '2027-01-10' from tests.ctx;
insert into public.tasks (id, project_id, parent_id, title, type, start_date, end_date)
select 'c0000000-0000-0000-0000-000000000002', project_id, 'c0000000-0000-0000-0000-000000000001', 'Réserver le lieu', 'task', '2027-01-01', '2027-01-05' from tests.ctx;
insert into public.tasks (id, project_id, title, type, start_date, end_date)
select 'c0000000-0000-0000-0000-000000000003', project_id, 'Jour J', 'milestone', '2027-02-01', '2027-02-01' from tests.ctx;
insert into public.dependencies (project_id, from_task_id, to_task_id)
select project_id, 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000003' from tests.ctx;
select tests.logout();

select is((select count(*) from public.historique where action = 'creee'), 3::bigint, 'trois créations notées');
select is((select auteur_nom from public.historique where titre = 'Réserver le lieu'), 'Alice', 'l''auteur est nommé');
select is((select details->>'groupe' from public.historique where titre = 'Réserver le lieu'), 'Organisation', 'le groupe est figé dans la ligne');
select is((select titre from public.historique where action = 'lien_ajoute'), 'Réserver le lieu → Jour J', 'le lien est noté');

-- Modifier : seules les colonnes qui comptent
select tests.login_as('b0000000-0000-0000-0000-000000000001', 'alice@test.local');
update public.tasks set start_date = '2027-01-02', end_date = '2027-01-06', assignee_id = 'b0000000-0000-0000-0000-000000000001'
  where id = 'c0000000-0000-0000-0000-000000000002';
update public.tasks set sort_order = 5, collapsed = true where id = 'c0000000-0000-0000-0000-000000000001';
update public.tasks set notes = 'compte rendu secret' where id = 'c0000000-0000-0000-0000-000000000003';
select tests.logout();

select is((select count(*) from public.historique where action = 'modifiee'), 2::bigint, 'ordre et repli ne sont pas des modifications');
select is((select details->'debut'->>1 from public.historique where action = 'modifiee' and titre = 'Réserver le lieu'), '2027-01-02', 'nouveau début');
select is((select details->'debut'->>0 from public.historique where action = 'modifiee' and titre = 'Réserver le lieu'), '2027-01-01', 'ancien début');
select is((select details->'responsable'->>1 from public.historique where action = 'modifiee' and titre = 'Réserver le lieu'), 'Alice', 'le responsable est nommé');
select is((select details::text from public.historique where action = 'modifiee' and titre = 'Jour J'), '{"notes": true}', 'le compte rendu change sans être recopié');

-- Lecture : membres seulement ; aucune écriture directe
select tests.login_as('b0000000-0000-0000-0000-000000000002', 'bob@test.local');
select ok((select count(*) from public.historique) > 0, 'un lecteur lit l''historique');
select throws_ok($$ insert into public.historique (project_id, action) select project_id, 'creee' from tests.ctx $$, '42501', null, 'pas d''écriture directe');
select throws_ok($$ delete from public.historique $$, '42501', null, 'pas d''effacement');
select tests.logout();
select tests.login_as('b0000000-0000-0000-0000-000000000003', 'carol@test.local');
select is((select count(*) from public.historique), 0::bigint, 'un non-membre ne voit rien');
select tests.logout();

-- Supprimer une tâche : la tâche est notée, pas le lien qui part avec elle
select tests.login_as('b0000000-0000-0000-0000-000000000001', 'alice@test.local');
delete from public.tasks where id = 'c0000000-0000-0000-0000-000000000003';
select tests.logout();
select is((select count(*) from public.historique where action = 'supprimee'), 1::bigint, 'suppression notée');
select is((select count(*) from public.historique where action = 'lien_retire'), 0::bigint, 'le lien emporté n''est pas un geste à part');

-- Supprimer le projet ne bloque pas sur l'historique
select tests.login_as('b0000000-0000-0000-0000-000000000001', 'alice@test.local');
select lives_ok($$ delete from public.projects where id = (select project_id from tests.ctx) $$, 'le projet se supprime');
select tests.logout();

select * from finish();
rollback;
