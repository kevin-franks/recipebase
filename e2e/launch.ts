import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export function makeUserDataDir(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'recipebase-e2e-'))
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

/** Where a launch writes Chromium's network log, so tests can check every request it made. */
export const netLogPath = (userDataDir: string, run: number) =>
  join(userDataDir, `netlog-${run}.json`)

/**
 * Launches the built app with its data stored in `userDataDir`. Each launch records a network
 * log that `remoteRequests` can read, covering requests the page itself cannot see.
 */
export async function launchApp(
  userDataDir: string,
  run = 0
): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: [
      resolve('.'),
      `--log-net-log=${netLogPath(userDataDir, run)}`,
      ...(process.platform === 'linux' ? ['--no-sandbox'] : [])
    ],
    env: { ...process.env, RECIPEBASE_USER_DATA_DIR: userDataDir }
  })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  return { app, page }
}

/** Every remote (http, https, ws, wss) URL in the network logs of the given runs. */
export function remoteRequests(userDataDir: string, runs: number[]): string[] {
  const urls = new Set<string>()
  for (const run of runs) {
    const path = netLogPath(userDataDir, run)
    if (!existsSync(path)) throw new Error(`No network log at ${path}`)
    for (const match of readFileSync(path, 'utf8').matchAll(
      /"url":"((?:https?|wss?):\/\/[^"]+)"/g
    )) {
      urls.add(match[1]!)
    }
  }
  return [...urls]
}
