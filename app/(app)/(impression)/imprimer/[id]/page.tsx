import Link from 'next/link'
import { notFound } from 'next/navigation'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { createClient } from '@/lib/supabase/server'
import { rowToDependency, rowToTask } from '@/lib/gantt/repository'
import { computeLayout } from '@/lib/gantt/layout'
import { PX_PER_DAY, ROW_HEIGHT, arrowPath, dateToX, monthCells } from '@/lib/gantt/geometry'
import { daysBetween, parseDate, todayISO } from '@/lib/gantt/dates'
import { groupProgress } from '@/lib/gantt/summary'
import type { Zoom } from '@/lib/gantt/types'
import { BoutonImprimer } from './BoutonImprimer'

export const metadata = { title: 'Imprimer le projet' }

const LABELS = 260
const ENTETE = 36

/**
 * Le projet sur papier (ou en PDF) : la frise ENTIÈRE, dessinée d'un bloc en SVG — pas l'écran
 * qui défile. Le zoom se choisit sur la durée, pour que tout tienne en largeur sur une page A4
 * à l'italienne, que le navigateur réduit au besoin.
 */
export default async function ImprimerPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ auto?: string }>
}) {
  const { id } = await params
  const { auto } = await searchParams
  const supabase = await createClient()
  const { data: project } = await supabase.from('projects').select('*').eq('id', id).maybeSingle()
  if (!project) notFound()
  const [tasksRes, depsRes] = await Promise.all([
    supabase.from('tasks').select('*').eq('project_id', id).order('sort_order'),
    supabase.from('dependencies').select('*').eq('project_id', id),
  ])
  const tasks = (tasksRes.data ?? []).map(rowToTask)
  const deps = (depsRes.data ?? []).map(rowToDependency)
  const today = todayISO()
  const jourJ = (project as { jour_j?: string | null }).jour_j ?? null

  const dated = tasks.filter((t) => t.type !== 'group')
  const span = dated.length
    ? daysBetween(dated.map((t) => t.startDate).sort()[0], dated.map((t) => t.endDate).sort().at(-1)!)
    : 30
  const zoom: Zoom = span <= 40 ? 'day' : span <= 160 ? 'week' : 'month'
  const data = { tasks: Object.fromEntries(tasks.map((t) => [t.id, t])), dependencies: Object.fromEntries(deps.map((d) => [d.id, d])) }
  // Une plage serrée sur le projet (et non sur aujourd'hui ± 30 jours) : on imprime le plan.
  const layout = computeLayout(data, null, zoom, dated[0]?.startDate ?? today, 0, jourJ)
  const largeur = LABELS + layout.width
  const hauteur = ENTETE + Math.max(layout.rows.length, 1) * ROW_HEIGHT
  const demiJour = PX_PER_DAY[zoom] / 2
  const enX = (iso: string) => LABELS + dateToX(iso, layout.range, zoom)

  return (
    <main className="space-y-4 p-6 print:p-0">
      <style>{'@page { size: A4 landscape; margin: 10mm } @media print { body { background: white } }'}</style>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href={`/projects/${id}`} className="text-sm font-medium underline-offset-4 hover:underline focus-ring">← Retour au projet</Link>
        <BoutonImprimer auto={auto === '1'} />
      </div>
      <header className="flex items-baseline justify-between gap-4">
        <h1 className="text-3xl">{project.name}</h1>
        <p className="font-mono text-sm text-ink-soft">Au {format(parseDate(today), 'd MMMM yyyy', { locale: fr })}</p>
      </header>
      <svg
        viewBox={`0 0 ${largeur} ${hauteur}`}
        width="100%"
        role="img"
        aria-label={`Diagramme de Gantt de ${project.name}`}
        className="block rounded-card border border-line bg-surface"
        style={{ maxWidth: largeur }}
      >
        {monthCells(layout.range, zoom).map((m, i) => (
          <g key={m.key}>
            {i % 2 === 1 && <rect x={LABELS + m.x} y={0} width={m.width} height={hauteur} fill="var(--color-ink)" opacity={0.03} />}
            <line x1={LABELS + m.x} x2={LABELS + m.x} y1={0} y2={hauteur} stroke="var(--color-line)" />
            <text x={LABELS + m.x + 6} y={22} fontSize={13} fill="var(--color-ink-soft)">{m.label}</text>
          </g>
        ))}
        <line x1={0} x2={largeur} y1={ENTETE} y2={ENTETE} stroke="var(--color-line)" />
        {layout.rows.map((row) => {
          const y = ENTETE + row.index * ROW_HEIGHT
          const r = layout.rects[row.task.id]
          const t = layout.effective[row.task.id] ?? row.task
          const prog = t.type === 'group'
            ? groupProgress(layout.rows.filter((x) => x.task.parentId === t.id).map((x) => layout.effective[x.task.id] ?? x.task))
            : t.progress
          return (
            <g key={row.task.id}>
              {row.index % 2 === 1 && <rect x={0} y={y} width={largeur} height={ROW_HEIGHT} fill="var(--color-ink)" opacity={0.025} />}
              <text x={12 + row.depth * 16} y={y + ROW_HEIGHT / 2 + 5} fontSize={14} fontWeight={t.type === 'group' ? 600 : 400} fill="var(--color-ink)">
                {t.title.length > 30 ? `${t.title.slice(0, 29)}…` : t.title}
              </text>
              {t.type === 'milestone' ? (
                <rect x={LABELS + r.x + r.width / 2 - 8} y={y + ROW_HEIGHT / 2 - 8} width={16} height={16} rx={3} fill={t.color}
                  transform={`rotate(45 ${LABELS + r.x + r.width / 2} ${y + ROW_HEIGHT / 2})`} />
              ) : t.type === 'group' ? (
                <g>
                  <rect x={LABELS + r.x} y={y + ROW_HEIGHT / 2 - 4} width={r.width} height={8} rx={4} fill={t.color} opacity={0.3} />
                  <rect x={LABELS + r.x} y={y + ROW_HEIGHT / 2 - 4} width={(r.width * (prog ?? 0)) / 100} height={8} rx={4} fill={t.color} />
                </g>
              ) : (
                <g>
                  <rect x={LABELS + r.x} y={y + 10} width={r.width} height={ROW_HEIGHT - 20} rx={4} fill={t.color} fillOpacity={0.22} stroke={t.color} strokeOpacity={0.5} />
                  <rect x={LABELS + r.x} y={y + 10} width={4} height={ROW_HEIGHT - 20} fill={t.color} />
                  <rect x={LABELS + r.x} y={y + ROW_HEIGHT - 13} width={(r.width * t.progress) / 100} height={3} fill={t.color} />
                </g>
              )}
            </g>
          )
        })}
        <g transform={`translate(${LABELS} ${ENTETE})`}>
          {deps.map((d) => {
            const a = layout.rects[d.fromTaskId]
            const b = layout.rects[d.toTaskId]
            if (!a || !b) return null
            return <path key={d.id} d={arrowPath(a, b)} fill="none" stroke="var(--color-ink-soft)" strokeWidth={1.2} opacity={0.7} />
          })}
        </g>
        {today >= layout.range.start && today <= layout.range.end && (
          <line x1={enX(today) + demiJour} x2={enX(today) + demiJour} y1={ENTETE} y2={hauteur} stroke="var(--color-ink)" strokeWidth={2} />
        )}
        {jourJ && jourJ >= layout.range.start && jourJ <= layout.range.end && (
          <g>
            <line x1={enX(jourJ) + demiJour} x2={enX(jourJ) + demiJour} y1={ENTETE} y2={hauteur} stroke="var(--color-emerald)" strokeWidth={4} />
            <text x={enX(jourJ) + demiJour + 6} y={ENTETE - 8} fontSize={13} fontWeight={600} fill="var(--color-ink)">Jour J</text>
          </g>
        )}
        <line x1={LABELS} x2={LABELS} y1={0} y2={hauteur} stroke="var(--color-line)" />
      </svg>
      <p className="text-sm text-ink-soft">
        {tasks.filter((t) => t.type === 'task').length} tâches · trait noir : aujourd’hui{jourJ ? ' · trait vert : le jour J' : ''}
      </p>
    </main>
  )
}
