import { test, expect, devices, type Page } from '@playwright/test'
import { loginAs, TICKETS_PROJECT } from './helpers'

/**
 * Un téléphone en portrait : écran étroit, pas de survol, pointeur grossier. `isMobile` fait
 * aussi passer le navigateur en émulation mobile, d'où `(hover: none)` pour les commandes
 * révélées au toucher.
 */
test.use({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 } })

const DEMO = '/projects/c0000000-0000-0000-0000-000000000001'

async function createProject(page: Page, name: string) {
  await page.goto('/projects')
  await page.getByRole('button', { name: 'Nouveau projet' }).click()
  await page.getByLabel('Nom du projet').fill(name)
  await page.getByRole('button', { name: 'Créer' }).click()
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/)
}

/**
 * Nettoyage de fin de test, par l'UI : la carte est cherchée par son nom EXACT, propre au test
 * (`Date.now()`), si bien qu'on ne supprime jamais que le projet que ce test a créé. Un projet à
 * nom démesuré laissé en base ferait déborder la liste des runs suivants.
 */
async function deleteOwnProject(page: Page, name: string) {
  await page.goto('/projects')
  const card = page.getByRole('article', { name, exact: true })
  if ((await card.count()) === 0) return
  await expect(card).toHaveCount(1)
  await card.getByRole('button', { name: 'Actions du projet' }).click()
  await page.getByRole('menuitem', { name: 'Supprimer' }).click()
  // La question cite le projet visé : on vérifie que c'est bien le nôtre.
  await page.getByRole('dialog', { name: `Supprimer « ${name} » et toutes ses tâches ?` }).getByRole('button', { name: 'Supprimer' }).click()
  await expect(card).toHaveCount(0)
}

test('la liste et la connexion tiennent dans la largeur du téléphone', async ({ page }) => {
  await page.goto('/login')
  // Aucun défilement horizontal du document : c'est la définition d'une page qui « tient ».
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(page.getByRole('button', { name: /Passer au thème/ })).toBeVisible()

  await loginAs(page, 'alice')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(page.getByRole('button', { name: 'Menu du compte' })).toBeInViewport()
  await expect(page.getByTestId('projects-summary')).toBeVisible()
})

