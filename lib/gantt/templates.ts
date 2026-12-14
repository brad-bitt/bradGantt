import type { TaskType } from './types'
import { addDays, daysBetween } from './dates'

/**
 * Un élément de modèle : une tâche, un jalon ou un groupe, daté EN JOURS depuis le jour où le
 * modèle est appliqué. `parent` et `after` désignent d'autres éléments du même modèle par leur
 * clé — jamais par un identifiant de base, qui n'existe pas encore.
 */
export interface TemplateItem {
  key: string
  title: string
  type: TaskType
  /** Clé du groupe qui contient cet élément. Interdit sur un groupe. */
  parent?: string
  /** Premier jour, en jours après aujourd'hui (0 = aujourd'hui). Ignoré pour un groupe. */
  start: number
  /** Nombre de jours, 1 au minimum. Forcé à 1 pour un jalon, ignoré pour un groupe. */
  days: number
  color: string
  /** Clés des éléments dont celui-ci dépend (flèche fin → début). */
  after?: string[]
}

export interface ProjectTemplate {
  id: string
  name: string
  description: string
  items: TemplateItem[]
}

/** Un élément daté, prêt à être créé. Les clés y sont conservées pour résoudre parent et liens. */
export interface PlannedItem {
  key: string
  title: string
  type: TaskType
  parent: string | null
  startDate: string
  endDate: string
  color: string
  after: string[]
}

// Couleurs du registre DONNÉES (lib/gantt/palette.ts), jamais le jaune.
const BLUE = '#5B9DFF'
const TANGERINE = '#FF8A3D'
const ROSE = '#FF6FA3'
const EMERALD = '#3ECF8E'
const VIOLET = '#A78BFA'
const CYAN = '#34D3E0'
const LIME = '#B4E45C'
const OCHRE = '#E9B44C'

/**
 * Les trois modèles proposés sur un projet vide. Ils sont volontairement COURTS — de six à neuf
 * lignes — : un modèle est un point de départ qu'on retaille, pas un plan qu'on subit. Chacun
 * montre les trois objets du produit (groupe, tâche, jalon) et au moins une chaîne de
 * dépendances, pour que le diagramme obtenu ressemble à un vrai et apprenne les gestes.
 */
export const TEMPLATES: ProjectTemplate[] = [
  {
    id: 'lancement',
    name: 'Lancement produit',
    description: 'Cadrage, conception, développement, recette, puis le jour J.',
    items: [
      { key: 'g-prep', title: 'Préparation', type: 'group', start: 0, days: 0, color: BLUE },
      { key: 'cadrage', title: 'Cadrage', type: 'task', parent: 'g-prep', start: 0, days: 5, color: BLUE },
      { key: 'conception', title: 'Conception', type: 'task', parent: 'g-prep', start: 5, days: 7, color: CYAN, after: ['cadrage'] },
      { key: 'g-real', title: 'Réalisation', type: 'group', start: 0, days: 0, color: TANGERINE },
      { key: 'dev', title: 'Développement', type: 'task', parent: 'g-real', start: 12, days: 15, color: TANGERINE, after: ['conception'] },
      { key: 'recette', title: 'Recette', type: 'task', parent: 'g-real', start: 27, days: 5, color: ROSE, after: ['dev'] },
      { key: 'lancement', title: 'Lancement', type: 'milestone', start: 33, days: 1, color: EMERALD, after: ['recette'] },
    ],
  },
  {
    id: 'sprint',
    name: 'Sprint de deux semaines',
    description: 'Planification, dix jours de travail, démo et rétrospective.',
    items: [
      { key: 'planif', title: 'Planification', type: 'task', start: 0, days: 1, color: VIOLET },
      { key: 'g-dev', title: 'Développement', type: 'group', start: 0, days: 0, color: BLUE },
      { key: 'lot1', title: 'Lot 1', type: 'task', parent: 'g-dev', start: 1, days: 5, color: BLUE, after: ['planif'] },
      { key: 'lot2', title: 'Lot 2', type: 'task', parent: 'g-dev', start: 4, days: 5, color: CYAN },
      { key: 'tests', title: 'Tests et corrections', type: 'task', start: 9, days: 3, color: OCHRE, after: ['lot1', 'lot2'] },
      { key: 'demo', title: 'Démo', type: 'milestone', start: 12, days: 1, color: EMERALD, after: ['tests'] },
      { key: 'retro', title: 'Rétrospective', type: 'task', start: 13, days: 1, color: LIME, after: ['demo'] },
    ],
  },
  {
    id: 'evenement',
    name: 'Événement',
    description: 'Lieu, communication, logistique, et le jour J en jalon.',
    items: [
      { key: 'g-orga', title: 'Organisation', type: 'group', start: 0, days: 0, color: ROSE },
      { key: 'lieu', title: 'Réserver le lieu', type: 'task', parent: 'g-orga', start: 0, days: 4, color: ROSE },
      { key: 'programme', title: 'Programme et intervenants', type: 'task', parent: 'g-orga', start: 4, days: 10, color: VIOLET, after: ['lieu'] },
      { key: 'g-com', title: 'Communication', type: 'group', start: 0, days: 0, color: TANGERINE },
      { key: 'invitations', title: 'Invitations', type: 'task', parent: 'g-com', start: 8, days: 6, color: TANGERINE, after: ['lieu'] },
      { key: 'relances', title: 'Relances', type: 'task', parent: 'g-com', start: 18, days: 4, color: OCHRE, after: ['invitations'] },
      { key: 'logistique', title: 'Logistique', type: 'task', start: 16, days: 8, color: CYAN, after: ['programme'] },
      { key: 'jourj', title: 'Jour J', type: 'milestone', start: 25, days: 1, color: EMERALD, after: ['relances', 'logistique'] },
    ],
  },
]

