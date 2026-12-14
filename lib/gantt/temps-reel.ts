'use client'
import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useGanttStore } from './store'
import { rowToDependency, rowToTask } from './repository'
import { commandesEnVol } from '@/lib/optimistic/en-vol'

/** Attente après le dernier changement reçu : une rafale (un modèle appliqué) ne relit qu'une fois. */
const DELAI_MS = 800

/**
 * Les changements des autres arrivent sans recharger. Un changement reçu (tâche, lien, ticket
 * du projet) relit tâches et liens, une fois la rafale passée — et jamais pendant un geste :
 * une commande en vol, un glisser, l'éditeur ou un menu ouverts repoussent la relecture.
 *
 * Nos propres écritures reviennent aussi par ce canal (la base ne dit pas qui a écrit) : la
 * relecture montre alors ce qu'on voit déjà.
 *
 * Sans la publication `supabase_realtime` sur ces tables (migration pas encore passée), le
 * canal s'ouvre et ne reçoit rien : la page fonctionne comme avant.
 */
export function useTempsReel(projectId: string) {
  useEffect(() => {
    if (!projectId) return
    const supabase = createClient()
    let timer: ReturnType<typeof setTimeout> | null = null
    let ferme = false

    const occupe = () => {
      const s = useGanttStore.getState()
      return commandesEnVol() > 0 || s.drag !== null || s.editor !== null || s.menu !== null
    }

    async function relire() {
      timer = null
      if (ferme) return
      if (occupe() || document.visibilityState === 'hidden') { planifier(); return }
      const [tasks, deps] = await Promise.all([
        supabase.from('tasks').select('*').eq('project_id', projectId).order('sort_order'),
        supabase.from('dependencies').select('*').eq('project_id', projectId),
      ])
      if (ferme || tasks.error || deps.error) return
      // Un geste a pu commencer pendant la lecture : on relira après lui.
      if (occupe()) { planifier(); return }
      if (useGanttStore.getState().projectId !== projectId) return
      useGanttStore.getState().rafraichir({ tasks: tasks.data.map(rowToTask), dependencies: deps.data.map(rowToDependency) })
    }

    function planifier() {
      if (timer) clearTimeout(timer)
      timer = setTimeout(relire, DELAI_MS)
    }

    const filtre = `project_id=eq.${projectId}`
    const canal = supabase
      .channel(`projet:${projectId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: filtre }, planifier)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dependencies', filter: filtre }, planifier)
      .subscribe()

    // Un téléphone en veille perd son canal : au retour, on relit une fois.
    const auRetour = () => { if (document.visibilityState === 'visible') planifier() }
    document.addEventListener('visibilitychange', auRetour)

    return () => {
      ferme = true
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', auRetour)
      supabase.removeChannel(canal)
    }
  }, [projectId])
}
