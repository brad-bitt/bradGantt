'use client'
import { useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Textarea'
import { useGanttStore } from '@/lib/gantt/store'
import { getGanttCommands } from '@/lib/gantt/client-commands'
import { appliquerImport, lireCorrections, planifierImport, type PlanImport } from '@/lib/gantt/importCorrections'
import { useToastStore } from '@/lib/toast/store'
import { avecAttente } from '@/lib/ui/attente'

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

/** Une rubrique de l'aperçu : rien si elle est vide. */
function Rubrique({ titre, lignes, testid }: { titre: string; lignes: { cle: string; texte: string; details?: string[] }[]; testid: string }) {
  if (lignes.length === 0) return null
  return (
    <section data-testid={testid} className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold">{titre}</h3>
      <ul className="flex flex-col gap-1 text-sm">
        {lignes.map((l) => (
          <li key={l.cle} className="rounded-control border border-line px-2 py-1">
            <span className="font-medium">{l.texte}</span>
            {l.details && l.details.length > 0 && (
              <ul className="mt-0.5 text-ink-soft">
                {l.details.map((d) => <li key={d}>{d}</li>)}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * « Importer une correction » : on colle le texte d'avis corrigé (le même tableau, Réf
 * gardées), on VOIT chaque changement, et rien n'est écrit avant « Appliquer ». Un texte
 * ambigu donne un avertissement, jamais une supposition.
 */
export function ImporterCorrections({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [texte, setTexte] = useState('')
  const [plan, setPlan] = useState<PlanImport | null>(null)
  const [enCours, setEnCours] = useState(false)
  const toast = useToastStore((s) => s.push)

  const fermer = () => {
    if (enCours) return
    setPlan(null)
    setTexte('')
    onClose()
  }

  const lire = (source = texte) => {
    const s = useGanttStore.getState()
    setPlan(planifierImport(lireCorrections(source), {
      tasks: Object.values(s.tasks),
      dependencies: Object.values(s.dependencies),
      members: s.members,
    }))
  }

  /** Coller d'un geste : sur téléphone, viser une zone de texte pour coller est pénible. */
  const coller = async () => {
    try {
      const lu = await navigator.clipboard.readText()
      if (!lu.trim()) { toast('error', 'Le presse-papiers est vide : copie d’abord la correction.'); return }
      setTexte(lu)
      lire(lu)
    } catch {
      toast('error', 'Collage refusé ici : colle le texte dans la zone ci-dessous.')
    }
  }

  const appliquer = async () => {
    if (!plan) return
    setEnCours(true)
    try {
      const { reussis, echecs } = await avecAttente('Application des corrections…', () => appliquerImport(plan, getGanttCommands()))
      if (echecs === 0) toast('success', `${pluriel(reussis, 'changement appliqué', 'changements appliqués')}.`)
      else toast('error', `${pluriel(reussis, 'changement appliqué', 'changements appliqués')}, ${pluriel(echecs, 'refusé', 'refusés')}.`)
    } finally {
      setEnCours(false)
      setPlan(null)
      setTexte('')
      onClose()
    }
  }

  const apercu = plan && (
    <div className="flex flex-col gap-3" data-testid="apercu-import">
      {plan.total === 0 && <p className="text-sm">Aucun changement trouvé : le projet est déjà comme dans le texte.</p>}
      <Rubrique testid="import-groupes" titre="Groupes à créer" lignes={plan.groupesACreer.map((g) => ({ cle: g.titre, texte: g.titre }))} />
      <Rubrique testid="import-creations" titre="Nouvelles tâches" lignes={plan.creations.map((c) => ({
        cle: c.cle, texte: c.titre, details: [`${c.aConfirmer ? '~ ' : ''}${c.debut} → ${c.fin}${c.aConfirmer ? ' (à confirmer)' : ''}${c.groupe ? ` · ${c.groupe}` : ''}`],
      }))} />
      <Rubrique testid="import-modifications" titre="Modifications" lignes={plan.modifications.map((m) => ({ cle: m.taskId, texte: m.titre, details: m.details }))} />
      <Rubrique testid="import-suppressions" titre="Suppressions" lignes={plan.suppressions.map((s) => ({ cle: s.taskId, texte: s.titre }))} />
      <Rubrique testid="import-liens-ajoutes" titre="Liens ajoutés" lignes={plan.liensAjoutes.map((l) => ({ cle: `${l.de}>${l.vers}`, texte: l.libelle }))} />
      <Rubrique testid="import-liens-retires" titre="Liens retirés" lignes={plan.liensRetires.map((l) => ({ cle: l.depId, texte: l.libelle }))} />
      {plan.avertissements.length > 0 && (
        <section data-testid="import-avertissements" className="flex flex-col gap-1 rounded-control bg-danger/10 px-3 py-2 text-sm">
          <h3 className="font-semibold">À vérifier (ignoré)</h3>
          <ul className="list-disc pl-4">{plan.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>
        </section>
      )}
    </div>
  )

  return (
    <Dialog
      open={open}
      onClose={fermer}
      title="Importer une correction"
      footer={plan ? (
        <>
          <Button variant="secondary" onClick={() => setPlan(null)} disabled={enCours}>Retour</Button>
          <Button onClick={() => void appliquer()} disabled={enCours || plan.total === 0}>
            {enCours ? 'Application…' : `Appliquer ${pluriel(plan.total, 'changement', 'changements')}`}
          </Button>
        </>
      ) : (
        <Button onClick={() => lire()} disabled={texte.trim() === ''}>Lire la correction</Button>
      )}
    >
      {plan ? apercu : (
        <div className="flex flex-col gap-2">
          <Button variant="secondary" onClick={() => void coller()} data-testid="coller-correction" className="self-start">
            Coller la correction copiée
          </Button>
          <p className="text-sm text-ink-soft">
            Copie la correction reçue (le tableau, Réf gardées), puis touche « Coller ». Ou colle-la
            dans la zone ci-dessous. Tu verras chaque changement avant qu’il soit appliqué.
          </p>
          <Textarea
            label="Texte corrigé"
            rows={10}
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            className="font-mono text-sm"
            spellCheck={false}
          />
        </div>
      )}
    </Dialog>
  )
}
