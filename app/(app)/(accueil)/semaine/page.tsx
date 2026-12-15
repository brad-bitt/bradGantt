import Link from 'next/link'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { createClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/require-user'
import { parseDate, todayISO } from '@/lib/gantt/dates'
import { maSemaine, type TacheDeLaSemaine } from '@/lib/gantt/ma-semaine'

export const metadata = { title: 'Ma semaine' }

const jour = (iso: string) => format(parseDate(iso), 'EEE d MMM', { locale: fr })

/**
 * Mes tâches de tous les projets, sur une page : ce qu'on ouvre le lundi matin. La RLS limite la
 * lecture aux projets dont on est membre ; le filtre « à moi » se fait ici.
 */
export default async function SemainePage() {
  const user = await requireUser()
  const supabase = await createClient()
  const today = todayISO()
  const colonnes = 'id, project_id, title, type, start_date, end_date, progress, color, assignee_id, projects(name)'
  let { data, error } = await supabase.from('tasks').select(`${colonnes}, a_confirmer`)
  // Colonne pas encore créée (le SQL « date à confirmer » n'est pas passé) : on relit sans elle.
  if (error?.code === '42703') ({ data, error } = await supabase.from('tasks').select(`${colonnes}, a_confirmer:collapsed`))
  if (error) console.error('[semaine] lecture "tasks" en échec :', error.message)

  const taches: TacheDeLaSemaine[] = (data ?? []).map((t) => ({
    id: t.id,
    projectId: t.project_id,
    projectName: t.projects?.name ?? '',
    title: t.title,
    type: t.type,
    startDate: t.start_date,
    endDate: t.end_date,
    progress: t.progress,
    color: t.color,
    assigneeId: t.assignee_id,
    // Sans la colonne, le repli relit `collapsed` sous ce nom : faux pour toute tâche.
    aConfirmer: t.type !== 'group' && t.a_confirmer === true,
  }))
  const s = maSemaine(taches, user.id, today)
  const rien = s.retard.length + s.semaine.length + s.prochaine.length + s.jalons.length === 0

  return (
    <main className="mx-auto max-w-3xl space-y-8 p-4 sm:p-8">
      <div className="space-y-2">
        <p className="font-mono text-xs text-ink-soft">{format(parseDate(today), 'EEEE d MMMM yyyy', { locale: fr })}</p>
        <h1 className="text-4xl">Ma semaine</h1>
        <p className="text-ink-soft">Les tâches qui te sont confiées, dans tous tes projets.</p>
      </div>
      {error ? (
        <p className="text-sm text-danger">Lecture impossible pour l’instant. Recharge la page.</p>
      ) : rien ? (
        <p className="rounded-card border border-line bg-surface p-6">
          Rien ne t’est confié d’ici deux semaines. Confie-toi une tâche (champ « Assigné à ») pour la voir ici.
        </p>
      ) : (
        <>
          <Rubrique titre="En retard" taches={s.retard} danger />
          <Rubrique titre="Cette semaine" taches={s.semaine} vide="Rien d’ici sept jours." />
          <Rubrique titre="La semaine prochaine" taches={s.prochaine} />
          <Rubrique titre="Jalons à venir" taches={s.jalons} />
        </>
      )}
      <Link href="/projects" className="inline-block text-sm font-medium underline-offset-4 hover:underline focus-ring touch:py-3">← Mes projets</Link>
    </main>
  )
}

function Rubrique({ titre, taches, danger, vide }: { titre: string; taches: TacheDeLaSemaine[]; danger?: boolean; vide?: string }) {
  if (taches.length === 0 && !vide) return null
  return (
    <section className="space-y-2">
      <h2 className={danger ? 'text-xl text-danger' : 'text-xl'}>{titre}</h2>
      {taches.length === 0 ? (
        <p className="text-sm text-ink-soft">{vide}</p>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {taches.map((t) => (
            <li key={t.id}>
              <Link href={`/projects/${t.projectId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-paper focus-ring">
                {t.type === 'milestone'
                  ? <span aria-hidden className={t.aConfirmer ? 'mx-1 size-3 shrink-0 rotate-45 rounded-[2px] border-2 border-dashed' : 'mx-1 size-3 shrink-0 rotate-45 rounded-[2px]'} style={t.aConfirmer ? { borderColor: t.color } : { background: t.color }} />
                  : <span aria-hidden className="h-8 w-1 shrink-0 rounded-full" style={{ background: t.color }} />}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">{t.title}</span>
                  {/* Le projet puis les dates, qui passent à la ligne entre leurs morceaux : coupées
                      par une ellipse, elles disparaissaient en entier sur un téléphone. */}
                  <span className="block text-sm text-ink-soft [overflow-wrap:anywhere]">
                    {t.projectName}{'\u00a0· '}<span className="whitespace-nowrap font-mono">{t.aConfirmer && '~\u00a0'}{jour(t.startDate)}</span>
                    {t.type !== 'milestone' && <> <span className="whitespace-nowrap font-mono">→ {jour(t.endDate)}</span></>}
                  </span>
                </span>
                {t.type === 'task' && t.progress > 0 && <span className="shrink-0 whitespace-nowrap font-mono text-sm text-ink-soft">{t.progress} %</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
