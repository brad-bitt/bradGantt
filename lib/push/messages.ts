/** Une nouvelle telle que la rend `claim_pending_pushes()`. */
export interface PendingPush {
  kind: string
  payload: Record<string, unknown>
  project_id: string
  created_at: string
  actor_name: string | null
}

/** Ce qu'affiche le téléphone, et où mène le toucher. */
export interface PushMessage {
  title: string
  body: string
  /** Chemin dans l'application, jamais une adresse complète. */
  url: string
  /** Une notification ne remplace que la précédente de la même étiquette. */
  tag: string
  timestamp: number
}

const ROLE: Record<string, string> = { editor: 'éditeur', viewer: 'lecteur', owner: 'propriétaire' }

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

/**
 * La phrase d'une nouvelle. `null` pour un type inconnu : une notification muette ne sert à rien,
 * mieux vaut ne rien envoyer.
 */
export function buildPushMessage(n: PendingPush): PushMessage | null {
  const who = str(n.actor_name) ?? "Quelqu'un"
  const project = str(n.payload.project_name) ?? 'BradGantt'
  const base = `/projects/${n.project_id}`
  const timestamp = Date.parse(n.created_at) || Date.now()

  switch (n.kind) {
    case 'task_assigned': {
      const title = str(n.payload.title) ?? 'une tâche'
      const what = n.payload.type === 'milestone' ? 'le jalon' : n.payload.type === 'group' ? 'le groupe' : 'la tâche'
      return { title: project, body: `${who} t'a confié ${what} « ${title} »`, url: base, tag: `${n.project_id}:gantt`, timestamp }
    }
    case 'ticket_assigned': {
      const title = str(n.payload.title) ?? 'un ticket'
      const num = typeof n.payload.number === 'number' ? `#${n.payload.number} ` : ''
      return { title: project, body: `${who} t'a confié le ticket ${num}« ${title} »`, url: `${base}/tickets`, tag: `${n.project_id}:tickets`, timestamp }
    }
    case 'member_joined': {
      const role = ROLE[String(n.payload.role)] ?? 'membre'
      return { title: project, body: `${who} a rejoint le projet (${role})`, url: `${base}/membres`, tag: `${n.project_id}:membres`, timestamp }
    }
    case 'member_added': {
      const role = ROLE[String(n.payload.role)] ?? 'membre'
      return { title: project, body: `${who} t'a ajouté au projet (${role})`, url: base, tag: `${n.project_id}:membres`, timestamp }
    }
    // Les rappels du matin (`claim_due_reminders`) : pas d'auteur, c'est l'agenda qui parle.
    case 'debut': {
      const title = str(n.payload.title) ?? 'Une tâche'
      return { title: project, body: `Demain, tu commences « ${title} »`, url: base, tag: `${n.project_id}:rappel`, timestamp }
    }
    case 'fin': {
      const title = str(n.payload.title) ?? 'Une tâche'
      return { title: project, body: `« ${title} » doit être finie aujourd'hui`, url: base, tag: `${n.project_id}:rappel`, timestamp }
    }
    case 'jalon': {
      const title = str(n.payload.title) ?? 'Un jalon'
      return { title: project, body: `Demain : ${title}`, url: base, tag: `${n.project_id}:rappel`, timestamp }
    }
    case 'jour_j': {
      const jours = Number(n.payload.jours)
      const body = jours === 1 ? 'Le jour J, c’est demain' : `Jour J dans ${jours} jours`
      return { title: project, body, url: base, tag: `${n.project_id}:jour-j`, timestamp }
    }
    default:
      return null
  }
}
