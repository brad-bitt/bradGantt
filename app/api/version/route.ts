import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/** La version en ligne, que l'appli ouverte compare à la sienne (`components/pwa/MiseAJour`). */
export function GET() {
  return NextResponse.json(
    { version: process.env.NEXT_PUBLIC_VERSION ?? 'dev' },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
