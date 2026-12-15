import { join } from 'node:path'
import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'

export function mainWindowOptions(preloadPath: string): BrowserWindowConstructorOptions {
  return {
    width: 1200,
    height: 800,
    minWidth: 880,
    minHeight: 600,
    show: false,
    title: 'RecipeBase',
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Chromium's spellchecker downloads dictionaries from Google on Windows and Linux.
      spellcheck: false
    }
  }
}

/** Loads the dev server while developing, otherwise the bundled index.html. */
export function loadRenderer(
  window: Pick<BrowserWindow, 'loadURL' | 'loadFile'>,
  rendererDir: string,
  devServerUrl?: string
): Promise<void> {
  if (devServerUrl) return window.loadURL(devServerUrl)
  return window.loadFile(join(rendererDir, 'index.html'))
}
