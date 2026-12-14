import { sendNotification } from 'web-push'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT } from './config'
import { buildPushMessage, type PendingPush } from './messages'

/** Le push est-il branché sur ce serveur ? Sans clé privée, on ne fait rien, sans erreur. */
export function pushConfigured(): boolean {
  return !!process.env.VAPID_PRIVATE_KEY
}

/**
 * Envoie les notifications que la personne connectée vient de causer (une tâche confiée, un
 * ticket, une adhésion). La base décide de tout : `claim_pending_pushes` ne rend que ces
 * nouvelles-là, une seule fois, avec les appareils de leurs destinataires.
 *
 * Ne lève jamais : un push raté ne doit pas faire échouer le geste qui l'a causé. Rend le
 * nombre de notifications acceptées par les services de push.
 */
export async function flushPendingPushes(supabase: SupabaseClient<Database>): Promise<number> {
  const { data, error } = await supabase.rpc('claim_pending_pushes')
  // Base pas encore migrée (fonction absente) ou session expirée : rien à envoyer.
  if (error || !data?.length) return 0
  const { sent, dead } = await envoyer(data as PushAEnvoyer[])
  if (dead.length) await supabase.rpc('drop_dead_push_subscriptions', { p_endpoints: dead })
  return sent
}

/** Une nouvelle et l'appareil où l'envoyer, telle que la rendent les fonctions `claim_*`. */
export type PushAEnvoyer = PendingPush & { endpoint: string; p256dh: string; auth: string }

/**
 * Envoie chaque nouvelle à son appareil. Rend le nombre d'envois acceptés et les appareils morts
 * (désabonnés), que l'appelant fait retirer de la base.
 */
export async function envoyer(rows: PushAEnvoyer[]): Promise<{ sent: number; dead: string[] }> {
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!privateKey) return { sent: 0, dead: [] }
  const data = rows
  let sent = 0
  const dead: string[] = []
  await Promise.all(
    data.map(async (row) => {
      const message = buildPushMessage(row as PendingPush)
      if (!message) return
      try {
        await sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          JSON.stringify(message),
          {
            vapidDetails: { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey },
            TTL: 60 * 60 * 24,
            urgency: 'normal',
          },
        )
        sent++
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        // 404/410 : l'appareil s'est désabonné (appli supprimée, permission retirée).
        if (status === 404 || status === 410) dead.push(row.endpoint)
        else console.error('[push] envoi refusé', status, (e as Error).message)
      }
    }),
  )
  return { sent, dead }
}
