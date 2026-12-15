'use client'
import { useEffect, useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { toast } from '@/lib/toast/store'
import { confirmer } from '@/lib/confirm/store'
import { creerLienInvitation, supprimerLienInvitation } from '@/app/(app)/(projet)/projects/[id]/members-actions'
import type { InviteRole } from '@/lib/invitations/types'

const ROLES = [{ value: 'editor', label: 'Éditeur : peut modifier' }, { value: 'viewer', label: 'Lecteur : peut consulter' }]

export interface LienInvitationProps {
  projectId: string
  projectName: string
  lien: { token: string; role: InviteRole } | null
  /** La base n'a pas encore la table des liens (migration pas passée). */
  indisponible?: boolean
}

/**
 * Inviter par lien : un lien à envoyer sur une messagerie, valable pour plusieurs personnes.
 * Qui l'ouvre se connecte (ou crée son compte), voit le projet et le rôle, puis rejoint. Le
 * propriétaire en règle le rôle (le lien déjà envoyé suit), en tire un nouveau (l'ancien cesse
 * de marcher) ou le coupe. Tout se fait côté base ; l'adresse se compose ici, avec l'origine où
 * l'on est, pour qu'un lien copié en préproduction ne mène pas en production.
 */
export function LienInvitation({ projectId, projectName, lien, indisponible }: LienInvitationProps) {
  const router = useRouter()
  const titreId = useId()
  const [role, setRole] = useState<InviteRole>(lien?.role ?? 'editor')
  const [enCours, start] = useTransition()
  const [copie, setCopie] = useState(false)
  const [origine, setOrigine] = useState('')
  const [peutPartager, setPeutPartager] = useState(false)

  // L'origine et le partage natif ne se lisent qu'au navigateur : après le montage, pour que le
  // rendu serveur et le premier rendu client disent la même chose.
  useEffect(() => {
    setOrigine(window.location.origin)
    setPeutPartager(typeof navigator.share === 'function')
  }, [])
  useEffect(() => { if (lien) setRole(lien.role) }, [lien])

  const url = lien ? `${origine}/rejoindre/${lien.token}` : ''

  function enregistrer(nouveauRole: InviteRole, nouveau: boolean, message: string) {
    start(async () => {
      const res = await creerLienInvitation(projectId, nouveauRole, nouveau)
      if (res.error) { toast.error(res.error); return }
      toast.success(message)
      router.refresh()
    })
  }

  async function copier() {
    try {
      await navigator.clipboard.writeText(url)
      setCopie(true)
      setTimeout(() => setCopie(false), 2000)
    } catch {
      toast.error('Copie impossible : sélectionne le lien et copie-le à la main.')
    }
  }

  async function partager() {
    try {
      await navigator.share({ title: projectName, text: `Rejoins « ${projectName} » sur BradGantt`, url })
    } catch (e) {
      // Fermer la feuille de partage n'est pas une erreur.
      if ((e as Error)?.name !== 'AbortError') toast.error('Partage impossible : copie le lien.')
    }
  }

  async function renouveler() {
    const ok = await confirmer('Créer un nouveau lien ?', {
      confirmLabel: 'Nouveau lien',
      ton: 'neutre',
      detail: 'L’ancien lien ne marchera plus. Les personnes déjà entrées restent membres.',
    })
    if (ok) enregistrer(role, true, 'Nouveau lien créé')
  }

  async function desactiver() {
    const ok = await confirmer('Désactiver le lien d’invitation ?', {
      confirmLabel: 'Désactiver',
      detail: 'Plus personne ne pourra rejoindre par ce lien. Les personnes déjà entrées restent membres.',
    })
    if (!ok) return
    start(async () => {
      const res = await supprimerLienInvitation(projectId)
      if (res.error) { toast.error(res.error); return }
      toast.success('Lien désactivé')
      router.refresh()
    })
  }

  return (
    <section aria-labelledby={titreId} data-testid="lien-invitation" className="space-y-3 border-t border-line pt-4">
      <h3 id={titreId} className="text-lg">Inviter par lien</h3>
      <p className="text-sm text-ink-soft">
        Un lien à envoyer sur WhatsApp, par SMS ou par mail, à autant de personnes que tu veux. Elles se connectent (un email suffit), puis rejoignent le projet.
      </p>

      {indisponible ? (
        <p className="rounded-control border border-line bg-paper p-3 text-sm">Le lien d’invitation n’est pas encore activé : une mise à jour de la base est à passer.</p>
      ) : !lien ? (
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto]">
          <Select label="Rôle donné par le lien" value={role} onChange={(e) => setRole(e.target.value as InviteRole)} options={ROLES} />
          <Button variant="secondary" disabled={enCours} onClick={() => enregistrer(role, false, 'Lien créé')}>Créer un lien</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Lien d’invitation</span>
            <input
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              data-testid="lien-invitation-url"
              className="h-10 w-full truncate rounded-control border border-line bg-paper px-3 font-mono text-xs focus-ring"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={copier} disabled={!origine} aria-live="polite">{copie ? 'Lien copié' : 'Copier le lien'}</Button>
            {peutPartager && <Button variant="secondary" onClick={partager}>Partager…</Button>}
          </div>
          <Select
            label="Rôle donné par le lien"
            value={role}
            disabled={enCours}
            onChange={(e) => {
              const r = e.target.value as InviteRole
              setRole(r)
              enregistrer(r, false, r === 'editor' ? 'Le lien fait désormais entrer en éditeur' : 'Le lien fait désormais entrer en lecteur')
            }}
            options={ROLES}
          />
          <p className="text-sm text-ink-soft">
            Toute personne qui a ce lien peut rejoindre le projet {role === 'editor' ? 'et le modifier' : 'en lecture'}. Ne le publie pas ; désactive-le quand l’équipe est au complet.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="quiet" size="sm" disabled={enCours} onClick={renouveler}>Nouveau lien</Button>
            <Button variant="danger-quiet" size="sm" disabled={enCours} onClick={desactiver}>Désactiver le lien</Button>
          </div>
        </div>
      )}
    </section>
  )
}
