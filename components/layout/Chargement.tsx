import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

const barre = (i: number) => ({ '--i': i }) as CSSProperties

/**
 * Le signe qui se trace : les trois barres du logo s'allongent l'une après l'autre, en escalier,
 * comme un Gantt qu'on dessine, puis se retirent et recommencent. Même dessin que `Mark` ; seule
 * l'animation change (`.charge-barre`, dans globals.css). En mouvement réduit, le signe est
 * entier et respire doucement.
 */
export function SigneQuiCharge({ size = 48, className }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 64 64" className={cn('charge-signe shrink-0', className)}>
      <rect width="64" height="64" fill="var(--color-ink)" />
      <rect className="charge-barre" style={barre(0)} x="12" y="14" width="26" height="9" fill="#5B9DFF" />
      <rect className="charge-barre" style={barre(1)} x="22" y="28" width="26" height="9" fill="#FF8A3D" />
      <rect className="charge-barre" style={barre(2)} x="32" y="42" width="20" height="9" fill="#FF6FA3" />
    </svg>
  )
}

/**
 * Ce qui s'affiche pendant qu'une page arrive : le signe qui se trace et une phrase. Il
 * n'apparaît qu'après 150 ms (`.charge-retarde`) — une page rapide ne clignote pas — et, passé
 * quatre secondes, une seconde phrase dit pourquoi on attend (`patience`).
 */
export function Chargement({
  message = 'Chargement…',
  patience = 'Encore un instant : le serveur se réveille.',
  className,
}: { message?: string; patience?: string | null; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('charge-retarde flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center', className)}>
      <SigneQuiCharge size={56} />
      <p className="text-sm text-ink-soft">{message}</p>
      {patience && <p className="charge-patience max-w-xs text-sm text-ink-soft">{patience}</p>}
    </div>
  )
}

/**
 * Script inline, posé avant l'écran d'ouverture : l'écran ne joue qu'à la première page d'une
 * session (l'ouverture de l'appli, pas chaque rechargement), et jamais sous un navigateur piloté
 * (les tests de bout en bout n'ont pas à l'attendre). Un stockage refusé le fait taire aussi.
 */
export const OUVERTURE_BOOT_SCRIPT = `try{if(navigator.webdriver||sessionStorage.getItem('bradgantt-ouvert'))document.documentElement.dataset.ouvert='1';else sessionStorage.setItem('bradgantt-ouvert','1')}catch(e){document.documentElement.dataset.ouvert='1'}`

/**
 * L'écran d'ouverture : papier plein écran, le Gantt du logo se trace une fois, le nom apparaît,
 * puis l'écran s'efface (1,5 s en tout). Tout est en CSS : il part même si le JavaScript tarde
 * ou échoue, et il ne retient aucun toucher (`pointer-events: none`).
 */
export function EcranOuverture() {
  return (
    <div id="ouverture" aria-hidden>
      <SigneQuiCharge size={76} />
      <span className="ouverture-nom font-display text-3xl font-medium tracking-tight text-ink">BradGantt</span>
    </div>
  )
}
