-- Suite de l'audit (décembre 2026) : notes de tâche, jour J d'un projet, duplication d'un
-- projet, temps réel, rappels du matin.
--
-- REJOUABLE : chaque instruction tolère d'avoir déjà été passée (`if not exists`, `or replace`,
-- `drop … if exists`), pour pouvoir coller ce fichier tel quel dans l'éditeur SQL de Supabase.
-- Le client tolère l'absence de ces colonnes tant que le fichier n'a pas été passé.

-- ===== Notes d'une tâche =====
alter table public.tasks add column if not exists notes text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tasks_notes_length') then
    alter table public.tasks add constraint tasks_notes_length check (char_length(notes) <= 4000);
  end if;
end $$;

-- ===== Jour J d'un projet =====
-- La date qui ne bouge pas (un mariage, un déménagement, un lancement) : la frise la marque et
-- compte à rebours. Facultative. Écrite par le propriétaire, comme le nom (policy existante).
alter table public.projects add column if not exists jour_j date;

-- ===== Dupliquer un projet =====
-- Copie tâches, groupes, jalons et liens dans un projet neuf dont on devient propriétaire,
-- décalés de `p_shift` jours. Sans les membres, les tickets ni l'avancement : on repart d'un
-- plan, pas d'un historique. Atomique : un échec ne laisse pas un projet à moitié copié.
-- `security invoker` : la lecture du projet source passe par la RLS (il faut en être membre).
create or replace function public.duplicate_project(p_source uuid, p_name text, p_shift integer default 0)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_projet uuid;
  src public.projects;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into src from public.projects where id = p_source;
  if not found then raise exception 'not_found'; end if;

  select (public.create_project(p_name)).id into v_projet;
  update public.projects set jour_j = src.jour_j + p_shift where id = v_projet;

  create temporary table if not exists _copie (ancien uuid primary key, neuf uuid not null) on commit drop;
  delete from _copie;
  insert into _copie (ancien, neuf)
    select t.id, gen_random_uuid() from public.tasks t where t.project_id = p_source;

  -- Les groupes d'abord : le trigger de parenté vérifie que le parent existe et est un groupe.
  insert into public.tasks (id, project_id, parent_id, title, type, start_date, end_date, progress, color, assignee_id, sort_order, collapsed, notes)
    select c.neuf, v_projet, null, t.title, t.type, t.start_date + p_shift, t.end_date + p_shift, 0, t.color, null, t.sort_order, t.collapsed, t.notes
    from public.tasks t join _copie c on c.ancien = t.id
    where t.project_id = p_source and t.type = 'group';
  insert into public.tasks (id, project_id, parent_id, title, type, start_date, end_date, progress, color, assignee_id, sort_order, collapsed, notes)
    select c.neuf, v_projet, par.neuf, t.title, t.type, t.start_date + p_shift, t.end_date + p_shift, 0, t.color, null, t.sort_order, t.collapsed, t.notes
    from public.tasks t
    join _copie c on c.ancien = t.id
    left join _copie par on par.ancien = t.parent_id
    where t.project_id = p_source and t.type <> 'group';
  insert into public.dependencies (project_id, from_task_id, to_task_id)
    select v_projet, f.neuf, a.neuf
    from public.dependencies d
    join _copie f on f.ancien = d.from_task_id
    join _copie a on a.ancien = d.to_task_id
    where d.project_id = p_source;
  return v_projet;
end $$;
revoke execute on function public.duplicate_project(uuid, text, integer) from anon, public;
grant execute on function public.duplicate_project(uuid, text, integer) to authenticated;

