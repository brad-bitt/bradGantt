import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TaskEditor } from '@/components/gantt/TaskEditor'
import { useGanttStore } from '@/lib/gantt/store'
import type { Role, Task } from '@/lib/gantt/types'
import { makeTask } from '../../lib/gantt/fixtures'
import { monterConfirmation, repondreA } from '../../helpers/confirmation'

const createTask = vi.fn()
const updateTask = vi.fn()
const deleteTask = vi.fn()
const linkTasks = vi.fn(async () => true)
const unlinkTasks = vi.fn(async () => true)
vi.mock('@/lib/gantt/client-commands', () => ({
  getGanttCommands: () => ({
    createTask: (...args: unknown[]) => createTask(...args),
    updateTask: (...args: unknown[]) => updateTask(...args),
    deleteTask: (...args: unknown[]) => deleteTask(...args),
    linkTasks: (...args: unknown[]) => linkTasks(...(args as [])),
    unlinkTasks: (...args: unknown[]) => unlinkTasks(...(args as [])),
  }),
}))

const TODAY = '2026-09-15'

function hydrate(tasks: Task[] = [], myRole: Role = 'owner', dependencies: { id: string; projectId: string; fromTaskId: string; toTaskId: string }[] = []) {
  act(() => {
    useGanttStore.getState().hydrate({
      projectId: 'p1',
      projectName: 'Projet',
      myRole,
      members: [{ userId: 'u1', role: 'editor', displayName: 'Alice Test', email: 'a@test.local', avatarUrl: null, color: '#FF8A3D' }],
      tasks,
      dependencies,
      today: TODAY,
    })
  })
}

function open(editor: Parameters<ReturnType<typeof useGanttStore.getState>['openEditor']>[0]) {
  act(() => { useGanttStore.getState().openEditor(editor) })
}

beforeEach(() => {
  linkTasks.mockClear()
  unlinkTasks.mockClear()
  createTask.mockReset().mockResolvedValue(makeTask())
  updateTask.mockReset().mockResolvedValue(true)
  deleteTask.mockReset().mockResolvedValue(true)
})