/**
 * Les modèles de la vie perso : on y prépare un jour J (un déménagement, un mariage, un départ).
 * Ils se posent donc volontiers À REBOURS, depuis la date de l'événement (`instantiateBackward`).
 */
export const TEMPLATES_PERSO: ProjectTemplate[] = [
  {
    id: 'demenagement',
    name: 'Déménagement',
    description: 'Préavis, cartons, démarches, et le jour du camion.',
    items: [
      { key: 'g-avant', title: 'Préparer', type: 'group', start: 0, days: 0, color: BLUE },
      { key: 'preavis', title: 'Donner le préavis', type: 'task', parent: 'g-avant', start: 0, days: 2, color: BLUE },
      { key: 'demenageur', title: 'Réserver camion ou déménageurs', type: 'task', parent: 'g-avant', start: 2, days: 5, color: CYAN, after: ['preavis'] },
      { key: 'tri', title: 'Trier et donner', type: 'task', parent: 'g-avant', start: 7, days: 10, color: LIME },
      { key: 'g-admin', title: 'Démarches', type: 'group', start: 0, days: 0, color: VIOLET },
      { key: 'adresse', title: 'Changer d’adresse (poste, banque, impôts)', type: 'task', parent: 'g-admin', start: 14, days: 7, color: VIOLET },
      { key: 'energie', title: 'Électricité, internet, assurance', type: 'task', parent: 'g-admin', start: 14, days: 5, color: OCHRE },
      { key: 'cartons', title: 'Faire les cartons', type: 'task', start: 17, days: 10, color: TANGERINE, after: ['tri'] },
      { key: 'jour', title: 'Jour du déménagement', type: 'milestone', start: 28, days: 1, color: EMERALD, after: ['demenageur', 'cartons'] },
      { key: 'etat', title: 'État des lieux de sortie', type: 'task', start: 29, days: 1, color: ROSE, after: ['jour'] },
    ],
  },
  {
    id: 'travaux',
    name: 'Travaux',
    description: 'Devis, commande, chantier pièce par pièce, réception.',
    items: [
      { key: 'devis', title: 'Demander trois devis', type: 'task', start: 0, days: 10, color: BLUE },
      { key: 'choix', title: 'Choisir l’artisan', type: 'milestone', start: 10, days: 1, color: EMERALD, after: ['devis'] },
      { key: 'commande', title: 'Commander les matériaux', type: 'task', start: 11, days: 7, color: OCHRE, after: ['choix'] },
      { key: 'g-chantier', title: 'Chantier', type: 'group', start: 0, days: 0, color: TANGERINE },
      { key: 'demolition', title: 'Démolition', type: 'task', parent: 'g-chantier', start: 18, days: 3, color: ROSE, after: ['commande'] },
      { key: 'gros', title: 'Gros œuvre', type: 'task', parent: 'g-chantier', start: 21, days: 8, color: TANGERINE, after: ['demolition'] },
      { key: 'finitions', title: 'Peinture et finitions', type: 'task', parent: 'g-chantier', start: 29, days: 6, color: VIOLET, after: ['gros'] },
      { key: 'reception', title: 'Réception des travaux', type: 'milestone', start: 35, days: 1, color: EMERALD, after: ['finitions'] },
    ],
  },
  {
    id: 'mariage',
    name: 'Mariage',
    description: 'Lieu, prestataires, invités, tenues, jusqu’au grand jour.',
    items: [
      { key: 'budget', title: 'Fixer budget et nombre d’invités', type: 'task', start: 0, days: 7, color: BLUE },
      { key: 'lieu', title: 'Réserver le lieu', type: 'task', start: 7, days: 14, color: ROSE, after: ['budget'] },
      { key: 'g-presta', title: 'Prestataires', type: 'group', start: 0, days: 0, color: VIOLET },
      { key: 'traiteur', title: 'Traiteur', type: 'task', parent: 'g-presta', start: 21, days: 14, color: VIOLET, after: ['lieu'] },
      { key: 'photo', title: 'Photographe et musique', type: 'task', parent: 'g-presta', start: 21, days: 14, color: CYAN, after: ['lieu'] },
      { key: 'g-invites', title: 'Invités', type: 'group', start: 0, days: 0, color: TANGERINE },
      { key: 'fairepart', title: 'Envoyer les faire-part', type: 'task', parent: 'g-invites', start: 35, days: 7, color: TANGERINE, after: ['lieu'] },
      { key: 'reponses', title: 'Recueillir les réponses', type: 'task', parent: 'g-invites', start: 42, days: 21, color: OCHRE, after: ['fairepart'] },
      { key: 'tenues', title: 'Tenues et essayages', type: 'task', start: 30, days: 40, color: LIME },
      { key: 'plan', title: 'Plan de table', type: 'task', start: 63, days: 7, color: BLUE, after: ['reponses'] },
      { key: 'jourj', title: 'Le grand jour', type: 'milestone', start: 72, days: 1, color: EMERALD, after: ['traiteur', 'photo', 'plan', 'tenues'] },
    ],
  },
  {
    id: 'voyage',
    name: 'Voyage',
    description: 'Papiers, billets, logements, valise, départ.',
    items: [
      { key: 'papiers', title: 'Passeport, visas, vaccins', type: 'task', start: 0, days: 21, color: ROSE },
      { key: 'billets', title: 'Réserver les billets', type: 'task', start: 0, days: 5, color: BLUE },
      { key: 'g-sur-place', title: 'Sur place', type: 'group', start: 0, days: 0, color: CYAN },
      { key: 'logements', title: 'Réserver les logements', type: 'task', parent: 'g-sur-place', start: 5, days: 10, color: CYAN, after: ['billets'] },
      { key: 'itineraire', title: 'Tracer l’itinéraire', type: 'task', parent: 'g-sur-place', start: 5, days: 14, color: VIOLET, after: ['billets'] },
      { key: 'assurance', title: 'Assurance et carte bancaire', type: 'task', start: 15, days: 3, color: OCHRE },
      { key: 'valise', title: 'Faire la valise', type: 'task', start: 26, days: 2, color: TANGERINE, after: ['papiers', 'logements'] },
      { key: 'depart', title: 'Départ', type: 'milestone', start: 28, days: 1, color: EMERALD, after: ['valise', 'assurance'] },
    ],
  },
  {
    id: 'memoire',
    name: 'Mémoire ou thèse',
    description: 'Sujet, recherches, rédaction par chapitres, relecture, rendu.',
    items: [
      { key: 'sujet', title: 'Valider le sujet', type: 'milestone', start: 0, days: 1, color: EMERALD },
      { key: 'biblio', title: 'Bibliographie', type: 'task', start: 1, days: 14, color: BLUE, after: ['sujet'] },
      { key: 'terrain', title: 'Enquête ou expériences', type: 'task', start: 15, days: 21, color: CYAN, after: ['biblio'] },
      { key: 'g-redaction', title: 'Rédaction', type: 'group', start: 0, days: 0, color: VIOLET },
      { key: 'ch1', title: 'Partie 1', type: 'task', parent: 'g-redaction', start: 36, days: 10, color: VIOLET, after: ['terrain'] },
      { key: 'ch2', title: 'Partie 2', type: 'task', parent: 'g-redaction', start: 46, days: 10, color: VIOLET, after: ['ch1'] },
      { key: 'relecture', title: 'Relecture', type: 'task', start: 56, days: 7, color: OCHRE, after: ['ch2'] },
      { key: 'rendu', title: 'Rendu', type: 'milestone', start: 64, days: 1, color: EMERALD, after: ['relecture'] },
    ],
  },
]

