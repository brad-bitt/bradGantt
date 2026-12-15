'use client'
import { useState, type ReactNode } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { SceneAujourdhui, SceneBarre, SceneGroupe, SceneJalon, SceneLien } from './Scenes'

interface Etape {
  titre: string
  scene?: ReactNode
  texte: ReactNode
}

/** Ce qu'on applique pour qu'un Gantt serve vraiment — le dernier écran du guide. */
export const BIEN_S_EN_SERVIR = [
  { titre: 'Pars de la date qui ne bouge pas', texte: 'Pose d’abord le jour J en jalon, puis remonte : qu’est-ce qui doit être fini avant ?' },
  { titre: 'Découpe ce qui dure plus de deux semaines', texte: 'Une tâche courte a une fin claire : le retard se voit tout de suite.' },
  { titre: 'Un jalon par décision ou par rendu', texte: 'Signature, validation, livraison : ce sont les rendez-vous du projet.' },
  { titre: 'Ne relie que ce qui attend vraiment', texte: 'Une flèche dit « ne peut pas commencer avant ». Trop de flèches, et tout bouge pour rien.' },
  { titre: 'Mets l’avancement à jour chaque semaine', texte: 'Même à la louche : c’est lui qui fait passer une tâche en rouge à temps.' },
]

export const ETAPES_GUIDE: Etape[] = [
  {
    titre: 'Une barre, c’est une tâche',
    scene: <SceneBarre />,
    texte: <>Elle commence le premier jour du travail et finit le dernier : <strong>sa longueur, c’est sa durée</strong>. Le trait plein en bas, c’est son avancement. Glisse la barre pour la déplacer, tire son bord droit pour l’allonger.</>,
  },
  {
    titre: 'Un groupe range les tâches',
    scene: <SceneGroupe />,
    texte: <>Le groupe couvre du début de sa première tâche à la fin de sa dernière, tout seul. Son pourcentage est celui de ses tâches, pondéré par leur durée.</>,
  },
  {
    titre: 'Un jalon, c’est une date',
    scene: <SceneJalon />,
    texte: <>Le losange n’a pas de durée : c’est un rendez-vous. Le jour J, une signature, un rendu. Tout le reste s’organise vers lui.</>,
  },
  {
    titre: 'Une flèche veut dire « attend que »',
    scene: <SceneLien />,
    texte: <>B ne peut pas commencer avant la fin de A. Si A prend du retard, <strong>B est poussée d’autant</strong>, et celles qui attendent B aussi. Pour relier, tire la pastille au bout d’une barre jusqu’à une autre.</>,
  },
  {
    titre: 'Le trait noir, c’est aujourd’hui',
    scene: <SceneAujourdhui />,
    texte: <>À gauche, ce qui devrait être fait. Une tâche finie avant aujourd’hui mais pas à 100 % <strong>passe en rouge</strong> : c’est le seul rouge de la frise, avec les flèches impossibles.</>,
  },
  {
    titre: 'Bien s’en servir',
    texte: (
      <ol className="space-y-3">
        {BIEN_S_EN_SERVIR.map((c, i) => (
          <li key={c.titre} className="flex gap-3">
            <span className="font-mono text-sm text-ink-soft">{i + 1}</span>
            <span><span className="font-medium">{c.titre}.</span> <span className="text-ink-soft">{c.texte}</span></span>
          </li>
        ))}
      </ol>
    ),
  },
]

/**
 * « Le Gantt en 1 minute » : ce qu'est un diagramme de Gantt, en cinq images animées, puis comment
 * bien s'en servir. Ouvert depuis le menu « ? » d'un projet, l'écran d'un projet vide et la liste
 * des projets — jamais d'office : une fenêtre qui s'impose à l'arrivée se ferme sans être lue.
 */
export function GuideGantt({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [rang, setRang] = useState(0)
  const etape = ETAPES_GUIDE[rang]
  const dernier = rang === ETAPES_GUIDE.length - 1
  const fermer = () => { onClose(); setRang(0) }

  return (
    <Dialog
      open={open}
      onClose={fermer}
      title="Le Gantt en 1 minute"
      footer={
        <>
          {rang > 0 && <Button variant="secondary" onClick={() => setRang(rang - 1)}>Précédent</Button>}
          <Button onClick={() => (dernier ? fermer() : setRang(rang + 1))}>{dernier ? 'C’est parti' : 'Suivant'}</Button>
        </>
      }
    >
      <div data-testid="guide-gantt" className="space-y-4 pb-2">
        <div className="flex items-center gap-1.5 touch:gap-3.5" aria-label={`Étape ${rang + 1} sur ${ETAPES_GUIDE.length}`}>
          {ETAPES_GUIDE.map((e, i) => (
            <button
              key={e.titre}
              type="button"
              aria-label={`Aller à « ${e.titre} »`}
              aria-current={i === rang ? 'step' : undefined}
              onClick={() => setRang(i)}
              className={cn('zone-tactile h-1.5 rounded-full transition-all [--zone-x:10px] focus-ring', i === rang ? 'w-6 bg-ink' : 'w-1.5 bg-line hover:bg-ink-soft')}
            />
          ))}
        </div>
        {/* `key` : chaque étape rejoue son arrivée et ses animations depuis le début. */}
        <div key={rang} className="anim-astuce space-y-3">
          <h3 className="text-xl">{etape.titre}</h3>
          {etape.scene}
          <div className="text-[15px] leading-relaxed">{etape.texte}</div>
        </div>
      </div>
    </Dialog>
  )
}
