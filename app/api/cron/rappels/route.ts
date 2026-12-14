import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { envoyer, type PushAEnvoyer } from '@/lib/push/send'

export const dynamic = 'force-dynamic'

/**
 * Les rappels du matin, appelés chaque jour par la tâche planifiée de Vercel (`vercel.json`).
 *
 * Vercel envoie `Authorization: Bearer <CRON_SECRET>`. On ne compare rien ici : le secret part tel
 * quel à la base, qui le confronte au sien (`prive.reglages`) et refuse sinon. Le serveur n'a donc
 * besoin d'aucune clé de service ; seule la valeur de `CRON_SECRET` doit être la même des deux côtés.
 */
export async function GET(request: Request) {
  const secret = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  if (!secret) return NextResponse.json({ error: 'forbidden' }, { status: 401 })

  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.rpc('claim_due_reminders', { p_secret: secret })
  if (error) {
    // Secret refusé, ou fonction absente (mise à jour de la base pas encore passée).
    const status = error.message.includes('forbidden') ? 401 : 503
    if (status === 503) console.error('[rappels] lecture en échec :', error.message)
    return NextResponse.json({ error: status === 401 ? 'forbidden' : 'indisponible' }, { status })
  }
  const { sent, dead } = await envoyer((data ?? []).map((r) => ({ ...r, actor_name: null })) as PushAEnvoyer[])
  if (dead.length) await supabase.rpc('drop_dead_reminder_subscriptions', { p_secret: secret, p_endpoints: dead })
  return NextResponse.json({ rappels: data?.length ?? 0, sent })
}
