'use client'
import { useEffect, useId, useMemo, useState } from 'react'
import { detailsHistorique, heureHistorique, phraseHistorique, rangerHistorique, type EntreeHistorique, type LotHistorique } from '@/lib/gantt/historique'

/** Au-delà, un geste (un import de 40 changements) se replie : on lit qui et quand d'abord. */
const VISIBLES = 4

function Lot({ lot }: { lot: LotHistorique }) {
  const [ouvert, setOuvert] = useState(false)
  const montrees = ouvert ? lot.entrees : lot.entrees.slice(0, VISIBLES)
  const reste = lot.entrees.length - montrees.length
  return (
    <li className="rounded-card border border-line bg-surface px-4 py-3" data-testid="historique-lot">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-medium">{lot.auteurNom}</span>
        <span className="font-mono text-xs text-ink-soft">{heureHistorique(lot.debut)}</span>
        {lot.entrees.length > 1 && <span className="text-xs text-ink-soft">· {lot.entrees.length} changements</span>}
      </p>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {montrees.map((e) => {
          const details = detailsHistorique(e)
          return (
            <li key={e.id} className="text-sm" data-testid="historique-entree">
              <span>{phraseHistorique(e)}</span>
              {details.length > 0 && (
                <ul className="mt-0.5 font-mono text-xs text-ink-soft">
                  {details.map((d) => <li key={d}>{d}</li>)}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      {reste > 0 && (
        <button type="button" onClick={() => setOuvert(true)} className="mt-2 text-sm font-medium underline underline-offset-2 focus-ring">
          Voir les {reste} autres
        </button>
      )}
    </li>
  )
}

/**
 * L'onglet « Historique » : qui a changé quoi, et quand. Rendu au navigateur (dates à l'heure
 * du téléphone, pas du serveur) ; rien ne s'y modifie, c'est une trace.
 */
export function PageHistorique({ entrees, indisponible, limite }: { entrees: EntreeHistorique[]; indisponible: boolean; limite: number }) {
  const titleId = useId()
  // `null` au premier rendu : le serveur ne connaît pas le fuseau du téléphone.
  const [maintenant, setMaintenant] = useState<Date | null>(null)
  useEffect(() => setMaintenant(new Date()), [])
  const jours = useMemo(() => (maintenant ? rangerHistorique(entrees, maintenant) : []), [entrees, maintenant])

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <section aria-labelledby={titleId} className="mx-auto max-w-2xl space-y-6 p-4 sm:p-8">
        <div className="space-y-1">
          <h2 id={titleId} className="text-3xl">Historique</h2>
          <p className="text-sm text-ink-soft">Qui a changé quoi dans le planning, et quand. Une trace, gardée un an.</p>
        </div>
        {indisponible ? (
          <p className="rounded-card border border-line bg-surface px-4 py-3 text-sm">L’historique n’est pas encore activé sur la base.</p>
        ) : entrees.length === 0 ? (
          <p className="rounded-card border border-line bg-surface px-4 py-3 text-sm">Rien pour l’instant : chaque changement du planning s’inscrira ici.</p>
        ) : (
          <div className="space-y-6" data-testid="historique">
            {jours.map((j) => (
              <section key={j.cle} aria-label={j.titre} className="space-y-2">
                <h3 className="text-lg">{j.titre}</h3>
                <ol className="space-y-2">{j.lots.map((l) => <Lot key={l.cle} lot={l} />)}</ol>
              </section>
            ))}
            {entrees.length >= limite && <p className="text-sm text-ink-soft">Seuls les {limite} derniers changements sont affichés.</p>}
          </div>
        )}
      </section>
    </div>
  )
}
