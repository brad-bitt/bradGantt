'use client'
import { useEffect, useRef } from 'react'
import { Menu } from '@/components/ui/Menu'
import { Button } from '@/components/ui/Button'
import { useGanttStore } from '@/lib/gantt/store'
import { useGuideStore } from '@/lib/guide/store'
import { astuceAMontrer, type Releve } from '@/lib/guide/astuces'
import { conflictingDependencies } from '@/lib/gantt/scheduling'
import { isLate } from '@/lib/gantt/summary'
import { GuideGantt } from './GuideGantt'
import { Legende } from './Legende'
import { Conseils, useConseils } from './Conseils'

/** Le « ? » de la barre d'outils d'un projet : le guide, la légende, les conseils. */
export function MenuAide() {
  const ouvrir = useGuideStore((s) => s.ouvrir)
  const n = useConseils().length
  return (
    <Menu
      label="Aide"
      trigger={<span aria-hidden className="font-display text-base leading-none">?</span>}
      triggerClassName="size-8 rounded-control border border-line text-ink hover:bg-ink/5"
      entries={[
        { id: 'guide', label: 'Le Gantt en 1 minute', onSelect: () => ouvrir('guide') },
        { id: 'legende', label: 'Légende', onSelect: () => ouvrir('legende') },
        { id: 'conseils', label: n > 0 ? `Conseils pour ce projet (${n})` : 'Conseils pour ce projet', onSelect: () => ouvrir('conseils') },
      ]}
    />
  )
}

/** Les fenêtres d'aide, montées une fois par page de projet. */
export function FenetresAide() {
  const fenetre = useGuideStore((s) => s.fenetre)
  const fermer = useGuideStore((s) => s.fermer)
  return (
    <>
      <GuideGantt open={fenetre === 'guide'} onClose={fermer} />
      <Legende open={fenetre === 'legende'} onClose={fermer} />
      <Conseils open={fenetre === 'conseils'} onClose={fermer} />
    </>
  )
}

/** Combien de temps une astuce reste à l'écran sans qu'on la touche. */
const DUREE_ASTUCE_MS = 15_000

/**
 * Les astuces au fil des gestes : une carte discrète, une seule fois par appareil et par astuce
 * (le premier lien, le premier jalon, une barre rouge…). Elle ne bloque rien et part seule.
 *
 * Jamais sous un navigateur piloté (`navigator.webdriver`) : une carte qui surgit au milieu d'un
 * scénario de test couvrirait ce qu'il vise. Les règles sont testées à part (`astuces.test.ts`).
 */
export function Astuces() {
  const astuce = useGuideStore((s) => s.astuce)
  const montrer = useGuideStore((s) => s.montrerAstuce)
  const fermerAstuce = useGuideStore((s) => s.fermerAstuce)
  const tasks = useGanttStore((s) => s.tasks)
  const dependencies = useGanttStore((s) => s.dependencies)
  const epoch = useGanttStore((s) => s.epoch)
  const today = useGanttStore((s) => s.today)
  const releveRef = useRef<{ epoch: number; releve: Releve } | null>(null)

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.webdriver) return
    const liste = Object.values(tasks)
    const releve: Releve = {
      liens: Object.keys(dependencies).length,
      jalons: liste.filter((t) => t.type === 'milestone').length,
      groupes: liste.filter((t) => t.type === 'group').length,
      retards: liste.filter((t) => isLate(t, today)).length,
      conflits: conflictingDependencies(tasks, Object.values(dependencies)).size,
    }
    const avant = releveRef.current?.epoch === epoch ? releveRef.current.releve : null
    releveRef.current = { epoch, releve }
    const a = astuceAMontrer(avant, releve)
    if (a) montrer(a)
  }, [tasks, dependencies, epoch, today, montrer])

  useEffect(() => {
    if (!astuce) return
    const t = setTimeout(fermerAstuce, DUREE_ASTUCE_MS)
    return () => clearTimeout(t)
  }, [astuce, fermerAstuce])

  useEffect(() => () => fermerAstuce(), [fermerAstuce])

  if (!astuce) return null
  return (
    <div
      role="status"
      data-testid="astuce"
      className="anim-astuce fixed bottom-16 left-4 z-30 w-[min(22rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-4 text-ink shadow-float max-sm:bottom-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <p className="font-display text-lg font-medium leading-tight">{astuce.titre}</p>
      <p className="mt-1 text-sm text-ink-soft">{astuce.texte}</p>
      <div className="mt-3 flex justify-end">
        <Button size="sm" variant="secondary" onClick={fermerAstuce}>Compris</Button>
      </div>
    </div>
  )
}
