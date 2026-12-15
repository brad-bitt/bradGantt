import type { Dependency, Member, Task, TaskType } from './types'
import { refDe } from './resumeAvis'

/**
 * Importer des corrections : le texte « pour un avis » (`resumePourAvis`), renvoyé corrigé, se
 * relit ici et devient une liste de changements, que l'écran montre AVANT de rien écrire.
 *
 * Trois règles de prudence, parce que le texte vient d'ailleurs :
 * - une tâche existante se reconnaît à sa Réf, jamais à son nom (un nom se corrige) ;
 * - une tâche absente du texte n'est pas touchée : supprimer se demande en clair (« supprimer »
 *   dans la colonne Type), sans quoi coller un extrait effacerait le reste du projet ;
 * - ce qui ne se lit pas (date mal écrite, personne inconnue, Réf introuvable) devient un
 *   avertissement nommé, et la ligne garde sa valeur d'avant.
 */

export interface LigneLue {
  /** Le numéro « # » de la ligne dans le texte, qui sert à « Dépend de ». */
  numero: number | null
  ref: string
  titre: string
  type: 'task' | 'milestone' | 'supprimer'
  debut: string | null
  fin: string | null
  avancement: number | null
  /** `undefined` : colonne absente ou illisible, on ne touche pas ; `null` : personne. */
  responsable: string | null | undefined
  /** `undefined` : colonne absente, les liens ne bougent pas. */
  dependDe: number[] | undefined
  /** Le groupe sous lequel la ligne est rangée ; `null` hors groupe. */
  groupe: string | null
  /** « ~ » devant le début : date à confirmer. `undefined` sans date de début lisible : on ne touche pas. */
  aConfirmer: boolean | undefined
}

export interface Lecture {
  lignes: LigneLue[]
  avertissements: string[]
}

const ISO = /^\d{4}-\d{2}-\d{2}$/
const VIDE = new Set(['', '—', '-', '–'])

const normaliser = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

