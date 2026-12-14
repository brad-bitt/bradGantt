import { buildPushMessage, type PendingPush } from '@/lib/push/messages'

const base: PendingPush = {
  kind: 'task_assigned',
  payload: { project_name: 'Refonte du site', title: 'Maquette', type: 'task' },
  project_id: 'p1',
  created_at: '2026-12-14T10:00:00Z',
  actor_name: 'Bob',
}

describe('buildPushMessage', () => {
  it('une tâche confiée : le projet en titre, qui et quoi dans la phrase, le Gantt au toucher', () => {
    expect(buildPushMessage(base)).toEqual({
      title: 'Refonte du site',
      body: 'Bob t\'a confié la tâche « Maquette »',
      url: '/projects/p1',
      tag: 'p1:gantt',
      timestamp: Date.parse('2026-12-14T10:00:00Z'),
    })
  })

  it('nomme un jalon et un groupe pour ce qu’ils sont', () => {
    expect(buildPushMessage({ ...base, payload: { ...base.payload, type: 'milestone' } })?.body).toContain('le jalon')
    expect(buildPushMessage({ ...base, payload: { ...base.payload, type: 'group' } })?.body).toContain('le groupe')
  })

  it('un ticket confié porte son numéro et mène aux tickets', () => {
    const m = buildPushMessage({ ...base, kind: 'ticket_assigned', payload: { project_name: 'X', number: 12, title: 'Menu cassé' } })
    expect(m?.body).toBe('Bob t\'a confié le ticket #12 « Menu cassé »')
    expect(m?.url).toBe('/projects/p1/tickets')
  })

  it('une adhésion dit le rôle en français', () => {
    expect(buildPushMessage({ ...base, kind: 'member_joined', payload: { project_name: 'X', role: 'editor' } })?.body).toBe('Bob a rejoint le projet (éditeur)')
    expect(buildPushMessage({ ...base, kind: 'member_added', payload: { project_name: 'X', role: 'viewer' } })?.body).toBe('Bob t\'a ajouté au projet (lecteur)')
  })

  it('sans nom d’acteur ni de projet, reste lisible', () => {
    const m = buildPushMessage({ ...base, actor_name: null, payload: { title: 'A' } })
    expect(m?.title).toBe('BradGantt')
    expect(m?.body.startsWith('Quelqu\'un')).toBe(true)
  })

  it('un type inconnu ne donne pas de notification muette', () => {
    expect(buildPushMessage({ ...base, kind: 'autre' })).toBeNull()
  })
})
