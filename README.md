# RecipeBase

A local, offline recipe manager for macOS and Windows. Recipes are stored on your computer, and the
app never needs an internet connection.

## Getting started

Requires Node.js 22 or newer.

```bash
npm install
npm run dev        # start the app with hot reload
```

If `npm run dev` says Electron failed to install, your npm version is holding back install scripts.
Run `node node_modules/electron/install.js` once to download the Electron binary.

## Scripts

| Command                 | What it does                                        |
| ----------------------- | --------------------------------------------------- |
| `npm run dev`           | Run the app in development mode                     |
| `npm test`              | Unit and component tests (Vitest)                   |
| `npm run test:coverage` | Tests with a coverage report; fails below 90%       |
| `npm run test:e2e`      | Build the app and run end-to-end tests (Playwright) |
| `npm run lint`          | ESLint                                              |
| `npm run typecheck`     | TypeScript checks for the main process and the UI   |
| `npm run format`        | Format code with Prettier                           |
| `npm run package:mac`   | Build a macOS installer (.dmg) into `dist/`         |
| `npm run package:win`   | Build a Windows installer (.exe) into `dist/`       |

On Linux, run end-to-end tests under a virtual display: `xvfb-run -a npm run test:e2e`.

## Project layout

```
src/
  main/       Electron main process: window, IPC, offline network guard
    db/       SQLite connection, numbered migrations and backups
    recipes/  Recipe repository and its IPC handlers
  preload/    The small typed API the UI can call (window.api)
  renderer/   React UI (Tailwind CSS, shadcn/ui-style components)
  shared/     Types and IPC channel names used on both sides
e2e/          Playwright end-to-end tests that launch the real app
```

## Where your recipes are stored

Recipes live in one SQLite file, `recipebase.db`, in the app's data folder:

- macOS: `~/Library/Application Support/recipebase/`
- Windows: `%APPDATA%\recipebase\`

Before a new version changes the database layout, the app saves a backup copy next to it
(`recipebase.db.v<old version>-<date>.bak`). The database uses Node's built-in `node:sqlite`
module, so there are no native modules to rebuild.

## Sharing recipes as markdown

Recipes export as plain markdown files that open in any text editor. Each file has YAML front matter
(title, servings, times, tags, included recipes and source), then `## Ingredients` as a list and
`## Instructions`. Any recipes it includes follow under `## Included recipes`, so one file has
everything needed to make the dish.

Import reads these files and simple hand-written recipes (a `# Title`, an ingredient list and
instructions). Before saving, it shows what each file contains: a recipe you already have is
skipped unless you import it as a copy, and included recipes you already have are linked rather
than copied.

## Offline by design

- Fonts and icons are bundled; nothing loads from a CDN.
- The main process cancels every request that would leave the computer, and a Content Security
  Policy blocks remote connections from the UI.
- Spellchecker dictionary downloads are turned off.
- End-to-end tests fail if the app makes any remote request.
