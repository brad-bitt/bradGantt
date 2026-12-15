-- Historique des modifications : qui a changé quoi, et quand, dans un projet. Une trace qu'on
-- relit après coup (« qui a décalé la date du lieu ? »), pas un outil d'annulation.
--
-- Écrit par la base seule, par des triggers : un client ne peut ni ajouter ni corriger une
-- ligne (aucun grant d'écriture). Ce qu'on lit est donc ce qui s'est passé.
--
-- Chaque ligne garde des INSTANTANÉS (titre de la tâche, nom de la personne, nom du groupe) :
-- une tâche supprimée ou renommée depuis doit rester lisible dans l'historique.
--
-- Rejouable (if not exists, or replace, drop … if exists) : elle peut passer par l'éditeur
-- SQL de Supabase.

create table if not exists public.historique (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  auteur_id uuid references public.profiles(id) on delete set null,
  auteur_nom text not null default '',
  action text not null check (action in ('creee', 'modifiee', 'supprimee', 'lien_ajoute', 'lien_retire')),
  task_id uuid,
  type_tache text,
  titre text not null default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists historique_projet_date on public.historique (project_id, created_at desc);

alter table public.historique enable row level security;
revoke all on public.historique from anon, authenticated, public;
grant select on public.historique to authenticated;
drop policy if exists "historique_select_member" on public.historique;
create policy "historique_select_member" on public.historique
  for select to authenticated using (public.is_member(project_id, 'viewer'));

-- Écrire une ligne. Se tait quand le projet n'existe plus : une suppression de projet emporte
-- ses tâches par cascade, et noter « tâche supprimée » sur un projet en train de partir
-- violerait la clé étrangère. On purge aussi, de temps en temps, ce qui a plus d'un an.
create or replace function public.noter_historique(p_project uuid, p_action text, p_task uuid, p_type text, p_titre text, p_details jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  nom text := '';
begin
  if not exists (select 1 from public.projects where id = p_project) then return; end if;
  if uid is not null then
    select coalesce(nullif(display_name, ''), email, '') into nom from public.profiles where id = uid;
  end if;
  insert into public.historique (project_id, auteur_id, auteur_nom, action, task_id, type_tache, titre, details)
  values (p_project, uid, coalesce(nom, ''), p_action, p_task, p_type, coalesce(p_titre, ''), coalesce(p_details, '{}'::jsonb));
  if random() < 0.02 then
    delete from public.historique where project_id = p_project and created_at < now() - interval '1 year';
  end if;
end $$;
revoke execute on function public.noter_historique(uuid, text, uuid, text, text, jsonb) from anon, authenticated, public;

-- Le nom d'une personne et d'un groupe, figés au moment du changement.
create or replace function public.nom_de_personne(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p is null then null else coalesce((select coalesce(nullif(display_name, ''), email) from public.profiles where id = p), '?') end;
$$;
revoke execute on function public.nom_de_personne(uuid) from anon, authenticated, public;
create or replace function public.nom_de_groupe(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p is null then null else coalesce((select title from public.tasks where id = p), '?') end;
$$;
revoke execute on function public.nom_de_groupe(uuid) from anon, authenticated, public;

-- Tâches : création, suppression, et les changements qui comptent. L'ordre d'affichage, le
-- repli d'un groupe et `updated_at` ne sont pas des modifications du planning.
create or replace function public.historique_tache()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  d jsonb := '{}'::jsonb;
begin
  if tg_op = 'INSERT' then
    perform public.noter_historique(new.project_id, 'creee', new.id, new.type::text, new.title,
      jsonb_build_object('debut', new.start_date, 'fin', new.end_date, 'groupe', public.nom_de_groupe(new.parent_id)));
    return new;
  elsif tg_op = 'DELETE' then
    perform public.noter_historique(old.project_id, 'supprimee', old.id, old.type::text, old.title, '{}'::jsonb);
    return old;
  end if;

  if new.title is distinct from old.title then d := d || jsonb_build_object('titre', jsonb_build_array(old.title, new.title)); end if;
  -- Les dates d'un groupe suivent ses tâches : les noter doublerait chaque déplacement.
  if new.type <> 'group' then
    if new.start_date is distinct from old.start_date then d := d || jsonb_build_object('debut', jsonb_build_array(old.start_date, new.start_date)); end if;
    if new.end_date is distinct from old.end_date and new.type <> 'milestone' then d := d || jsonb_build_object('fin', jsonb_build_array(old.end_date, new.end_date)); end if;
  end if;
  if new.progress is distinct from old.progress then d := d || jsonb_build_object('avancement', jsonb_build_array(old.progress, new.progress)); end if;
  if new.assignee_id is distinct from old.assignee_id then
    d := d || jsonb_build_object('responsable', jsonb_build_array(public.nom_de_personne(old.assignee_id), public.nom_de_personne(new.assignee_id)));
  end if;
  if new.parent_id is distinct from old.parent_id then
    d := d || jsonb_build_object('groupe', jsonb_build_array(public.nom_de_groupe(old.parent_id), public.nom_de_groupe(new.parent_id)));
  end if;
  if new.type is distinct from old.type then d := d || jsonb_build_object('type', jsonb_build_array(old.type::text, new.type::text)); end if;
  -- Le compte rendu peut être long et privé : on dit qu'il a changé, pas ce qu'il dit.
  if new.notes is distinct from old.notes then d := d || jsonb_build_object('notes', true); end if;
  if new.color is distinct from old.color then d := d || jsonb_build_object('couleur', true); end if;

  if d <> '{}'::jsonb then
    perform public.noter_historique(new.project_id, 'modifiee', new.id, new.type::text, new.title, d);
  end if;
  return new;
end $$;
revoke execute on function public.historique_tache() from anon, authenticated, public;

drop trigger if exists tasks_historique on public.tasks;
create trigger tasks_historique after insert or update or delete on public.tasks
  for each row execute function public.historique_tache();

-- Liens : « A → B ». Un lien qui part avec une de ses tâches n'est pas un geste à part :
-- la suppression de la tâche est déjà notée.
create or replace function public.historique_lien()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  l public.dependencies := coalesce(new, old);
  de text;
  vers text;
begin
  select title into de from public.tasks where id = l.from_task_id;
  select title into vers from public.tasks where id = l.to_task_id;
  if de is null or vers is null then return null; end if;
  perform public.noter_historique(l.project_id, case when tg_op = 'INSERT' then 'lien_ajoute' else 'lien_retire' end,
    l.to_task_id, null, de || ' → ' || vers, jsonb_build_object('de', de, 'vers', vers));
  return null;
end $$;
revoke execute on function public.historique_lien() from anon, authenticated, public;

drop trigger if exists dependencies_historique on public.dependencies;
create trigger dependencies_historique after insert or delete on public.dependencies
  for each row execute function public.historique_lien();
