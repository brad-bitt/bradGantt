import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { flushPendingPushes } from '@/lib/push/send'

/**
 * Appelée par le navigateur juste après une écriture qui peut prévenir quelqu'un (confier une
 * tâche ou un ticket). Elle n'envoie que ce que la personne connectée vient de causer : la base
 * en décide (`claim_pending_pushes`). Un appel en trop ne fait donc rien.
 */
export async function POST() {
  const supabase = await createClient()
  const sent = await flushPendingPushes(supabase)
  return NextResponse.json({ sent })
}
