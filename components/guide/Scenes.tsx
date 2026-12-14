import type { CSSProperties, ReactNode } from 'react'

/**
 * Petites frises animées du guide. Elles reprennent les VRAIES classes de la frise (`.data-bar`,
 * l'avancement, le losange, le trait d'aujourd'hui) : ce qu'on apprend ici est ce qu'on verra.
 *
 * Règle de l'image fixe : l'état de base de chaque élément est déjà juste. Les animations
 * (`guide-*` dans globals.css) partent de là et n'existent qu'en `prefers-reduced-motion:
 * no-preference` : sans mouvement, la scène reste lisible.
 */
const BLEU = 'var(--color-blue)'
const ROSE = 'var(--color-rose)'
const VERT = 'var(--color-emerald)'
const ORANGE = 'var(--color-tangerine)'

function Cadre({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      className="day-tick relative h-36 overflow-hidden rounded-card border border-line bg-paper"
      style={{ backgroundSize: '100% 100%', backgroundImage: 'repeating-linear-gradient(to right, transparent 0 39px, var(--color-line) 39px 40px)' }}
    >
      {children}
    </div>
  )
}

function Barre({ couleur, style, className, children, progression }: {
  couleur: string
  style: CSSProperties
  className?: string
  children?: ReactNode
  progression?: number
}) {
  return (
    <div className={`data-bar absolute flex h-7 items-center overflow-hidden px-2 text-sm font-medium text-ink ${className ?? ''}`}
      style={{ ['--bar-color' as string]: couleur, ...style }}>
      <span className="truncate">{children}</span>
      {progression !== undefined && (
        <span className="data-bar-progress absolute bottom-0 left-0" style={{ width: `${progression}%` }} />
      )}
    </div>
  )
}

export function SceneBarre() {
  return (
    <Cadre label="Une barre de tâche qui s'allonge, son avancement en trait plein en bas">
      <Barre couleur={BLEU} className="guide-allonge" style={{ left: 40, top: 54, width: 200 }} progression={45}>Peindre le salon</Barre>
      <span className="absolute left-10 top-24 font-mono text-xs text-ink-soft">lun.</span>
      <span className="guide-allonge-fin absolute top-24 font-mono text-xs text-ink-soft" style={{ left: 214 }}>ven.</span>
    </Cadre>
  )
}

export function SceneGroupe() {
  return (
    <Cadre label="Un groupe au-dessus de deux tâches : il couvre du début de la première à la fin de la dernière">
      <div className="guide-groupe absolute h-2 rounded-full" style={{ left: 40, top: 26, width: 280, background: `color-mix(in srgb, ${ROSE} 30%, var(--color-surface))` }}>
        <span className="block h-full rounded-full" style={{ width: '40%', background: ROSE }} />
      </div>
      <span className="absolute font-mono text-xs text-ink-soft" style={{ left: 40, top: 6 }}>Organisation · 40 %</span>
      <Barre couleur={ROSE} className="guide-entre" style={{ left: 40, top: 46, width: 120 }} progression={100}>Lieu</Barre>
      <Barre couleur={ROSE} className="guide-entre guide-entre-2" style={{ left: 160, top: 86, width: 160 }} progression={10}>Programme</Barre>
    </Cadre>
  )
}

export function SceneJalon() {
  return (
    <Cadre label="Un jalon en losange : une date qui ne bouge pas, vers laquelle les tâches convergent">
      <Barre couleur={ORANGE} style={{ left: 30, top: 30, width: 170 }}>Invitations</Barre>
      <Barre couleur={BLEU} style={{ left: 90, top: 78, width: 150 }}>Traiteur</Barre>
      <span className="guide-pulse absolute size-5 rotate-45 rounded-[3px]" style={{ left: 268, top: 62, background: VERT }} />
      <span className="absolute font-medium text-sm" style={{ left: 252, top: 92 }}>Jour J</span>
    </Cadre>
  )
}

export function SceneLien() {
  return (
    <Cadre label="La tâche A s'allonge ; la tâche B, qui l'attend, est poussée d'autant">
      <Barre couleur={BLEU} className="guide-a" style={{ left: 30, top: 32, width: 140 }}>A · Devis</Barre>
      <svg className="guide-fleche absolute overflow-visible" style={{ left: 0, top: 0 }} width="1" height="1" aria-hidden>
        <path d="M170 46 h12 v48 h12" fill="none" stroke="var(--color-ink-soft)" strokeWidth="1.5" />
        <path d="M190 90 l6 4 l-6 4" fill="none" stroke="var(--color-ink-soft)" strokeWidth="1.5" />
      </svg>
      <Barre couleur={ORANGE} className="guide-b" style={{ left: 198, top: 80, width: 110 }}>B · Travaux</Barre>
    </Cadre>
  )
}

export function SceneAujourdhui() {
  return (
    <Cadre label="Le trait noir marque aujourd'hui ; une tâche finie avant lui mais pas à 100 % passe en rouge">
      <Barre couleur={VERT} style={{ left: 20, top: 30, width: 130 }} progression={100}>Fait</Barre>
      <Barre couleur={BLEU} className="data-bar-late guide-retard" style={{ left: 60, top: 78, width: 130 }} progression={60}>En retard</Barre>
      <Barre couleur={ORANGE} style={{ left: 230, top: 54, width: 110 }} progression={0}>À venir</Barre>
      <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: 210 }} />
      <span className="absolute font-mono text-xs font-medium" style={{ left: 216, top: 6 }}>aujourd’hui</span>
    </Cadre>
  )
}
