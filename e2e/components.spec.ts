import { expect, test, type Page } from '@playwright/test'
import { launchApp, makeUserDataDir, remoteRequests } from './launch'

const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name })

async function openRecipe(page: Page, title: string) {
  await nav(page, 'Recipes').click()
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click()
  await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible()
}

async function addPie(page: Page, title: string, crusts: string, filling: string) {
  await nav(page, 'Recipes').click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByLabel('Title').fill(title)
  await page.getByRole('button', { name: 'Include a recipe' }).click()
  await page.getByLabel('Included recipe 1', { exact: true }).selectOption({ label: 'Pie crust' })
  await page.getByLabel('Included recipe 1 amount').fill(crusts)
  await page.getByLabel('Ingredient 1 quantity').fill('2')
  await page.getByLabel('Ingredient 1 unit').fill('cup')
  await page.getByLabel('Ingredient 1 name').fill(filling)
  await page.getByLabel('Instructions').fill(`Fill the crust with ${filling} and bake.`)
  await page.getByRole('button', { name: 'Save recipe' }).click()
  await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible()
}

test('two pies share one crust recipe, and changes to the crust reach both', async () => {
  const userData = makeUserDataDir()
  try {
    let { app, page } = await launchApp(userData.dir)

    // The shared crust.
    await page.getByRole('button', { name: 'Add recipe' }).click()
    await page.getByLabel('Title').fill('Pie crust')
    await page.getByLabel('Ingredient 1 quantity').fill('1 1/4')
    await page.getByLabel('Ingredient 1 unit').fill('cup')
    await page.getByLabel('Ingredient 1 name').fill('flour')
    await page.getByLabel('Instructions').fill('Rub the butter into the flour. Chill.')
    await page.getByRole('button', { name: 'Save recipe' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Pie crust' })).toBeVisible()

    await addPie(page, 'Apple pie', '2', 'apples')
    await addPie(page, 'Pecan pie', '1', 'pecans')

    // The apple pie shows the crust as its own section, doubled.
    await openRecipe(page, 'Apple pie')
    const ingredients = page.getByRole('region', { name: 'Ingredients' })
    await expect(ingredients.getByRole('heading', { level: 4 })).toHaveText([
      'Pie crust×2',
      'Apple pie'
    ])
    await expect(ingredients.getByText('2 1/2 cup')).toBeVisible()
    await expect(
      page.getByRole('region', { name: 'Instructions' }).getByRole('listitem')
    ).toHaveText([
      'Pie crust×2Rub the butter into the flour. Chill.',
      'Apple pieFill the crust with apples and bake.'
    ])
    await app.close()

    // After a restart, edit the crust once.
    ;({ app, page } = await launchApp(userData.dir, 1))
    await openRecipe(page, 'Pie crust')
    await expect(page.getByText('Used in')).toBeVisible()
    await page.getByRole('button', { name: 'Edit' }).click()
    await page.getByLabel('Ingredient 1 quantity').fill('1 1/2')
    await page.getByRole('button', { name: 'Save recipe' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Pie crust' })).toBeVisible()

    // Both pies pick up the change.
    await openRecipe(page, 'Apple pie')
    await expect(page.getByRole('region', { name: 'Ingredients' }).getByText('3 cup')).toBeVisible()
    await openRecipe(page, 'Pecan pie')
    await expect(
      page.getByRole('region', { name: 'Ingredients' }).getByText('1 1/2 cup')
    ).toBeVisible()

    // The crust can't be deleted while the pies use it.
    await openRecipe(page, 'Pie crust')
    await page.getByRole('button', { name: 'Delete' }).click()
    const blocked = page.getByRole('dialog', { name: 'This recipe is used in other recipes' })
    await expect(blocked).toContainText('Apple pie and Pecan pie')
    await blocked.getByRole('button', { name: 'OK' }).click()

    // Including a pie in the crust would make a loop, so it is refused.
    await page.getByRole('button', { name: 'Edit' }).click()
    await page.getByRole('button', { name: 'Include a recipe' }).click()
    await page.getByLabel('Included recipe 1', { exact: true }).selectOption({ label: 'Apple pie' })
    await page.getByRole('button', { name: 'Save recipe' }).click()
    await expect(page.getByRole('alert')).toContainText('would make a loop')
    await page.getByRole('button', { name: 'Cancel' }).click()
    await app.close()

    expect(remoteRequests(userData.dir, [0, 1])).toEqual([])
  } finally {
    userData.cleanup()
  }
})
