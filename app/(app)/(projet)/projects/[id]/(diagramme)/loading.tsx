import { Chargement } from '@/components/layout/Chargement'

/**
 * Le diagramme arrive : l'en-tête du projet est déjà là (le layout, au-dessus de cette limite),
 * le signe se trace à la place de la frise. Limité au diagramme par ce groupe de routes : les
 * pages Tickets et Membres refusent encore par un vrai 404, qu'une page en flux ne peut plus
 * renvoyer une fois commencée.
 */
export default function ChargementDiagramme() {
  return <Chargement message="Ouverture du diagramme…" />
}
