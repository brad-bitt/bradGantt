import type { Astuce } from './store'

/** Ce que l'on compte sur la frise pour savoir quelle astuce dire. */
export interface Releve {
  liens: number
  jalons: number
  groupes: number
  retards: number
  conflits: number
}

export const ASTUCES = {
  retard: {
    id: 'retard',
    titre: 'Une barre rouge ?',
    texte: 'Elle devait être finie avant aujourd’hui et n’est pas à 100 %. Mets son avancement à jour, ou repousse sa fin : les suivantes suivront.',
  },
  conflit: {
    id: 'conflit',
    titre: 'Une flèche rouge',
    texte: 'Cette tâche commence avant la fin de celle qu’elle attend. Décale-la, ou retire le lien si les deux peuvent se chevaucher.',
  },
  lien: {
    id: 'lien',
    titre: 'Te voilà relié',
    texte: 'Désormais, si la première prend du retard, la seconde est poussée d’autant. Clique la flèche pour la retirer.',
  },
  jalon: {
    id: 'jalon',
    titre: 'Un jalon, c’est un rendez-vous',
    texte: 'Relie-lui les tâches qui doivent être finies avant : un retard qui le menace se verra tout de suite.',
  },
  groupe: {
    id: 'groupe',
    titre: 'Un groupe se remplit tout seul',
    texte: 'Ajoute des tâches dedans (le « + » de sa ligne) : il s’étire de la première à la dernière et en suit l’avancement.',
  },
} satisfies Record<string, Astuce>

/**
 * L'astuce à dire entre deux relevés de la frise. Au chargement (`avant` nul), seuls le retard et
 * les flèches impossibles comptent : ce qui existait déjà n'est pas un geste qu'on vient de faire.
 * Ensuite, la première ligne d'un type qui apparaît.
 */
export function astuceAMontrer(avant: Releve | null, apres: Releve): Astuce | null {
  if (!avant) {
    if (apres.retards > 0) return ASTUCES.retard
    if (apres.conflits > 0) return ASTUCES.conflit
    return null
  }
  if (apres.conflits > avant.conflits) return ASTUCES.conflit
  if (apres.liens > avant.liens) return ASTUCES.lien
  if (apres.jalons > avant.jalons) return ASTUCES.jalon
  if (apres.groupes > avant.groupes) return ASTUCES.groupe
  return null
}
