import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchApp, makeUserDataDir, remoteRequests } from './launch'

const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name })

/** Native dialogs can't be clicked in tests, so the main process answers them instead. */
async function answerDialogs(app: ElectronApplication, answer: { save?: string; open?: string[] }) {
  await app.evaluate(({ dialog }, { save, open }) => {
    if (save) dialog.showSaveDialog = async () => ({ canceled: false, filePath: save })
    if (open) dialog.showOpenDialog = async () => ({ canceled: false, filePaths: open })
  }, answer)
}

async function addRecipe(page: Page, title: string, ingredient: string, crusts?: string) {
  await nav(page, 'Recipes').click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByLabel('Title').fill(title)
  if (crusts) {
    await page.getByRole('button', { name: 'Include a recipe' }).click()
    await page.getByLabel('Included recipe 1', { exact: true }).selectOption({ label: 'Pie crust' })
    await page.getByLabel('Included recipe 1 amount').fill(crusts)
  }
  await page.getByLabel('Ingredient 1 quantity').fill('2')
  await page.getByLabel('Ingredient 1 unit').fill('cups')
  await page.getByLabel('Ingredient 1 name').fill(ingredient)
  await page.getByLabel('Instructions').fill(`Use the ${ingredient}.`)
  await page.getByRole('button', { name: 'Save recipe' }).click()
  await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible()
}

test('exports a pie with its crust, and imports it into another collection', async () => {
  const sender = makeUserDataDir()
  const receiver = makeUserDataDir()
  const file = join(sender.dir, 'apple-pie.md')
  try {
    // One collection: export the apple pie.
    let { app, page } = await launchApp(sender.dir)
    await addRecipe(page, 'Pie crust', 'flour')
    await addRecipe(page, 'Apple pie', 'apples', '2')
    await answerDialogs(app, { save: file })
    await page.getByRole('button', { name: 'Export' }).click()
    await expect(page.getByRole('status')).toHaveText(`Saved the recipe to ${file}`)
    await app.close()

    expect(existsSync(file)).toBe(true)
    const markdown = readFileSync(file, 'utf8')
    expect(markdown).toContain('# Apple pie')
    expect(markdown).toContain('- 2 cups apples')
    expect(markdown).toContain('### Pie crust')
    expect(markdown).toContain('- 2 cups flour')

    // A friend's empty collection: import the file.
    ;({ app, page } = await launchApp(receiver.dir))
    await expect(page.getByText('No recipes yet')).toBeVisible()
    await answerDialogs(app, { open: [file] })
    await page.getByRole('button', { name: 'Import' }).click()
    await expect(page.getByText('Also adds Pie crust.')).toBeVisible()
    await page.getByRole('button', { name: 'Import 1 recipe' }).click()
    await expect(page.getByRole('status')).toHaveText('Imported 1 recipe.')
    await expect(page.getByText('2 recipes')).toBeVisible()
    await page.getByRole('button', { name: /^Apple pie/ }).click()
    await expect(page.getByRole('button', { name: 'Pie crust ×2' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Ingredients' })).toContainText('4 cups')

    // Importing it again offers to skip it.
    await nav(page, 'Recipes').click()
    await page.getByRole('button', { name: 'Import' }).click()
    await expect(page.getByText('You already have a recipe called “Apple pie”.')).toBeVisible()
    await app.close()

    expect(remoteRequests(sender.dir, [0])).toEqual([])
    expect(remoteRequests(receiver.dir, [0])).toEqual([])
  } finally {
    sender.cleanup()
    receiver.cleanup()
  }
})