test('en portrait, le projet s’ouvre en liste ; la frise reste à un geste', async ({ page }) => {
  await loginAs(page, 'alice')
  await page.goto(DEMO)

  // La liste par défaut sur un téléphone : « qu'est-ce que je fais cette semaine ? ».
  const liste = page.getByTestId('gantt-liste')
  await expect(liste).toBeVisible()
  await expect(liste.getByRole('heading', { name: 'Cette semaine' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  await page.getByRole('group', { name: 'Vue' }).getByRole('button', { name: 'Frise' }).click()
  await expect(liste).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  // La sidebar laisse plus de la moitié de l'écran à la frise.
  const sidebar = (await page.getByTestId('gantt-sidebar').boundingBox())!
  expect(sidebar.width).toBeLessThan(390 / 2)

  // Le recentrage initial tient compte de cette largeur : aujourd'hui est dans la partie visible.
  const today = (await page.getByTestId('today-line').boundingBox())!
  expect(today.x).toBeGreaterThan(sidebar.width)
  expect(today.x).toBeLessThan(390)

  // Sur un téléphone, une ligne ne garde que « ⋯ », visible sans survol.
  const actions = page.locator('[data-row-task-id]', { hasText: 'Ateliers' }).getByRole('button', { name: /Actions/ })
  await expect(actions).toHaveCSS('opacity', '1')

  // Le choix est retenu sur l'appareil.
  await page.reload()
  await expect(page.getByTestId('gantt-sidebar')).toBeVisible()
  await expect(page.getByTestId('gantt-liste')).toHaveCount(0)
})

test('en paysage, le diagramme retrouve sa mise en page de bureau', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await loginAs(page, 'alice')
  await page.goto(DEMO)

  const sidebar = (await page.getByTestId('gantt-sidebar').boundingBox())!
  expect(sidebar.width).toBe(300)
  // La barre de synthèse s'efface sur une fenêtre basse : la place va au diagramme.
  await expect(page.getByTestId('gantt-summary')).toBeHidden()
  // Trois lignes au moins restent visibles sous l'en-tête et la barre d'outils.
  const rows = page.locator('[data-row-task-id]')
  await expect(rows.nth(2)).toBeInViewport()
})

test('l\'en-tête de projet passe sur deux rangées, même avec un nom de 100 caractères', async ({ page }) => {
  await loginAs(page, 'alice')
  // Review Focus 2 : le nom le plus long qu'accepte la validation.
  const name = `Projet au nom interminable ${Date.now()} `.padEnd(100, 'x')
  try {
    await createProject(page, name)

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    const header = page.getByRole('banner')
    await expect(header.getByRole('heading', { name })).toBeVisible()
    const tabs = header.getByRole('navigation', { name: 'Sections du projet' })
    await expect(tabs.getByRole('link', { name: 'Membres' })).toBeInViewport()
    await expect(header.getByRole('button', { name: 'Menu du compte' })).toBeInViewport()
    // Le fil d'Ariane se réduit au nom : le lien « Projets » est masqué, le signe en tient lieu.
    await expect(header.getByRole('link', { name: 'Projets', exact: true })).toBeHidden()

    // Deux rangées : les onglets passent SOUS le nom du projet.
    const title = (await header.getByRole('heading').boundingBox())!
    const tabsBox = (await tabs.boundingBox())!
    expect(tabsBox.y).toBeGreaterThanOrEqual(title.y + title.height)
  } finally {
    await deleteOwnProject(page, name)
  }
})

test('un nom de projet long et sans espace ne fait pas déborder la liste', async ({ page }) => {
  await loginAs(page, 'alice')
  // Sans espace, le navigateur n'a aucun point de coupure : la carte doit couper le mot.
  const name = `Projetsansespace${Date.now()}`.padEnd(100, 'x')
  try {
    await createProject(page, name)
    await page.goto('/projects')
    await expect(page.getByRole('article', { name, exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  } finally {
    await deleteOwnProject(page, name)
  }
})

test('les pages Tickets et Membres tiennent dans la largeur du téléphone', async ({ page }) => {
  await loginAs(page, 'alice')
  // Lecture seule : « Projet tickets » et la page Membres du démo ne font que s'afficher.
  for (const path of [
    `/projects/${TICKETS_PROJECT.id}/tickets`,
    `/projects/${TICKETS_PROJECT.id}/tickets?vue=liste`,
    `${DEMO}/membres`,
  ]) {
    await page.goto(path)
    await expect(page.getByRole('banner')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390)
  }
  // Sur téléphone, les filtres sont derrière un bouton : les trois sélecteurs n'élargissent rien.
  await page.goto(`/projects/${TICKETS_PROJECT.id}/tickets`)
  await page.getByRole('button', { name: 'Filtres' }).click()
  await expect(page.getByRole('dialog', { name: 'Filtres' }).getByLabel('Statut')).toBeVisible()
  await page.keyboard.press('Escape')

  // La fenêtre d'un ticket (ouverte puis fermée sans enregistrer) : ses trois boutons de pied
  // restent dans le panneau, « Supprimer » compris.
  await page.getByRole('article', { name: /^#3 / }).dblclick()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const panel = (await dialog.boundingBox())!
  for (const name of ['Supprimer', 'Annuler', 'Enregistrer']) {
    const b = (await dialog.getByRole('button', { name, exact: true }).boundingBox())!
    expect(b.x, name).toBeGreaterThanOrEqual(panel.x)
    expect(b.x + b.width, name).toBeLessThanOrEqual(panel.x + panel.width)
  }
  await page.keyboard.press('Escape')
})
