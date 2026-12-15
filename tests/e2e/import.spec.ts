import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

function isoInDays(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function createProject(page: Page, name: string) {
  await page.goto('/projects')
  await page.getByRole('button', { name: 'Nouveau projet' }).click()
  await page.getByLabel('Nom du projet').fill(name)
  await page.getByRole('button', { name: 'Créer' }).click()
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/)
}

/**
 * L'aller-retour complet : le texte d'avis exporté, corrigé comme on le ferait dans une
 * conversation (une tâche renommée et décalée, une tâche neuve dans un groupe neuf, liée à la
 * première), réimporté — l'aperçu dit chaque changement, et la base les garde après rechargement.
 */
test('importer des corrections : aperçu puis application', async ({ page }) => {
  test.setTimeout(90_000)
  await loginAs(page, 'alice')
  await createProject(page, `Import ${Date.now()}`)

  await page.getByRole('button', { name: '+ Tâche' }).click()
  const nouvelle = page.getByRole('dialog', { name: 'Nouvelle tâche' })
  await nouvelle.getByLabel('Titre').fill('Maquettes')
  await nouvelle.getByLabel('Début').fill(isoInDays(0))
  await nouvelle.getByLabel('Fin').fill(isoInDays(4))
  await nouvelle.getByRole('button', { name: 'Créer' }).click()
  await expect(page.locator('[data-task-id]', { hasText: 'Maquettes' })).toHaveCount(1)

  await page.getByRole('button', { name: 'Exporter' }).click()
  const telechargement = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Télécharger en texte (.md)' }).click()
  const exporte = (await readFile((await (await telechargement).path())!)).toString('utf8')

  const corrige = exporte
    .split('\n')
    .map((l) => (l.includes('| Maquettes |') ? l.replace('| Maquettes |', '| Maquettes v2 |').replace(`| ${isoInDays(4)} |`, `| ${isoInDays(6)} |`) : l))
    .join('\n')
    .replace('## Pour renvoyer', [
      '### Validation', '',
      '| # | Réf | Tâche | Type | Début | Fin | Durée | Avancement | Responsable | Dépend de |',
      '|---|---|---|---|---|---|---|---|---|---|',
      `| 2 |  | Relecture client | tâche | ${isoInDays(7)} | ${isoInDays(9)} | 3 j | 0 % | — | #1 |`,
      '', '## Pour renvoyer',
    ].join('\n'))

  // Le bouton dédié, à côté d'« Exporter » ; l'entrée du menu y mène aussi.
  await page.getByRole('button', { name: 'Exporter' }).click()
  await expect(page.getByRole('menuitem', { name: 'Importer une correction…' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByTestId('bouton-importer').click()
  const dialogue = page.getByRole('dialog', { name: 'Importer une correction' })
  await dialogue.getByLabel('Texte corrigé').fill(corrige)
  await dialogue.getByRole('button', { name: 'Lire la correction' }).click()

  await expect(dialogue.getByTestId('import-groupes')).toContainText('Validation')
  await expect(dialogue.getByTestId('import-creations')).toContainText('Relecture client')
  await expect(dialogue.getByTestId('import-modifications')).toContainText('« Maquettes » → « Maquettes v2 »')
  await expect(dialogue.getByTestId('import-liens-ajoutes')).toContainText('Maquettes v2 → Relecture client')
  await expect(dialogue.getByTestId('import-avertissements')).toHaveCount(0)
  await dialogue.getByRole('button', { name: 'Appliquer 4 changements' }).click()
  await expect(dialogue).toHaveCount(0)

  await page.reload()
  await expect(page.locator('[data-task-id]', { hasText: 'Maquettes v2' })).toHaveCount(1)
  await expect(page.locator('[data-task-id]', { hasText: 'Relecture client' })).toHaveCount(1)
  await expect(page.getByText('Validation', { exact: true }).first()).toBeVisible()

  // L'historique garde la trace de l'import, avec l'auteur et le détail.
  await page.getByRole('link', { name: 'Historique' }).click()
  const historique = page.getByTestId('historique')
  await expect(historique).toContainText('a modifié « Maquettes v2 »')
  await expect(historique).toContainText('Nom : « Maquettes » → « Maquettes v2 »')
  await expect(historique).toContainText('a créé la tâche « Relecture client »')
  await expect(historique).toContainText('a relié « Maquettes v2 » à « Relecture client »')
  await expect(historique).toContainText('Aujourd’hui')
})
