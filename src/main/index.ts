import { app, BrowserWindow, clipboard, dialog, ipcMain, session } from 'electron'
import { existsSync } from 'node:fs'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { startApp } from './app'

void startApp({
  app,
  ipcMain,
  getSession: () => session.defaultSession,
  createWindow: (options) => new BrowserWindow(options),
  getAllWindows: () => BrowserWindow.getAllWindows(),
  writeClipboard: (text) => clipboard.writeText(text),
  files: {
    // Dialogs attach to the app window when there is one, so they open over it.
    showSaveDialog: (options) => {
      const window = BrowserWindow.getFocusedWindow()
      return window ? dialog.showSaveDialog(window, options) : dialog.showSaveDialog(options)
    },
    showOpenDialog: (options) => {
      const window = BrowserWindow.getFocusedWindow()
      return window ? dialog.showOpenDialog(window, options) : dialog.showOpenDialog(options)
    },
    readFile: (path) => readFile(path, 'utf8'),
    writeFile: (path, content) => writeFile(path, content, 'utf8'),
    fileSize: async (path) => (await stat(path)).size,
    exists: (path) => existsSync(path)
  },
  platform: process.platform,
  baseDir: __dirname,
  devServerUrl: process.env['ELECTRON_RENDERER_URL'],
  userDataDir: process.env['RECIPEBASE_USER_DATA_DIR']
})
