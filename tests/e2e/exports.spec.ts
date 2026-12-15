import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

const DEMO = '/projects/c0000000-0000-0000-0000-0000000000e1'

/**
 * Les exports pour une présentation sortent pour de vrai : le PowerPoint (une archive zip), la
 * frise en PNG, le tableur à la française. Un test unitaire ne voit pas ce qui casse au
 * chargement de la bibliothèque PowerPoint dans le navigateur.
 */
test('Exporter donne un PowerPoint, une image et un tableur', async ({ page }) => {
  test.setTimeout(120_000)
  await loginAs(page, 'alice')
  await page.goto(DEMO)
  await expect(page.locator('[data-task-id]').first()).toBeVisible()

  const exporter = async (nom: string) => {
    await page.getByRole('button', { name: 'Exporter' }).click()
    const telechargement = page.waitForEvent('download', { timeout: 60_000 })
    await page.getByRole('menuitem', { name: nom }).click()
    const d = await telechargement
    return { nom: d.suggestedFilename(), octets: await readFile((await d.path())!) }
  }

  const pptx = await exporter('PowerPoint, Keynote, Slides (.pptx)')
  expect(pptx.nom).toBe('Festival Lumieres 2027.pptx')
  expect(pptx.octets.subarray(0, 2).toString()).toBe('PK') // une archive Office

  const png = await exporter('Image de la frise (.png)')
  expect(png.nom).toBe('Festival Lumieres 2027.png')
  expect(png.octets.subarray(1, 4).toString()).toBe('PNG')

  const csv = await exporter('Tableur Excel ou Sheets (.csv)')
  expect(csv.nom).toBe('Festival Lumieres 2027.csv')
  const texte = csv.octets.toString('utf8')
  expect(texte.startsWith('﻿N°;Groupe;Tâche')).toBe(true)
  expect(texte).toContain('Shortlist des artistes')
})
