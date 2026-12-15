import { test, expect, type Page } from '@playwright/test'
import { loginAs } from './helpers'

/**
 * Dates RELATIVES à aujourd'hui, même convention que `gantt-drag.spec.ts` : la plage affichée
 * est calculée autour du jour courant et la vue recentrée dessus. Des dates en dur sortiraient
 * du champ de vision au bout de quelques semaines et le glissement viserait le vide.
 */
function isoInDays(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function addTask(page: Page, title: string, startInDays: number, endInDays: number) {
  await page.getByRole('button', { name: '+ Tâche' }).click()
  const d = page.getByRole('dialog')
  await d.getByLabel('Titre').fill(title)
  await d.getByLabel('Début').fill(isoInDays(startInDays))
  await d.getByLabel('Fin').fill(isoInDays(endInDays))
  await d.getByRole('button', { name: 'Créer' }).click()
  const bar = page.locator('[data-task-id]', { hasText: title })
  await expect(bar).toHaveCount(1)
  // Les coordonnées de souris calculées plus bas viseraient hors écran si la barre n'était pas
  // dans le champ de vision : `toBeVisible` ne le dit pas (une boîte à x négatif est « visible »).
  await expect(bar).toBeInViewport()
  return bar
}

async function linkByDrag(page: Page, fromTitle: string, toTitle: string) {
  const from = page.locator('[data-task-id]', { hasText: fromTitle })
  const to = page.locator('[data-task-id]', { hasText: toTitle })
  const handle = from.getByRole('button', { name: 'Créer une dépendance' })
  const h = (await handle.boundingBox())!
  const t = (await to.boundingBox())!
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
  await page.mouse.down()
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 8 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await loginAs(page, 'alice')
  await page.goto('/projects')
  await page.getByRole('button', { name: 'Nouveau projet' }).click()
  await page.getByLabel('Nom du projet').fill(`Deps ${Date.now()}`)
  await page.getByRole('button', { name: 'Créer' }).click()
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/)
  await addTask(page, 'A', 4, 6)
  await addTask(page, 'B', 10, 12)
})

test('créer une dépendance par drag, refuser le cycle, supprimer au clavier', async ({ page }) => {
  await linkByDrag(page, 'A', 'B')
  await expect(page.locator('svg [data-dep-id]')).toHaveCount(1)

  await linkByDrag(page, 'B', 'A')
  await expect(page.getByText('Dépendance refusée : cela créerait un cycle')).toBeVisible()
  await expect(page.locator('svg [data-dep-id]')).toHaveCount(1)

  await linkByDrag(page, 'A', 'B')
  await expect(page.getByText('Cette dépendance existe déjà')).toBeVisible()

  await page.locator('svg [data-dep-id]').last().dispatchEvent('click')
  await page.keyboard.press('Delete')
  await expect(page.locator('svg [data-dep-id]')).toHaveCount(0)

  // La suppression est PERSISTÉE, pas seulement retirée du dessin.
  await page.reload()
  await expect(page.locator('svg [data-dep-id]')).toHaveCount(0)
})

/**
 * La poignée de liaison est cachée par l'OPACITÉ, jamais par un rendu conditionnel : l'écrire
 * `{hovered && <button/>}` la ferait apparaître sous le pointeur au moment même où l'on presse,
 * et le geste partirait d'un élément qui vient de naître. Ce test tient cette distinction — il
 * échoue si la poignée quitte le document au repos, alors que l'œil ne verrait aucune différence.
 */
test('la poignée de liaison est invisible au repos et reste saisissable', async ({ page }) => {
  const handle = page.locator('[data-task-id]', { hasText: 'A' }).getByRole('button', { name: 'Créer une dépendance' })

  // Pointeur à l'écart de toute barre.
  await page.mouse.move(5, 5)
  await expect(handle).toHaveCSS('opacity', '0')
  // Toujours dans le document, et à sa taille : c'est ce qui garde la cible du geste stable.
  const box = (await handle.boundingBox())!
  expect(box.width).toBeGreaterThan(0)

  // Elle se montre au survol de la barre, pas seulement d'elle-même.
  await page.locator('[data-task-id]', { hasText: 'A' }).hover()
  await expect(handle).toHaveCSS('opacity', '1')

  // Et le geste aboutit depuis la position mesurée au repos.
  await linkByDrag(page, 'A', 'B')
  await expect(page.locator('svg [data-dep-id]')).toHaveCount(1)
})

test('Suppr supprime la tâche sélectionnée après confirmation, Échap désélectionne', async ({ page }) => {
  const a = page.locator('[data-task-id]', { hasText: 'A' })
  await a.click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Delete')
  await expect(page.locator('[data-task-id]')).toHaveCount(2)

  await a.click()
  await page.keyboard.press('Delete')
  await page.getByRole('dialog', { name: /^Supprimer « / }).getByRole('button', { name: 'Supprimer' }).click()
  await expect(page.locator('[data-task-id]')).toHaveCount(1)

  await page.reload()
  await expect(page.locator('[data-task-id]')).toHaveCount(1)
})

test('déplacer une tâche emmène celle qui l’attend, et le décalage est enregistré', async ({ page }) => {
  await linkByDrag(page, 'A', 'B')
  await expect(page.locator('svg [data-dep-id]')).toHaveCount(1)

  // A (J+4 → J+6) glisse de cinq jours : elle finit à J+11, B (J+10) doit partir le lendemain.
  const a = page.locator('[data-task-id]', { hasText: 'A' }).first()
  const box = (await a.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 5 * 40, box.y + box.height / 2, { steps: 10 })
  await page.mouse.up()
  // La question annonce déjà la suivante qu'elle emmène.
  const question = page.getByRole('dialog', { name: 'Laisser « A » ici ?' })
  await expect(question).toContainText('Une tâche qui en dépend est décalée avec elle.')
  await question.getByRole('button', { name: 'Laisser ici' }).click()

  const b = page.locator('[data-task-id]', { hasText: 'B' }).first()
  await expect(b).toHaveAttribute('title', `B — ${isoInDays(12)} → ${isoInDays(14)}`)
  await expect(page.getByText('La tâche suivante a été décalée')).toBeVisible()
  await expect(page.locator('svg [data-conflict]')).toHaveCount(0)

  await page.reload()
  await expect(page.locator('[data-task-id]', { hasText: 'B' }).first()).toHaveAttribute('title', `B — ${isoInDays(12)} → ${isoInDays(14)}`)
})
