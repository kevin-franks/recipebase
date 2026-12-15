import { expect, test } from '@playwright/test'
import { launchApp, makeUserDataDir, remoteRequests } from './launch'

test('recipes are saved on this computer and survive a restart', async () => {
  const userData = makeUserDataDir()
  try {
    // First run: add a recipe.
    let { app, page } = await launchApp(userData.dir)
    await page.getByRole('button', { name: 'Add recipe' }).click()
    await page.getByLabel('Title').fill('Weeknight chili')
    await page.getByLabel('Servings').fill('6')
    await page.getByLabel('Prep (minutes)').fill('15')
    await page.getByLabel('Cook (minutes)').fill('45')
    await page.getByLabel('Ingredient 1 quantity').fill('1 1/2')
    await page.getByLabel('Ingredient 1 unit').fill('lb')
    await page.getByLabel('Ingredient 1 name').fill('ground beef')
    await page.getByRole('button', { name: 'Add ingredient' }).click()
    await page.getByLabel('Ingredient 2 quantity').fill('2')
    await page.getByLabel('Ingredient 2 unit').fill('cans')
    await page.getByLabel('Ingredient 2 name').fill('kidney beans')
    await page.getByLabel('Ingredient 2 note').fill('drained')
    await page.getByLabel('Instructions').fill('Brown the beef.\nAdd everything else and simmer.')
    await page.getByRole('button', { name: 'Save recipe' }).click()

    await expect(page.getByRole('heading', { level: 2, name: 'Weeknight chili' })).toBeVisible()
    await expect(page.getByText('Serves 6 · Prep 15 min · Cook 45 min')).toBeVisible()
    await app.close()

    // Second run: the recipe is still there, and can be edited.
    ;({ app, page } = await launchApp(userData.dir, 1))
    await expect(page.getByText('1 recipe')).toBeVisible()
    await page.getByRole('button', { name: /Weeknight chili/ }).click()
    const ingredients = page.getByRole('region', { name: 'Ingredients' })
    await expect(ingredients.getByRole('listitem')).toHaveText([
      '1 1/2 lbground beef',
      '2 canskidney beans, drained'
    ])

    await page.getByRole('button', { name: 'Edit' }).click()
    await page.getByLabel('Title').fill('Turkey chili')
    await page.getByLabel('Ingredient 1 name').fill('ground turkey')
    await page.getByRole('button', { name: 'Save recipe' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Turkey chili' })).toBeVisible()
    await app.close()

    // Third run: the edit was saved; delete the recipe.
    ;({ app, page } = await launchApp(userData.dir, 2))
    await page.getByRole('button', { name: /Turkey chili/ }).click()
    await expect(page.getByText('ground turkey')).toBeVisible()
    await page.getByRole('button', { name: 'Delete' }).click()
    await page.getByRole('button', { name: 'Delete recipe' }).click()
    await expect(page.getByText('No recipes yet')).toBeVisible()
    await app.close()

    // Fourth run: the deletion stuck.
    ;({ app, page } = await launchApp(userData.dir, 3))
    await expect(page.getByText('No recipes yet')).toBeVisible()
    await app.close()

    // Typing in forms must not trigger downloads, such as spellchecker dictionaries.
    expect(remoteRequests(userData.dir, [0, 1, 2, 3])).toEqual([])
  } finally {
    userData.cleanup()
  }
})

test('shows form errors instead of saving bad input', async () => {
  const userData = makeUserDataDir()
  const { app, page } = await launchApp(userData.dir)
  try {
    await page.getByRole('button', { name: 'Add recipe' }).click()
    await page.getByLabel('Servings').fill('a few')
    await page.getByRole('button', { name: 'Save recipe' }).click()
    await expect(page.getByText('Title is required')).toBeVisible()
    await expect(page.getByText('Enter a whole number')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByText('No recipes yet')).toBeVisible()
  } finally {
    await app.close()
    userData.cleanup()
  }
})