describe('TaskEditor : ouverture', () => {
  it('ne rend rien tant qu\'aucun éditeur n\'est ouvert', () => {
    hydrate()
    render(<TaskEditor />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ne rend rien pour un lecteur, même si `openEditor` a été appelé', () => {
    // Les trois points d'ouverture filtrent déjà sur `canEdit` ; ceci est le dernier verrou.
    hydrate([], 'viewer')
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ne rend rien si la tâche à éditer a disparu du store', () => {
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 'fantôme' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('titre la modale selon le type et le mode', () => {
    const task = makeTask({ id: 't1', type: 'group', title: 'Phase 1' })
    hydrate([task])
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'milestone' })
    expect(screen.getByRole('dialog', { name: 'Nouveau jalon' })).toBeInTheDocument()
    open({ mode: 'edit', taskId: 't1' })
    expect(screen.getByRole('dialog', { name: 'Modifier le groupe' })).toBeInTheDocument()
  })

  it('repart d\'un formulaire vierge quand on passe de « + Tâche » à « + Jalon »', async () => {
    // Les deux ouvertures sont en mode `create` : sans le type dans la clé de remontage, l'état
    // du premier formulaire (titre déjà saisi) survivrait au changement de type.
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    await userEvent.type(screen.getByLabelText('Titre'), 'Brouillon')
    open({ mode: 'create', parentId: null, type: 'milestone' })
    expect(screen.getByLabelText('Titre')).toHaveValue('')
  })
})

describe('TaskEditor : création', () => {
  it('crée une tâche avec les valeurs par défaut du projet', async () => {
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    await userEvent.type(screen.getByLabelText('Titre'), '  Maquettes  ')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))

    expect(createTask).toHaveBeenCalledTimes(1)
    expect(createTask).toHaveBeenCalledWith({
      title: 'Maquettes',
      type: 'task',
      startDate: TODAY,
      endDate: '2026-09-17',
      progress: 0,
      color: '#FF8A3D',
      assigneeId: null,
      parentId: null,
    })
    expect(useGanttStore.getState().editor).toBeNull()
  })

  it('une tâche neuve peut naître « à confirmer » ; un groupe n’a pas la case', async () => {
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'milestone' })
    await userEvent.type(screen.getByLabelText('Titre'), 'Ventes')
    await userEvent.click(screen.getByLabelText('Date à confirmer'))
    expect(screen.getByText(/Le losange sera creux/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Ventes', aConfirmer: true }))
    open({ mode: 'create', parentId: null, type: 'group' })
    expect(screen.queryByLabelText('Date à confirmer')).toBeNull()
  })

  it('un jalon part sur un seul jour, sans avancement ni champ « Fin »', async () => {
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'milestone' })
    expect(screen.queryByLabelText('Fin')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Avancement')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Titre'), 'Kick-off')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ type: 'milestone', startDate: TODAY, endDate: TODAY, progress: 0 }))
  })

  it('un groupe part sans parent ni assigné', async () => {
    hydrate([makeTask({ id: 'g1', type: 'group', title: 'Phase 1' })])
    render(<TaskEditor />)
    open({ mode: 'create', parentId: 'g1', type: 'group' })
    expect(screen.queryByLabelText('Groupe')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Assigné à')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Titre'), 'Phase 2')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ type: 'group', parentId: null, assigneeId: null, progress: 0 }))
  })

  it('reprend le groupe et l\'assigné choisis', async () => {
    hydrate([makeTask({ id: 'g1', type: 'group', title: 'Phase 1' })])
    render(<TaskEditor />)
    open({ mode: 'create', parentId: 'g1', type: 'task' })
    await userEvent.type(screen.getByLabelText('Titre'), 'Ateliers')
    await userEvent.selectOptions(screen.getByLabelText('Assigné à'), 'u1')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ parentId: 'g1', assigneeId: 'u1' }))
  })

  it('passer le type à « Jalon » masque la fin et normalise les dates', async () => {
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    await userEvent.type(screen.getByLabelText('Titre'), 'Livraison')
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'milestone')
    expect(screen.queryByLabelText('Fin')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ type: 'milestone', endDate: TODAY }))
  })

  it('choisit la couleur suivante de la palette, et respecte celle qu\'on sélectionne', async () => {
    hydrate([makeTask({ id: 't1', color: '#FF8A3D' })])
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    await userEvent.type(screen.getByLabelText('Titre'), 'X')
    expect(screen.getByRole('button', { name: 'rose' })).toHaveAttribute('aria-pressed', 'true')
    // La coche est le SEUL repère visuel de la sélection : `brutal-focus` pose `outline-none`,
    // qui efface le liseré pointillé utilisé ailleurs dans l'application.
    expect(screen.getByRole('button', { name: 'rose' })).toHaveTextContent('✓')
    expect(screen.getByRole('button', { name: 'violet' })).not.toHaveTextContent('✓')
    await userEvent.click(screen.getByRole('button', { name: 'violet' }))
    expect(screen.getByRole('button', { name: 'violet' })).toHaveTextContent('✓')
    expect(screen.getByRole('button', { name: 'rose' })).not.toHaveTextContent('✓')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ color: '#A78BFA' }))
  })

  it('un échec de persistance laisse la modale ouverte', async () => {
    createTask.mockResolvedValue(null)
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    await userEvent.type(screen.getByLabelText('Titre'), 'Maquettes')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(useGanttStore.getState().editor).not.toBeNull()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('TaskEditor : validation inline', () => {
  it('refuse un titre vide sans rien envoyer', async () => {
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('Le titre est requis')
    expect(createTask).not.toHaveBeenCalled()
    expect(useGanttStore.getState().editor).not.toBeNull()
  })

  it('refuse une fin antérieure au début', async () => {
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    await userEvent.type(screen.getByLabelText('Titre'), 'X')
    await userEvent.clear(screen.getByLabelText('Fin'))
    await userEvent.type(screen.getByLabelText('Fin'), '2026-09-01')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('La fin ne peut pas précéder le début')
    expect(createTask).not.toHaveBeenCalled()
  })

  it('efface le message inline dès que la saisie devient valide', async () => {
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toBeInTheDocument()

    createTask.mockResolvedValue(null) // échec de persistance : la modale reste ouverte
    await userEvent.type(screen.getByLabelText('Titre'), 'Maquettes')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument()
    expect(createTask).toHaveBeenCalledTimes(1)
  })
})

describe('TaskEditor : modification', () => {
  const existing = () => makeTask({
    id: 't1', title: 'Cadrage', startDate: '2026-09-10', endDate: '2026-09-12',
    progress: 20, color: '#5B9DFF', assigneeId: null, parentId: null,
  })

  it('n\'envoie QUE les champs réellement modifiés', async () => {
    hydrate([existing()])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.clear(screen.getByLabelText('Titre'))
    await userEvent.type(screen.getByLabelText('Titre'), 'Cadrage v2')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(updateTask).toHaveBeenCalledWith('t1', { title: 'Cadrage v2' })
    expect(useGanttStore.getState().editor).toBeNull()
  })

  it('cocher « Date à confirmer » l’envoie, décocher la confirme', async () => {
    hydrate([existing()])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.click(screen.getByLabelText('Date à confirmer'))
    expect(screen.getByText(/La barre sera hachurée/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(updateTask).toHaveBeenCalledWith('t1', { aConfirmer: true })

    updateTask.mockClear()
    hydrate([{ ...existing(), aConfirmer: true }])
    open({ mode: 'edit', taskId: 't1' })
    expect(screen.getByLabelText('Date à confirmer')).toBeChecked()
    await userEvent.click(screen.getByLabelText('Date à confirmer'))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(updateTask).toHaveBeenCalledWith('t1', { aConfirmer: false })
  })

  it('une tâche d’avant la colonne (sans la case) n’écrit pas « non » en enregistrant', async () => {
    hydrate([existing()])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.clear(screen.getByLabelText('Titre'))
    await userEvent.type(screen.getByLabelText('Titre'), 'Cadrage v3')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(updateTask).toHaveBeenCalledWith('t1', { title: 'Cadrage v3' })
  })

  it('n\'écrit rien quand rien n\'a changé, et referme quand même', async () => {
    hydrate([existing()])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(updateTask).not.toHaveBeenCalled()
    expect(useGanttStore.getState().editor).toBeNull()
  })

  it('préremplit tous les champs depuis la tâche', () => {
    hydrate([existing()])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    expect(screen.getByLabelText('Titre')).toHaveValue('Cadrage')
    expect(screen.getByLabelText('Début')).toHaveValue('2026-09-10')
    expect(screen.getByLabelText('Fin')).toHaveValue('2026-09-12')
    expect(screen.getByLabelText('Avancement')).toHaveValue('20')
    expect(screen.getByRole('button', { name: 'bleu' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('convertir une tâche en jalon force la fin sur le début', async () => {
    hydrate([existing()])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'milestone')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(updateTask).toHaveBeenCalledWith('t1', { type: 'milestone', endDate: '2026-09-10', progress: 0 })
  })

  it('un groupe ne propose pas de changer de type', () => {
    hydrate([makeTask({ id: 'g1', type: 'group', title: 'Phase 1' })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 'g1' })
    expect(screen.queryByLabelText('Type')).not.toBeInTheDocument()
  })

  it('un groupe ne se propose pas lui-même comme parent', () => {
    hydrate([makeTask({ id: 'g1', type: 'group', title: 'Phase 1' }), makeTask({ id: 'g2', type: 'group', title: 'Phase 2' })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 'g1' })
    expect(screen.queryByLabelText('Groupe')).not.toBeInTheDocument()
  })
})

describe('TaskEditor : suppression', () => {
  it('supprime après confirmation et referme la modale', async () => {
    hydrate([makeTask({ id: 't1', title: 'Cadrage' })])
    render(<TaskEditor />)
    monterConfirmation()
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    await repondreA('Supprimer « Cadrage » ?', 'Supprimer')
    expect(deleteTask).toHaveBeenCalledWith('t1')
    expect(useGanttStore.getState().editor).toBeNull()
  })

  it('ne supprime rien si la confirmation est refusée', async () => {
    hydrate([makeTask({ id: 't1', title: 'Cadrage' })])
    render(<TaskEditor />)
    monterConfirmation()
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    await repondreA('Supprimer « Cadrage » ?', 'Annuler')
    expect(deleteTask).not.toHaveBeenCalled()
    expect(useGanttStore.getState().editor).not.toBeNull()
  })

  it('prévient qu\'un groupe emporte ses tâches', async () => {
    hydrate([makeTask({ id: 'g1', type: 'group', title: 'Phase 1' })])
    render(<TaskEditor />)
    monterConfirmation()
    open({ mode: 'edit', taskId: 'g1' })
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    expect(await screen.findByRole('dialog', { name: 'Supprimer le groupe « Phase 1 » et toutes ses tâches ?' })).toBeInTheDocument()
  })

  it('ne propose pas la suppression à la création', () => {
    hydrate()
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'task' })
    expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument()
  })
})

describe('TaskEditor : pertes de donnée silencieuses', () => {
  it('l’avancement se règle au curseur et se choisit par paliers, envoyé en nombre', async () => {
    hydrate([makeTask({ id: 't1', progress: 30 })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    fireEvent.change(screen.getByLabelText('Avancement'), { target: { value: '45' } })
    expect(screen.getByText('45 %')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '75 %' }))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(updateTask).toHaveBeenCalledWith('t1', { progress: 75 })
  })

  it('la durée se lit et déplace la fin ; déplacer le début garde la durée', async () => {
    hydrate([makeTask({ id: 't1', startDate: '2026-09-01', endDate: '2026-09-05' })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    expect(screen.getByLabelText('Durée, en jours')).toHaveValue(5)
    fireEvent.change(screen.getByLabelText('Durée, en jours'), { target: { value: '12' } })
    expect(screen.getByLabelText('Fin')).toHaveValue('2026-09-12')
    fireEvent.change(screen.getByLabelText('Début'), { target: { value: '2026-09-10' } })
    expect(screen.getByLabelText('Fin')).toHaveValue('2026-09-21')
  })

  it('les notes s’enregistrent, et ne s’envoient pas si on n’y a pas touché', async () => {
    hydrate([makeTask({ id: 't1', title: 'A' })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.type(screen.getByLabelText('Titre'), 'b')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(updateTask).toHaveBeenCalledWith('t1', { title: 'Ab' })
  })

  it('les notes tapées partent avec la tâche', async () => {
    hydrate([makeTask({ id: 't1' })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.type(screen.getByLabelText('Notes'), 'Code 1234')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(updateTask).toHaveBeenCalledWith('t1', { notes: 'Code 1234' })
  })

  it('des notes déjà écrites se lisent mises en page ; une case se coche en lisant, enregistrée aussitôt', async () => {
    hydrate([makeTask({ id: 't1', type: 'milestone', notes: '# Réunion du 12\n- [ ] Envoyer le devis\n**Décidé** : on garde la salle' })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    const notes = screen.getByTestId('notes-tache')
    expect(within(notes).getByRole('heading', { name: 'Réunion du 12' })).toBeInTheDocument()
    expect(within(notes).getByText('Décidé').tagName).toBe('STRONG')
    await userEvent.click(within(notes).getByRole('checkbox', { name: 'Envoyer le devis' }))
    expect(updateTask).toHaveBeenCalledWith('t1', { notes: '# Réunion du 12\n- [x] Envoyer le devis\n**Décidé** : on garde la salle' })
    expect(within(notes).getByRole('checkbox', { name: 'Envoyer le devis' })).toBeChecked()
    // « Modifier » ouvre le champ, avec le texte tel qu'on le lit.
    await userEvent.click(within(notes).getByRole('button', { name: 'Modifier' }))
    expect(within(notes).getByRole('textbox')).toHaveTextContent('Envoyer le devis')
  })

  it('« Écrire en grand » élargit la fenêtre pour un compte rendu', async () => {
    hydrate([makeTask({ id: 't1' })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    const dialog = screen.getByRole('dialog')
    expect(dialog.className).toContain('sm:max-w-lg')
    await userEvent.click(screen.getByRole('button', { name: 'Écrire en grand' }))
    expect(dialog.className).toContain('sm:max-w-3xl')
    expect(screen.getByRole('button', { name: 'Réduire' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('un lecteur lit les notes d’une tâche, sans aucun champ', () => {
    hydrate([makeTask({ id: 't1', title: 'Bilan', notes: '- Salle trop petite' })], 'viewer')
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    const dialog = screen.getByRole('dialog', { name: 'Bilan' })
    expect(within(dialog).getByRole('listitem')).toHaveTextContent('Salle trop petite')
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('convertir une tâche en jalon annonce nommément ce qui sera perdu', async () => {
    hydrate([makeTask({ id: 't1', startDate: '2026-09-01', endDate: '2026-09-09', progress: 60 })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    expect(screen.queryByRole('status')).toBeNull()

    await userEvent.selectOptions(screen.getByLabelText('Type'), 'milestone')
    const warning = screen.getByRole('status')
    expect(warning).toHaveTextContent('2026-09-09')
    expect(warning).toHaveTextContent('60 %')

    // Et l'avertissement disparaît si l'utilisateur se ravise.
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'task')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('n\'avertit pas quand la conversion ne détruit rien', async () => {
    hydrate([makeTask({ id: 't1', startDate: '2026-09-01', endDate: '2026-09-01', progress: 0 })])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 't1' })
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'milestone')
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('TaskEditor : groupes enchaînés', () => {
  const logistique = makeTask({ id: 'g1', type: 'group', title: 'Logistique' })
  const l1 = makeTask({ id: 'l1', parentId: 'g1', startDate: '2026-10-01', endDate: '2026-10-10' })
  const com = makeTask({ id: 'g2', type: 'group', title: 'Communication' })

  it('« Commence après » lie le groupe en le poussant derrière celui choisi', async () => {
    hydrate([logistique, l1, com])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 'g2' })
    await userEvent.selectOptions(screen.getByLabelText('Commence après'), 'g1')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(linkTasks).toHaveBeenCalledWith('g1', 'g2', { pousser: true })
    expect(unlinkTasks).not.toHaveBeenCalled()
  })

  it('« Rien : libre » retire le lien existant', async () => {
    hydrate([logistique, l1, com], 'owner', [{ id: 'd1', projectId: 'p1', fromTaskId: 'g1', toTaskId: 'g2' }])
    render(<TaskEditor />)
    open({ mode: 'edit', taskId: 'g2' })
    expect(screen.getByLabelText('Commence après')).toHaveValue('g1')
    await userEvent.selectOptions(screen.getByLabelText('Commence après'), '')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(unlinkTasks).toHaveBeenCalledWith('d1')
    expect(linkTasks).not.toHaveBeenCalled()
  })

  it('une tâche neuve dans un groupe qui en attend un autre naît après lui', () => {
    hydrate([logistique, l1, com], 'owner', [{ id: 'd1', projectId: 'p1', fromTaskId: 'g1', toTaskId: 'g2' }])
    render(<TaskEditor />)
    open({ mode: 'create', parentId: 'g2', type: 'task' })
    expect(screen.getByLabelText('Début')).toHaveValue('2026-10-11')
  })

  it('« Groupe suivant » propose de lier au groupe précédent', async () => {
    hydrate([logistique, l1])
    render(<TaskEditor />)
    open({ mode: 'create', parentId: null, type: 'group', afterTaskId: 'g1' })
    expect(screen.getByRole('checkbox', { name: 'Lier au groupe précédent' })).toBeChecked()
    await userEvent.type(screen.getByLabelText('Titre'), 'Communication')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ type: 'group', after: { taskId: 'g1', link: true } }))
  })
})
