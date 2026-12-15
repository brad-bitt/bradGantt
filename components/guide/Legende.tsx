'use client'
import type { ReactNode } from 'react'
import { Dialog } from '@/components/ui/Dialog'

function Ligne({ signe, children }: { signe: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-4">
      <span aria-hidden className="relative flex h-7 w-20 shrink-0 items-center">{signe}</span>
      <span className="text-[15px]">{children}</span>
    </li>
  )
}

const barre = (couleur: string, extra = '') => (
  <span className={`data-bar block h-6 w-full ${extra}`} style={{ ['--bar-color' as string]: couleur }} />
)

/** Ce que veut dire chaque signe de la frise, sur une page. */
export function Legende({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Légende">
      <ul data-testid="legende" className="space-y-3 pb-2">
        <Ligne signe={barre('var(--color-blue)')}>Une tâche : du premier au dernier jour du travail.</Ligne>
        <Ligne signe={<span className="relative block h-6 w-full">{barre('var(--color-blue)')}<span className="data-bar-progress absolute bottom-px left-1 w-1/2" style={{ ['--bar-color' as string]: 'var(--color-blue)' }} /></span>}>Le trait du bas : son avancement.</Ligne>
        <Ligne signe={<span className="block h-2 w-full rounded-full" style={{ background: 'color-mix(in srgb, var(--color-rose) 30%, var(--color-surface))' }}><span className="block h-full w-2/5 rounded-full bg-rose" /></span>}>Un groupe, et l’avancement de ses tâches.</Ligne>
        <Ligne signe={<span className="ml-6 size-4 rotate-45 rounded-[3px] bg-emerald" />}>Un jalon : une date, sans durée.</Ligne>
        <Ligne signe={<svg width="80" height="20"><path d="M2 10 H70" stroke="var(--color-ink-soft)" strokeWidth="1.5" /><path d="M66 6 l6 4 l-6 4" fill="none" stroke="var(--color-ink-soft)" strokeWidth="1.5" /></svg>}>Une flèche : la tâche au bout attend la fin de l’autre.</Ligne>
        <Ligne signe={<svg width="80" height="20"><path d="M2 10 H70" stroke="var(--color-danger)" strokeWidth="2" /><path d="M66 6 l6 4 l-6 4" fill="none" stroke="var(--color-danger)" strokeWidth="2" /></svg>}>Une flèche rouge : la suivante commence trop tôt.</Ligne>
        <Ligne signe={<span className="flex w-full items-center gap-3">{barre('var(--color-blue)', 'data-bar-a-confirmer')}<span className="size-4 shrink-0 rotate-45 rounded-[3px] border-2 border-dashed border-emerald bg-surface" /></span>}>Hachurée, ou losange creux : une date à confirmer.</Ligne>
        <Ligne signe={barre('var(--color-blue)', 'data-bar-late')}>Une tâche en retard : finie avant aujourd’hui, pas à 100 %.</Ligne>
        <Ligne signe={<span className="ml-9 block h-7 w-0.5 bg-ink" />}>Aujourd’hui.</Ligne>
        <Ligne signe={<span className="hatch block h-7 w-full opacity-15" />}>Le week-end.</Ligne>
        <Ligne signe={<span className="font-mono text-sm text-ink-soft">⌗ 2/5</span>}>Tickets de la tâche : faits sur le total.</Ligne>
      </ul>
    </Dialog>
  )
}
