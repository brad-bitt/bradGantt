-- Comptes rendus : les notes d'une tâche ou d'un jalon passent de 4 000 à 20 000 signes.
-- Elles se mettent en forme (titres, listes, cases à cocher, gras… : `lib/notes/miseEnPage.ts`)
-- mais restent du TEXTE : aucune colonne neuve, seule la borne change.
-- Rejouable : on retire l'ancienne contrainte si elle existe, puis on pose la nouvelle.
alter table public.tasks drop constraint if exists tasks_notes_length;
alter table public.tasks add constraint tasks_notes_length check (char_length(notes) <= 20000);
