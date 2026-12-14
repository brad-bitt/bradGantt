import { describe, expect, it } from 'vitest'
import { calendrierIcs } from '@/lib/gantt/ics'
import { makeTask } from './fixtures'

describe('calendrierIcs', () => {
  const ics = calendrierIcs({
    projectId: 'p1',
    projectName: 'Mariage, enfin',
    stamp: '20261215T080000Z',
    jourJ: '2027-06-12',
    tasks: [
      makeTask({ id: 't1', title: 'Traiteur', startDate: '2027-03-01', endDate: '2027-03-05', notes: 'Devis; à signer' }),
      makeTask({ id: 'g', type: 'group', title: 'Groupe' }),
      makeTask({ id: 'm', type: 'milestone', title: 'Faire-part', startDate: '2027-04-01', endDate: '2027-04-01' }),
    ],
  })

  it('une journée entière par tâche, fin exclusive', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20270301\r\nDTEND;VALUE=DATE:20270306')
    expect(ics).toContain('SUMMARY:◆ Faire-part')
    expect(ics).not.toContain('SUMMARY:Groupe')
  })
  it('échappe la ponctuation réservée et ajoute le jour J', () => {
    expect(ics).toContain('X-WR-CALNAME:Mariage\\, enfin')
    expect(ics).toContain('Devis\\; à signer')
    expect(ics).toContain('SUMMARY:Jour J · Mariage\\, enfin')
  })
  it('respecte la forme de la norme', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true)
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3)
  })
})