/**
 * Le projet d'exemple : chaque ligne porte le geste qu'elle enseigne. On l'essaie, on le casse,
 * on le supprime — c'est fait pour.
 */
export const EXEMPLE: ProjectTemplate = {
  id: 'exemple',
  name: 'Projet d’exemple',
  description: 'Six lignes qui t’apprennent chacune un geste.',
  items: [
    { key: 'g', title: 'Un groupe range les tâches', type: 'group', start: 0, days: 0, color: VIOLET },
    { key: 'glisse', title: 'Glisse-moi pour me déplacer', type: 'task', parent: 'g', start: 0, days: 3, color: BLUE },
    { key: 'tire', title: 'Tire mon bord droit pour m’allonger', type: 'task', parent: 'g', start: 3, days: 3, color: CYAN, after: ['glisse'] },
    { key: 'double', title: 'Double-clique pour me modifier', type: 'task', start: 2, days: 4, color: TANGERINE },
    { key: 'menu', title: 'Clic droit ou ⋯ pour plus d’actions', type: 'task', start: 6, days: 3, color: ROSE, after: ['tire'] },
    { key: 'jourj', title: 'Le jour J : un jalon', type: 'milestone', start: 10, days: 1, color: EMERALD, after: ['menu', 'double'] },
  ],
}

