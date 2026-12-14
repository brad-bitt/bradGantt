-- ===== Notifications push =====
-- L'application s'installe sur l'écran d'accueil (PWA) et prévient la personne concernée quand
-- on lui confie une tâche ou un ticket, ou quand quelqu'un rejoint son projet.
--
-- Trois pièces :
--   1. `push_subscriptions` : les appareils abonnés, un par navigateur (l'endpoint est unique).
--   2. `notifications` : ce qui s'est passé, écrit par des TRIGGERS et par eux seuls. Une
--      nouvelle n'est jamais fabriquée par un client : il ne pourrait alors écrire à n'importe qui.
--   3. `claim_pending_pushes()` : appelée par la route /api/push/flush avec la session de la
--      personne qui vient d'agir. Elle ne rend que les nouvelles que CETTE personne a causées,
--      une seule fois, et les abonnements de leurs destinataires. Pas de clé service_role sur
--      Vercel : la règle tient dans la base.
--
-- Rejouable (`if not exists`, `create or replace`, `drop … if exists`) : elle peut passer par
-- l'éditeur SQL du dashboard Supabase si `supabase db push` n'est pas sous la main.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;

drop policy if exists "push_subscriptions_select_self" on public.push_subscriptions;
create policy "push_subscriptions_select_self" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "push_subscriptions_delete_self" on public.push_subscriptions;
create policy "push_subscriptions_delete_self" on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

-- Enregistrement par RPC et non par `insert` : un navigateur garde son endpoint d'une session à
-- l'autre. Si le compte précédent s'est déconnecté hors ligne, sa ligne est restée, et le compte
-- suivant heurterait l'unicité sur une ligne qu'il ne voit pas. On remplace donc la ligne de
-- l'endpoint, quel qu'en soit le propriétaire : c'est le navigateur qui fait foi.
create or replace function public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (uid, p_endpoint, p_p256dh, p_auth);
end $$;
revoke execute on function public.register_push_subscription(text, text, text) from anon, public;
grant execute on function public.register_push_subscription(text, text, text) to authenticated;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null check (kind in ('task_assigned', 'ticket_assigned', 'member_joined', 'member_added')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  pushed_at timestamptz
);
create index if not exists notifications_pending_idx on public.notifications(actor_id, created_at) where pushed_at is null;
create index if not exists notifications_recipient_idx on public.notifications(recipient_id, created_at desc);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
drop policy if exists "notifications_select_recipient" on public.notifications;
create policy "notifications_select_recipient" on public.notifications
  for select to authenticated using (recipient_id = auth.uid());

-- Écrit une nouvelle. Jamais exécutable par un client.
create or replace function public.write_notification(
  p_recipient uuid, p_actor uuid, p_project uuid, p_kind text, p_payload jsonb
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_recipient is null or p_recipient is not distinct from p_actor then return; end if;
  -- Le projet peut disparaître dans la même instruction (cascade) : on se tait alors.
  if not exists (select 1 from public.projects where id = p_project) then return; end if;
  insert into public.notifications (recipient_id, actor_id, project_id, kind, payload)
  values (p_recipient, p_actor, p_project, p_kind,
          p_payload || jsonb_build_object('project_name', (select name from public.projects where id = p_project)));
  -- Ménage : trente jours suffisent, pas de cron à entretenir.
  delete from public.notifications where recipient_id = p_recipient and created_at < now() - interval '30 days';
end $$;
revoke execute on function public.write_notification(uuid, uuid, uuid, text, jsonb) from anon, authenticated, public;

-- Une tâche ou un ticket confié à quelqu'un d'autre que soi. Seulement quand l'assigné CHANGE :
-- renommer une tâche déjà confiée n'est pas une nouvelle. Sans `auth.uid()` (une écriture de
-- maintenance faite en SQL), personne n'a agi : rien.
create or replace function public.notify_task_assigned() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.assignee_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.assignee_id is not distinct from old.assignee_id then return new; end if;
  perform public.write_notification(new.assignee_id, auth.uid(), new.project_id, 'task_assigned',
    jsonb_build_object('id', new.id, 'title', new.title, 'type', new.type));
  return new;
end $$;
revoke execute on function public.notify_task_assigned() from anon, authenticated, public;

drop trigger if exists tasks_notify_assigned on public.tasks;
create trigger tasks_notify_assigned after insert or update of assignee_id on public.tasks
for each row execute function public.notify_task_assigned();

create or replace function public.notify_ticket_assigned() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.assignee_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.assignee_id is not distinct from old.assignee_id then return new; end if;
  perform public.write_notification(new.assignee_id, auth.uid(), new.project_id, 'ticket_assigned',
    jsonb_build_object('id', new.id, 'number', new.number, 'title', new.title));
  return new;
end $$;
revoke execute on function public.notify_ticket_assigned() from anon, authenticated, public;

drop trigger if exists tickets_notify_assigned on public.tickets;
create trigger tickets_notify_assigned after insert or update of assignee_id on public.tickets
for each row execute function public.notify_ticket_assigned();

-- Une adhésion. Rejoindre par invitation (on s'ajoute soi-même, via accept_invitation) prévient
-- les propriétaires ; être ajouté par quelqu'un prévient la personne ajoutée. La création d'un
-- projet, qui pose l'adhésion du propriétaire, ne prévient donc personne.
create or replace function public.notify_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  owner_row record;
begin
  if uid is null or new.role = 'owner' then return new; end if;
  if uid = new.user_id then
    for owner_row in
      select user_id from public.memberships where project_id = new.project_id and role = 'owner' and user_id <> new.user_id
    loop
      perform public.write_notification(owner_row.user_id, uid, new.project_id, 'member_joined',
        jsonb_build_object('role', new.role));
    end loop;
  else
    perform public.write_notification(new.user_id, uid, new.project_id, 'member_added',
      jsonb_build_object('role', new.role));
  end if;
  return new;
end $$;
revoke execute on function public.notify_member() from anon, authenticated, public;

drop trigger if exists memberships_notify on public.memberships;
create trigger memberships_notify after insert on public.memberships
for each row execute function public.notify_member();

-- Réclame les nouvelles que l'appelant vient de causer, avec les appareils de leurs
-- destinataires. Une nouvelle n'est rendue qu'une fois (`pushed_at`), et jamais au-delà de dix
-- minutes : passé ce délai, une notification ne dit plus rien d'actuel.
create or replace function public.claim_pending_pushes()
returns table (
  notification_id uuid, kind text, payload jsonb, project_id uuid, created_at timestamptz,
  actor_name text, endpoint text, p256dh text, auth text
) language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  return query
  with claimed as (
    update public.notifications n set pushed_at = now()
    where n.actor_id = uid and n.pushed_at is null and n.created_at > now() - interval '10 minutes'
    returning n.*
  )
  select c.id, c.kind, c.payload, c.project_id, c.created_at, a.display_name, s.endpoint, s.p256dh, s.auth
  from claimed c
  join public.push_subscriptions s on s.user_id = c.recipient_id
  left join public.profiles a on a.id = c.actor_id;
end $$;
revoke execute on function public.claim_pending_pushes() from anon, public;
grant execute on function public.claim_pending_pushes() to authenticated;

-- Retire les abonnements morts (404/410 du service de push). Bornée aux destinataires des
-- nouvelles que l'appelant a réclamées dans l'heure : on ne retire pas l'appareil d'un inconnu.
create or replace function public.drop_dead_push_subscriptions(p_endpoints text[])
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  delete from public.push_subscriptions s
  where s.endpoint = any(p_endpoints)
    and (s.user_id = uid or exists (
      select 1 from public.notifications n
      where n.actor_id = uid and n.recipient_id = s.user_id and n.pushed_at > now() - interval '1 hour'
    ));
end $$;
revoke execute on function public.drop_dead_push_subscriptions(text[]) from anon, public;
grant execute on function public.drop_dead_push_subscriptions(text[]) to authenticated;
