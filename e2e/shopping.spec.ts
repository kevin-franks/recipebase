import { expect, test, type Page } from '@playwright/test'
import { launchApp, makeUserDataDir, remoteRequests } from './launch'

const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name })

interface NewRecipe {
  title: string
  servings?: string
  crusts?: string
  ingredients: [string, string, string][]
}

async function addRecipe(page: Page, recipe: NewRecipe) {
  await nav(page, 'Recipes').click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByLabel('Title').fill(recipe.title)
  if (recipe.servings) await page.getByLabel('Servings').fill(recipe.servings)
  if (recipe.crusts) {
    await page.getByRole('button', { name: 'Include a recipe' }).click()
    await page.getByLabel('Included recipe 1', { exact: true }).selectOption({ label: 'Pie crust' })
    await page.getByLabel('Included recipe 1 amount').fill(recipe.crusts)
  }
  for (const [index, [quantity, unit, name]] of recipe.ingredients.entries()) {
    if (index > 0) await page.getByRole('button', { name: 'Add ingredient' }).click()
    await page.getByLabel(`Ingredient ${index + 1} quantity`).fill(quantity)
    await page.getByLabel(`Ingredient ${index + 1} unit`).fill(unit)
    await page.getByLabel(`Ingredient ${index + 1} name`).fill(name)
  }
  await page.getByRole('button', { name: 'Save recipe' }).click()
  await expect(page.getByRole('heading', { level: 2, name: recipe.title })).toBeVisible()
}

const aisle = (page: Page, name: string) => page.getByRole('region', { name }).getByRole('listitem')

test('builds one shopping list from two pies that share a crust', async () => {
  const userData = makeUserDataDir()
  try {
    let { app, page } = await launchApp(userData.dir)
    await addRecipe(page, {
      title: 'Pie crust',
      ingredients: [
        ['1 1/4', 'cup', 'flour'],
        ['1/2', 'cup', 'butter']
      ]
    })
    await addRecipe(page, {
      title: 'Apple pie',
      servings: '8',
      crusts: '2',
      ingredients: [
        ['6', '', 'apples'],
        ['2', 'tbsp', 'butter']
      ]
    })
    await addRecipe(page, {
      title: 'Pecan pie',
      crusts: '1',
      ingredients: [
        ['2', 'cups', 'pecans'],
        ['3', '', 'eggs']
      ]
    })

    // Start from the apple pie's page, then add the pecan pie and double the apple pie.
    await page.getByRole('button', { name: 'All recipes' }).click()
    await page.getByRole('button', { name: /^Apple pie/ }).click()
    await page.getByRole('button', { name: 'Shopping list', exact: true }).click()
    await page.getByLabel('List name').fill('Pie night')
    await expect(page.getByRole('checkbox', { name: 'Apple pie' })).toBeChecked()
    await page.getByLabel('Apple pie servings').fill('16')
    await page.getByRole('checkbox', { name: 'Pecan pie' }).check()
    await page.getByRole('button', { name: 'Create list' }).click()

    await expect(page.getByRole('heading', { level: 2, name: 'Pie night' })).toBeVisible()
    await expect(page.getByText('For Apple pie ×2, Pecan pie')).toBeVisible()
    // Five crusts' butter (2 1/2 cups) plus 4 tbsp from two apple fillings is 2 3/4 cups.
    await expect(aisle(page, 'Dairy & eggs')).toHaveText([
      '2 3/4 cups butterApple pie, Pecan pie',
      '3 eggsPecan pie'
    ])
    await expect(aisle(page, 'Baking')).toHaveText(['6 1/4 cups flourApple pie, Pecan pie'])
    await expect(aisle(page, 'Produce')).toHaveText(['12 applesApple pie'])

    // The box ticks once the change is saved.
    await page.getByRole('checkbox', { name: /apples/ }).click()
    await expect(page.getByRole('checkbox', { name: /apples/ })).toBeChecked()
    await page.getByLabel('Add an item').fill('2 cups milk')
    await page.getByLabel('Add an item').press('Enter')
    await expect(page.getByText('1 of 6 items checked off')).toBeVisible()
    await app.close()

    // After a restart the list, its checked item and the typed item are still there.
    ;({ app, page } = await launchApp(userData.dir, 1))
    await nav(page, 'Shopping lists').click()
    await expect(page.getByText('1 of 6 items checked off')).toBeVisible()
    await page.getByRole('button', { name: /^Pie night/ }).click()
    await expect(page.getByRole('checkbox', { name: /apples/ })).toBeChecked()
    await expect(page.getByText('2 cups milk')).toBeVisible()

    // Copy goes to the system clipboard as a markdown checklist.
    await page.getByRole('button', { name: 'Copy' }).click()
    await expect(page.getByRole('status')).toHaveText('Copied the list as text')
    const copied = await app.evaluate(({ clipboard }) => clipboard.readText())
    expect(copied).toContain('# Pie night')
    expect(copied).toContain('- [x] 12 apples')
    expect(copied).toContain('- [ ] 2 3/4 cups butter')
    await app.close()

    expect(remoteRequests(userData.dir, [0, 1])).toEqual([])
  } finally {
    userData.cleanup()
  }
})

test('shows amounts in metric once chosen, and remembers the choice', async () => {
  const userData = makeUserDataDir()
  try {
    let { app, page } = await launchApp(userData.dir)
    await addRecipe(page, { title: 'Pancakes', ingredients: [['1 1/2', 'cups', 'flour']] })
    await expect(page.getByRole('region', { name: 'Ingredients' })).toContainText('1 1/2 cups')
    await nav(page, 'Settings').click()
    await expect(page.getByRole('radio', { name: /^US/ })).toBeChecked()
    await page.getByRole('radio', { name: /^Metric/ }).check()
    await app.close()

    ;({ app, page } = await launchApp(userData.dir, 1))
    await page.getByRole('button', { name: /^Pancakes/ }).click()
    await expect(page.getByRole('region', { name: 'Ingredients' })).toContainText('360 ml')
    await app.close()

    expect(remoteRequests(userData.dir, [0, 1])).toEqual([])
  } finally {
    userData.cleanup()
  }
})
