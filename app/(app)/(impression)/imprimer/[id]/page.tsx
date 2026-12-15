import Link from 'next/link'
import { notFound } from 'next/navigation'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { createClient } from '@/lib/supabase/server'
import { rowToDependency, rowToTask } from '@/lib/gantt/repository'
import { parseDate, todayISO } from '@/lib/gantt/dates'
import { dessinerFrise } from '@/lib/export/frise'
import { BoutonImprimer } from './BoutonImprimer'

export const metadata = { title: 'Imprimer le projet' }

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

  const frise = dessinerFrise({ nom: project.name, tasks, dependencies: deps, today, jourJ, cadre: false })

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
      {/* Le même dessin que l'image et la diapositive des exports (`lib/export/frise`). */}
      <div
        role="img"
        aria-label={`Diagramme de Gantt de ${project.name}`}
        className="overflow-hidden rounded-card border border-line [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
        style={{ maxWidth: frise.largeur }}
        dangerouslySetInnerHTML={{ __html: frise.svg }}
      />
      <p className="text-sm text-ink-soft">
        {tasks.filter((t) => t.type === 'task').length} tâches · trait noir : aujourd’hui · cadre rouge : en retard{jourJ ? ' · trait vert : le jour J' : ''}
      </p>
    </main>
  )
}
