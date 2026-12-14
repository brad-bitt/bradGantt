'use client'
import { useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { toast } from '@/lib/toast/store'
import { ROLE_BADGE, ROLE_LABELS } from '@/lib/projects/roles'
import type { Member } from '@/lib/gantt/types'
import type { InviteRole } from '@/lib/invitations/types'
import { changeMemberRole, removeMember } from '@/app/(app)/(projet)/projects/[id]/members-actions'
import { confirmer } from '@/lib/confirm/store'
import { effacer, retablir } from '@/lib/anim/mouvement'

export function MemberRow({ member, projectId, isOwner }: { member: Member; projectId: string; isOwner: boolean }) {
  const ligne = useRef<HTMLLIElement>(null)
  const router = useRouter()
  const [pending, start] = useTransition()
  // La ligne `owner` est intouchable : pas de transfert de propriété dans cette version, et la
  // RLS refuserait de toute façon l'écriture.
  const editable = isOwner && member.role !== 'owner'

  function setRole(role: InviteRole) {
    start(async () => {
      const res = await changeMemberRole(projectId, member.userId, role)
      if (res.error) toast.error(res.error)
      else router.refresh()
    })
  }
  async function remove() {
    if (!(await confirmer(`Retirer ${member.displayName} du projet ?`, { confirmLabel: 'Retirer', detail: 'Tu pourras l\'inviter de nouveau.' }))) return
    // La ligne s'efface pendant que le serveur retire le membre ; un refus la rend.
    const effacement = effacer(ligne.current)
    start(async () => {
      const res = await removeMember(projectId, member.userId)
      await effacement
      if (res.error) {
        retablir(ligne.current)
        toast.error(res.error)
      } else router.refresh()
    })
  }

  return (
    <li ref={ligne} data-member-row={member.userId} className="anim-carte flex items-center gap-3 py-2">
      <Avatar name={member.displayName} color={member.color} src={member.avatarUrl} size="sm" />
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{member.displayName}</p>
        <p className="text-xs truncate">{member.email}</p>
      </div>
      {editable ? (
        // Le sélecteur DIT le rôle : un badge à côté répétait la même information.
        <>
          <Select aria-label={`Rôle de ${member.displayName}`} value={member.role} disabled={pending} onChange={(e) => setRole(e.target.value as InviteRole)}
            options={[{ value: 'editor', label: ROLE_LABELS.editor }, { value: 'viewer', label: ROLE_LABELS.viewer }]} className="py-1 text-sm" />
          <Button size="sm" variant="danger-quiet" onClick={remove} disabled={pending}>Retirer</Button>
        </>
      ) : (
        <Badge color={ROLE_BADGE[member.role]}>{ROLE_LABELS[member.role]}</Badge>
      )}
    </li>
  )
}
