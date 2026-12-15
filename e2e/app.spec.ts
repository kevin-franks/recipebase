import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import packageJson from '../package.json'

let app: ElectronApplication
let page: Page
const remoteRequests: string[] = []
const userDataDir = mkdtempSync(join(tmpdir(), 'recipebase-e2e-'))

test.beforeAll(async () => {
  app = await electron.launch({
    args: [resolve('.'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, RECIPEBASE_USER_DATA_DIR: userDataDir }
  })
  page = await app.firstWindow()
  page.on('request', (request) => {
    if (/^(https?|wss?):/.test(request.url())) remoteRequests.push(request.url())
  })
  await page.waitForLoadState('domcontentloaded')
})

test.afterAll(async () => {
  await app.close()
  rmSync(userDataDir, { recursive: true, force: true })
})

test('opens the main window on the recipes page', async () => {
  await expect(page).toHaveTitle('RecipeBase')
  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible()
  await expect(page.getByText('No recipes yet')).toBeVisible()
})

test('navigates with the sidebar and reads app info from the main process', async () => {
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByTestId('app-version')).toHaveText(packageJson.version)
  await page.getByRole('button', { name: 'Recipes' }).click()
  await expect(page.getByText('No recipes yet')).toBeVisible()
})

test('switches between light and dark themes', async () => {
  const html = page.locator('html')
  await page.getByRole('button', { name: /Switch to Light/ }).click()
  await expect(html).not.toHaveClass(/dark/)
  await page.getByRole('button', { name: /Switch to Dark/ }).click()
  await expect(html).toHaveClass(/dark/)
})

test('works offline: the renderer cannot reach the internet', async () => {
  const outcome = await page.evaluate(async () => {
    try {
      await fetch('https://example.com/')
      return 'reached'
    } catch {
      return 'blocked'
    }
  })
  expect(outcome).toBe('blocked')
})

test('main process blocks outbound requests too', async () => {
  const outcome = await app.evaluate(async ({ net }) => {
    try {
      await net.fetch('https://example.com/')
      return 'reached'
    } catch (error) {
      return String(error)
    }
  })
  // ERR_BLOCKED_BY_CLIENT comes from RecipeBase's own network guard, not from a missing connection.
  expect(outcome).toContain('ERR_BLOCKED_BY_CLIENT')
})

test('loads everything from local files, with no remote requests', async () => {
  await page.reload()
  await expect(page.getByText('No recipes yet')).toBeVisible()
  const remote = remoteRequests.filter((url) => url !== 'https://example.com/')
  expect(remote).toEqual([])
})
