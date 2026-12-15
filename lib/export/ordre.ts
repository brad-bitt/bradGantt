import type { Dependency, Task } from '@/lib/gantt/types'

/**
 * L'ordre dans lequel un export se lit : les tâches hors groupe d'abord, puis chaque groupe à la
 * suite (dans l'ordre de la frise). Chaque tâche ou jalon y reçoit un numéro, qui sert à dire
 * « dépend de #3 » sans identifiant. Partagé par le texte pour un avis, le tableur et la
 * présentation : un même projet porte les mêmes numéros partout.
 */
export interface OrdreDeLecture {
  /** Tâches et jalons, numérotés de 1 à n dans cet ordre. */
  ordre: Task[]
  numero: Map<string, number>
  /** Le chemin du groupe d'une tâche (« Logistique › Scène »), vide hors groupe. */
  groupe: Map<string, string>
  /** Groupes, dans l'ordre, avec leur chemin et leurs tâches directes. */
  groupes: { tache: Task; chemin: string; dedans: Task[] }[]
  horsGroupe: Task[]
  /** Les tâches dont dépend chacune, par identifiant. */
  avant: Map<string, string[]>
}

export function ordreDeLecture(tasks: Task[], dependencies: Dependency[]): OrdreDeLecture {
  const parId = new Map(tasks.map((t) => [t.id, t]))
  const enfants = new Map<string | null, Task[]>()
  for (const t of tasks) {
    // Un parent disparu : la tâche remonte au premier niveau plutôt que de se perdre.
    const parent = t.parentId && parId.has(t.parentId) ? t.parentId : null
    enfants.set(parent, [...(enfants.get(parent) ?? []), t])
  }
  for (const liste of enfants.values()) liste.sort((a, b) => a.sortOrder - b.sortOrder)
  const simples = (parent: string | null) => (enfants.get(parent) ?? []).filter((t) => t.type !== 'group')
  const sousGroupes = (parent: string | null) => (enfants.get(parent) ?? []).filter((t) => t.type === 'group')

  const horsGroupe = simples(null)
  const ordre: Task[] = [...horsGroupe]
  const groupe = new Map<string, string>()
  const groupes: OrdreDeLecture['groupes'] = []
  const parcourir = (parent: string | null, chemin: string[]) => {
    for (const g of sousGroupes(parent)) {
      const nom = [...chemin, g.title]
      const dedans = simples(g.id)
      groupes.push({ tache: g, chemin: nom.join(' › '), dedans })
      for (const t of dedans) groupe.set(t.id, nom.join(' › '))
      ordre.push(...dedans)
      parcourir(g.id, nom)
    }
  }
  parcourir(null, [])

  const avant = new Map<string, string[]>()
  for (const d of dependencies) {
    if (!parId.has(d.fromTaskId) || !parId.has(d.toTaskId)) continue
    avant.set(d.toTaskId, [...(avant.get(d.toTaskId) ?? []), d.fromTaskId])
  }
  return { ordre, numero: new Map(ordre.map((t, i) => [t.id, i + 1])), groupe, groupes, horsGroupe, avant }
}
