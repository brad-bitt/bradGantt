'use client'
import { useMemo, useState, type MouseEvent } from 'react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useGanttStore, selectCanEdit } from '@/lib/gantt/store'
import { getGanttCommands } from '@/lib/gantt/client-commands'
import { rangerPourListe } from '@/lib/gantt/liste'
import { durationDays, parseDate } from '@/lib/gantt/dates'
import type { Task } from '@/lib/gantt/types'
import { Avatar } from '@/components/ui/Avatar'
import { Chevron } from '@/components/ui/Chevron'
import { cn } from '@/lib/utils'

const jour = (iso: string) => format(parseDate(iso), 'EEE d MMM', { locale: fr })

/**
 * La vue Liste : ce qui est en retard, ce qui se passe cette semaine, ce qui vient, ce qui est
 * fait. C'est la vue par défaut sur téléphone, où une frise en portrait se lit mal. Une ligne se
 * touche pour s'ouvrir ; la case la marque faite ; « ⋯ » donne le reste.
 */
export function ListeTaches() {
  const tasks = useGanttStore((s) => s.tasks)
  const today = useGanttStore((s) => s.today)
  const rangee = useMemo(() => rangerPourListe(Object.values(tasks), today), [tasks, today])
  const [faitOuvert, setFaitOuvert] = useState(false)
  const vide = Object.values(tasks).length === 0

  if (vide) return null
  return (
    <div data-testid="gantt-liste" className="min-h-0 flex-1 overflow-y-auto bg-paper px-3 py-4 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        {rangee.jalons.length > 0 && (
          <Rubrique titre="Prochains jalons">
            {rangee.jalons.map((t) => <Ligne key={t.id} task={t} />)}
          </Rubrique>
        )}
        {rangee.retard.length > 0 && (
          <Rubrique titre="En retard" ton="danger">
            {rangee.retard.map((t) => <Ligne key={t.id} task={t} />)}
          </Rubrique>
        )}
        <Rubrique titre="Cette semaine">
          {rangee.semaine.length === 0
            ? <li className="px-3 py-3 text-sm text-ink-soft">Rien de prévu d’ici sept jours.</li>
            : rangee.semaine.map((t) => <Ligne key={t.id} task={t} />)}
        </Rubrique>
        {rangee.aVenir.length > 0 && (
          <Rubrique titre="À venir">
            {rangee.aVenir.map((t) => <Ligne key={t.id} task={t} />)}
          </Rubrique>
        )}
        {rangee.fait.length > 0 && (
          <section className="space-y-2">
            <button
              type="button"
              aria-expanded={faitOuvert}
              onClick={() => setFaitOuvert(!faitOuvert)}
              className="flex w-full items-center gap-2 text-left font-display text-lg font-medium focus-ring touch:min-h-11"
            >
              <Chevron ouvert={faitOuvert} />
              Fait <span className="font-mono text-sm font-normal text-ink-soft">{rangee.fait.length}</span>
            </button>
            {faitOuvert && <ul className="divide-y divide-line rounded-card border border-line bg-surface">{rangee.fait.map((t) => <Ligne key={t.id} task={t} />)}</ul>}
          </section>
        )}
      </div>
    </div>
  )
}

function Rubrique({ titre, ton, children }: { titre: string; ton?: 'danger'; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className={cn('text-lg', ton === 'danger' && 'text-danger')}>{titre}</h2>
      <ul className="divide-y divide-line rounded-card border border-line bg-surface">{children}</ul>
    </section>
  )
}

function Ligne({ task }: { task: Task }) {
  const canEdit = useGanttStore(selectCanEdit)
  const openEditor = useGanttStore((s) => s.openEditor)
  const openMenu = useGanttStore((s) => s.openMenu)
  const select = useGanttStore((s) => s.select)
  const group = useGanttStore((s) => (task.parentId ? s.tasks[task.parentId] : undefined))
  const assignee = useGanttStore((s) => s.members.find((m) => m.userId === task.assigneeId))
  const today = useGanttStore((s) => s.today)
  const jalon = task.type === 'milestone'
  const fait = !jalon && task.progress >= 100
  const duree = durationDays(task.startDate, task.endDate)
  // Les dates passent à la ligne entre leurs morceaux, jamais au milieu d'une date : coupées
  // par une ellipse, la fin et la durée disparaissaient sur un téléphone.
  // « ~ » : une date à confirmer se lit « vers le… ».
  const environ = task.aConfirmer ? '~\u00a0' : ''
  const morceaux = jalon
    ? [`${environ}${jour(task.startDate)}`]
    : [`${environ}${jour(task.startDate)}`, `→ ${jour(task.endDate)}\u00a0·`, `${duree} j`]
  const enCours = !jalon && !fait && task.startDate <= today

  function menu(e: MouseEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    select({ kind: 'task', id: task.id })
    openMenu({ x: r.right, y: r.bottom, target: { kind: 'task', id: task.id } })
  }

  return (
    <li data-liste-task-id={task.id} className="flex items-center gap-3 px-3 py-2.5">
      {jalon ? (
        <span
          aria-hidden
          className={cn('mx-2 size-3 shrink-0 rotate-45 rounded-[2px]', task.aConfirmer && 'border-2 border-dashed')}
          style={task.aConfirmer ? { borderColor: task.color } : { background: task.color }}
        />
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={fait}
          aria-label={fait ? `Rouvrir « ${task.title} »` : `Marquer « ${task.title} » comme fait`}
          disabled={!canEdit}
          onClick={() => getGanttCommands().updateTask(task.id, { progress: fait ? 0 : 100 })}
          className="zone-tactile flex size-7 shrink-0 items-center justify-center rounded-full border-2 focus-ring [--zone-x:20px] disabled:opacity-60"
          style={{ borderColor: task.color, background: fait ? task.color : undefined }}
        >
          {fait && <span aria-hidden className="text-sm leading-none text-black/80">✓</span>}
        </button>
      )}
      <button
        type="button"
        // Un lecteur ouvre une tâche qui a des notes, pour les lire (`LectureTache`).
        disabled={!canEdit && !task.notes?.trim()}
        onClick={() => openEditor({ mode: 'edit', taskId: task.id })}
        className="min-w-0 flex-1 text-left focus-ring disabled:cursor-default"
      >
        <span className={cn('line-clamp-2 font-medium [overflow-wrap:anywhere]', fait && 'text-ink-soft line-through')}>{task.title}</span>
        <span className="block text-sm text-ink-soft [overflow-wrap:anywhere]">
          {morceaux.map((m, i) => (
            <span key={i}>{i > 0 && ' '}<span className="whitespace-nowrap font-mono">{m}</span></span>
          ))}
          {task.aConfirmer && <>{'\u00a0· '}<span className="whitespace-nowrap">à confirmer</span></>}
          {group && <>{'\u00a0· '}{group.title}</>}
          {enCours && task.progress > 0 && <>{'\u00a0· '}<span className="whitespace-nowrap font-mono">{task.progress} %</span></>}
          {task.notes?.trim() && <>{'\u00a0· '}<span className="whitespace-nowrap">{jalon ? 'compte rendu' : 'notes'}</span></>}
        </span>
      </button>
      {assignee && <Avatar name={assignee.displayName} color={assignee.color} src={assignee.avatarUrl} size="xs" />}
      {canEdit && (
        <button
          type="button"
          aria-label={`Actions de « ${task.title} »`}
          onClick={menu}
          className="zone-tactile flex size-8 shrink-0 items-center justify-center rounded-control text-ink-soft [--zone-x:22px] hover:bg-ink/5 focus-ring"
        >
          ⋯
        </button>
      )}
    </li>
  )
}
