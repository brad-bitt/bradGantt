'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { INVITE_ROLES, type InviteRole } from '@/lib/invitations/types'

const FAIL = 'Modification non enregistrée'

/**
 * Ces trois actions ne vérifient pas les droits : elles écrivent avec le client de
 * l'utilisateur, donc sous RLS, où seul l'owner peut toucher aux memberships et aux
 * invitations. Chacune vise UNE ligne : `count !== 1` rend un refus visible — un `count` null
 * ou nul repartirait sinon en succès silencieux.
 *
 * Revalidation en type `layout` : la pile d'avatars de l'en-tête vit dans le layout du projet,
 * et doit suivre un ajout ou un retrait sans rechargement.
 */
export async function changeMemberRole(projectId: string, userId: string, role: InviteRole): Promise<{ error?: string }> {
  if (!INVITE_ROLES.includes(role)) return { error: 'Rôle invalide' }
  const supabase = await createClient()
  const { error, count } = await supabase.from('memberships').update({ role }, { count: 'exact' }).eq('project_id', projectId).eq('user_id', userId)
  if (error || count !== 1) return { error: FAIL }
  revalidatePath(`/projects/${projectId}`, 'layout')
  return {}
}

export async function removeMember(projectId: string, userId: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error, count } = await supabase.from('memberships').delete({ count: 'exact' }).eq('project_id', projectId).eq('user_id', userId)
  if (error || count !== 1) return { error: FAIL }
  revalidatePath(`/projects/${projectId}`, 'layout')
  return {}
}

export async function revokeInvitation(projectId: string, invitationId: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error, count } = await supabase.from('invitations').delete({ count: 'exact' }).eq('id', invitationId).eq('project_id', projectId)
  if (error || count !== 1) return { error: FAIL }
  revalidatePath(`/projects/${projectId}`, 'layout')
  return {}
}

/**
 * Le lien d'invitation : le créer, en changer le rôle (le jeton reste, le lien déjà envoyé
 * suit), ou en tirer un nouveau (`nouveau`, l'ancien cesse de marcher). Les fonctions de la base
 * vérifient que l'appelant est propriétaire. Rend le jeton ; l'adresse complète se compose côté
 * navigateur, avec l'origine où l'on est.
 */
export async function creerLienInvitation(projectId: string, role: InviteRole, nouveau = false): Promise<{ token?: string; error?: string }> {
  if (!INVITE_ROLES.includes(role)) return { error: 'Rôle invalide' }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('creer_lien_invitation', { p_project_id: projectId, p_role: role, p_nouveau: nouveau })
  if (error || !data) return { error: messageLien(error?.message) }
  revalidatePath(`/projects/${projectId}/membres`)
  return { token: data }
}

export async function supprimerLienInvitation(projectId: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('supprimer_lien_invitation', { p_project_id: projectId })
  if (error) return { error: messageLien(error.message) }
  revalidatePath(`/projects/${projectId}/membres`)
  return {}
}

/** Une base où la migration n'est pas encore passée le dit, au lieu d'un échec muet. */
function messageLien(message: string | undefined): string {
  if (message && /creer_lien_invitation|supprimer_lien_invitation|liens_invitation|PGRST202|schema cache/i.test(message)) return 'Le lien d’invitation n’est pas encore activé sur la base.'
  return 'Lien non enregistré'
}
