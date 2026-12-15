import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

function isoInDays(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Une date pas encore sûre : la case se coche dans la fiche, la barre se hachure, la base la
 * garde après rechargement, et la décocher rend une barre pleine.
 */
test('date à confirmer : cochée, gardée, puis confirmée', async ({ page }) => {
  test.setTimeout(60_000)
  await loginAs(page, 'alice')
  await page.goto('/projects')
  await page.getByRole('button', { name: 'Nouveau projet' }).click()
  await page.getByLabel('Nom du projet').fill(`Flou ${Date.now()}`)
  await page.getByRole('button', { name: 'Créer' }).click()
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/)

  await page.getByRole('button', { name: '+ Tâche' }).click()
  const fiche = page.getByRole('dialog', { name: 'Nouvelle tâche' })
  await fiche.getByLabel('Titre').fill('Montage')
  await fiche.getByLabel('Début').fill(isoInDays(10))
  await fiche.getByLabel('Fin').fill(isoInDays(12))
  await fiche.getByLabel('Date à confirmer').check()
  await fiche.getByRole('button', { name: 'Créer' }).click()

  const barre = page.locator('[data-task-id]', { hasText: 'Montage' })
  await expect(barre).toHaveAttribute('data-a-confirmer', 'true')
  // L'alerte du projet le rappelle : la date arrive dans moins de 30 jours.
  await page.reload()
  await expect(barre).toHaveAttribute('data-a-confirmer', 'true')

  await barre.dblclick()
  const modifier = page.getByRole('dialog', { name: 'Modifier la tâche' })
  await expect(modifier.getByLabel('Date à confirmer')).toBeChecked()
  await modifier.getByLabel('Date à confirmer').uncheck()
  await modifier.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(barre).not.toHaveAttribute('data-a-confirmer', 'true')
  await page.reload()
  await expect(barre).not.toHaveAttribute('data-a-confirmer', 'true')
})
