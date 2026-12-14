'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { validateProjectName } from '@/lib/projects/validate'

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}

// Politique d'erreur unifiée (voir la spec) : une erreur de VALIDATION (saisie
// utilisateur invalide, détectable avant tout appel réseau) est retournée dans
// `fieldError` pour un affichage inline dans le formulaire ; un échec de PERSISTANCE
// (réseau, RLS, contrainte serveur) est retourné dans `error`, destiné à un toast — les
// deux ne doivent jamais être signalés en double pour un même échec.
export interface ActionResult {
  fieldError?: string
  error?: string
}

/**
 * Le nom du projet et l'onglet Tickets s'affichent dans l'EN-TÊTE de chaque page du projet.
 * Revalider `/projects` seul laissait l'en-tête sur l'ancien état jusqu'au prochain rechargement.
 *
 * Le chemin est CONCRET : Next dérive les tags implicites du chemin de la page, groupes de routes
 * compris (`/(app)/(projet)/projects/[id]/layout`) ; le motif `/projects/[id]` ne les rejoint pas
 * et la revalidation serait silencieusement sans effet. Le type `layout` couvre le Gantt, les
 * tickets et les membres.
 */
function revalidateProject(projectId: string) {
  revalidatePath('/projects')
  revalidatePath(`/projects/${projectId}`, 'layout')
}

export async function createProject(name: string): Promise<ActionResult & { id?: string }> {
  const v = validateProjectName(name)
  if (!v.ok) return { fieldError: v.error }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('create_project', { p_name: v.value })
  if (error) return { error: 'Création impossible, réessaie.' }
  revalidatePath('/projects')
  return { id: data.id }
}

export async function renameProject(projectId: string, name: string): Promise<ActionResult> {
  const v = validateProjectName(name)
  if (!v.ok) return { fieldError: v.error }
  const supabase = await createClient()
  const { error, count } = await supabase.from('projects').update({ name: v.value }, { count: 'exact' }).eq('id', projectId)
  // `.eq('id', …)` cible au plus une ligne : `count` doit valoir exactement 1 en cas de
  // succès. `count === 0` laisserait passer un `count` null (en-tête content-range
  // absente de la réponse) comme un faux succès alors que la RLS a refusé l'écriture.
  if (error || count !== 1) return { error: 'Modification non enregistrée' }
  revalidateProject(projectId)
  return {}
}

/**
 * `leave` : la suppression part de l'en-tête du projet lui-même. La redirection se fait CÔTÉ
 * SERVEUR, dans la réponse de l'action : rediriger depuis le client après coup laissait Next
 * re-rendre d'abord la page courante — celle d'un projet qui n'existe plus, donc une 404.
 */
export async function deleteProject(projectId: string, leave = false): Promise<ActionResult> {
  const supabase = await createClient()
  const { error, count } = await supabase.from('projects').delete({ count: 'exact' }).eq('id', projectId)
  if (error || count !== 1) return { error: 'Suppression impossible' }
  revalidatePath('/projects')
  if (leave) redirect('/projects')
  return {}
}

/**
 * Active ou désactive le backlog de tickets d'un projet.
 *
 * L'autorisation n'est PAS vérifiée ici : la policy `projects_update_owner` la porte, et
 * `count !== 1` transforme son refus silencieux en échec explicite. Dupliquer le contrôle dans
 * l'action donnerait deux sources de vérité pour la même règle.
 *
 * Désactiver ne supprime AUCUNE donnée : les tickets restent en base et réapparaissent tels
 * quels à la réactivation. C'est un choix d'affichage, réversible sans conséquence.
 */
export async function setTicketsEnabled(projectId: string, enabled: boolean): Promise<ActionResult> {
  const supabase = await createClient()
  const { error, count } = await supabase
    .from('projects')
    .update({ tickets_enabled: enabled }, { count: 'exact' })
    .eq('id', projectId)
  if (error || count !== 1) return { error: 'Modification non enregistrée' }
  revalidateProject(projectId)
  return {}
}

const ISO = /^\d{4}-\d{2}-\d{2}$/

/**
 * Pose ou retire le jour J d'un projet (la date qui ne bouge pas). Même autorisation que le
 * nom : la policy `projects_update_owner`, dont `count !== 1` rend le refus explicite.
 */
export async function setJourJ(projectId: string, jourJ: string | null): Promise<ActionResult> {
  if (jourJ !== null && !ISO.test(jourJ)) return { fieldError: 'Choisis une date.' }
  const supabase = await createClient()
  const { error, count } = await supabase
    .from('projects')
    .update({ jour_j: jourJ }, { count: 'exact' })
    .eq('id', projectId)
  // Colonne absente : la mise à jour de la base n'a pas encore été passée.
  if (error?.code === 'PGRST204' || error?.code === '42703') return { error: 'Le jour J n’est pas encore activé sur ce serveur.' }
  if (error || count !== 1) return { error: 'Modification non enregistrée' }
  revalidateProject(projectId)
  return {}
}

/**
 * Duplique un projet : ses lignes et ses liens, sans membres ni avancement, dans un projet neuf
 * dont on devient propriétaire. `startDate` : le nouveau premier jour ; tout le plan glisse
 * d'autant. La copie se fait d'un bloc en base (`duplicate_project`).
 */
export async function duplicateProject(projectId: string, name: string, startDate: string): Promise<ActionResult & { id?: string }> {
  const v = validateProjectName(name)
  if (!v.ok) return { fieldError: v.error }
  if (!ISO.test(startDate)) return { fieldError: 'Choisis une date de début.' }
  const supabase = await createClient()
  const { data: first } = await supabase
    .from('tasks').select('start_date').eq('project_id', projectId).order('start_date').limit(1).maybeSingle()
  const shift = first ? Math.round((Date.parse(startDate) - Date.parse(first.start_date)) / 86_400_000) : 0
  const { data, error } = await supabase.rpc('duplicate_project', { p_source: projectId, p_name: v.value, p_shift: shift })
  if (error?.code === 'PGRST202') return { error: 'La duplication n’est pas encore activée sur ce serveur.' }
  if (error || !data) return { error: 'Duplication impossible, réessaie.' }
  revalidatePath('/projects')
  return { id: data }
}
