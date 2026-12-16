import { app, BrowserWindow, clipboard, ipcMain, session } from 'electron'
import { startApp } from './app'

void startApp({
  app,
  ipcMain,
  getSession: () => session.defaultSession,
  createWindow: (options) => new BrowserWindow(options),
  getAllWindows: () => BrowserWindow.getAllWindows(),
  writeClipboard: (text) => clipboard.writeText(text),
  platform: process.platform,
  baseDir: __dirname,
  devServerUrl: process.env['ELECTRON_RENDERER_URL'],
  userDataDir: process.env['RECIPEBASE_USER_DATA_DIR']
})
