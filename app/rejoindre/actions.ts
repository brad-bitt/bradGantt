'use server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { flushPendingPushes } from '@/lib/push/send'

/**
 * Rejoindre un projet par son lien. La base vérifie le jeton et pose l'adhésion (sans jamais
 * faire descendre quelqu'un de rôle) ; l'adhésion neuve prévient les propriétaires.
 */
export async function rejoindreParLien(token: string) {
  const supabase = await createClient()
  const { data: projectId, error } = await supabase.rpc('rejoindre_par_lien', { p_token: token })
  if (error || !projectId) redirect(`/rejoindre/${encodeURIComponent(token)}?erreur=1`)
  await flushPendingPushes(supabase)
  redirect(`/projects/${projectId}`)
}
