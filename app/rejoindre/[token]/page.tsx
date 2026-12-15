import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { Mark } from '@/components/layout/Logo'
import { ROLE_LABELS } from '@/lib/projects/roles'
import { rejoindreParLien } from '../actions'
import { BoutonRejoindre } from './BoutonRejoindre'

// Le jeton est le secret : la page ne s'indexe pas (elle exige déjà d'être connecté).
export const metadata: Metadata = { title: 'Rejoindre un projet', robots: { index: false, follow: false } }

const RANG = { owner: 3, editor: 2, viewer: 1 } as const

/**
 * Le lien d'invitation, ouvert. Contrairement au lien d'une invitation par email, l'ouvrir ne
 * fait rien encore : la page dit quel projet, qui invite et pour quel rôle, puis on rejoint d'un
 * geste — un lien qui circule sur une messagerie se touche parfois par erreur. Un anonyme
 * n'arrive jamais ici : le middleware le renvoie au login avec ce lien en `next`.
 */
export default async function RejoindrePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ erreur?: string }> }) {
  const { token } = await params
  const { erreur } = await searchParams
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('apercu_lien_invitation', { p_token: token })
  const lien = data?.[0]

  if (error || !lien) {
    return (
      <Carte>
        <h1 className="text-3xl">Invitation</h1>
        {/* Désactivé, remplacé ou inventé : le même message, pour ne rien dire d'un jeton. */}
        <p className="font-medium">Ce lien d’invitation ne marche plus.</p>
        <p className="text-ink-soft">Il a peut-être été désactivé ou remplacé. Demande un nouveau lien à la personne qui te l’a envoyé.</p>
        <Link href="/projects" className="inline-flex h-10 items-center rounded-control bg-ink px-4 font-medium text-paper focus-ring">Aller à mes projets</Link>
      </Carte>
    )
  }

  // Déjà membre avec au moins ce rôle : rien à rejoindre, on ouvre le projet.
  if (lien.mon_role && RANG[lien.mon_role] >= RANG[lien.role]) redirect(`/projects/${lien.project_id}`)

  return (
    <Carte>
      <Mark size={40} />
      <div className="space-y-1">
        <p className="text-sm text-ink-soft">{lien.invite_par} t’invite sur</p>
        <h1 className="text-3xl [overflow-wrap:anywhere]">{lien.project_name}</h1>
      </div>
      <p>
        {lien.role === 'editor'
          ? 'Tu pourras modifier le planning avec l’équipe : chacun voit les changements des autres en direct.'
          : 'Tu pourras consulter le planning, sans le modifier.'}
      </p>
      <p className="text-sm text-ink-soft">
        Rôle : <span className="font-medium text-ink">{ROLE_LABELS[lien.role]}</span>
        {lien.mon_role && ` (tu es déjà ${ROLE_LABELS[lien.mon_role].toLowerCase()} de ce projet)`}
      </p>
      {erreur && <p role="alert" className="rounded-control border border-danger/40 bg-danger/8 p-3 text-sm font-medium text-danger">Impossible de rejoindre pour l’instant. Réessaie.</p>}
      <form action={rejoindreParLien.bind(null, token)} className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <Link href="/projects" className="inline-flex h-10 items-center justify-center rounded-control px-4 font-medium text-ink-soft hover:text-ink focus-ring">Pas maintenant</Link>
        <BoutonRejoindre />
      </form>
    </Carte>
  )
}

function Carte({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md space-y-5 rounded-dialog border border-line bg-surface p-8">{children}</div>
    </main>
  )
}
