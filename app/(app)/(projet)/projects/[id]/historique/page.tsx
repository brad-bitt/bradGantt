import { createClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/require-user'
import { ProjectLoadError } from '@/components/gantt/ProjectLoadError'
import { PageHistorique } from '@/components/historique/PageHistorique'
import type { ActionHistorique, EntreeHistorique } from '@/lib/gantt/historique'

/** Les 400 derniers changements : au-delà, on ne relit plus, on cherche ailleurs. */
const LIMITE = 400

export default async function ProjectHistoryRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await requireUser()
  const supabase = await createClient()
  // L'appartenance est vérifiée par le layout (404 sinon) ; la RLS ne montre que les projets
  // dont on est membre.
  const { data, error } = await supabase
    .from('historique')
    .select('id, auteur_id, auteur_nom, action, task_id, type_tache, titre, details, created_at')
    .eq('project_id', id)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(LIMITE)

  // Table absente : la migration n'est pas encore passée, on le dit au lieu d'une erreur.
  const indisponible = !!error && /PGRST205|42P01/.test(`${error.code} ${error.message}`)
  if (error && !indisponible) {
    console.error(`[projects/${id}/historique] lecture en échec :`, error.message)
    return <ProjectLoadError retryHref={`/projects/${id}/historique`} />
  }

  const entrees: EntreeHistorique[] = (data ?? []).map((r) => ({
    id: r.id,
    auteurId: r.auteur_id,
    auteurNom: r.auteur_nom,
    action: r.action as ActionHistorique,
    typeTache: r.type_tache,
    titre: r.titre,
    details: (r.details ?? {}) as Record<string, unknown>,
    createdAt: r.created_at,
  }))
  return <PageHistorique entrees={entrees} indisponible={indisponible} limite={LIMITE} />
}
