-- Inviter par lien : un lien par projet, à envoyer où l'on veut (WhatsApp, SMS, mail…). Qui
-- l'ouvre, connecté, voit le nom du projet et le rôle proposé, puis rejoint le projet d'un geste.
-- C'est l'inverse de l'invitation par email : celle-ci vise une adresse et se consomme ; le lien
-- sert à plusieurs personnes, jusqu'à ce que le propriétaire le coupe ou en crée un nouveau.
--
-- Le jeton EST le secret : quiconque l'a peut entrer. D'où un jeton long (deux UUID aléatoires,
-- 244 bits) tiré de `gen_random_uuid()`, du cœur de Postgres (pas de pgcrypto, dont le schéma
-- diffère entre le local et le cloud), et un « Nouveau lien » qui invalide l'ancien.
--
-- Rejouable (if not exists, or replace) : elle peut passer par l'éditeur SQL de Supabase.

create table if not exists public.liens_invitation (
  project_id uuid primary key references public.projects(id) on delete cascade,
  token text not null unique,
  role public.member_role not null check (role <> 'owner'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Lecture par le propriétaire seul ; aucune écriture directe : tout passe par les fonctions
-- ci-dessous, qui vérifient le rôle.
alter table public.liens_invitation enable row level security;
revoke all on public.liens_invitation from anon, authenticated, public;
grant select on public.liens_invitation to authenticated;
drop policy if exists "liens_invitation_select_owner" on public.liens_invitation;
create policy "liens_invitation_select_owner" on public.liens_invitation
  for select to authenticated using (public.is_member(project_id, 'owner'));

-- Créer le lien, en changer le rôle (le lien déjà envoyé suit), ou en tirer un nouveau
-- (`p_nouveau`, l'ancien cesse de marcher). Rend le jeton.
create or replace function public.creer_lien_invitation(p_project_id uuid, p_role public.member_role, p_nouveau boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare
  jeton text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  resultat text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.is_member(p_project_id, 'owner') then raise exception 'not_project_owner'; end if;
  if p_role = 'owner' then raise exception 'invalid_role'; end if;
  insert into public.liens_invitation (project_id, token, role, created_by)
  values (p_project_id, jeton, p_role, auth.uid())
  on conflict (project_id) do update
    set role = excluded.role,
        token = case when p_nouveau then excluded.token else liens_invitation.token end,
        created_by = case when p_nouveau then excluded.created_by else liens_invitation.created_by end,
        created_at = case when p_nouveau then now() else liens_invitation.created_at end
  returning token into resultat;
  return resultat;
end $$;
revoke execute on function public.creer_lien_invitation(uuid, public.member_role, boolean) from anon, public;
grant execute on function public.creer_lien_invitation(uuid, public.member_role, boolean) to authenticated;

-- Couper le lien : plus personne n'entre par lui. Ceux qui sont entrés restent membres.
create or replace function public.supprimer_lien_invitation(p_project_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member(p_project_id, 'owner') then raise exception 'not_project_owner'; end if;
  delete from public.liens_invitation where project_id = p_project_id;
end $$;
revoke execute on function public.supprimer_lien_invitation(uuid) from anon, public;
grant execute on function public.supprimer_lien_invitation(uuid) to authenticated;

-- Ce que montre la page « Rejoindre » avant le geste : le projet, le rôle proposé, qui invite,
-- et le rôle qu'on a déjà (nul si on n'est pas membre). Rien pour un jeton inconnu.
create or replace function public.apercu_lien_invitation(p_token text)
returns table (project_id uuid, project_name text, role public.member_role, invite_par text, mon_role public.member_role)
language sql stable security definer set search_path = public as $$
  select l.project_id, p.name, l.role,
         coalesce(nullif(pr.display_name, ''), 'Le propriétaire'),
         (select m.role from public.memberships m where m.project_id = l.project_id and m.user_id = auth.uid())
  from public.liens_invitation l
  join public.projects p on p.id = l.project_id
  left join public.profiles pr on pr.id = l.created_by
  where l.token = p_token and auth.uid() is not null;
$$;
revoke execute on function public.apercu_lien_invitation(text) from anon, public;
grant execute on function public.apercu_lien_invitation(text) to authenticated;

-- Rejoindre. Un membre lecteur que le lien fait éditeur monte d'un cran ; personne ne descend
-- (un éditeur qui ouvre un lien « lecteur » reste éditeur, le propriétaire reste propriétaire).
-- L'adhésion neuve prévient les propriétaires (trigger `memberships_notify`).
create or replace function public.rejoindre_par_lien(p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  lien public.liens_invitation;
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into lien from public.liens_invitation where token = p_token;
  if lien.project_id is null then raise exception 'lien_introuvable'; end if;
  insert into public.memberships (project_id, user_id, role)
  values (lien.project_id, uid, lien.role)
  on conflict (project_id, user_id) do update
    set role = excluded.role
    where memberships.role = 'viewer' and excluded.role = 'editor';
  return lien.project_id;
end $$;
revoke execute on function public.rejoindre_par_lien(text) from anon, public;
grant execute on function public.rejoindre_par_lien(text) to authenticated;