function dateValide(s: string): boolean {
  if (!ISO.test(s)) return false
  const d = new Date(`${s}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

function cellules(ligne: string): string[] {
  const t = ligne.trim().replace(/^\|/, '').replace(/\|$/, '')
  return t.split('|').map((c) => c.trim())
}

/** Les colonnes reconnues, par leur titre : l'ordre peut changer, une colonne peut manquer. */
const COLONNES: Record<string, string[]> = {
  numero: ['#', 'n°', 'no'],
  ref: ['ref', 'réf'],
  titre: ['tache', 'tâche', 'nom'],
  type: ['type'],
  debut: ['debut', 'début'],
  fin: ['fin'],
  avancement: ['avancement', 'avanc.'],
  responsable: ['responsable', 'qui'],
  dependDe: ['depend de', 'dépend de', 'dependances', 'dépendances'],
}

function lireEntete(c: string[]): Record<string, number> | null {
  const index: Record<string, number> = {}
  c.forEach((nom, i) => {
    const n = normaliser(nom)
    for (const [cle, noms] of Object.entries(COLONNES)) if (noms.some((x) => normaliser(x) === n)) index[cle] = i
  })
  return 'titre' in index && 'debut' in index ? index : null
}

export function lireCorrections(texte: string): Lecture {
  const lignes: LigneLue[] = []
  const avertissements: string[] = []
  let groupe: string | null = null
  let entete: Record<string, number> | null = null

  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.trim()
    const titre = /^###\s+(.+)$/.exec(ligne)
    if (titre) {
      // « Hors groupe » ; sinon le dernier segment d'un chemin « A › B ».
      const nom = titre[1].trim()
      groupe = normaliser(nom) === 'hors groupe' ? null : nom.split('›').at(-1)!.trim()
      entete = null
      continue
    }
    if (/^##\s/.test(ligne)) { entete = null; groupe = null; continue }
    if (!ligne.startsWith('|')) continue
    const c = cellules(ligne)
    if (c.every((x) => /^:?-{2,}:?$/.test(x))) continue // la ligne de séparation
    const lue = lireEntete(c)
    if (lue) { entete = lue; continue }
    if (!entete) continue

    const val = (cle: string) => (entete![cle] === undefined ? undefined : c[entete![cle]] ?? '')
    const nomTache = (val('titre') ?? '').trim()
    const numeroBrut = val('numero')?.replace('#', '').trim()
    const numero = numeroBrut && /^\d+$/.test(numeroBrut) ? Number(numeroBrut) : null
    const ici = nomTache || (numero ? `#${numero}` : 'une ligne')
    if (!nomTache) { avertissements.push(`Ligne sans nom de tâche ignorée${numero ? ` (#${numero})` : ''}.`); continue }

    const typeBrut = normaliser(val('type') ?? 'tache')
    const type: LigneLue['type'] = typeBrut.startsWith('suppr') ? 'supprimer' : typeBrut.startsWith('jalon') ? 'milestone' : 'task'

    // « ~2027-03-15 » (ou « ≈ ») : une date à confirmer. Le signe se lit sur le début seulement.
    const debutBrut = (val('debut') ?? '').trim()
    const floue = /^[~≈]/.test(debutBrut)
    const lireDate = (cle: 'debut' | 'fin'): string | null => {
      const v = cle === 'debut' ? debutBrut.replace(/^[~≈]\s*/, '') : (val(cle) ?? '').trim()
      if (VIDE.has(v)) return null
      if (dateValide(v)) return v
      avertissements.push(`« ${ici} » : date « ${v} » illisible (attendu AAAA-MM-JJ), ignorée.`)
      return null
    }
    const debut = lireDate('debut')
    let fin = type === 'milestone' ? debut : lireDate('fin')
    if (debut && fin && fin < debut) {
      avertissements.push(`« ${ici} » : la fin (${fin}) précède le début (${debut}), dates ignorées.`)
      fin = null
    }

    let avancement: number | null = null
    const avBrut = (val('avancement') ?? '').trim()
    const m = /^(\d{1,3})\s*%?/.exec(avBrut)
    if (m && Number(m[1]) <= 100) avancement = Number(m[1])
    else if (!VIDE.has(avBrut) && type === 'task') avertissements.push(`« ${ici} » : avancement « ${avBrut} » illisible, ignoré.`)

    const respBrut = val('responsable')
    const responsable = respBrut === undefined ? undefined : VIDE.has(respBrut.trim()) ? null : respBrut.trim()

    const depBrut = val('dependDe')
    let dependDe: number[] | undefined
    if (depBrut !== undefined) {
      dependDe = []
      if (!VIDE.has(depBrut.trim())) {
        for (const morceau of depBrut.split(/[,;\s]+/).filter(Boolean)) {
          const n = /^#?(\d+)$/.exec(morceau)
          if (n) dependDe.push(Number(n[1]))
          else { avertissements.push(`« ${ici} » : dépendance « ${morceau} » illisible (attendu #numéro) : liens inchangés.`); dependDe = undefined; break }
        }
      }
    }

    lignes.push({
      numero,
      ref: (val('ref') ?? '').replace(/[^0-9a-fA-F]/g, '').toLowerCase(),
      titre: nomTache,
      type,
      debut,
      fin,
      avancement,
      responsable,
      dependDe,
      groupe,
      aConfirmer: debut ? floue : undefined,
    })
  }
  if (lignes.length === 0) avertissements.push('Aucun tableau de tâches reconnu dans le texte collé.')
  return { lignes, avertissements }
}

// ---------------------------------------------------------------------------------------------

type Patch = Partial<Pick<Task, 'title' | 'startDate' | 'endDate' | 'progress' | 'assigneeId' | 'parentId' | 'aConfirmer'>>

export interface Modification { taskId: string; titre: string; patch: Patch; details: string[] }
export interface Creation {
  cle: string
  titre: string
  type: Exclude<TaskType, 'group'>
  debut: string
  fin: string
  avancement: number
  assigneeId: string | null
  groupe: string | null
  /** Un groupe existant (son identifiant), un groupe à créer (`groupe:<nom>`), ou aucun. */
  parentId: string | null
  aConfirmer: boolean
}

/** Préfixe d'un groupe pas encore créé, remplacé par son identifiant à l'application. */
const GROUPE_NEUF = 'groupe:'
export interface Lien { de: string; vers: string; libelle: string }

export interface PlanImport {
  groupesACreer: { titre: string; debut: string; fin: string }[]
  creations: Creation[]
  modifications: Modification[]
  suppressions: { taskId: string; titre: string }[]
  liensAjoutes: Lien[]
  liensRetires: { depId: string; libelle: string }[]
  avertissements: string[]
  /** Nombre de changements, groupes compris : ce que dit le bouton « Appliquer ». */
  total: number
}

export interface EtatProjet {
  tasks: Task[]
  dependencies: Dependency[]
  members: Member[]
}

/** Une tâche à créer se désigne par `nouvelle:<index>` tant qu'elle n'a pas d'identifiant. */
export const CLE_NOUVELLE = 'nouvelle:'

export function planifierImport(lecture: Lecture, { tasks, dependencies, members }: EtatProjet): PlanImport {
  const avertissements = [...lecture.avertissements]
  const parId = new Map(tasks.map((t) => [t.id, t]))
  const groupes = tasks.filter((t) => t.type === 'group')
  const groupeParNom = new Map(groupes.map((g) => [normaliser(g.title), g]))

  const trouver = (ref: string): Task | null | 'ambigu' => {
    if (!ref) return null
    const trouvees = tasks.filter((t) => t.type !== 'group' && refDe(t.id).startsWith(ref.slice(0, 8)))
    return trouvees.length === 1 ? trouvees[0] : trouvees.length > 1 ? 'ambigu' : null
  }
  const personne = (nom: string | null | undefined, ici: string): string | null | undefined => {
    if (nom === undefined) return undefined
    if (nom === null) return null
    const m = members.find((x) => normaliser(x.displayName) === normaliser(nom))
    if (!m) { avertissements.push(`« ${ici} » : « ${nom} » n’est pas membre du projet, responsable inchangé.`); return undefined }
    return m.userId
  }

  const groupesACreer: PlanImport['groupesACreer'] = []
  const creations: Creation[] = []
  const modifications: Modification[] = []
  // Le nom tel qu'il sera APRÈS l'import : un lien vers une tâche renommée dit son nouveau nom.
  const titreDe = (id: string) =>
    (id.startsWith(CLE_NOUVELLE)
      ? creations[Number(id.slice(CLE_NOUVELLE.length))]?.titre
      : modifications.find((m) => m.taskId === id)?.patch.title ?? parId.get(id)?.title) ?? '?'
  const suppressions: PlanImport['suppressions'] = []
  /** Numéro du texte → identifiant (existant ou `nouvelle:i`). */
  const parNumero = new Map<number, string>()
  const lignesAvecLiens: { id: string; ligne: LigneLue }[] = []
  const vues = new Set<string>()

  // Garde-fou contre le double import : une ligne sans Réf dont le nom existe déjà dans le même
  // groupe est cette tâche-là, pas une tâche à créer. Une tâche que le texte renomme ou supprime
  // par sa Réf ne compte pas : son nom d'aujourd'hui sera libre après l'import.
  const viseesParRef = new Set<string>()
  for (const l of lecture.lignes) {
    const t = trouver(l.ref)
    if (t && t !== 'ambigu' && (l.type === 'supprimer' || normaliser(l.titre) !== normaliser(t.title))) viseesParRef.add(t.id)
  }
  const memeNom = (titre: string, parentId: string | null) =>
    tasks.filter((t) => t.type !== 'group' && !viseesParRef.has(t.id)
      && (t.parentId ?? null) === parentId && normaliser(t.title) === normaliser(titre))
  /** Nom normalisé + groupe des tâches à créer : la même ligne deux fois n'en crée qu'une. */
  const nouvellesVues = new Set<string>()

  for (const ligne of lecture.lignes) {
    const ici = ligne.titre
    const existante = trouver(ligne.ref)
    if (existante === 'ambigu') { avertissements.push(`« ${ici} » : la Réf ${ligne.ref} désigne plusieurs tâches, ligne ignorée.`); continue }
    if (ligne.ref && !existante) {
      avertissements.push(`« ${ici} » : Réf ${ligne.ref} introuvable dans ce projet (supprimée entre-temps ?), ligne ignorée.`)
      continue
    }
    if (existante && vues.has(existante.id)) { avertissements.push(`« ${ici} » : Réf ${ligne.ref} en double, seconde ligne ignorée.`); continue }

    if (ligne.type === 'supprimer') {
      if (existante) { suppressions.push({ taskId: existante.id, titre: existante.title }); vues.add(existante.id) }
      else avertissements.push(`« ${ici} » : « supprimer » sans Réf, rien à supprimer.`)
      continue
    }

    // Le groupe : existant par son nom, sinon à créer.
    let parentId: string | null = null
    if (ligne.groupe) {
      const g = groupeParNom.get(normaliser(ligne.groupe))
      if (g) parentId = g.id
      else {
        let aCreer = groupesACreer.find((x) => normaliser(x.titre) === normaliser(ligne.groupe!))
        if (!aCreer) { aCreer = { titre: ligne.groupe, debut: ligne.debut ?? '', fin: ligne.fin ?? ligne.debut ?? '' }; groupesACreer.push(aCreer) }
        if (ligne.debut && (!aCreer.debut || ligne.debut < aCreer.debut)) aCreer.debut = ligne.debut
        const fin = ligne.fin ?? ligne.debut
        if (fin && (!aCreer.fin || fin > aCreer.fin)) aCreer.fin = fin
        parentId = `${GROUPE_NEUF}${normaliser(ligne.groupe)}`
      }
    }

    if (existante) {
      vues.add(existante.id)
      if (ligne.numero) parNumero.set(ligne.numero, existante.id)
      const patch: Patch = {}
      const details: string[] = []
      if (ligne.titre !== existante.title) { patch.title = ligne.titre; details.push(`nom : « ${existante.title} » → « ${ligne.titre} »`) }
      if (ligne.debut && ligne.debut !== existante.startDate) { patch.startDate = ligne.debut; details.push(`début : ${existante.startDate} → ${ligne.debut}`) }
      const fin = existante.type === 'milestone' ? ligne.debut : ligne.fin
      if (fin && fin !== existante.endDate) { patch.endDate = fin; if (existante.type !== 'milestone') details.push(`fin : ${existante.endDate} → ${fin}`) }
      // Une fin seule avant un début inchangé, ou l'inverse : la tâche se retournerait.
      if ((patch.startDate ?? existante.startDate) > (patch.endDate ?? existante.endDate)) {
        avertissements.push(`« ${ici} » : début après la fin, dates inchangées.`)
        delete patch.startDate; delete patch.endDate
        for (let i = details.length - 1; i >= 0; i--) if (/^(début|fin) :/.test(details[i])) details.splice(i, 1)
      }
      // Absente en base (pas encore migrée) : se lit « non ».
      if (ligne.aConfirmer !== undefined && ligne.aConfirmer !== Boolean(existante.aConfirmer)) {
        patch.aConfirmer = ligne.aConfirmer
        details.push(ligne.aConfirmer ? 'date à confirmer' : 'date confirmée')
      }
      if (existante.type === 'task' && ligne.avancement !== null && ligne.avancement !== existante.progress) {
        patch.progress = ligne.avancement; details.push(`avancement : ${existante.progress} % → ${ligne.avancement} %`)
      }
      const qui = personne(ligne.responsable, ici)
      if (qui !== undefined && qui !== existante.assigneeId) {
        patch.assigneeId = qui
        const nom = (id: string | null) => (id ? members.find((x) => x.userId === id)?.displayName ?? '?' : 'personne')
        details.push(`responsable : ${nom(existante.assigneeId)} → ${nom(qui)}`)
      }
      if (parentId !== existante.parentId && !(parentId === null && existante.parentId && !parId.has(existante.parentId))) {
        patch.parentId = parentId
        details.push(`groupe : ${existante.parentId ? parId.get(existante.parentId)?.title ?? '?' : 'hors groupe'} → ${ligne.groupe ?? 'hors groupe'}`)
      }
      if ((ligne.type === 'milestone') !== (existante.type === 'milestone')) {
        avertissements.push(`« ${ici} » : passer de tâche à jalon (ou l’inverse) ne se fait pas par import, type inchangé.`)
      }
      if (details.length) modifications.push({ taskId: existante.id, titre: existante.title, patch, details })
      if (ligne.dependDe) lignesAvecLiens.push({ id: existante.id, ligne })
    } else {
      const dejaLa = memeNom(ligne.titre, parentId)
      if (dejaLa.length) {
        // Elle reste joignable par son numéro : les liens des autres lignes la trouvent.
        if (dejaLa.length === 1 && ligne.numero) parNumero.set(ligne.numero, dejaLa[0].id)
        avertissements.push(`« ${ici} » : existe déjà dans ${ligne.groupe ? `« ${ligne.groupe} »` : 'hors groupe'}, pas recréée (correction déjà importée ?). Pour la modifier, garde sa Réf.`)
        continue
      }
      const cleNom = `${parentId ?? ''}|${normaliser(ligne.titre)}`
      if (nouvellesVues.has(cleNom)) {
        avertissements.push(`« ${ici} » : deux fois dans le texte, une seule créée.`)
        continue
      }
      if (!ligne.debut) { avertissements.push(`« ${ici} » : nouvelle tâche sans date de début, ignorée.`); continue }
      nouvellesVues.add(cleNom)
      const cle = `${CLE_NOUVELLE}${creations.length}`
      const qui = personne(ligne.responsable, ici)
      creations.push({
        cle,
        titre: ligne.titre,
        type: ligne.type === 'milestone' ? 'milestone' : 'task',
        debut: ligne.debut,
        fin: ligne.type === 'milestone' ? ligne.debut : ligne.fin ?? ligne.debut,
        avancement: ligne.type === 'milestone' ? 0 : ligne.avancement ?? 0,
        assigneeId: qui ?? null,
        groupe: ligne.groupe,
        parentId,
        aConfirmer: ligne.aConfirmer === true,
      })
      if (ligne.numero) parNumero.set(ligne.numero, cle)
      if (ligne.dependDe) lignesAvecLiens.push({ id: cle, ligne })
    }
  }

  // Les liens : pour chaque ligne qui a une colonne « Dépend de », l'ensemble voulu remplace
  // l'ensemble actuel. Les tâches supprimées n'en reçoivent pas.
  const supprimees = new Set(suppressions.map((s) => s.taskId))
  const liensAjoutes: Lien[] = []
  const liensRetires: PlanImport['liensRetires'] = []
  for (const { id, ligne } of lignesAvecLiens) {
    const voulus = new Set<string>()
    for (const n of ligne.dependDe!) {
      const de = parNumero.get(n)
      if (!de) { avertissements.push(`« ${ligne.titre} » : dépend de #${n}, numéro absent du texte, lien ignoré.`); continue }
      if (de === id) continue
      if (supprimees.has(de)) continue
      voulus.add(de)
    }
    const actuels = dependencies.filter((d) => d.toTaskId === id)
    for (const d of actuels) {
      if (!voulus.has(d.fromTaskId) && !supprimees.has(d.fromTaskId)) {
        liensRetires.push({ depId: d.id, libelle: `${titreDe(d.fromTaskId)} → ${titreDe(id)}` })
      }
    }
    for (const de of voulus) {
      if (!actuels.some((d) => d.fromTaskId === de)) liensAjoutes.push({ de, vers: id, libelle: `${titreDe(de)} → ${titreDe(id)}` })
    }
  }

  for (const g of groupesACreer) if (!g.debut) avertissements.push(`Groupe « ${g.titre} » : aucune date dans ses lignes.`)
  const total = groupesACreer.length + creations.length + modifications.length + suppressions.length + liensAjoutes.length + liensRetires.length
  return { groupesACreer, creations, modifications, suppressions, liensAjoutes, liensRetires, avertissements, total }
}

// ---------------------------------------------------------------------------------------------

/** Ce dont l'application a besoin : les commandes du Gantt (`getGanttCommands`). */
export interface CommandesImport {
  createTask(input: { title: string; type: TaskType; startDate: string; endDate: string; parentId?: string | null; assigneeId?: string | null; progress?: number; aConfirmer?: boolean }): Promise<{ id: string } | null>
  updateTask(taskId: string, patch: Patch): Promise<boolean>
  deleteTask(taskId: string): Promise<boolean>
  linkTasks(fromId: string, toId: string): Promise<boolean>
  unlinkTasks(depId: string): Promise<boolean>
}

/**
 * Applique le plan, dans l'ordre qui tient : groupes, nouvelles tâches, modifications (une
 * tâche peut rejoindre un groupe neuf), liens retirés puis ajoutés (un lien peut viser une
 * tâche neuve), suppressions en dernier. Chaque écriture passe par les commandes du Gantt :
 * mêmes règles, même temps réel. Rend le nombre de changements qui ont échoué.
 */
export async function appliquerImport(plan: PlanImport, cmd: CommandesImport): Promise<{ reussis: number; echecs: number }> {
  let reussis = 0
  let echecs = 0
  const compter = (ok: unknown) => { if (ok) reussis++; else echecs++ }
  const ids = new Map<string, string>()

  for (const g of plan.groupesACreer) {
    if (!g.debut) { echecs++; continue }
    const cree = await cmd.createTask({ title: g.titre, type: 'group', startDate: g.debut, endDate: g.fin || g.debut })
    if (cree) ids.set(`${GROUPE_NEUF}${normaliser(g.titre)}`, cree.id)
    compter(cree)
  }
  /** Un groupe neuf prend son identifiant ; s'il n'a pas pu être créé, la tâche reste hors groupe. */
  const resoudre = (parentId: string | null | undefined) =>
    typeof parentId === 'string' && parentId.startsWith(GROUPE_NEUF) ? ids.get(parentId) ?? null : parentId
  for (const c of plan.creations) {
    const cree = await cmd.createTask({
      title: c.titre, type: c.type, startDate: c.debut, endDate: c.fin,
      parentId: resoudre(c.parentId) ?? null, assigneeId: c.assigneeId, progress: c.avancement,
      ...(c.aConfirmer ? { aConfirmer: true } : {}),
    })
    if (cree) ids.set(c.cle, cree.id)
    compter(cree)
  }
  for (const m of plan.modifications) {
    const patch = { ...m.patch }
    if ('parentId' in patch) {
      const p = resoudre(patch.parentId)
      if (p === null && patch.parentId !== null) { echecs++; continue }
      patch.parentId = p
    }
    compter(await cmd.updateTask(m.taskId, patch))
  }
  for (const l of plan.liensRetires) compter(await cmd.unlinkTasks(l.depId))
  for (const l of plan.liensAjoutes) {
    const de = ids.get(l.de) ?? (l.de.startsWith(CLE_NOUVELLE) ? null : l.de)
    const vers = ids.get(l.vers) ?? (l.vers.startsWith(CLE_NOUVELLE) ? null : l.vers)
    if (!de || !vers) { echecs++; continue }
    compter(await cmd.linkTasks(de, vers))
  }
  for (const s of plan.suppressions) compter(await cmd.deleteTask(s.taskId))
  return { reussis, echecs }
}
