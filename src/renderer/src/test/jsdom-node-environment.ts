import { builtinEnvironments, type Environment } from 'vitest/runtime'

/**
 * The jsdom test environment, with modules resolved the way Node resolves them, so UI tests can
 * import the real repository (which uses node:sqlite) for their fake API.
 */
export default {
  ...builtinEnvironments.jsdom,
  name: 'jsdom-node',
  viteEnvironment: 'ssr'
} satisfies Environment
