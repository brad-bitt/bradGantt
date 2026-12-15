import { expect, test, type Page } from '@playwright/test'
import { addMembership, loginAs, USERS } from './helpers'

function isoInDays(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function creerTache(page: Page, titre: string) {
  await page.getByRole('button', { name: '+ Tâche' }).click()
  const d = page.getByRole('dialog', { name: 'Nouvelle tâche' })
  await d.getByLabel('Titre').fill(titre)
  await d.getByLabel('Début').fill(isoInDays(0))
  await d.getByLabel('Fin').fill(isoInDays(3))
  await d.getByRole('button', { name: 'Créer' }).click()
}

/**
 * Deux personnes sur le même diagramme : ce que l'une crée apparaît chez l'autre sans recharger,
 * dans les deux sens. C'est la publication `supabase_realtime` qui le permet — sans elle, la
 * page marche, mais chacun ne voit que ses propres changements.
 *
 * Il faut le service Realtime de la pile locale (`supabase start` sans `-x realtime`) : sans lui,
 * ce test échoue, et c'est ce qu'il doit faire.
 */
test('un co-éditeur voit les changements de l’autre sans recharger', async ({ browser }) => {
  test.setTimeout(90_000)
  const alice = await (await browser.newContext()).newPage()
  await loginAs(alice, 'alice')
  await alice.goto('/projects')
  await alice.getByRole('button', { name: 'Nouveau projet' }).click()
  await alice.getByLabel('Nom du projet').fill(`À deux ${Date.now()}`)
  await alice.getByRole('button', { name: 'Créer' }).click()
  await alice.waitForURL(/\/projects\/[0-9a-f-]{36}$/)
  const projectId = alice.url().split('/').pop()!
  await addMembership(projectId, USERS.bob.id, 'editor')
  await creerTache(alice, 'Première')
  await expect(alice.locator('[data-task-id]', { hasText: 'Première' })).toHaveCount(1)

  const bob = await (await browser.newContext()).newPage()
  await loginAs(bob, 'bob')
  await bob.goto(`/projects/${projectId}`)
  await expect(bob.locator('[data-task-id]', { hasText: 'Première' })).toHaveCount(1)
  // Le canal met un instant à s'abonner côté Postgres après l'ouverture de la page.
  await bob.waitForTimeout(3000)

  await creerTache(alice, 'Ajoutée par Alice')
  await expect(bob.locator('[data-task-id]', { hasText: 'Ajoutée par Alice' })).toHaveCount(1, { timeout: 15_000 })

  await creerTache(bob, 'Ajoutée par Bob')
  await expect(alice.locator('[data-task-id]', { hasText: 'Ajoutée par Bob' })).toHaveCount(1, { timeout: 15_000 })
})
