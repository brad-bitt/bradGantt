import { NextResponse } from 'next/server'
import { sendNotification } from 'web-push'
import { createClient } from '@/lib/supabase/server'
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT } from '@/lib/push/config'

/**
 * Notification d'essai, envoyée aux seuls appareils de la personne connectée (la RLS de
 * `push_subscriptions` ne lui montre que les siens). Dit aussi si le serveur sait envoyer :
 * sans `VAPID_PRIVATE_KEY` sur Vercel, l'abonnement marche mais rien ne part.
 */
export async function POST() {
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!privateKey) return NextResponse.json({ configured: false, sent: 0 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Non connecté' }, { status: 401 })

  const { data: subs } = await supabase.from('push_subscriptions').select('endpoint, p256dh, auth')
  let sent = 0
  for (const s of subs ?? []) {
    try {
      await sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: 'BradGantt', body: 'Les notifications marchent sur cet appareil.', url: '/projects', tag: 'essai', timestamp: Date.now() }),
        { vapidDetails: { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey }, TTL: 600 },
      )
      sent++
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) await supabase.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
      else console.error('[push/test]', status, (e as Error).message)
    }
  }
  return NextResponse.json({ configured: true, sent })
}
