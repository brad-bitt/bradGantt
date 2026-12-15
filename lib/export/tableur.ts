import { durationDays } from '@/lib/gantt/dates'
import { isLate } from '@/lib/gantt/summary'
import type { Dependency, Member, Task } from '@/lib/gantt/types'
import { ordreDeLecture } from './ordre'

/**
 * Le projet en tableur : un CSV qu'Excel, Numbers et Google Sheets ouvrent d'un double-clic.
 * À la française, parce qu'Excel en français lit ainsi : point-virgule entre les colonnes, dates
 * JJ/MM/AAAA, et une marque d'ordre d'octets en tête — sans elle, Excel lit « Ã© » pour « é ».
 */
export interface EntreeTableur {
  tasks: Task[]
  dependencies: Dependency[]
  members: Member[]
  today: string
}

const COLONNES = ['N°', 'Groupe', 'Tâche', 'Type', 'Début', 'Fin', 'Durée (jours)', 'Avancement (%)', 'Statut', 'Responsable', 'Dépend de', 'Date à confirmer']

/** Une date ISO en JJ/MM/AAAA. */
export const dateFr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

function champ(v: string | number): string {
  const s = String(v)
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function statutDe(t: Task, today: string): string {
  if (t.type === 'milestone') return t.startDate < today ? 'passé' : 'à venir'
  if (t.progress >= 100) return 'terminée'
  if (isLate(t, today)) return 'en retard'
  if (t.startDate > today) return 'à venir'
  return 'en cours'
}

export function csvDuProjet({ tasks, dependencies, members, today }: EntreeTableur): string {
  const { ordre, numero, groupe, avant } = ordreDeLecture(tasks, dependencies)
  const nom = (id: string | null) => (id ? members.find((m) => m.userId === id)?.displayName ?? '' : '')
  const lignes = ordre.map((t) => {
    const jalon = t.type === 'milestone'
    return [
      numero.get(t.id)!,
      groupe.get(t.id) ?? '',
      t.title,
      jalon ? 'Jalon' : 'Tâche',
      dateFr(t.startDate),
      jalon ? dateFr(t.startDate) : dateFr(t.endDate),
      jalon ? 0 : durationDays(t.startDate, t.endDate),
      jalon ? '' : t.progress,
      statutDe(t, today),
      nom(t.assigneeId),
      (avant.get(t.id) ?? []).map((id) => numero.get(id)).filter(Boolean).join(', '),
      t.aConfirmer ? 'oui' : '',
    ].map(champ).join(';')
  })
  return '﻿' + [COLONNES.join(';'), ...lignes].join('\r\n') + '\r\n'
}
