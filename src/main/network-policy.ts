/**
 * RecipeBase must work with no internet connection, so the app refuses every
 * request that would leave the computer. Only local schemes are allowed, plus
 * the Vite dev server while developing.
 */
const LOCAL_PROTOCOLS = new Set(['file:', 'devtools:', 'data:', 'blob:', 'chrome-extension:'])

export function isAllowedUrl(url: string, devServerUrl?: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }

  if (LOCAL_PROTOCOLS.has(parsed.protocol)) return true

  if (devServerUrl) {
    const dev = new URL(devServerUrl)
    const sameHost = parsed.hostname === dev.hostname && parsed.port === dev.port
    const devProtocol = ['http:', 'https:', 'ws:', 'wss:'].includes(parsed.protocol)
    if (sameHost && devProtocol) return true
  }

  return false
}
