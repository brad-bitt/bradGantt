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
    <div role="group" aria-label="Vue" className="inline-flex overflow-hidden rounded-control border border-line bg-surface">
      {VUES.map((v) => (
        <button
          key={v.value}
          type="button"
          aria-pressed={vue === v.value}
          onClick={() => choisir(v.value)}
          className={cn(
            'border-r border-line px-2 py-1 text-sm font-medium last:border-r-0 focus-ring sm:px-3',
            vue === v.value ? 'bg-accent-soft text-ink' : 'hover:bg-paper',
          )}
        >
          {v.label}
        </button>
      ))}
    </div>
  )
}
