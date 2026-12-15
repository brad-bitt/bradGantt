begin;
create extension if not exists pgtap with schema extensions;

-- Indépendant de `supabase/seed.sql` : tout est annulé par le `rollback` final.
delete from auth.users;

select plan(19);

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

select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select public.create_project('Projet lien');
select tests.logout();
create table tests.ctx (project_id uuid, jeton text);
insert into tests.ctx (project_id) select id from public.projects where name = 'Projet lien';
grant select, update on tests.ctx to authenticated;
-- Bob est éditeur du projet, Dave lecteur.
insert into public.memberships (project_id, user_id, role)
select project_id, 'a0000000-0000-0000-0000-000000000002'::uuid, 'editor'::public.member_role from tests.ctx
union all select project_id, 'a0000000-0000-0000-0000-000000000004'::uuid, 'viewer'::public.member_role from tests.ctx;

-- Seul le propriétaire crée le lien
select tests.login_as('a0000000-0000-0000-0000-000000000002', 'bob@test.local');
select throws_ok($$ select public.creer_lien_invitation((select project_id from tests.ctx), 'editor') $$, 'P0001', 'not_project_owner', 'un éditeur ne crée pas de lien');
select is((select count(*) from public.liens_invitation), 0::bigint, 'un éditeur ne voit aucun lien');
select tests.logout();

select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select throws_ok($$ select public.creer_lien_invitation((select project_id from tests.ctx), 'owner') $$, 'P0001', 'invalid_role', 'un lien ne fait pas propriétaire');
update tests.ctx set jeton = public.creer_lien_invitation(project_id, 'viewer');
select ok((select length(jeton) = 64 from tests.ctx), 'le jeton fait 64 caractères');
-- Changer le rôle garde le jeton : le lien déjà envoyé suit
select is((select public.creer_lien_invitation(project_id, 'editor') from tests.ctx), (select jeton from tests.ctx), 'changer le rôle garde le lien');
select is((select role::text from public.liens_invitation), 'editor', 'le rôle a changé');
select tests.logout();

-- Aucune écriture directe
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select throws_ok($$ update public.liens_invitation set role = 'viewer' $$, '42501', null, 'pas d''écriture directe, même pour le propriétaire');
select tests.logout();

-- Carol, sans rapport avec le projet, voit l'aperçu puis rejoint
select tests.login_as('a0000000-0000-0000-0000-000000000003', 'carol@test.local');
select is((select project_name from public.apercu_lien_invitation((select jeton from tests.ctx))), 'Projet lien', 'l''aperçu nomme le projet');
select is((select mon_role from public.apercu_lien_invitation((select jeton from tests.ctx))), null, 'pas encore membre');
select is((select count(*) from public.apercu_lien_invitation('inconnu')), 0::bigint, 'jeton inconnu : rien');
select is((select public.rejoindre_par_lien((select jeton from tests.ctx))), (select project_id from tests.ctx), 'rejoindre rend le projet');
select tests.logout();
select is((select role::text from public.memberships where user_id = 'a0000000-0000-0000-0000-000000000003'), 'editor', 'Carol est éditrice');
select is((select count(*) from public.notifications where kind = 'member_joined' and recipient_id = 'a0000000-0000-0000-0000-000000000001'), 1::bigint, 'le propriétaire est prévenu');

-- Dave, lecteur, monte d'un cran ; Alice reste propriétaire
select tests.login_as('a0000000-0000-0000-0000-000000000004', 'dave@test.local');
select public.rejoindre_par_lien((select jeton from tests.ctx));
select tests.logout();
select is((select role::text from public.memberships where user_id = 'a0000000-0000-0000-0000-000000000004'), 'editor', 'un lecteur devient éditeur');
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select public.rejoindre_par_lien((select jeton from tests.ctx));
select tests.logout();
select is((select role::text from public.memberships where user_id = 'a0000000-0000-0000-0000-000000000001'), 'owner', 'le propriétaire reste propriétaire');

-- Un nouveau lien invalide l'ancien ; un lien coupé ne marche plus
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select isnt((select public.creer_lien_invitation(project_id, 'editor', true) from tests.ctx), (select jeton from tests.ctx), 'un nouveau lien change le jeton');
select tests.logout();
select tests.login_as('a0000000-0000-0000-0000-000000000003', 'carol@test.local');
select throws_ok($$ select public.rejoindre_par_lien((select jeton from tests.ctx)) $$, 'P0001', 'lien_introuvable', 'l''ancien lien ne marche plus');
select tests.logout();
select tests.login_as('a0000000-0000-0000-0000-000000000001', 'alice@test.local');
select public.supprimer_lien_invitation((select project_id from tests.ctx));
select tests.logout();
select is((select count(*) from public.liens_invitation), 0::bigint, 'lien coupé');

-- Personne ne passe sans compte
select ok(not has_function_privilege('anon', 'public.rejoindre_par_lien(text)', 'execute'), 'anon ne peut pas rejoindre');

select * from finish();
rollback;
