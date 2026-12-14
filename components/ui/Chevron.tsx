import { cn } from '@/lib/utils'

/**
 * Le signe « ça se déplie » : un chevron dans une pastille, qui pivote quand c'est ouvert. Un
 * caractère ▸ seul, gris et de 12 px, passait inaperçu — on ne savait pas qu'un groupe ou une
 * section cachait quelque chose. La pastille dit « je suis un bouton », le pivot dit l'état.
 */
export function Chevron({ ouvert, className }: { ouvert: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-grid size-6 shrink-0 place-items-center rounded-md border transition-[transform,background-color] duration-200',
        // Replié, la pastille s'inverse (encre pleine) : c'est l'état qui cache quelque chose.
        // Exclusifs : `cn` ne fusionne pas deux `bg-*`, l'ordre de la feuille trancherait.
        ouvert ? 'rotate-90 border-line bg-paper text-ink' : 'border-ink bg-ink text-paper',
        className,
      )}
    >
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 3.5 10.5 8 6 12.5" />
      </svg>
    </span>
  )
}