/** Tous les modèles, pour les retrouver par identifiant. */
export const TOUS_LES_MODELES: ProjectTemplate[] = [...TEMPLATES, ...TEMPLATES_PERSO, EXEMPLE]

export function findTemplate(id: string): ProjectTemplate | undefined {
  return TOUS_LES_MODELES.find((t) => t.id === id)
}

/**
 * Rétroplanning : le même modèle, posé pour que sa DERNIÈRE ligne tombe le jour J. On part de la
 * date qui ne bouge pas et on remonte. Si le jour J est trop proche, le début tombe dans le
 * passé : c'est une information (on est déjà en retard), pas une erreur.
 */
export function instantiateBackward(template: ProjectTemplate, jourJ: string): PlannedItem[] {
  const forward = instantiate(template, jourJ)
  const end = forward.filter((p) => p.type !== 'group').map((p) => p.endDate).sort().at(-1) ?? jourJ
  const shift = -daysBetween(jourJ, end)
  return forward.map((p) => ({ ...p, startDate: addDays(p.startDate, shift), endDate: addDays(p.endDate, shift) }))
}

/**
 * Date les éléments d'un modèle à partir de `today`, dans l'ordre du modèle.
 *
 * Les groupes reçoivent l'empan de leurs enfants : la base exige des dates sur toute ligne, et
 * `computeLayout` recalcule cet empan de toute façon — autant qu'il soit juste dès l'insertion.
 * Un groupe sans enfant tient sur le jour même.
 */
export function instantiate(template: ProjectTemplate, today: string): PlannedItem[] {
  const planned = template.items.map((item): PlannedItem => {
    const days = item.type === 'milestone' ? 1 : Math.max(1, item.days)
    const startDate = addDays(today, item.start)
    return {
      key: item.key,
      title: item.title,
      type: item.type,
      parent: item.type === 'group' ? null : (item.parent ?? null),
      startDate,
      endDate: addDays(startDate, days - 1),
      color: item.color,
      after: item.after ?? [],
    }
  })
  for (const group of planned) {
    if (group.type !== 'group') continue
    const children = planned.filter((p) => p.parent === group.key)
    if (children.length === 0) {
      group.startDate = today
      group.endDate = today
      continue
    }
    group.startDate = children.map((c) => c.startDate).sort()[0]
    group.endDate = children.map((c) => c.endDate).sort().at(-1)!
  }
  return planned
}
