import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'

export const dynamic = 'force-dynamic'

/**
 * Santé de l'appli, et réveil de la base. Supabase (offre gratuite) met un projet en pause après
 * sept jours sans activité ; `.github/workflows/reveil.yml` appelle cette adresse tous les deux
 * jours. La lecture est une vraie requête à Postgres, faite en anonyme : la RLS ne rend aucune
 * ligne, mais la base a travaillé. Rien n'est renvoyé d'autre qu'un état.
 */
export async function GET() {
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { error } = await supabase.from('projects').select('id').limit(1)
  if (error) {
    console.error('[sante] base injoignable :', error.message)
    return NextResponse.json({ base: 'injoignable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
  // Oui ou non seulement, jamais les valeurs : de quoi vérifier une configuration à distance.
  const reglages = { push: !!process.env.VAPID_PRIVATE_KEY, rappels: !!process.env.CRON_SECRET }
  return NextResponse.json({ base: 'ok', ...reglages }, { headers: { 'cache-control': 'no-store' } })
}
