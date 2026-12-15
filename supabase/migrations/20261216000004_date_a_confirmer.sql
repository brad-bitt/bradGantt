-- Date à confirmer : une tâche ou un jalon dont la date n'est pas encore sûre (« vers la
-- mi-mars »). La tâche garde une vraie date — les dépendances et la frise en ont besoin — et la
-- case dit qu'elle est provisoire : barre hachurée, « ~ » devant la date, mention dans les exports.
--
-- REJOUABLE : à coller tel quel dans l'éditeur SQL de Supabase, même deux fois. Le client tolère
-- l'absence de la colonne tant que ce fichier n'a pas été passé (la case n'est alors envoyée que
-- cochée, et refusée).
alter table public.tasks add column if not exists a_confirmer boolean not null default false;

-- Dupliquer un projet : la case suit la tâche (une date provisoire le reste dans la copie).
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
  insert into public.tasks (id, project_id, parent_id, title, type, start_date, end_date, progress, color, assignee_id, sort_order, collapsed, notes, a_confirmer)
    select c.neuf, v_projet, null, t.title, t.type, t.start_date + p_shift, t.end_date + p_shift, 0, t.color, null, t.sort_order, t.collapsed, t.notes, t.a_confirmer
    from public.tasks t join _copie c on c.ancien = t.id
    where t.project_id = p_source and t.type = 'group';
  insert into public.tasks (id, project_id, parent_id, title, type, start_date, end_date, progress, color, assignee_id, sort_order, collapsed, notes, a_confirmer)
    select c.neuf, v_projet, par.neuf, t.title, t.type, t.start_date + p_shift, t.end_date + p_shift, 0, t.color, null, t.sort_order, t.collapsed, t.notes, t.a_confirmer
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

-- Historique : cocher ou décocher la case est un changement qui se raconte (« date confirmée »).
-- Sans effet tant que l'historique n'est pas activé : la fonction n'est appelée que par son trigger.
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
  if new.a_confirmer is distinct from old.a_confirmer then
    d := d || jsonb_build_object('a_confirmer', jsonb_build_array(old.a_confirmer, new.a_confirmer));
  end if;

  if d <> '{}'::jsonb then
    perform public.noter_historique(new.project_id, 'modifiee', new.id, new.type::text, new.title, d);
  end if;
  return new;
end $$;
revoke execute on function public.historique_tache() from anon, authenticated, public;
