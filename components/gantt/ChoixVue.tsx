'use client'
import { useVue, useVueStore, type Vue } from '@/lib/gantt/vue'
import { cn } from '@/lib/utils'

const VUES: { value: Vue; label: string }[] = [
  { value: 'frise', label: 'Frise' },
  { value: 'liste', label: 'Liste' },
]

/** Frise ou liste : le choix est retenu sur l'appareil. */
export function ChoixVue() {
  const vue = useVue()
  const choisir = useVueStore((s) => s.choisir)
  return (
    <div role="group" aria-label="Vue" className="inline-flex rounded-control border border-line bg-surface">
      {VUES.map((v) => (
        <button
          key={v.value}
          type="button"
          aria-pressed={vue === v.value}
          onClick={() => choisir(v.value)}
          className={cn(
            'zone-tactile h-8 border-r border-line px-2 text-sm font-medium [--zone-x:0px] first:rounded-l-[inherit] last:rounded-r-[inherit] last:border-r-0 focus-ring sm:h-auto sm:px-3 sm:py-1',
            vue === v.value ? 'bg-accent-soft text-ink' : 'hover:bg-paper',
          )}
        >
          {v.label}
        </button>
      ))}
    </div>
  )
}
