begin;
create extension if not exists pgtap with schema extensions;

-- Indépendant de supabase/seed.sql : le rollback final rend la base intacte.
delete from auth.users;

select plan(23);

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
  ('a0000000-0000-0000-0000-000000000001', 'alice@test.local'),
  ('a0000000-0000-0000-0000-000000000002', 'bob@test.local'),
  ('a0000000-0000-0000-0000-000000000003', 'carol@test.local'),
  ('a0000000-0000-0000-0000-000000000004', 'dave@test.local');

-- Alice owner, bob editor. Créer le projet ne prévient personne.
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select public.create_project('Projet notifs');
select tests.logout();
create table tests.ctx as select id as project_id from public.projects where name = 'Projet notifs';
grant select on tests.ctx to authenticated;

select is((select count(*) from public.notifications), 0::bigint, 'créer un projet ne prévient personne');

-- Alice ajoute bob directement : bob est prévenu.
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
insert into public.memberships (project_id, user_id, role)
select project_id, 'a0000000-0000-0000-0000-000000000002', 'editor' from tests.ctx;
select tests.logout();
select is((select kind from public.notifications where recipient_id = 'a0000000-0000-0000-0000-000000000002'),
  'member_added', 'un membre ajouté par l''owner est prévenu');

-- Carol rejoint par invitation (elle s'ajoute elle-même) : alice, owner, est prévenue.
insert into public.invitations (project_id, email, role, token, invited_by)
select project_id, 'carol@test.local', 'viewer', 'jeton-carol', 'a0000000-0000-0000-0000-000000000001' from tests.ctx;
select tests.login_as('a0000000-0000-0000-0000-000000000003', 'carol@test.local');
select public.accept_invitation('jeton-carol');
select tests.logout();
select is((select kind from public.notifications where recipient_id = 'a0000000-0000-0000-0000-000000000001'),
  'member_joined', 'l''owner est prévenu quand quelqu''un rejoint');
select is((select payload->>'project_name' from public.notifications where recipient_id = 'a0000000-0000-0000-0000-000000000001'),
  'Projet notifs', 'la nouvelle porte le nom du projet');
delete from public.notifications;

-- Bob confie une tâche à alice : alice est prévenue, une seule fois.
select tests.login_as('a0000000-0000-0000-0000-000000000002', 'bob@test.local');
insert into public.tasks (id, project_id, title, start_date, end_date, assignee_id)
select 'b0000000-0000-0000-0000-000000000001', project_id, 'Maquette', '2026-12-01', '2026-12-03',
  'a0000000-0000-0000-0000-000000000001' from tests.ctx;
update public.tasks set title = 'Maquette v2' where id = 'b0000000-0000-0000-0000-000000000001';
select tests.logout();
select is((select count(*) from public.notifications where kind = 'task_assigned'), 1::bigint,
  'une tâche confiée prévient une fois ; la renommer ensuite ne prévient pas');
select is((select payload->>'title' from public.notifications where kind = 'task_assigned'), 'Maquette',
  'la nouvelle porte le titre de la tâche');

-- Se confier une tâche à soi-même ne prévient personne.
select tests.login_as('a0000000-0000-0000-0000-000000000002', 'bob@test.local');
update public.tasks set assignee_id = 'a0000000-0000-0000-0000-000000000002' where id = 'b0000000-0000-0000-0000-000000000001';
select tests.logout();
select is((select count(*) from public.notifications), 1::bigint, 'se confier une tâche ne prévient personne');

-- Un ticket confié à alice par bob.
select tests.login_as('a0000000-0000-0000-0000-000000000002', 'bob@test.local');
insert into public.tickets (id, project_id, title, assignee_id)
select 'f0000000-0000-0000-0000-000000000001', project_id, 'Corriger le menu', 'a0000000-0000-0000-0000-000000000001' from tests.ctx;
select tests.logout();
select is((select (payload->>'number')::int from public.notifications where kind = 'ticket_assigned'), 1,
  'un ticket confié prévient, avec son numéro');

-- Une écriture sans session (maintenance SQL) ne prévient personne.
update public.tickets set assignee_id = 'a0000000-0000-0000-0000-000000000003' where id = 'f0000000-0000-0000-0000-000000000001';
select is((select count(*) from public.notifications), 2::bigint, 'une écriture sans session ne prévient personne');

-- Lecture : chacun ne voit que les siennes ; personne ne les écrit.
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select is((select count(*) from public.notifications), 2::bigint, 'alice voit ses deux nouvelles');
select throws_ok($$ insert into public.notifications (recipient_id, project_id, kind)
  select 'a0000000-0000-0000-0000-000000000002', project_id, 'task_assigned' from tests.ctx $$,
  '42501', null, 'un client ne fabrique pas de nouvelle');
select throws_ok($$ select public.write_notification(null, null, null, null, null) $$,
  '42501', null, 'write_notification n''est pas exécutable par un client');
select tests.logout();
select tests.login_as('a0000000-0000-0000-0000-000000000004', 'dave@test.local');
select is((select count(*) from public.notifications), 0::bigint, 'dave ne voit rien');
select tests.logout();

-- Abonnements : alice abonne son téléphone.
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select public.register_push_subscription('https://push.example/alice', 'cle-p256dh', 'cle-auth');
select is((select count(*) from public.push_subscriptions), 1::bigint, 'alice voit son abonnement');
select throws_ok($$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values ('a0000000-0000-0000-0000-000000000001', 'https://push.example/x', 'a', 'b') $$,
  '42501', null, 'un abonnement ne s''insère que par la RPC');
select tests.logout();

-- Dave ne voit pas l'abonnement d'alice.
select tests.login_as('a0000000-0000-0000-0000-000000000004', 'dave@test.local');
select is((select count(*) from public.push_subscriptions), 0::bigint, 'dave ne voit pas les abonnements d''alice');
-- Dave ne réclame rien : il n'a rien causé.
select is((select count(*) from public.claim_pending_pushes()), 0::bigint, 'on ne réclame que ce qu''on a causé');
select tests.logout();

-- Bob réclame : il reçoit les deux nouvelles destinées à alice, avec l'appareil d'alice, une fois.
select tests.login_as('a0000000-0000-0000-0000-000000000002', 'bob@test.local');
create temp table claimed as select * from public.claim_pending_pushes();
select is((select count(*) from claimed), 2::bigint, 'bob réclame les deux nouvelles qu''il a causées');
select is((select distinct endpoint from claimed), 'https://push.example/alice', 'avec l''appareil de la destinataire');
select is((select distinct actor_name from claimed), (select display_name from public.profiles where id = 'a0000000-0000-0000-0000-000000000002'),
  'et le nom de qui a agi');
select is((select count(*) from public.claim_pending_pushes()), 0::bigint, 'une nouvelle ne se réclame qu''une fois');

-- Un abonnement mort se retire, par qui vient d'écrire à son propriétaire.
select public.drop_dead_push_subscriptions(array['https://push.example/alice']);
select tests.logout();
select is((select count(*) from public.push_subscriptions), 0::bigint, 'l''abonnement mort est retiré');

-- Le même navigateur, repris par un autre compte, remplace la ligne.
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select public.register_push_subscription('https://push.example/partage', 'k', 'a');
select tests.logout();
select tests.login_as('a0000000-0000-0000-0000-000000000004', 'dave@test.local');
select public.register_push_subscription('https://push.example/partage', 'k2', 'a2');
select tests.logout();
select is((select user_id from public.push_subscriptions where endpoint = 'https://push.example/partage'),
  'a0000000-0000-0000-0000-000000000004'::uuid, 'un navigateur repris par un autre compte change de propriétaire');

select * from finish();
rollback;
