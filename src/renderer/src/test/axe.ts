import axe from 'axe-core'

/** Returns the accessibility violations axe finds in a rendered container. */
export async function axeViolations(container: Element): Promise<axe.Result[]> {
  const results = await axe.run(container, {
    // jsdom has no layout engine, so colour contrast is checked in end-to-end tests instead.
    rules: { 'color-contrast': { enabled: false } }
  })
  return results.violations
}
