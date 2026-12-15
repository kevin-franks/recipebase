import { expect, test, type Page } from '@playwright/test'
import { launchApp, makeUserDataDir, remoteRequests } from './launch'

const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name })

async function addRecipe(page: Page, title: string, ingredient: string, tags: string[]) {
  await nav(page, 'Recipes').click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByLabel('Title').fill(title)
  await page.getByLabel('Ingredient 1 name').fill(ingredient)
  const tagBox = page.getByRole('combobox', { name: 'Tags' })
  for (const tag of tags) {
    await tagBox.fill(tag)
    await tagBox.press('Enter')
  }
  await page.getByRole('button', { name: 'Save recipe' }).click()
  await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible()
}

test('tags recipes, then finds them by two tags and by text', async () => {
  const userData = makeUserDataDir()
  let { app, page } = await launchApp(userData.dir)
  try {
    await addRecipe(page, 'Lentil curry', 'red lentils', ['Vegan', 'Dinner'])
    await addRecipe(page, 'Chicken curry', 'chicken thighs', ['dinner', 'spicy'])
    await addRecipe(page, 'Fruit salad', 'mango', ['vegan', 'dessert'])

    // Existing tags are suggested while typing.
    await nav(page, 'Recipes').click()
    await page.getByRole('button', { name: 'Add recipe' }).click()
    await page.getByRole('combobox', { name: 'Tags' }).fill('sp')
    await expect(page.getByRole('option', { name: 'spicy' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()

    // Restart to prove tags and the search index were saved.
    await app.close()
    ;({ app, page } = await launchApp(userData.dir, 1))

    await nav(page, 'Search').click()
    const results = page.getByRole('list', { name: 'Search results' })
    await expect(results.getByRole('listitem')).toHaveCount(3)

    await page.getByRole('button', { name: 'vegan 2', exact: true }).click()
    await page.getByRole('button', { name: 'dinner 2', exact: true }).click()
    await expect(page.getByText('1 recipe found')).toBeVisible()
    await expect(results.getByRole('listitem')).toHaveText([/Lentil curry/])

    await page.getByRole('button', { name: 'Any tag' }).click()
    await expect(page.getByText('3 recipes found')).toBeVisible()

    await page.getByRole('button', { name: 'Clear' }).click()
    await page.getByRole('searchbox', { name: 'Search recipes' }).fill('curr')
    await expect(page.getByText('2 recipes found')).toBeVisible()
    await page.getByRole('searchbox', { name: 'Search recipes' }).fill('lentils')
    await expect(results.getByRole('listitem')).toHaveText([/Lentil curry/])

    // Open the result, then jump to everything tagged "vegan" from the recipe.
    await results.getByRole('button', { name: /Lentil curry/ }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Lentil curry' })).toBeVisible()
    await page.getByRole('button', { name: 'Show recipes tagged vegan' }).click()
    await expect(page.getByRole('button', { name: 'vegan 2', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await expect(page.getByText('2 recipes found')).toBeVisible()
    await app.close()
    expect(remoteRequests(userData.dir, [0, 1])).toEqual([])
  } finally {
    await app.close()
    userData.cleanup()
  }
})
