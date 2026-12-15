import { test, expect, type Browser } from '@playwright/test'
import { loginAs } from './helpers'

async function signUp(browser: Browser, email: string) {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await page.goto('/e2e-login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mot de passe').fill('password123')
  await page.getByRole('button', { name: 'Créer le compte' }).click()
  await page.waitForURL('**/projects')
  return { ctx, page }
}

test('inviter par lien : plusieurs personnes, le rôle suit, le lien se coupe', async ({ page, browser }) => {
  // Trois comptes et cinq passages par le lien : plus long que les 30 s par défaut.
  test.setTimeout(120_000)
  await loginAs(page, 'alice')
  await page.goto('/projects')
  await page.getByRole('button', { name: 'Nouveau projet' }).click()
  const nom = `Lien ${Date.now()}`
  await page.getByLabel('Nom du projet').fill(nom)
  await page.getByRole('button', { name: 'Créer' }).click()
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/)
  const projectUrl = page.url()

  await page.getByRole('navigation', { name: 'Sections du projet' }).getByRole('link', { name: 'Membres' }).click()
  await page.waitForURL('**/membres')
  const section = page.getByTestId('lien-invitation')
  await section.getByRole('button', { name: 'Créer un lien' }).click()
  const champ = section.getByTestId('lien-invitation-url')
  await expect(champ).toHaveValue(/\/rejoindre\/[0-9a-f]{64}$/)
  const url = await champ.inputValue()

  // Sans compte : la connexion d'abord, avec le lien en `next` et une phrase qui dit pourquoi.
  const anon = await browser.newContext()
  const anonPage = await anon.newPage()
  await anonPage.goto(url)
  await expect(anonPage).toHaveURL(/\/login\?next=%2Frejoindre%2F/)
  await expect(anonPage.getByText('On t’invite sur un projet')).toBeVisible()
  await anon.close()

  // Une première personne : la page nomme le projet et le rôle, rien ne se fait sans le geste.
  const stamp = Date.now()
  const henri = await signUp(browser, `henri-${stamp}@test.local`)
  await henri.page.goto(url)
  await expect(henri.page.getByRole('heading', { name: nom })).toBeVisible()
  await expect(henri.page.getByText('Tu pourras modifier le planning')).toBeVisible()
  await henri.page.getByRole('button', { name: 'Rejoindre le projet' }).click()
  await expect(henri.page).toHaveURL(projectUrl)
  await expect(henri.page.getByText('Lecture seule')).toHaveCount(0)
  // Rouvrir le lien, déjà membre : on va droit au projet.
  await henri.page.goto(url)
  await expect(henri.page).toHaveURL(projectUrl)
  await henri.ctx.close()

  // Le lien passe en lecture : le même lien, la personne suivante entre en lecteur.
  await section.getByLabel('Rôle donné par le lien').selectOption('viewer')
  await expect(page.getByText('Le lien fait désormais entrer en lecteur')).toBeVisible()
  await expect(champ).toHaveValue(url)
  const ines = await signUp(browser, `ines-${stamp}@test.local`)
  await ines.page.goto(url)
  await expect(ines.page.getByText('Tu pourras consulter le planning')).toBeVisible()
  await ines.page.getByRole('button', { name: 'Rejoindre le projet' }).click()
  await expect(ines.page).toHaveURL(projectUrl)
  await expect(ines.page.getByText('Lecture seule')).toBeVisible()

  // Coupé : le lien ne mène plus nulle part ; les membres restent.
  await section.getByRole('button', { name: 'Désactiver le lien' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Désactiver', exact: true }).click()
  await expect(section.getByRole('button', { name: 'Créer un lien' })).toBeVisible()
  const jules = await signUp(browser, `jules-${stamp}@test.local`)
  await jules.page.goto(url)
  await expect(jules.page.getByText('Ce lien d’invitation ne marche plus')).toBeVisible()
  await jules.ctx.close()
  await ines.ctx.close()

  await page.reload()
  const membres = page.getByRole('region', { name: 'Membres' }).getByTestId('members-list')
  await expect(membres).toContainText(`henri-${stamp}@test.local`)
  await expect(membres).toContainText(`ines-${stamp}@test.local`)
})