-- ===== Temps réel =====
-- Les co-éditeurs voient les changements des autres sans recharger. La RLS s'applique aux
-- abonnements : on ne reçoit que les lignes des projets dont on est membre.
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['tasks', 'dependencies', 'tickets'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ===== Rappels du matin =====
-- Chaque matin, une tâche planifiée de Vercel appelle `/api/cron/rappels`, qui appelle
-- `claim_due_reminders` avec le secret reçu de Vercel. La base compare au secret rangé ici,
-- dans un schéma qu'aucun client ne lit, et rend les rappels du jour, une seule fois chacun.
create schema if not exists prive;
revoke all on schema prive from public, anon, authenticated;
create table if not exists prive.reglages (cle text primary key, valeur text not null);
revoke all on prive.reglages from public, anon, authenticated;
insert into prive.reglages (cle, valeur)
  values ('cron_secret', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
  on conflict (cle) do nothing;

create table if not exists public.rappels_envoyes (
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  jour date not null,
  primary key (task_id, user_id, kind, jour)
);
alter table public.rappels_envoyes enable row level security;
revoke all on public.rappels_envoyes from anon, authenticated;

-- Les rappels du jour (à l'heure de Paris) :
--   debut   : une tâche confiée commence demain → la personne à qui elle est confiée ;
--   fin     : une tâche confiée finit aujourd'hui et n'est pas à 100 % → la même ;
--   jalon   : un jalon tombe demain → tous les membres ;
--   jour_j  : le jour J du projet est dans 7 jours ou demain → tous les membres.
create or replace function public.claim_due_reminders(p_secret text)
returns table (
  kind text, payload jsonb, project_id uuid, created_at timestamptz,
  endpoint text, p256dh text, auth text
) language plpgsql security definer set search_path = public as $$
declare
  aujourdhui date := (now() at time zone 'Europe/Paris')::date;
begin
  if p_secret is null or p_secret is distinct from (select valeur from prive.reglages where cle = 'cron_secret') then
    raise exception 'forbidden';
  end if;

  return query
  with dus as (
    select 'debut'::text as k, t.id as tid, t.assignee_id as uid, t.project_id as pid,
           jsonb_build_object('title', t.title) as pl
    from public.tasks t
    where t.type = 'task' and t.assignee_id is not null and t.start_date = aujourdhui + 1
    union all
    select 'fin', t.id, t.assignee_id, t.project_id, jsonb_build_object('title', t.title)
    from public.tasks t
    where t.type = 'task' and t.assignee_id is not null and t.end_date = aujourdhui and t.progress < 100
    union all
    select 'jalon', t.id, m.user_id, t.project_id, jsonb_build_object('title', t.title)
    from public.tasks t join public.memberships m on m.project_id = t.project_id
    where t.type = 'milestone' and t.start_date = aujourdhui + 1
    union all
    -- Le jour J n'a pas de tâche : on rattache le rappel à la première ligne du projet pour la
    -- déduplication (une ligne par projet, par personne et par jour).
    select 'jour_j', (select t.id from public.tasks t where t.project_id = p.id order by t.created_at limit 1),
           m.user_id, p.id, jsonb_build_object('jours', p.jour_j - aujourdhui)
    from public.projects p join public.memberships m on m.project_id = p.id
    where p.jour_j in (aujourdhui + 1, aujourdhui + 7)
  ),
  neufs as (
    insert into public.rappels_envoyes (task_id, user_id, kind, jour)
    select d.tid, d.uid, d.k, aujourdhui from dus d where d.tid is not null
    on conflict do nothing
    returning rappels_envoyes.task_id, rappels_envoyes.user_id, rappels_envoyes.kind
  )
  select d.k, d.pl || jsonb_build_object('project_name', pr.name), d.pid, now(), s.endpoint, s.p256dh, s.auth
  from neufs n
  join dus d on d.tid = n.task_id and d.uid = n.user_id and d.k = n.kind
  join public.projects pr on pr.id = d.pid
  join public.push_subscriptions s on s.user_id = d.uid;

  delete from public.rappels_envoyes where jour < aujourdhui - 30;
end $$;
revoke execute on function public.claim_due_reminders(text) from public, authenticated;
grant execute on function public.claim_due_reminders(text) to anon;

-- Les appareils morts signalés par le service de push lors des rappels.
create or replace function public.drop_dead_reminder_subscriptions(p_secret text, p_endpoints text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or p_secret is distinct from (select valeur from prive.reglages where cle = 'cron_secret') then
    raise exception 'forbidden';
  end if;
  delete from public.push_subscriptions where endpoint = any(p_endpoints);
end $$;
revoke execute on function public.drop_dead_reminder_subscriptions(text, text[]) from public, authenticated;
grant execute on function public.drop_dead_reminder_subscriptions(text, text[]) to anon;
