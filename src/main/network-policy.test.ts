import { isAllowedUrl } from './network-policy'

describe('isAllowedUrl', () => {
  it.each([
    'file:///app/index.html',
    'devtools://devtools/bundled/x.html',
    'data:image/png;base64,AA',
    'blob:file:///abc'
  ])('allows the local URL %s', (url) => {
    expect(isAllowedUrl(url)).toBe(true)
  })

  it.each([
    'https://example.com',
    'http://example.com/font.woff',
    'wss://example.com/socket',
    'ftp://example.com'
  ])('blocks the remote URL %s', (url) => {
    expect(isAllowedUrl(url)).toBe(false)
  })

  it('blocks text that is not a URL', () => {
    expect(isAllowedUrl('not a url')).toBe(false)
  })

  describe('with a dev server', () => {
    const dev = 'http://localhost:5173'

    it('allows http and websocket requests to the dev server', () => {
      expect(isAllowedUrl('http://localhost:5173/src/main.tsx', dev)).toBe(true)
      expect(isAllowedUrl('ws://localhost:5173/', dev)).toBe(true)
    })

    it('blocks other ports and hosts', () => {
      expect(isAllowedUrl('http://localhost:8080/', dev)).toBe(false)
      expect(isAllowedUrl('http://example.com:5173/', dev)).toBe(false)
    })

    it('blocks non-web protocols on the dev host', () => {
      expect(isAllowedUrl('ftp://localhost:5173/', dev)).toBe(false)
    })
  })
})
